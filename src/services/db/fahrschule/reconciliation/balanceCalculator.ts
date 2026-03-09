/**
 * Balance Calculator Utilities
 *
 * Provides utility functions for balance comparison and invoice balance calculation.
 *
 * NOTE: Student and benefactor balance calculations have been moved to
 * studentFinancialsService.ts and benefactorFinancialsService.ts respectively.
 * Those services are the single source of truth for entity balance calculations.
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
