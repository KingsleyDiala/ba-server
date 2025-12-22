import cron from "node-cron";
import { processPaymentRemindersService } from "../services/db/fahrschule/paymentReminderService.js";
import { createAuditLogService } from "../services/db/auth/session-service.js";

/**
 * Payment Reminder Job
 * Runs daily at 9:00 AM to process overdue invoices and send payment reminders
 * Schedule: "0 9 * * *" = At 09:00 every day
 *
 * Reminder Schedule:
 * - 7 days overdue: First reminder
 * - 14 days overdue: Second reminder
 * - 21 days overdue: Third (urgent) reminder
 * - 30 days overdue: Final notice + booking restriction
 */

// Configuration
const SCHEDULE = "0 9 * * *"; // Every day at 9:00 AM
const SYSTEM_ACCOUNT_ID = "system"; // System account for audit logs

let scheduledTask: cron.ScheduledTask | null = null;

/**
 * Execute the payment reminder processing
 */
async function executePaymentReminderJob(): Promise<void> {
  const startTime = Date.now();

  try {
    console.log(`[${new Date().toISOString()}] Starting payment reminder job...`);

    // Process overdue invoices and send reminders
    const result = await processPaymentRemindersService();

    const duration = Date.now() - startTime;

    console.log(`[${new Date().toISOString()}] Payment reminder job completed:`);
    console.log(`  - Invoices processed: ${result.processed}`);
    console.log(`  - Reminders created: ${result.remindersCreated}`);
    console.log(`  - Bookings restricted: ${result.bookingsRestricted}`);
    console.log(`  - Errors: ${result.errors.length}`);
    console.log(`  - Duration: ${duration}ms`);

    if (result.errors.length > 0) {
      console.error("Errors encountered:", result.errors);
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
          reminders_created: result.remindersCreated,
          bookings_restricted: result.bookingsRestricted,
          errors_count: result.errors.length,
          duration_ms: duration,
        },
      });
    } catch (auditError) {
      console.error("Failed to create audit log for payment reminder job:", auditError);
    }
  } catch (error) {
    console.error(`[${new Date().toISOString()}] Payment reminder job failed:`, error);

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
      console.error("Failed to create audit log for job failure:", auditError);
    }

    throw error;
  }
}

/**
 * Start the payment reminder scheduled job
 */
export function startPaymentReminderJob(): void {
  if (scheduledTask) {
    console.log("Payment reminder job is already running");
    return;
  }

  console.log(
    `[${new Date().toISOString()}] Starting payment reminder job scheduler (${SCHEDULE})`
  );

  scheduledTask = cron.schedule(SCHEDULE, async () => {
    try {
      await executePaymentReminderJob();
    } catch (error) {
      // Error is already logged in executePaymentReminderJob
    }
  });

  console.log("Payment reminder job scheduler started successfully");
}

/**
 * Stop the payment reminder scheduled job
 */
export function stopPaymentReminderJob(): void {
  if (!scheduledTask) {
    console.log("Payment reminder job is not running");
    return;
  }

  console.log(`[${new Date().toISOString()}] Stopping payment reminder job scheduler`);
  scheduledTask.stop();
  scheduledTask = null;
  console.log("Payment reminder job scheduler stopped");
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
  console.log(`[${new Date().toISOString()}] Manually triggering payment reminder job...`);
  await executePaymentReminderJob();
}

// Export the execution function for testing
export { executePaymentReminderJob };
