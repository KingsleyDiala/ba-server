/**
 * Student Financials Service
 *
 * Provides functions to recalculate and sync student financial fields
 * (balance, to_pay, paid) based on actual invoices and payments.
 */

import { Decimal } from "@prisma/client/runtime/library";
import prisma from "@/prismaClient.js";
import type { PrismaTransaction } from "./types.js";
import { logger } from "@/utils/logger.js";

/**
 * Student financial summary
 */
export interface StudentFinancialSummary {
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
 * Calculate student financials from first principles.
 *
 * @param studentId - The student ID
 * @param tx - Optional transaction client
 * @returns Calculated financial summary
 */
export async function calculateStudentFinancials(
  studentId: string,
  tx?: PrismaTransaction
): Promise<StudentFinancialSummary> {
  const db = tx || prisma;

  // Get sum of all non-voided invoice totals
  // Only count actual invoices that create debt (REGISTRATION, SERVICE)
  // Exclude: RECEIPT (payment confirmation), ADVANCE_PAYMENT (top-up docs),
  //          CREDIT_NOTE (refunds), STATEMENT (informational)
  const invoiceTotals = await db.trainingInvoice.aggregate({
    where: {
      student_id: studentId,
      status: { notIn: ["VOID", "DRAFT"] },
      invoice_type: { in: ["REGISTRATION", "SERVICE"] },
    },
    _sum: {
      total_amount: true,
      balance_due: true,
    },
  });

  // Get sum of all completed payment amounts for this student
  const paymentTotals = await db.paymentRecord.aggregate({
    where: {
      student_id: studentId,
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
 * Sync student financial fields with calculated values.
 *
 * This function recalculates the student's financial summary from
 * invoices and payments, then updates the stored fields.
 *
 * Call this after:
 * - Invoice creation/finalization
 * - Payment collection
 * - Invoice voiding
 * - Credit note application
 * - Refund issuance
 *
 * @param studentId - The student ID to sync
 * @param tx - Optional transaction client (recommended for consistency)
 * @returns Updated financial values
 */
export async function syncStudentFinancials(
  studentId: string,
  tx?: PrismaTransaction
): Promise<StudentFinancialSummary> {
  const db = tx || prisma;

  // Calculate current financials from first principles
  const financials = await calculateStudentFinancials(studentId, tx);

  // Update the student record with calculated values
  await db.student.update({
    where: { id: studentId },
    data: {
      balance: financials.balance,
      to_pay: financials.totalToPay,
      paid: financials.totalPaid,
    },
  });

  logger.info(`Synced financials for student ${studentId}`, {
    totalInvoiced: financials.totalInvoiced.toString(),
    totalPaid: financials.totalPaid.toString(),
    totalToPay: financials.totalToPay.toString(),
    balance: financials.balance.toString(),
  });

  return financials;
}

/**
 * Sync financials for all students.
 *
 * Use this for bulk updates or data migration.
 *
 * @returns Number of students updated
 */
export async function syncAllStudentFinancials(): Promise<{
  total: number;
  updated: number;
  errors: number;
}> {
  const students = await prisma.student.findMany({
    where: { deleted_at: null },
    select: { id: true, first_name: true, last_name: true },
  });

  let updated = 0;
  let errors = 0;

  for (const student of students) {
    try {
      await syncStudentFinancials(student.id);
      updated++;
    } catch (error) {
      logger.error(`Failed to sync financials for student ${student.id}`, error as Error);
      errors++;
    }
  }

  logger.info(`Synced financials for ${updated}/${students.length} students`, {
    total: students.length,
    updated,
    errors,
  });

  return {
    total: students.length,
    updated,
    errors,
  };
}
