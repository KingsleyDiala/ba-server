/**
 * Recurring Invoice Generator Job
 * Runs daily to generate invoices from recurring schedules
 */

import cron from "node-cron";
import {
  getDueSchedulesService,
  generateInvoiceFromScheduleService,
} from "@/services/db/standalone/recurringInvoiceService.js";
import { logger } from "@/utils/logger.js";

/**
 * Process all due recurring schedules
 */
async function processRecurringSchedules(): Promise<void> {
  logger.info("🔄 Starting recurring invoice generation job");

  try {
    // Get all schedules that are due
    const dueSchedules = await getDueSchedulesService();
    logger.info(`Found ${dueSchedules.length} schedules due for processing`);

    let successCount = 0;
    let errorCount = 0;

    for (const schedule of dueSchedules) {
      try {
        logger.info(`Processing schedule: ${schedule.name} (${schedule.id})`);

        // Generate invoice
        const result = await generateInvoiceFromScheduleService(schedule.id);
        logger.info(`Generated invoice ${result.invoiceNumber} from schedule ${schedule.id}`);

        successCount++;
      } catch (error) {
        errorCount++;
        logger.error(`Failed to generate invoice from schedule ${schedule.id}:`, error as Error);
      }
    }

    logger.info(
      `🔄 Recurring invoice generation complete. Success: ${successCount}, Errors: ${errorCount}`
    );
  } catch (error) {
    logger.error("Fatal error in recurring invoice job:", error as Error);
  }
}

/**
 * Initialize and start the recurring invoice cron job
 * Runs daily at 6:00 AM Berlin time
 */
export function startRecurringInvoiceJob(): cron.ScheduledTask {
  // Run at 6:00 AM every day (Berlin timezone)
  const task = cron.schedule(
    "0 6 * * *", // At 06:00 every day
    processRecurringSchedules,
    {
      scheduled: true,
      timezone: "Europe/Berlin",
    }
  );

  logger.info("🔄 Recurring invoice generator job scheduled (daily at 6:00 AM Berlin time)");

  return task;
}

/**
 * Run the job manually (for testing or manual triggers)
 */
export async function runRecurringInvoiceJobManually(): Promise<{
  processed: number;
  success: number;
  errors: number;
}> {
  logger.info("🔄 Manual recurring invoice generation triggered");

  const dueSchedules = await getDueSchedulesService();
  let successCount = 0;
  let errorCount = 0;

  for (const schedule of dueSchedules) {
    try {
      await generateInvoiceFromScheduleService(schedule.id);
      successCount++;
    } catch (error) {
      errorCount++;
      logger.error(`Failed to process schedule ${schedule.id}:`, error as Error);
    }
  }

  return {
    processed: dueSchedules.length,
    success: successCount,
    errors: errorCount,
  };
}

export default {
  startRecurringInvoiceJob,
  runRecurringInvoiceJobManually,
};
