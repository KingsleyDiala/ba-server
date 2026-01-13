/**
 * Financial Reconciliation Job
 *
 * Runs periodic full reconciliation of all financial data.
 * Schedule: Every 6 hours (at 00:00, 06:00, 12:00, 18:00)
 *
 * This job:
 * - Verifies all student balances against calculated values
 * - Verifies all benefactor balances
 * - Verifies all invoice balances
 * - Verifies appointment pricing consistency
 * - Checks ledger chain integrity
 * - Logs any discrepancies found for manual review
 */

import {
  runFullReconciliation,
  getReconciliationRun,
} from "@/services/db/fahrschule/reconciliation/index.js";
import { ReconciliationTrigger } from "@prisma/client";
import { logger } from "@/utils/logger.js";
import {
  type JobConfig,
  executeJob,
  scheduleJob,
  stopJob,
  getJobStatus,
  DEFAULT_TIMEZONE,
} from "./job-utils.js";

// =============================================================================
// Configuration
// =============================================================================

/** Job configuration */
const JOB_CONFIG: JobConfig = {
  name: "financial-reconciliation",
  schedule: "0 */6 * * *", // Every 6 hours (at 00:00, 06:00, 12:00, 18:00)
  scheduleDescription: "Every 6 hours",
  timezone: DEFAULT_TIMEZONE,
  entity: "FinancialReconciliation",
  config: {
    description: "Periodic full reconciliation of all financial data",
  },
};

// =============================================================================
// Job Execution
// =============================================================================

/**
 * Execute the reconciliation job
 */
async function executeReconciliation(): Promise<{
  runId: string;
  entitiesChecked: number;
  discrepanciesFound: number;
  status: string;
  durationMs: number;
}> {
  // Run full reconciliation
  const run = await runFullReconciliation(ReconciliationTrigger.SCHEDULED);

  // Fetch the complete run details
  const completedRun = await getReconciliationRun(run.id);

  if (!completedRun) {
    throw new Error(`Reconciliation run ${run.id} not found after execution`);
  }

  // Log warning if discrepancies were found
  if (completedRun.discrepancies_found > 0) {
    logger.warn(`[${JOB_CONFIG.name}] Discrepancies found - manual review required`, {
      runId: completedRun.id,
      discrepanciesFound: completedRun.discrepancies_found,
      entitiesChecked: completedRun.entities_checked,
    });
  }

  return {
    runId: completedRun.id,
    entitiesChecked: completedRun.entities_checked,
    discrepanciesFound: completedRun.discrepancies_found,
    status: completedRun.status,
    durationMs: completedRun.duration_ms ?? 0,
  };
}

/**
 * Wrapped job executor with logging and error handling
 */
async function runScheduledReconciliation(): Promise<void> {
  await executeJob(JOB_CONFIG, executeReconciliation, {
    // Always create audit log for reconciliation runs
    skipAuditLog: false,
    auditOnlyIfChanged: false,
  });
}

// =============================================================================
// Job Control Functions
// =============================================================================

/**
 * Start the reconciliation cron job
 */
export function startReconciliationJob(): void {
  scheduleJob(JOB_CONFIG, runScheduledReconciliation);
}

/**
 * Stop the reconciliation cron job
 */
export function stopReconciliationJob(): void {
  stopJob(JOB_CONFIG.name);
}

/**
 * Get the status of the reconciliation job
 */
export function getReconciliationJobStatus() {
  return getJobStatus(JOB_CONFIG);
}

/**
 * Manually trigger a reconciliation run
 * Can be used for testing or emergency reconciliation
 *
 * @param triggeredById - Optional account ID of the user triggering the reconciliation
 */
export async function triggerReconciliationManually(triggeredById?: string): Promise<{
  success: boolean;
  runId?: string;
  entitiesChecked?: number;
  discrepanciesFound?: number;
  error?: string;
}> {
  const startTime = Date.now();

  try {
    logger.info(`[${JOB_CONFIG.name}] Manual reconciliation triggered`, {
      triggeredById,
    });

    // Run reconciliation with MANUAL trigger
    const run = await runFullReconciliation(ReconciliationTrigger.MANUAL, triggeredById);

    const durationMs = Date.now() - startTime;

    logger.info(`[${JOB_CONFIG.name}] Manual reconciliation completed`, {
      runId: run.id,
      entitiesChecked: run.entities_checked,
      discrepanciesFound: run.discrepancies_found,
      durationMs,
    });

    return {
      success: true,
      runId: run.id,
      entitiesChecked: run.entities_checked,
      discrepanciesFound: run.discrepancies_found,
    };
  } catch (error) {
    const durationMs = Date.now() - startTime;

    logger.error(`[${JOB_CONFIG.name}] Manual reconciliation failed`, {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      triggeredById,
      durationMs,
    });

    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

// Export the execute function for direct use (e.g., in tests)
export { executeReconciliation };
