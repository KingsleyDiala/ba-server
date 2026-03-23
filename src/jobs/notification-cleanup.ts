import cron from "node-cron";
import { cleanupExpiredNotifications } from "@/services/notification-service.js";
import { cleanupStaleWebPushSubscriptions } from "@/services/db/auth/web-push-subscription-service.js";
import { createAuditLogService } from "@/services/db/auth/session-service.js";
import { logger } from "@/utils/logger.js";

/**
 * Notification Cleanup Job
 * Runs every midnight to clean up expired notifications (90-day retention)
 * Schedule: "0 1 * * *" = At 01:00 (1 AM) every day
 */

// Configuration
const SCHEDULE = "0 1 * * *"; // Every day at 1 AM
const SYSTEM_ACCOUNT_ID = "system"; // System account for audit logs

/**
 * Execute the notification cleanup
 */
async function executeNotificationCleanup(): Promise<void> {
  const startTime = Date.now();

  try {
    logger.info("Starting notification cleanup job");

    // Delete expired notifications
    const result = await cleanupExpiredNotifications();
    const deletedCount = result.count;

    // Clean up stale web push subscriptions (inactive for 30+ days)
    let webPushCleanedCount = 0;
    try {
      webPushCleanedCount = await cleanupStaleWebPushSubscriptions(30);
    } catch (webPushError) {
      logger.error("Web push subscription cleanup failed", webPushError as Error);
    }

    const duration = Date.now() - startTime;

    logger.debug("[NotificationCleanup] Job completed", {
      deletedCount,
      webPushCleanedCount,
      duration_ms: duration,
    });

    // Log the cleanup operation for audit purposes
    try {
      await createAuditLogService({
        account_id: SYSTEM_ACCOUNT_ID,
        action: "NOTIFICATION_CLEANUP_SUCCESS",
        entity: "Notification",
        entity_id: "bulk",
        new_values: {
          deleted_notifications: deletedCount,
          web_push_cleaned: webPushCleanedCount,
          duration_ms: duration,
        },
      });
    } catch (auditError) {
      logger.error("Failed to create audit log for notification cleanup", auditError as Error);
      // Don't throw - audit log failure shouldn't stop the cleanup
    }
  } catch (error) {
    logger.error("Notification cleanup failed", error as Error);

    // Log the failure for audit purposes
    try {
      await createAuditLogService({
        account_id: SYSTEM_ACCOUNT_ID,
        action: "NOTIFICATION_CLEANUP_FAILED",
        entity: "Notification",
        entity_id: "bulk",
        new_values: {
          error: error instanceof Error ? error.message : String(error),
        },
      });
    } catch (auditError) {
      logger.error(
        "Failed to create audit log for notification cleanup failure",
        auditError as Error
      );
    }

    // Notify admins of job failure
    try {
      const { createNotification } = await import("@/services/notification-service.js");
      const { createJobFailureNotification } = await import("@/utils/notification-templates.js");
      const prisma = (await import("@/prismaClient.js")).default;

      // Get all admin accounts
      const adminAccounts = await prisma.account.findMany({
        where: {
          deleted_at: null,
          account_roles: {
            some: {
              role: {
                name: {
                  in: ["ADMIN", "SUPER_ADMIN", "SYSTEM_ADMIN"],
                },
                deleted_at: null,
              },
              deleted_at: null,
            },
          },
        },
        select: { id: true },
      });

      // Send notification to each admin
      for (const admin of adminAccounts) {
        const notificationData = createJobFailureNotification({
          account_id: admin.id,
          jobName: "Notification Cleanup",
          errorMessage: error instanceof Error ? error.message : String(error),
          entity_id: "notification-cleanup-job",
          nextRunTime: "Tomorrow at 01:00 UTC",
        });

        await createNotification(notificationData);
      }
    } catch (notificationError) {
      logger.error("Failed to send job failure notification", notificationError as Error);
    }

    // Re-throw to let the job scheduler know it failed
    throw error;
  }
}

/**
 * Schedule the notification cleanup job
 */
export const notificationCleanupJob = cron.schedule(SCHEDULE, executeNotificationCleanup, {
  scheduled: false, // Don't start automatically
  timezone: "UTC", // Use UTC to ensure consistent execution
});

/**
 * Start the notification cleanup job
 */
export function startNotificationCleanupJob(): void {
  notificationCleanupJob.start();
}

/**
 * Stop the notification cleanup job
 */
export function stopNotificationCleanupJob(): void {
  notificationCleanupJob.stop();
  logger.debug("Notification cleanup job stopped");
}

/**
 * Manually trigger the notification cleanup job (for testing or manual execution)
 */
export async function triggerNotificationCleanup(): Promise<{
  success: boolean;
  deletedCount?: number;
  error?: string;
}> {
  try {
    const result = await cleanupExpiredNotifications();
    return {
      success: true,
      deletedCount: result.count,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
