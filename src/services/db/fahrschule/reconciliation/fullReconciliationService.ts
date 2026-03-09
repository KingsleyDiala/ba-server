/**
 * Full Reconciliation Service
 *
 * Runs comprehensive reconciliation checks across all financial entities.
 * Scheduled to run periodically (every 6 hours) and can be triggered manually.
 */

import { Decimal } from "@prisma/client/runtime/library";
import prisma from "@/prismaClient.js";
import { logger } from "@/utils/logger.js";
import type { ReconciliationRun, Prisma } from "@prisma/client";
import { calculateInvoiceBalance, balancesMatch } from "./balanceCalculator.js";
import { calculateStudentFinancials } from "./studentFinancialsService.js";
import { calculateBenefactorFinancials } from "./benefactorFinancialsService.js";
import { verifyLedgerChain } from "./ledgerService.js";
import { verifyAllAppointmentPricing } from "./appointmentPricingService.js";
import {
  type ReconciliationSummary,
  ReconciliationRunType,
  ReconciliationRunStatus,
  ReconciliationTrigger,
  DiscrepancyEntityType,
  DiscrepancyType,
  DiscrepancyStatus,
} from "./types.js";

/**
 * Creates or updates a discrepancy, preventing duplicates.
 * If a PENDING discrepancy already exists for the same entity/type combination,
 * it updates the existing record instead of creating a duplicate.
 */
async function upsertDiscrepancy(data: {
  entity_type: DiscrepancyEntityType;
  entity_id: string;
  discrepancy_type: DiscrepancyType;
  stored_value: Decimal;
  calculated_value: Decimal;
  difference: Decimal;
  description: string;
  context_data: Record<string, unknown>;
  reconciliation_run_id: string;
}): Promise<void> {
  // Check for existing PENDING discrepancy
  const existing = await prisma.financialDiscrepancy.findFirst({
    where: {
      entity_type: data.entity_type,
      entity_id: data.entity_id,
      discrepancy_type: data.discrepancy_type,
      status: DiscrepancyStatus.PENDING,
    },
  });

  if (existing) {
    // Update existing discrepancy with new values
    await prisma.financialDiscrepancy.update({
      where: { id: existing.id },
      data: {
        stored_value: data.stored_value,
        calculated_value: data.calculated_value,
        difference: data.difference,
        description: data.description,
        context_data: data.context_data as Prisma.InputJsonValue,
        detected_at: new Date(),
        reconciliation_run_id: data.reconciliation_run_id,
      },
    });
  } else {
    // Create new discrepancy
    await prisma.financialDiscrepancy.create({
      data: {
        entity_type: data.entity_type,
        entity_id: data.entity_id,
        discrepancy_type: data.discrepancy_type,
        stored_value: data.stored_value,
        calculated_value: data.calculated_value,
        difference: data.difference,
        description: data.description,
        context_data: data.context_data as Prisma.InputJsonValue,
        status: DiscrepancyStatus.PENDING,
        reconciliation_run_id: data.reconciliation_run_id,
      },
    });
  }
}

/**
 * Check if there's already a reconciliation running.
 */
export async function isReconciliationRunning(): Promise<{
  running: boolean;
  runId?: string;
}> {
  const activeRun = await prisma.reconciliationRun.findFirst({
    where: { status: ReconciliationRunStatus.RUNNING },
    select: { id: true },
  });

  return {
    running: !!activeRun,
    runId: activeRun?.id,
  };
}

/**
 * Run full reconciliation across all entities.
 *
 * @param triggeredBy - Who/what triggered the reconciliation
 * @param triggeredById - Account ID if manually triggered
 * @throws Error if a reconciliation is already running
 */
export async function runFullReconciliation(
  triggeredBy: ReconciliationTrigger,
  triggeredById?: string
): Promise<ReconciliationRun> {
  // Check for existing running reconciliation
  const { running, runId } = await isReconciliationRunning();
  if (running) {
    logger.warn("⚠️ Reconciliation already running", { existingRunId: runId });
    throw new Error(`reconciliation.alreadyRunning`);
  }

  const startTime = Date.now();
  logger.info("🔄 Starting full reconciliation run...", { triggeredBy });

  // Create run record
  const run = await prisma.reconciliationRun.create({
    data: {
      run_type: ReconciliationRunType.FULL,
      status: ReconciliationRunStatus.RUNNING,
      triggered_by: triggeredBy,
      triggered_by_id: triggeredById,
    },
  });

  let entitiesChecked = 0;
  let discrepanciesFound = 0;
  const summary: ReconciliationSummary = {
    students: { total: 0, checked: 0, discrepancies: 0 },
    benefactors: { total: 0, checked: 0, discrepancies: 0 },
    invoices: { total: 0, checked: 0, discrepancies: 0 },
    appointments: { total: 0, checked: 0, discrepancies: 0 },
    ledger: { entriesChecked: 0, brokenChains: 0 },
  };

  try {
    // 1. Verify all student balances
    logger.info("📊 Verifying student balances...");
    const studentResult = await verifyAllStudentBalances(run.id);
    summary.students = studentResult;
    entitiesChecked += studentResult.checked;
    discrepanciesFound += studentResult.discrepancies;

    // 2. Verify all benefactor balances
    logger.info("📊 Verifying benefactor balances...");
    const benefactorResult = await verifyAllBenefactorBalances(run.id);
    summary.benefactors = benefactorResult;
    entitiesChecked += benefactorResult.checked;
    discrepanciesFound += benefactorResult.discrepancies;

    // 3. Verify all invoice balances
    logger.info("📊 Verifying invoice balances...");
    const invoiceResult = await verifyAllInvoiceBalances(run.id);
    summary.invoices = invoiceResult;
    entitiesChecked += invoiceResult.checked;
    discrepanciesFound += invoiceResult.discrepancies;

    // 4. Verify appointment pricing
    logger.info("📊 Verifying appointment pricing...");
    const appointmentResult = await verifyAllAppointmentPricing(run.id);
    summary.appointments = {
      total: appointmentResult.total,
      checked: appointmentResult.verified + appointmentResult.discrepanciesFound,
      discrepancies: appointmentResult.discrepanciesFound,
    };
    entitiesChecked += appointmentResult.total;
    discrepanciesFound += appointmentResult.discrepanciesFound;

    // 5. Verify ledger chain integrity
    logger.info("📊 Verifying ledger chain integrity...");
    const ledgerResult = await verifyAllLedgerChains(run.id);
    summary.ledger = ledgerResult;
    discrepanciesFound += ledgerResult.brokenChains;

    // Update run record with results
    const durationMs = Date.now() - startTime;
    const finalStatus =
      discrepanciesFound > 0
        ? ReconciliationRunStatus.COMPLETED_WITH_ERRORS
        : ReconciliationRunStatus.COMPLETED;

    const updatedRun = await prisma.reconciliationRun.update({
      where: { id: run.id },
      data: {
        status: finalStatus,
        entities_checked: entitiesChecked,
        discrepancies_found: discrepanciesFound,
        completed_at: new Date(),
        duration_ms: durationMs,
        summary: summary as unknown as Prisma.InputJsonValue,
      },
    });

    logger.info("✅ Full reconciliation completed", {
      runId: run.id,
      status: finalStatus,
      entitiesChecked,
      discrepanciesFound,
      durationMs,
    });

    return updatedRun;
  } catch (error) {
    // Update run record with error
    const durationMs = Date.now() - startTime;
    const errorMessage = error instanceof Error ? error.message : "Unknown error";

    logger.error("❌ Full reconciliation failed", { error: errorMessage });

    const updatedRun = await prisma.reconciliationRun.update({
      where: { id: run.id },
      data: {
        status: ReconciliationRunStatus.FAILED,
        entities_checked: entitiesChecked,
        discrepancies_found: discrepanciesFound,
        completed_at: new Date(),
        duration_ms: durationMs,
        error_message: errorMessage,
        summary: summary as unknown as Prisma.InputJsonValue,
      },
    });

    return updatedRun;
  }
}

/**
 * Verify all student balances.
 */
async function verifyAllStudentBalances(
  runId: string
): Promise<{ total: number; checked: number; discrepancies: number }> {
  const students = await prisma.student.findMany({
    where: { deleted_at: null },
    select: {
      id: true,
      balance: true,
      first_name: true,
      last_name: true,
      email: true,
      telephone: true,
      classes: {
        select: {
          id: true,
          name: true,
        },
        take: 1,
      },
    },
  });

  let discrepancies = 0;

  for (const student of students) {
    try {
      const calculated = await calculateStudentFinancials(student.id);
      const storedBalance = new Decimal(student.balance || 0);

      if (!balancesMatch(storedBalance, calculated.balance, 1)) {
        discrepancies++;
        const difference = storedBalance.minus(calculated.balance);

        await upsertDiscrepancy({
          entity_type: DiscrepancyEntityType.STUDENT,
          entity_id: student.id,
          discrepancy_type: DiscrepancyType.BALANCE_MISMATCH,
          stored_value: storedBalance,
          calculated_value: calculated.balance,
          difference: difference.abs(),
          description: `Student ${student.first_name} ${student.last_name} balance mismatch. Stored: ${storedBalance.toFixed(2)}, Calculated: ${calculated.balance.toFixed(2)}`,
          context_data: {
            studentName: `${student.first_name} ${student.last_name}`,
            studentNumber: student.id,
            email: student.email,
            telephone: student.telephone,
            className: student.classes?.[0]?.name || null,
            breakdown: {
              invoiceTotal: calculated.totalInvoiced.toString(),
              paymentTotal: calculated.totalPaid.toString(),
              totalToPay: calculated.totalToPay.toString(),
            },
          },
          reconciliation_run_id: runId,
        });
      }
    } catch (error) {
      logger.error(`Error verifying student ${student.id}`, { error });
    }
  }

  return {
    total: students.length,
    checked: students.length,
    discrepancies,
  };
}

/**
 * Verify all benefactor balances.
 */
async function verifyAllBenefactorBalances(
  runId: string
): Promise<{ total: number; checked: number; discrepancies: number }> {
  const benefactors = await prisma.benefactor.findMany({
    where: { deleted_at: null },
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

  let discrepancies = 0;

  for (const benefactor of benefactors) {
    try {
      const calculated = await calculateBenefactorFinancials(benefactor.id);
      const storedBalance = new Decimal(benefactor.balance || 0);

      if (!balancesMatch(storedBalance, calculated.balance, 1)) {
        discrepancies++;
        const difference = storedBalance.minus(calculated.balance);

        await upsertDiscrepancy({
          entity_type: DiscrepancyEntityType.BENEFACTOR,
          entity_id: benefactor.id,
          discrepancy_type: DiscrepancyType.BALANCE_MISMATCH,
          stored_value: storedBalance,
          calculated_value: calculated.balance,
          difference: difference.abs(),
          description: `Benefactor ${benefactor.name} balance mismatch. Stored: ${storedBalance.toFixed(2)}, Calculated: ${calculated.balance.toFixed(2)}`,
          context_data: {
            benefactorName: benefactor.name,
            email: benefactor.email,
            telephone: benefactor.telephone,
            contactPerson: benefactor.contact_person,
            benefactorStatus: benefactor.status,
            breakdown: {
              invoiceTotal: calculated.totalInvoiced.toString(),
              paymentTotal: calculated.totalPaid.toString(),
              totalToPay: calculated.totalToPay.toString(),
            },
          },
          reconciliation_run_id: runId,
        });
      }
    } catch (error) {
      logger.error(`Error verifying benefactor ${benefactor.id}`, { error });
    }
  }

  return {
    total: benefactors.length,
    checked: benefactors.length,
    discrepancies,
  };
}

/**
 * Verify all invoice balances.
 */
async function verifyAllInvoiceBalances(
  runId: string
): Promise<{ total: number; checked: number; discrepancies: number }> {
  const invoices = await prisma.trainingInvoice.findMany({
    where: {
      deleted_at: null,
      status: { notIn: ["VOID", "DRAFT"] },
      // Only verify actual debt instruments — RECEIPTs, ADVANCE_PAYMENTs,
      // CREDIT_NOTEs, and STATEMENTs don't have payment allocations
      invoice_type: { in: ["REGISTRATION", "SERVICE"] },
    },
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

  let discrepancies = 0;

  for (const invoice of invoices) {
    try {
      const calculated = await calculateInvoiceBalance(invoice.id);
      const storedBalanceDue = new Decimal(invoice.balance_due || 0);

      if (!balancesMatch(storedBalanceDue, calculated.calculatedBalanceDue, 1)) {
        discrepancies++;
        const difference = storedBalanceDue.minus(calculated.calculatedBalanceDue);

        await upsertDiscrepancy({
          entity_type: DiscrepancyEntityType.INVOICE,
          entity_id: invoice.id,
          discrepancy_type: DiscrepancyType.INVOICE_BALANCE_MISMATCH,
          stored_value: storedBalanceDue,
          calculated_value: calculated.calculatedBalanceDue,
          difference: difference.abs(),
          description: `Invoice ${invoice.invoice_number} balance mismatch. Stored balance_due: ${storedBalanceDue.toFixed(2)}, Calculated: ${calculated.calculatedBalanceDue.toFixed(2)}`,
          context_data: {
            invoiceNumber: invoice.invoice_number,
            totalAmount: calculated.totalAmount.toString(),
            paymentsReceived: calculated.paymentsReceived.toString(),
            storedAmountPaid: invoice.amount_paid?.toString(),
            invoiceStatus: invoice.status,
            invoiceDate: invoice.issue_date?.toISOString(),
            studentName: invoice.student
              ? `${invoice.student.first_name} ${invoice.student.last_name}`
              : null,
            benefactorName: invoice.benefactor?.name || null,
          },
          reconciliation_run_id: runId,
        });
      }
    } catch (error) {
      logger.error(`Error verifying invoice ${invoice.id}`, { error });
    }
  }

  return {
    total: invoices.length,
    checked: invoices.length,
    discrepancies,
  };
}

/**
 * Verify all ledger chain integrity.
 */
async function verifyAllLedgerChains(
  runId: string
): Promise<{ entriesChecked: number; brokenChains: number }> {
  // Get all unique entity IDs with ledger entries
  const studentEntries = await prisma.financialLedger.findMany({
    where: { student_id: { not: null } },
    select: { student_id: true },
    distinct: ["student_id"],
  });

  const benefactorEntries = await prisma.financialLedger.findMany({
    where: { benefactor_id: { not: null } },
    select: { benefactor_id: true },
    distinct: ["benefactor_id"],
  });

  let entriesChecked = 0;
  let brokenChains = 0;

  // Verify student ledger chains
  for (const entry of studentEntries) {
    if (!entry.student_id) {
      continue;
    }

    const result = await verifyLedgerChain("student", entry.student_id);
    entriesChecked++;

    if (!result.valid) {
      brokenChains++;
      for (const brokenId of result.brokenEntryIds) {
        await upsertDiscrepancy({
          entity_type: DiscrepancyEntityType.STUDENT,
          entity_id: entry.student_id,
          discrepancy_type: DiscrepancyType.LEDGER_CHAIN_BROKEN,
          stored_value: new Decimal(0),
          calculated_value: new Decimal(0),
          difference: new Decimal(0),
          description: `Ledger chain integrity broken for student ${entry.student_id}. Entry ${brokenId} has invalid checksum chain.`,
          context_data: {
            brokenEntryId: brokenId,
            allBrokenEntries: result.brokenEntryIds,
          },
          reconciliation_run_id: runId,
        });
      }
    }
  }

  // Verify benefactor ledger chains
  for (const entry of benefactorEntries) {
    if (!entry.benefactor_id) {
      continue;
    }

    const result = await verifyLedgerChain("benefactor", entry.benefactor_id);
    entriesChecked++;

    if (!result.valid) {
      brokenChains++;
      for (const brokenId of result.brokenEntryIds) {
        await upsertDiscrepancy({
          entity_type: DiscrepancyEntityType.BENEFACTOR,
          entity_id: entry.benefactor_id,
          discrepancy_type: DiscrepancyType.LEDGER_CHAIN_BROKEN,
          stored_value: new Decimal(0),
          calculated_value: new Decimal(0),
          difference: new Decimal(0),
          description: `Ledger chain integrity broken for benefactor ${entry.benefactor_id}. Entry ${brokenId} has invalid checksum chain.`,
          context_data: {
            brokenEntryId: brokenId,
            allBrokenEntries: result.brokenEntryIds,
          },
          reconciliation_run_id: runId,
        });
      }
    }
  }

  return { entriesChecked, brokenChains };
}

/**
 * Get reconciliation run by ID.
 */
export async function getReconciliationRun(runId: string): Promise<ReconciliationRun | null> {
  return prisma.reconciliationRun.findUnique({
    where: { id: runId },
    include: {
      discrepancies: {
        take: 100,
        orderBy: { detected_at: "desc" },
      },
    },
  });
}

/**
 * List reconciliation runs.
 */
export async function listReconciliationRuns(options: {
  page?: number;
  pageSize?: number;
  status?: ReconciliationRunStatus;
}): Promise<{
  data: ReconciliationRun[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}> {
  const { page = 1, pageSize = 20, status } = options;

  const where = status ? { status } : {};

  const [data, total] = await Promise.all([
    prisma.reconciliationRun.findMany({
      where,
      orderBy: { started_at: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.reconciliationRun.count({ where }),
  ]);

  return {
    data,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  };
}

/**
 * Get the latest reconciliation run.
 */
export async function getLatestReconciliationRun(): Promise<ReconciliationRun | null> {
  return prisma.reconciliationRun.findFirst({
    orderBy: { started_at: "desc" },
  });
}

/**
 * Get reconciliation run progress.
 * Returns current status and progress metrics for polling.
 */
export async function getRunProgress(runId: string): Promise<{
  status: string;
  entitiesChecked: number;
  discrepanciesFound: number;
  percentComplete: number;
} | null> {
  const run = await prisma.reconciliationRun.findUnique({
    where: { id: runId },
    select: {
      status: true,
      entities_checked: true,
      discrepancies_found: true,
    },
  });

  if (!run) {
    return null;
  }

  // Calculate percent complete based on status
  // If running, we estimate based on typical entity count (100 entities typical)
  const percentComplete =
    run.status === ReconciliationRunStatus.RUNNING
      ? Math.min(95, Math.round((run.entities_checked / 100) * 100))
      : 100;

  return {
    status: run.status,
    entitiesChecked: run.entities_checked,
    discrepanciesFound: run.discrepancies_found,
    percentComplete,
  };
}
