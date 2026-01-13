import cron from "node-cron";
import { processConsolidatedPaymentRemindersService } from "../services/db/fahrschule/paymentReminderService.js";
import { createAuditLogService } from "../services/db/auth/session-service.js";
import { logger } from "../utils/logger.js";

/**
 * Payment Reminder Job
 * Runs daily at 9:00 AM to process overdue invoices and send consolidated payment reminders
 * Schedule: "0 9 * * *" = At 09:00 every day
 *
 * Reminder Schedule:
 * - 7 days overdue: First reminder
 * - 14 days overdue: Second reminder
 * - 21 days overdue: Third (urgent) reminder
 * - 30 days overdue: Final notice + booking restriction
 *
 * Consolidated emails:
 * - ONE email per recipient (student or benefactor) with ALL their overdue invoices
 * - For benefactors: invoices are grouped by student they're paying for
 * - Reminder level is determined by the highest level among all invoices
 */

// Configuration
const SCHEDULE = "0 9 * * *"; // Every day at 9:00 AM
const SYSTEM_ACCOUNT_ID = "system"; // System account for audit logs

let scheduledTask: cron.ScheduledTask | null = null;

/**
 * Execute the payment reminder processing
 * Uses consolidated emails: ONE email per recipient with ALL their overdue invoices
 */
async function executePaymentReminderJob(): Promise<void> {
  const startTime = Date.now();

  try {
    logger.info("Starting consolidated payment reminder job");

    // Process overdue invoices and send consolidated reminders (one email per recipient)
    const result = await processConsolidatedPaymentRemindersService();

    const duration = Date.now() - startTime;

    logger.info("Consolidated payment reminder job completed", {
      invoicesProcessed: result.processed,
      recipientsEmailed: result.recipientsEmailed,
      remindersCreated: result.remindersCreated,
      emailsSent: result.emailsSent,
      bookingsRestricted: result.bookingsRestricted,
      errorsCount: result.errors.length,
      durationMs: duration,
    });

    if (result.errors.length > 0) {
      logger.error("Payment reminder job encountered errors", { errors: result.errors });
    }

    // Log the job execution for audit purposes
    try {
      await createAuditLogService({
        account_id: SYSTEM_ACCOUNT_ID,
        action: "PAYMENT_REMINDER_JOB_SUCCESS",
        entity: "PaymentReminder",
        entity_id: "bulk",
        new_values: {
          invoices_processed: result.processed,
          recipients_emailed: result.recipientsEmailed,
          reminders_created: result.remindersCreated,
          emails_sent: result.emailsSent,
          bookings_restricted: result.bookingsRestricted,
          errors_count: result.errors.length,
          duration_ms: duration,
        },
      });
    } catch (auditError) {
      logger.error("Failed to create audit log for payment reminder job", auditError as Error);
    }
  } catch (error) {
    logger.error("Payment reminder job failed", error as Error);

    // Log the failure for audit purposes
    try {
      await createAuditLogService({
        account_id: SYSTEM_ACCOUNT_ID,
        action: "PAYMENT_REMINDER_JOB_FAILED",
        entity: "PaymentReminder",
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
 * Start the payment reminder scheduled job
 */
export function startPaymentReminderJob(): void {
  if (scheduledTask) {
    logger.info("Payment reminder job is already running");
    return;
  }

  logger.info("Starting payment reminder job scheduler", { schedule: SCHEDULE });

  scheduledTask = cron.schedule(SCHEDULE, async () => {
    try {
      await executePaymentReminderJob();
    } catch {
      // Error is already logged in executePaymentReminderJob
    }
  });

  logger.info("Payment reminder job scheduler started successfully");
}

/**
 * Stop the payment reminder scheduled job
 */
export function stopPaymentReminderJob(): void {
  if (!scheduledTask) {
    logger.info("Payment reminder job is not running");
    return;
  }

  logger.info("Stopping payment reminder job scheduler");
  scheduledTask.stop();
  scheduledTask = null;
  logger.info("Payment reminder job scheduler stopped");
}

/**
 * Check if the job is currently scheduled
 */
export function isPaymentReminderJobRunning(): boolean {
  return scheduledTask !== null;
}

/**
 * Manually trigger the payment reminder job (useful for testing)
 */
export async function triggerPaymentReminderJob(): Promise<void> {
  logger.info("Manually triggering consolidated payment reminder job");
  await executePaymentReminderJob();
}

// Export the execution function for testing
export { executePaymentReminderJob };
