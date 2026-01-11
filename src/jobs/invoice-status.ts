import cron from "node-cron";
import prisma from "../prismaClient.js";
import { createAuditLogService } from "../services/db/auth/session-service.js";
import { logger } from "../utils/logger.js";
import { getCompanySettings } from "../services/db/fahrschule/companySettings.js";

/**
 * Invoice Status Job
 * Runs daily at midnight to automatically mark overdue invoices
 * Schedule: "0 0 * * *" = At 00:00 every day
 *
 * This job:
 * - Finds all SENT invoices that are past their due date
 * - Marks them as OVERDUE
 * - Creates audit logs for each status change
 *
 * The auto-overdue feature can be disabled via CompanySettings.auto_mark_overdue
 */

// Configuration
const SCHEDULE = "0 0 * * *"; // Every day at midnight
const SYSTEM_ACCOUNT_ID = "system"; // System account for audit logs

let scheduledTask: cron.ScheduledTask | null = null;

/**
 * Execute the invoice status update
 */
async function executeInvoiceStatusJob(): Promise<{
  processed: number;
  markedOverdue: number;
  errors: string[];
}> {
  const startTime = Date.now();
  const result = {
    processed: 0,
    markedOverdue: 0,
    errors: [] as string[],
  };

  try {
    logger.info("Starting invoice status job");

    // Check if auto-overdue is enabled
    let autoMarkOverdue = true;
    try {
      const settings = await getCompanySettings();
      autoMarkOverdue = settings.auto_mark_overdue ?? true;
    } catch {
      // If settings can't be read, use default (enabled)
      logger.warn("Could not read CompanySettings, using default auto_mark_overdue=true");
    }

    if (!autoMarkOverdue) {
      logger.info("Auto-mark overdue is disabled in settings, skipping job");
      return result;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Find all SENT invoices that are past due date
    const overdueInvoices = await prisma.trainingInvoice.findMany({
      where: {
        status: "SENT",
        due_date: { lt: today },
        deleted_at: null,
      },
      select: {
        id: true,
        invoice_number_formatted: true,
        due_date: true,
        student_id: true,
      },
    });

    logger.info(`Found ${overdueInvoices.length} invoices to mark as OVERDUE`);

    for (const invoice of overdueInvoices) {
      try {
        result.processed++;

        // Update invoice status to OVERDUE
        await prisma.$transaction(async tx => {
          await tx.trainingInvoice.update({
            where: { id: invoice.id },
            data: { status: "OVERDUE" },
          });

          // Create audit log for the status change
          await tx.invoiceAuditLog.create({
            data: {
              id: crypto.randomUUID(),
              TrainingInvoice: { connect: { id: invoice.id } },
              action: "STATUS_CHANGED",
              field_changes: {
                status: { old: "SENT", new: "OVERDUE" },
                reason: "Auto-marked by system - past due date",
              },
              performed_by: SYSTEM_ACCOUNT_ID,
            },
          });
        });

        result.markedOverdue++;
        logger.info(`Marked invoice ${invoice.invoice_number_formatted} as OVERDUE`);
      } catch (error) {
        const errorMessage =
          error instanceof Error
            ? error.message
            : `Failed to mark invoice ${invoice.id} as overdue`;
        result.errors.push(errorMessage);
        logger.error(`Error processing invoice ${invoice.id}:`, error as Error);
      }
    }

    const duration = Date.now() - startTime;

    logger.info("Invoice status job completed", {
      processed: result.processed,
      markedOverdue: result.markedOverdue,
      errorsCount: result.errors.length,
      durationMs: duration,
    });

    // Log the job execution for audit purposes
    try {
      await createAuditLogService({
        account_id: SYSTEM_ACCOUNT_ID,
        action: "INVOICE_STATUS_JOB_SUCCESS",
        entity: "TrainingInvoice",
        entity_id: "bulk",
        new_values: {
          invoices_processed: result.processed,
          marked_overdue: result.markedOverdue,
          errors_count: result.errors.length,
          duration_ms: duration,
        },
      });
    } catch (auditError) {
      logger.error("Failed to create audit log for invoice status job", auditError as Error);
    }

    return result;
  } catch (error) {
    logger.error("Invoice status job failed", error as Error);

    // Log the failure for audit purposes
    try {
      await createAuditLogService({
        account_id: SYSTEM_ACCOUNT_ID,
        action: "INVOICE_STATUS_JOB_FAILED",
        entity: "TrainingInvoice",
        entity_id: "bulk",
        new_values: {
          error: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : undefined,
        },
      });
    } catch (auditError) {
      logger.error("Failed to create audit log for job failure", auditError as Error);
    }

    throw error;
  }
}

/**
 * Start the invoice status scheduled job
 */
export function startInvoiceStatusJob(): void {
  if (scheduledTask) {
    logger.info("Invoice status job is already running");
    return;
  }

  logger.info("Starting invoice status job scheduler", { schedule: SCHEDULE });

  scheduledTask = cron.schedule(SCHEDULE, async () => {
    try {
      await executeInvoiceStatusJob();
    } catch {
      // Error is already logged in executeInvoiceStatusJob
    }
  });

  logger.info("Invoice status job scheduler started successfully");
}

/**
 * Stop the invoice status scheduled job
 */
export function stopInvoiceStatusJob(): void {
  if (!scheduledTask) {
    logger.info("Invoice status job is not running");
    return;
  }

  logger.info("Stopping invoice status job scheduler");
  scheduledTask.stop();
  scheduledTask = null;
  logger.info("Invoice status job scheduler stopped");
}

/**
 * Check if the job is currently scheduled
 */
export function isInvoiceStatusJobRunning(): boolean {
  return scheduledTask !== null;
}

/**
 * Manually trigger the invoice status job (useful for testing)
 */
export async function triggerInvoiceStatusJob(): Promise<{
  processed: number;
  markedOverdue: number;
  errors: string[];
}> {
  logger.info("Manually triggering invoice status job");
  return executeInvoiceStatusJob();
}

// Export the execution function for testing
export { executeInvoiceStatusJob };
