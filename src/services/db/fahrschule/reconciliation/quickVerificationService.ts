/**
 * Quick Verification Service
 *
 * Performs pre-transaction balance verification to block transactions
 * when discrepancies are detected.
 */

import { Decimal } from "@prisma/client/runtime/library";
import prisma from "@/prismaClient.js";
import { ConflictError, NotFoundError } from "@/middleware/appError.js";
import {
  calculateStudentBalance,
  calculateBenefactorBalance,
  balancesMatch,
} from "./balanceCalculator.js";
import {
  type PrismaTransaction,
  type EntityType,
  type VerificationResult,
  DiscrepancyEntityType,
  DiscrepancyType,
} from "./types.js";

/**
 * Verify balance before a transaction.
 *
 * This MUST be called within a transaction before any financial operation.
 * If the stored balance doesn't match the calculated balance, the transaction
 * will be blocked and a discrepancy will be logged.
 *
 * @param entityType - "student" or "benefactor"
 * @param entityId - ID of the entity
 * @param tx - Prisma transaction client (required)
 * @returns Verification result with calculated balance
 * @throws ConflictError if balance mismatch detected
 */
export async function verifyBeforeTransaction(
  entityType: EntityType,
  entityId: string,
  tx: PrismaTransaction
): Promise<VerificationResult> {
  // Get stored balance
  const entity =
    entityType === "student"
      ? await tx.student.findUnique({
          where: { id: entityId },
          select: {
            id: true,
            balance: true,
            first_name: true,
            last_name: true,
            email: true,
            telephone: true,
            classes: { select: { id: true, name: true }, take: 1 },
          },
        })
      : await tx.benefactor.findUnique({
          where: { id: entityId },
          select: {
            id: true,
            balance: true,
            name: true,
            email: true,
            telephone: true,
            contact_person: true,
            status: true,
          },
        });

  if (!entity) {
    throw new NotFoundError(`${entityType}.notFound`);
  }

  // Calculate balance from first principles
  const calculated =
    entityType === "student"
      ? await calculateStudentBalance(entityId, tx)
      : await calculateBenefactorBalance(entityId, tx);

  const storedBalance = new Decimal(entity.balance || 0);
  const calculatedBalance = calculated.calculatedBalance;

  // Check if balances match (within 1 cent tolerance)
  if (balancesMatch(storedBalance, calculatedBalance, 1)) {
    return {
      verified: true,
      balance: calculatedBalance,
      storedBalance,
    };
  }

  // Balances don't match - log discrepancy and BLOCK
  const difference = storedBalance.minus(calculatedBalance);

  // Create discrepancy record
  await tx.financialDiscrepancy.create({
    data: {
      entity_type:
        entityType === "student" ? DiscrepancyEntityType.STUDENT : DiscrepancyEntityType.BENEFACTOR,
      entity_id: entityId,
      discrepancy_type: DiscrepancyType.BALANCE_MISMATCH,
      stored_value: storedBalance,
      calculated_value: calculatedBalance,
      difference: difference.abs(),
      description: `Balance mismatch detected during pre-transaction verification. Stored: ${storedBalance.toFixed(2)}, Calculated: ${calculatedBalance.toFixed(2)}, Difference: ${difference.toFixed(2)}`,
      context_data: {
        breakdown: {
          invoiceTotal: calculated.invoiceTotal.toString(),
          paymentTotal: calculated.paymentTotal.toString(),
          creditNoteTotal: calculated.creditNoteTotal.toString(),
          topUpTotal: calculated.topUpTotal.toString(),
          refundTotal: calculated.refundTotal.toString(),
          adjustmentTotal: calculated.adjustmentTotal.toString(),
        },
        ...(entityType === "student"
          ? {
              studentName: `${(entity as any).first_name} ${(entity as any).last_name}`,
              studentNumber: entity.id,
              email: (entity as any).email,
              telephone: (entity as any).telephone,
              className: (entity as any).classes?.[0]?.name || null,
            }
          : {
              benefactorName: (entity as any).name,
              email: (entity as any).email,
              telephone: (entity as any).telephone,
              contactPerson: (entity as any).contact_person,
              benefactorStatus: (entity as any).status,
            }),
        timestamp: new Date().toISOString(),
      },
      status: "PENDING",
    },
  });

  // BLOCK the transaction with detailed error
  throw new ConflictError("reconciliation.balanceMismatch", {
    entityType,
    entityId,
    stored: storedBalance.toFixed(2),
    calculated: calculatedBalance.toFixed(2),
    difference: difference.toFixed(2),
    message: "Transaction blocked: Balance mismatch detected. Manual review required.",
  });
}

/**
 * Verify invoice balance before payment allocation.
 *
 * @param invoiceId - ID of the invoice
 * @param tx - Prisma transaction client (required)
 * @returns true if verified
 * @throws ConflictError if balance mismatch
 */
export async function verifyInvoiceBeforePayment(
  invoiceId: string,
  tx: PrismaTransaction
): Promise<boolean> {
  // Get invoice with stored values
  const invoice = await tx.trainingInvoice.findUnique({
    where: { id: invoiceId },
    select: {
      id: true,
      invoice_number: true,
      total_amount: true,
      amount_paid: true,
      balance_due: true,
      status: true,
      issue_date: true,
      student: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
        },
      },
      benefactor: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  if (!invoice) {
    throw new NotFoundError("invoice.notFound");
  }

  // Calculate from payment allocations
  const allocations = await tx.paymentAllocation.aggregate({
    where: {
      invoice_id: invoiceId,
      payment: { status: "COMPLETED" },
    },
    _sum: { amount: true },
  });

  const totalPaid = new Decimal(allocations._sum.amount || 0);
  const calculatedBalanceDue = new Decimal(invoice.total_amount).minus(totalPaid);
  const storedBalanceDue = new Decimal(invoice.balance_due || 0);

  // Check if balances match
  if (balancesMatch(storedBalanceDue, calculatedBalanceDue, 1)) {
    return true;
  }

  // Discrepancy detected
  const difference = storedBalanceDue.minus(calculatedBalanceDue);

  await tx.financialDiscrepancy.create({
    data: {
      entity_type: DiscrepancyEntityType.INVOICE,
      entity_id: invoiceId,
      discrepancy_type: DiscrepancyType.INVOICE_BALANCE_MISMATCH,
      stored_value: storedBalanceDue,
      calculated_value: calculatedBalanceDue,
      difference: difference.abs(),
      description: `Invoice balance mismatch: ${invoice.invoice_number}. Stored balance_due: ${storedBalanceDue.toFixed(2)}, Calculated: ${calculatedBalanceDue.toFixed(2)}`,
      context_data: {
        invoiceNumber: invoice.invoice_number,
        totalAmount: invoice.total_amount.toString(),
        storedAmountPaid: invoice.amount_paid?.toString(),
        calculatedTotalPaid: totalPaid.toString(),
        invoiceStatus: invoice.status,
        invoiceDate: invoice.issue_date?.toISOString(),
        studentName: invoice.student
          ? `${invoice.student.first_name} ${invoice.student.last_name}`
          : null,
        benefactorName: invoice.benefactor?.name || null,
      },
      status: "PENDING",
    },
  });

  throw new ConflictError("reconciliation.invoiceBalanceMismatch", {
    invoiceId,
    invoiceNumber: invoice.invoice_number,
    stored: storedBalanceDue.toFixed(2),
    calculated: calculatedBalanceDue.toFixed(2),
  });
}

/**
 * Quick verification without blocking (for reporting).
 *
 * Use this for reconciliation reports, not for transaction guards.
 */
export async function checkBalanceWithoutBlocking(
  entityType: EntityType,
  entityId: string,
  tx?: PrismaTransaction
): Promise<VerificationResult & { hasDiscrepancy: boolean }> {
  const db = tx || prisma;

  const entity =
    entityType === "student"
      ? await db.student.findUnique({
          where: { id: entityId },
          select: { balance: true },
        })
      : await db.benefactor.findUnique({
          where: { id: entityId },
          select: { balance: true },
        });

  if (!entity) {
    return {
      verified: false,
      balance: new Decimal(0),
      hasDiscrepancy: true,
    };
  }

  const calculated =
    entityType === "student"
      ? await calculateStudentBalance(entityId, tx)
      : await calculateBenefactorBalance(entityId, tx);

  const storedBalance = new Decimal(entity.balance || 0);
  const calculatedBalance = calculated.calculatedBalance;
  const hasDiscrepancy = !balancesMatch(storedBalance, calculatedBalance, 1);

  return {
    verified: !hasDiscrepancy,
    balance: calculatedBalance,
    storedBalance,
    difference: storedBalance.minus(calculatedBalance),
    hasDiscrepancy,
  };
}
