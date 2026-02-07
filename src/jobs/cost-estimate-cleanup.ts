import cron from "node-cron";
import { deleteExpiredCostEstimates } from "@/services/db/fahrschule/cost-estimate-service.js";
import { createAuditLogService } from "@/services/db/auth/session-service.js";
import { createNotification } from "@/services/notification-service.js";
import { createJobFailureNotification } from "@/utils/notification-templates.js";
import prisma from "@/prismaClient.js";
import { logger } from "@/utils/logger.js";

/**
 * Cost Estimate Cleanup Job
 * Runs daily at 2 AM to:
 * - Delete expired cost estimates (after 30-day retention)
 * - Update status to EXPIRED for estimates past valid_until
 *
 * Schedule: "0 2 * * *" = At 02:00 (2 AM) every day
 */

// Configuration
const SCHEDULE = "0 2 * * *"; // Every day at 2 AM
const SYSTEM_ACCOUNT_ID = "system"; // System account for audit logs

/**
 * Execute the cost estimate cleanup
 */
async function executeCostEstimateCleanup(): Promise<void> {
  const startTime = Date.now();

  try {
    logger.info("Starting cost estimate cleanup job");

    // Delete expired cost estimates
    const result = await deleteExpiredCostEstimates();
    const deletedCount = result.count;

    const duration = Date.now() - startTime;

    logger.info("Cost estimate cleanup completed", {
      estimatesDeleted: deletedCount,
      durationMs: duration,
    });

    // Log the cleanup operation for audit purposes
    try {
      await createAuditLogService({
        account_id: SYSTEM_ACCOUNT_ID,
        action: "COST_ESTIMATE_CLEANUP_SUCCESS",
        entity: "CostEstimate",
        entity_id: "bulk",
        new_values: {
          deleted_estimates: deletedCount,
          duration_ms: duration,
        },
      });
    } catch (auditError) {
      logger.error("Failed to create audit log for cost estimate cleanup", auditError as Error);
      // Don't throw - audit log failure shouldn't stop the cleanup
    }
  } catch (error) {
    logger.error("Cost estimate cleanup failed", error as Error);

    // Log the failure for audit purposes
    try {
      await createAuditLogService({
        account_id: SYSTEM_ACCOUNT_ID,
        action: "COST_ESTIMATE_CLEANUP_FAILED",
        entity: "CostEstimate",
        entity_id: "bulk",
        new_values: {
          error: error instanceof Error ? error.message : String(error),
        },
      });
    } catch (auditError) {
      logger.error(
        "Failed to create audit log for cost estimate cleanup failure",
        auditError as Error
      );
    }

    // Notify admins of job failure
    try {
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
          jobName: "Cost Estimate Cleanup",
          errorMessage: error instanceof Error ? error.message : String(error),
          entity_id: "cost-estimate-cleanup-job",
          nextRunTime: "Tomorrow at 02:00 UTC",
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
 * Schedule the cost estimate cleanup job
 */
export const costEstimateCleanupJob = cron.schedule(SCHEDULE, executeCostEstimateCleanup, {
  scheduled: false, // Don't start automatically
  timezone: "UTC", // Use UTC to ensure consistent execution
});

/**
 * Start the cost estimate cleanup job
 */
export function startCostEstimateCleanupJob(): void {
  costEstimateCleanupJob.start();
  logger.info("Cost estimate cleanup job scheduled", {
    schedule: "runs at 02:00 UTC daily",
  });
}

/**
 * Stop the cost estimate cleanup job
 */
export function stopCostEstimateCleanupJob(): void {
  costEstimateCleanupJob.stop();
  logger.info("Cost estimate cleanup job stopped");
}

/**
 * Manually trigger the cost estimate cleanup job (for testing or manual execution)
 */
export async function triggerCostEstimateCleanup(): Promise<{
  success: boolean;
  deletedCount?: number;
  error?: string;
}> {
  try {
    const result = await deleteExpiredCostEstimates();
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
