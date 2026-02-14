/**
 * Balance Calculator Service
 *
 * Calculates balances from first principles by aggregating all financial transactions.
 * This is the source of truth for balance verification.
 */

import { Decimal } from "@prisma/client/runtime/library";
import prisma from "@/prismaClient.js";
import type { PrismaClient } from "@prisma/client";

// Type for Prisma transaction client
type PrismaTransaction = Omit<
  PrismaClient,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
>;

/**
 * Result of balance calculation with breakdown
 */
export interface CalculatedBalance {
  /** Total from all non-voided invoices */
  invoiceTotal: Decimal;
  /** Total from all completed payments */
  paymentTotal: Decimal;
  /** Total from all applied credit notes */
  creditNoteTotal: Decimal;
  /** Total from all top-ups */
  topUpTotal: Decimal;
  /** Total from all refunds issued */
  refundTotal: Decimal;
  /** Total from adjustments (positive = credit, negative = debit) */
  adjustmentTotal: Decimal;
  /** Final calculated balance */
  calculatedBalance: Decimal;
}

/**
 * Result of invoice balance calculation
 */
export interface InvoiceCalculatedBalance {
  /** Invoice total amount */
  totalAmount: Decimal;
  /** Sum of all payment allocations */
  paymentsReceived: Decimal;
  /** Sum of all credit note applications */
  creditNotesApplied: Decimal;
  /** Calculated balance due */
  calculatedBalanceDue: Decimal;
}

/**
 * Calculate student balance from first principles.
 *
 * Balance formula:
 * balance = SUM(invoices) - SUM(payments) - SUM(credit_notes) - SUM(top_ups) + SUM(refunds) +/- SUM(adjustments)
 *
 * Positive balance = Amount owed
 * Negative balance = Credit available
 */
export async function calculateStudentBalance(
  studentId: string,
  tx?: PrismaTransaction
): Promise<CalculatedBalance> {
  const db = tx || prisma;

  // Get all non-voided invoices total
  const invoiceResult = await db.trainingInvoice.aggregate({
    where: {
      student_id: studentId,
      status: { notIn: ["VOID", "DRAFT"] },
      deleted_at: null,
    },
    _sum: { total_amount: true },
  });
  const invoiceTotal = new Decimal(invoiceResult._sum.total_amount || 0);

  // Get all completed payments total
  const paymentResult = await db.paymentRecord.aggregate({
    where: {
      student_id: studentId,
      status: "COMPLETED",
    },
    _sum: { total_amount: true },
  });
  const paymentTotal = new Decimal(paymentResult._sum.total_amount || 0);

  // Get credit notes applied (if model exists)
  // Note: Currently checking if credit note model exists in schema
  let creditNoteTotal = new Decimal(0);
  try {
    // This is a placeholder - implement when credit note model is available
    // const creditNoteResult = await db.creditNote.aggregate({...});
    creditNoteTotal = new Decimal(0);
  } catch {
    creditNoteTotal = new Decimal(0);
  }

  // Get credit top-ups
  const topUpResult = await db.creditTransaction.aggregate({
    where: {
      student_id: studentId,
      type: "TOP_UP",
    },
    _sum: { amount: true },
  });
  const topUpTotal = new Decimal(topUpResult._sum.amount || 0);

  // Get refunds issued
  const refundResult = await db.creditTransaction.aggregate({
    where: {
      student_id: studentId,
      type: "REFUND",
    },
    _sum: { amount: true },
  });
  const refundTotal = new Decimal(refundResult._sum.amount || 0);

  // Get adjustments (credit adjustments decrease balance, debit adjustments increase)
  const adjustmentCreditResult = await db.creditTransaction.aggregate({
    where: {
      student_id: studentId,
      type: "ADJUSTMENT",
      // Credit adjustments typically have positive amounts and description indicating credit
      description: { contains: "credit", mode: "insensitive" },
    },
    _sum: { amount: true },
  });

  const adjustmentDebitResult = await db.creditTransaction.aggregate({
    where: {
      student_id: studentId,
      type: "ADJUSTMENT",
      description: { contains: "debit", mode: "insensitive" },
    },
    _sum: { amount: true },
  });

  const adjustmentCredit = new Decimal(adjustmentCreditResult._sum.amount || 0);
  const adjustmentDebit = new Decimal(adjustmentDebitResult._sum.amount || 0);
  const adjustmentTotal = adjustmentCredit.minus(adjustmentDebit);

  // Calculate final balance
  // balance = invoices - payments - credit_notes - top_ups + refunds - adjustments
  const calculatedBalance = invoiceTotal
    .minus(paymentTotal)
    .minus(creditNoteTotal)
    .minus(topUpTotal)
    .plus(refundTotal)
    .minus(adjustmentTotal);

  return {
    invoiceTotal,
    paymentTotal,
    creditNoteTotal,
    topUpTotal,
    refundTotal,
    adjustmentTotal,
    calculatedBalance,
  };
}

/**
 * Calculate benefactor balance from first principles.
 *
 * Same formula as student balance.
 */
export async function calculateBenefactorBalance(
  benefactorId: string,
  tx?: PrismaTransaction
): Promise<CalculatedBalance> {
  const db = tx || prisma;

  // Get all non-voided invoices total
  const invoiceResult = await db.trainingInvoice.aggregate({
    where: {
      benefactor_id: benefactorId,
      status: { notIn: ["VOID", "DRAFT"] },
      deleted_at: null,
    },
    _sum: { total_amount: true },
  });
  const invoiceTotal = new Decimal(invoiceResult._sum.total_amount || 0);

  // Get all completed payments total
  const paymentResult = await db.paymentRecord.aggregate({
    where: {
      benefactor_id: benefactorId,
      status: "COMPLETED",
    },
    _sum: { total_amount: true },
  });
  const paymentTotal = new Decimal(paymentResult._sum.total_amount || 0);

  // Credit notes placeholder
  const creditNoteTotal = new Decimal(0);

  // Get credit top-ups
  const topUpResult = await db.creditTransaction.aggregate({
    where: {
      benefactor_id: benefactorId,
      type: "TOP_UP",
    },
    _sum: { amount: true },
  });
  const topUpTotal = new Decimal(topUpResult._sum.amount || 0);

  // Get refunds issued
  const refundResult = await db.creditTransaction.aggregate({
    where: {
      benefactor_id: benefactorId,
      type: "REFUND",
    },
    _sum: { amount: true },
  });
  const refundTotal = new Decimal(refundResult._sum.amount || 0);

  // Get adjustments
  const adjustmentCreditResult = await db.creditTransaction.aggregate({
    where: {
      benefactor_id: benefactorId,
      type: "ADJUSTMENT",
      description: { contains: "credit", mode: "insensitive" },
    },
    _sum: { amount: true },
  });

  const adjustmentDebitResult = await db.creditTransaction.aggregate({
    where: {
      benefactor_id: benefactorId,
      type: "ADJUSTMENT",
      description: { contains: "debit", mode: "insensitive" },
    },
    _sum: { amount: true },
  });

  const adjustmentCredit = new Decimal(adjustmentCreditResult._sum.amount || 0);
  const adjustmentDebit = new Decimal(adjustmentDebitResult._sum.amount || 0);
  const adjustmentTotal = adjustmentCredit.minus(adjustmentDebit);

  const calculatedBalance = invoiceTotal
    .minus(paymentTotal)
    .minus(creditNoteTotal)
    .minus(topUpTotal)
    .plus(refundTotal)
    .minus(adjustmentTotal);

  return {
    invoiceTotal,
    paymentTotal,
    creditNoteTotal,
    topUpTotal,
    refundTotal,
    adjustmentTotal,
    calculatedBalance,
  };
}

/**
 * Calculate invoice balance from payment allocations.
 *
 * balance_due = total_amount - SUM(payment_allocations) - SUM(credit_note_applications)
 */
export async function calculateInvoiceBalance(
  invoiceId: string,
  tx?: PrismaTransaction
): Promise<InvoiceCalculatedBalance> {
  const db = tx || prisma;

  // Get invoice details
  const invoice = await db.trainingInvoice.findUnique({
    where: { id: invoiceId },
    select: { total_amount: true },
  });

  if (!invoice) {
    throw new Error(`Invoice ${invoiceId} not found`);
  }

  const totalAmount = new Decimal(invoice.total_amount);

  // Get sum of payment allocations
  const allocationResult = await db.paymentAllocation.aggregate({
    where: {
      invoice_id: invoiceId,
      payment: {
        status: "COMPLETED",
      },
    },
    _sum: { amount: true },
  });
  const paymentsReceived = new Decimal(allocationResult._sum.amount || 0);

  // Credit notes placeholder
  const creditNotesApplied = new Decimal(0);

  // Calculate balance due
  const calculatedBalanceDue = totalAmount.minus(paymentsReceived).minus(creditNotesApplied);

  return {
    totalAmount,
    paymentsReceived,
    creditNotesApplied,
    calculatedBalanceDue,
  };
}

/**
 * Compare stored balance with calculated balance.
 *
 * @returns true if balances match (within tolerance), false if discrepancy
 */
export function balancesMatch(
  storedBalance: Decimal,
  calculatedBalance: Decimal,
  toleranceCents: number = 1
): boolean {
  const difference = storedBalance.minus(calculatedBalance).abs();
  const tolerance = new Decimal(toleranceCents).dividedBy(100);
  return difference.lessThanOrEqualTo(tolerance);
}

/**
 * Get the difference between stored and calculated balances.
 */
export function getBalanceDifference(storedBalance: Decimal, calculatedBalance: Decimal): Decimal {
  return storedBalance.minus(calculatedBalance);
}
