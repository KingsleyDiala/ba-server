import cron from "node-cron";
import prisma from "../prismaClient.js";
import { createAuditLogService } from "../services/db/auth/session-service.js";
/**
 * Login Log Cleanup Job
 * Deletes login logs older than the configured retention period
 * Runs daily at 01:00 UTC (1 hour after other cleanup jobs)
 */
let loginLogCleanupTask = null;
// Default retention period: 12 months (365 days)
// Can be overridden via environment variable
const DEFAULT_RETENTION_DAYS = 365;
/**
 * Get the retention period from environment or use default
 */
function getRetentionDays() {
    const envDays = process.env.LOGIN_LOG_RETENTION_DAYS;
    if (envDays) {
        const parsed = parseInt(envDays, 10);
        if (!isNaN(parsed) && parsed > 0) {
            return parsed;
        }
    }
    return DEFAULT_RETENTION_DAYS;
}
/**
 * Execute login log cleanup logic
 * Deletes login logs older than the retention period
 */
export async function executeLoginLogCleanup() {
    try {
        const retentionDays = getRetentionDays();
        console.log(`[${new Date().toISOString()}] Starting login log cleanup job (${retentionDays} day retention)...`);
        // Calculate cutoff date
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - retentionDays);
        console.log(`[${new Date().toISOString()}] Deleting login logs older than ${cutoffDate.toISOString()}`);
        // Find logs to be deleted for audit purposes
        const logsToDelete = await prisma.loginLog.findMany({
            where: {
                login_at: {
                    lt: cutoffDate,
                },
            },
            select: {
                id: true,
                account_id: true,
                login_at: true,
                ip_address: true,
            },
        });
        if (logsToDelete.length === 0) {
            console.log(`[${new Date().toISOString()}] No login logs to delete`);
            return { success: true, deletedCount: 0, retentionDays };
        }
        console.log(`[${new Date().toISOString()}] Found ${logsToDelete.length} login logs to delete`);
        // Delete the logs
        const deleteResult = await prisma.loginLog.deleteMany({
            where: {
                login_at: {
                    lt: cutoffDate,
                },
            },
        });
        // Create audit log for the operation
        try {
            await createAuditLogService({
                account_id: "system", // System account for automated operations
                action: "BULK_DELETE",
                entity: "LoginLog",
                entity_id: "bulk-cleanup",
                old_values: {
                    job_type: "login_log_cleanup",
                    retention_days: retentionDays,
                    cutoff_date: cutoffDate.toISOString(),
                    deleted_count: deleteResult.count,
                    execution_time: new Date().toISOString(),
                    sample_deleted_logs: logsToDelete.slice(0, 5).map((log) => ({
                        id: log.id,
                        account_id: log.account_id,
                        login_at: log.login_at,
                        ip_address: log.ip_address,
                    })),
                },
            });
        }
        catch (auditError) {
            console.error(`[${new Date().toISOString()}] Failed to create audit log:`, auditError);
            // Don't fail the main operation if audit logging fails
        }
        console.log(`[${new Date().toISOString()}] Successfully deleted ${deleteResult.count} login logs`);
        return {
            success: true,
            deletedCount: deleteResult.count,
            retentionDays,
        };
    }
    catch (error) {
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        console.error(`[${new Date().toISOString()}] Login log cleanup job failed:`, error);
        // Create error audit log
        try {
            await createAuditLogService({
                account_id: "system", // System account for automated operations
                action: "ERROR",
                entity: "LoginLog",
                entity_id: "bulk-cleanup-error",
                new_values: {
                    job_type: "login_log_cleanup",
                    error: errorMessage,
                    retention_days: getRetentionDays(),
                    execution_time: new Date().toISOString(),
                },
            });
        }
        catch (auditError) {
            console.error(`[${new Date().toISOString()}] Failed to create error audit log:`, auditError);
        }
        return {
            success: false,
            deletedCount: 0,
            retentionDays: getRetentionDays(),
            error: errorMessage,
        };
    }
}
/**
 * Start the login log cleanup cron job
 * Runs daily at 01:00 UTC (1 hour after session cleanup)
 */
export function startLoginLogCleanupJob() {
    if (loginLogCleanupTask) {
        console.log(`[${new Date().toISOString()}] Login log cleanup job is already running`);
        return;
    }
    try {
        const retentionDays = getRetentionDays();
        // Schedule job to run daily at 01:00 UTC
        loginLogCleanupTask = cron.schedule("0 1 * * *", async () => {
            await executeLoginLogCleanup();
        }, {
            scheduled: true,
            timezone: "UTC",
            name: "login-log-cleanup", // Named task for better management
        });
        console.log(`[${new Date().toISOString()}] Login log cleanup job scheduled successfully (daily at 01:00 UTC, ${retentionDays} day retention)`);
    }
    catch (error) {
        console.error(`[${new Date().toISOString()}] Failed to start login log cleanup job:`, error);
    }
}
/**
 * Stop the login log cleanup cron job
 */
export function stopLoginLogCleanupJob() {
    const task = cron.getTasks().get("login-log-cleanup");
    if (task) {
        task.stop();
        loginLogCleanupTask = null;
        console.log(`[${new Date().toISOString()}] Login log cleanup job stopped`);
    }
    else {
        console.log(`[${new Date().toISOString()}] Login log cleanup job is not running`);
    }
}
/**
 * Get the status of the login log cleanup job
 */
export function getLoginLogCleanupJobStatus() {
    const retentionDays = getRetentionDays();
    if (loginLogCleanupTask) {
        return {
            isRunning: true,
            retentionDays,
            nextRun: "Daily at 01:00 UTC",
        };
    }
    return {
        isRunning: false,
        retentionDays,
    };
}
/**
 * Manually trigger login log cleanup (for testing/admin use)
 */
export async function triggerLoginLogCleanup() {
    console.log(`[${new Date().toISOString()}] Manual login log cleanup triggered`);
    return await executeLoginLogCleanup();
}
//# sourceMappingURL=login-log-cleanup.js.map