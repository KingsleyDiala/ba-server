import cron from "node-cron";
import { cleanupExpiredNotifications } from "@/services/notification-service.js";
import { createAuditLogService } from "@/services/db/auth/session-service.js";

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
    console.log(`[${new Date().toISOString()}] Starting notification cleanup job...`);

    // Delete expired notifications
    const result = await cleanupExpiredNotifications();
    const deletedCount = result.count;

    const duration = Date.now() - startTime;

    console.log(`[${new Date().toISOString()}] Notification cleanup completed:`);
    console.log(`  - Notifications deleted: ${deletedCount}`);
    console.log(`  - Duration: ${duration}ms`);

    // Log the cleanup operation for audit purposes
    try {
      await createAuditLogService({
        account_id: SYSTEM_ACCOUNT_ID,
        action: "NOTIFICATION_CLEANUP_SUCCESS",
        entity: "Notification",
        entity_id: "bulk",
        new_values: {
          deleted_notifications: deletedCount,
          duration_ms: duration,
        },
      });
    } catch (auditError) {
      console.error("Failed to create audit log for notification cleanup:", auditError);
      // Don't throw - audit log failure shouldn't stop the cleanup
    }
  } catch (error) {
    console.error(`[${new Date().toISOString()}] Notification cleanup failed:`, error);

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
      console.error("Failed to create audit log for notification cleanup failure:", auditError);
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
      console.error("Failed to send job failure notification:", notificationError);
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
  console.log(
    `[${new Date().toISOString()}] Notification cleanup job scheduled (runs at 01:00 UTC daily)`
  );
}

/**
 * Stop the notification cleanup job
 */
export function stopNotificationCleanupJob(): void {
  notificationCleanupJob.stop();
  console.log(`[${new Date().toISOString()}] Notification cleanup job stopped`);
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
