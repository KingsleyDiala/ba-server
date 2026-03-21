import cron from "node-cron";
import {
  deleteOldSessionsService,
  createAuditLogService,
} from "../services/db/auth/session-service.js";
import { deactivateOrphanedWebPushSubscriptions } from "../services/db/auth/web-push-subscription-service.js";
import { logger } from "../utils/logger.js";

/**
 * Session Cleanup Job
 * Runs every midnight to clean up expired sessions older than 90 days
 * Schedule: "0 0 * * *" = At 00:00 (midnight) every day
 */

// Configuration
const CLEANUP_DAYS = 90; // Delete sessions older than 90 days
const SCHEDULE = "0 0 * * *"; // Every midnight
const SYSTEM_ACCOUNT_ID = "system"; // System account for audit logs

/**
 * Execute the session cleanup
 */
async function executeSessionCleanup(): Promise<void> {
  const startTime = Date.now();

  try {
    logger.info("Starting session cleanup job");

    // Delete old sessions
    const deletedCount = await deleteOldSessionsService(CLEANUP_DAYS);

    // Deactivate web push subscriptions for accounts with no active sessions
    let orphanedWebPushCount = 0;
    try {
      orphanedWebPushCount = await deactivateOrphanedWebPushSubscriptions();
    } catch (webPushError) {
      logger.error("Orphaned web push subscription cleanup failed", webPushError as Error);
    }

    const duration = Date.now() - startTime;

    logger.debug("[SessionCleanup] Job completed", {
      deletedCount,
      orphanedWebPushCount,
      cleanup_days: CLEANUP_DAYS,
      duration_ms: duration,
    });

    // Log the cleanup operation for audit purposes
    try {
      await createAuditLogService({
        account_id: SYSTEM_ACCOUNT_ID,
        action: "SESSION_CLEANUP_SUCCESS",
        entity: "Session",
        entity_id: "bulk",
        new_values: {
          deleted_sessions: deletedCount,
          orphaned_web_push_deactivated: orphanedWebPushCount,
          cleanup_days: CLEANUP_DAYS,
          duration_ms: duration,
        },
      });
    } catch (auditError) {
      logger.error("Failed to create audit log for session cleanup", auditError as Error);
      // Don't throw - audit log failure shouldn't stop the cleanup
    }
  } catch (error) {
    logger.error("Session cleanup failed", error as Error);

    // Log the failure for audit purposes
    try {
      await createAuditLogService({
        account_id: SYSTEM_ACCOUNT_ID,
        action: "SESSION_CLEANUP_FAILED",
        entity: "Session",
        entity_id: "bulk",
        new_values: {
          error_message: error instanceof Error ? error.message : String(error),
          cleanup_days: CLEANUP_DAYS,
          duration_ms: Date.now() - startTime,
        },
      });
    } catch (auditError) {
      logger.error("Failed to create audit log for session cleanup failure", auditError as Error);
    }

    // Re-throw to ensure the error is visible
    throw error;
  }
}

/**
 * Start the session cleanup cron job
 */
export function startSessionCleanupJob(): void {
  // Schedule the job
  cron.schedule(SCHEDULE, executeSessionCleanup, {
    scheduled: true,
    timezone: "UTC", // Use UTC to avoid timezone issues
    name: "session-cleanup",
  });

  logger.debug("Session cleanup job started");
}

/**
 * Stop the session cleanup cron job
 */
export function stopSessionCleanupJob(): void {
  const task = cron.getTasks().get("session-cleanup");
  if (task) {
    task.stop();
    logger.debug("Session cleanup job stopped");
  }
}

/**
 * Get the status of the session cleanup job
 */
export function getSessionCleanupJobStatus(): {
  isScheduled: boolean;
  schedule: string;
  cleanupDays: number;
  taskExists: boolean;
} {
  const task = cron.getTasks().get("session-cleanup");

  return {
    isScheduled: !!task,
    schedule: SCHEDULE,
    cleanupDays: CLEANUP_DAYS,
    taskExists: !!task,
  };
}

/**
 * Manually trigger session cleanup (for testing or emergency cleanup)
 */
export async function triggerSessionCleanupManually(): Promise<{
  success: boolean;
  deletedCount?: number;
  error?: string;
}> {
  try {
    logger.info("Manual session cleanup triggered");
    await executeSessionCleanup();

    return {
      success: true,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

// Export the cleanup function for direct use
export { executeSessionCleanup };
