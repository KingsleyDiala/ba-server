import cron from "node-cron";
import { expirePendingRequests } from "@/services/db/fahrschule/bookingRequest.js";
import { createAuditLogService } from "@/services/db/auth/session-service.js";
import { logger } from "@/utils/logger.js";

/**
 * Booking Request Expiration Job
 * Runs every hour to expire pending booking requests that have passed their expiry time
 * Schedule: "0 * * * *" = At minute 0 of every hour
 */

// Configuration
const SCHEDULE = "0 * * * *"; // Every hour
const SYSTEM_ACCOUNT_ID = "system"; // System account for audit logs

/**
 * Execute the booking request expiration
 */
async function executeBookingRequestExpiration(): Promise<void> {
  const startTime = Date.now();

  try {
    logger.info("Starting booking request expiration job");

    // Expire pending requests that have passed their expiry time
    const expiredCount = await expirePendingRequests();

    const duration = Date.now() - startTime;

    logger.info("Booking request expiration completed", {
      requestsExpired: expiredCount,
      durationMs: duration,
    });

    // Log the operation for audit purposes (only if any were expired)
    if (expiredCount > 0) {
      try {
        await createAuditLogService({
          account_id: SYSTEM_ACCOUNT_ID,
          action: "BOOKING_REQUEST_EXPIRATION_SUCCESS",
          entity: "BookingRequest",
          entity_id: "bulk",
          new_values: {
            expired_requests: expiredCount,
            duration_ms: duration,
          },
        });
      } catch (auditError) {
        logger.error(
          "Failed to create audit log for booking request expiration",
          auditError as Error
        );
      }
    }
  } catch (error) {
    logger.error("Booking request expiration failed", error as Error);

    // Log the failure for audit purposes
    try {
      await createAuditLogService({
        account_id: SYSTEM_ACCOUNT_ID,
        action: "BOOKING_REQUEST_EXPIRATION_FAILED",
        entity: "BookingRequest",
        entity_id: "bulk",
        new_values: {
          error_message: error instanceof Error ? error.message : String(error),
          duration_ms: Date.now() - startTime,
        },
      });
    } catch (auditError) {
      logger.error(
        "Failed to create audit log for booking request expiration failure",
        auditError as Error
      );
    }

    throw error;
  }
}

/**
 * Start the booking request expiration cron job
 */
export function startBookingRequestExpirationJob(): void {
  logger.info("Initializing booking request expiration job", { schedule: SCHEDULE });

  // Schedule the job
  cron.schedule(SCHEDULE, executeBookingRequestExpiration, {
    scheduled: true,
    timezone: "UTC",
    name: "booking-request-expiration",
  });

  logger.info("Booking request expiration job scheduled successfully");
}

/**
 * Stop the booking request expiration cron job
 */
export function stopBookingRequestExpirationJob(): void {
  const task = cron.getTasks().get("booking-request-expiration");
  if (task) {
    task.stop();
    logger.info("Booking request expiration job stopped");
  }
}

/**
 * Get the status of the booking request expiration job
 */
export function getBookingRequestExpirationJobStatus(): {
  isScheduled: boolean;
  schedule: string;
  taskExists: boolean;
} {
  const task = cron.getTasks().get("booking-request-expiration");

  return {
    isScheduled: !!task,
    schedule: SCHEDULE,
    taskExists: !!task,
  };
}

/**
 * Manually trigger booking request expiration (for testing)
 */
export async function triggerBookingRequestExpirationManually(): Promise<{
  success: boolean;
  expiredCount?: number;
  error?: string;
}> {
  try {
    logger.info("Manual booking request expiration triggered");
    const expiredCount = await expirePendingRequests();

    return {
      success: true,
      expiredCount,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export { executeBookingRequestExpiration };
