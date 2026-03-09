/**
 * Benefactor Financials Service
 *
 * Provides functions to recalculate and sync benefactor financial fields
 * (balance, to_pay, paid) based on actual invoices and payments.
 */

import { Decimal } from "@prisma/client/runtime/library";
import prisma from "@/prismaClient.js";
import type { PrismaTransaction } from "./types.js";
import { logger } from "@/utils/logger.js";

/**
 * Benefactor financial summary
 */
export interface BenefactorFinancialSummary {
  /** Total of all non-voided invoices */
  totalInvoiced: Decimal;
  /** Total of all completed payments */
  totalPaid: Decimal;
  /** Total remaining balance due on open invoices */
  totalToPay: Decimal;
  /** Net balance (positive = credit, negative = debt) */
  balance: Decimal;
}

/**
 * Calculate benefactor financials from first principles.
 *
 * @param benefactorId - The benefactor ID
 * @param tx - Optional transaction client
 * @returns Calculated financial summary
 */
export async function calculateBenefactorFinancials(
  benefactorId: string,
  tx?: PrismaTransaction
): Promise<BenefactorFinancialSummary> {
  const db = tx || prisma;

  // Get sum of all non-voided invoice totals
  // Only count actual invoices that create debt (REGISTRATION, SERVICE)
  // Exclude: RECEIPT (payment confirmation), ADVANCE_PAYMENT (top-up docs),
  //          CREDIT_NOTE (refunds), STATEMENT (informational)
  const invoiceTotals = await db.trainingInvoice.aggregate({
    where: {
      benefactor_id: benefactorId,
      deleted_at: null,
      status: { notIn: ["VOID", "DRAFT"] },
      invoice_type: { in: ["REGISTRATION", "SERVICE"] },
    },
    _sum: {
      total_amount: true,
      balance_due: true,
    },
  });

  // Get sum of all completed payment amounts for this benefactor
  const paymentTotals = await db.paymentRecord.aggregate({
    where: {
      benefactor_id: benefactorId,
      status: "COMPLETED",
    },
    _sum: {
      total_amount: true,
    },
  });

  const totalInvoiced = new Decimal(invoiceTotals._sum.total_amount ?? 0);
  const totalToPay = new Decimal(invoiceTotals._sum.balance_due ?? 0);
  const totalPaid = new Decimal(paymentTotals._sum.total_amount ?? 0);

  // Balance calculation:
  // Positive balance = credit available (paid more than invoiced)
  // Negative balance = amount owed (invoiced more than paid)
  // balance = totalPaid - totalInvoiced (net position)
  // NOTE: We use totalInvoiced (not totalToPay) because totalToPay (sum of
  // balance_due) shrinks as invoices get paid, creating phantom credit.
  // totalInvoiced is stable — it represents the total debt ever incurred.
  const balance = totalPaid.minus(totalInvoiced);

  return {
    totalInvoiced,
    totalPaid,
    totalToPay,
    balance,
  };
}

/**
 * Sync benefactor financial fields with calculated values.
 *
 * This function recalculates the benefactor's financial summary from
 * invoices and payments, then updates the stored fields.
 *
 * Call this after:
 * - Invoice creation/finalization
 * - Payment collection
 * - Invoice voiding
 * - Credit note application
 * - Refund issuance
 *
 * @param benefactorId - The benefactor ID to sync
 * @param tx - Optional transaction client (recommended for consistency)
 * @returns Updated financial values
 */
export async function syncBenefactorFinancials(
  benefactorId: string,
  tx?: PrismaTransaction
): Promise<BenefactorFinancialSummary> {
  const db = tx || prisma;

  // Calculate current financials from first principles
  const financials = await calculateBenefactorFinancials(benefactorId, tx);

  // Update the benefactor record with calculated values
  await db.benefactor.update({
    where: { id: benefactorId },
    data: {
      balance: financials.balance,
      to_pay: financials.totalToPay,
      paid: financials.totalPaid,
    },
  });

  logger.info(`Synced financials for benefactor ${benefactorId}`, {
    totalInvoiced: financials.totalInvoiced.toString(),
    totalPaid: financials.totalPaid.toString(),
    totalToPay: financials.totalToPay.toString(),
    balance: financials.balance.toString(),
  });

  return financials;
}

/**
 * Sync financials for all benefactors.
 *
 * Use this for bulk updates or data migration.
 *
 * @returns Number of benefactors updated
 */
export async function syncAllBenefactorFinancials(): Promise<{
  total: number;
  updated: number;
  errors: number;
}> {
  const benefactors = await prisma.benefactor.findMany({
    where: { deleted_at: null },
    select: { id: true, name: true },
  });

  let updated = 0;
  let errors = 0;

  for (const benefactor of benefactors) {
    try {
      await syncBenefactorFinancials(benefactor.id);
      updated++;
    } catch (error) {
      logger.error(`Failed to sync financials for benefactor ${benefactor.id}`, error as Error);
      errors++;
    }
  }

  logger.info(`Synced financials for ${updated}/${benefactors.length} benefactors`, {
    total: benefactors.length,
    updated,
    errors,
  });

  return {
    total: benefactors.length,
    updated,
    errors,
  };
}
