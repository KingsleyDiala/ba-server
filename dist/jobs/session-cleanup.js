import cron from "node-cron";
import { deleteOldSessionsService } from "../services/db/auth/session-service.js";
import { createAuditLogService } from "../services/db/auth/session-service.js";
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
async function executeSessionCleanup() {
    const startTime = Date.now();
    try {
        console.log(`[${new Date().toISOString()}] Starting session cleanup job...`);
        // Delete old sessions
        const deletedCount = await deleteOldSessionsService(CLEANUP_DAYS);
        const duration = Date.now() - startTime;
        console.log(`[${new Date().toISOString()}] Session cleanup completed:`);
        console.log(`  - Sessions deleted: ${deletedCount}`);
        console.log(`  - Duration: ${duration}ms`);
        // Log the cleanup operation for audit purposes
        try {
            await createAuditLogService({
                account_id: SYSTEM_ACCOUNT_ID,
                action: "SESSION_CLEANUP_SUCCESS",
                entity: "Session",
                entity_id: "bulk",
                new_values: {
                    deleted_sessions: deletedCount,
                    cleanup_days: CLEANUP_DAYS,
                    duration_ms: duration,
                },
            });
        }
        catch (auditError) {
            console.error("Failed to create audit log for session cleanup:", auditError);
            // Don't throw - audit log failure shouldn't stop the cleanup
        }
    }
    catch (error) {
        console.error(`[${new Date().toISOString()}] Session cleanup failed:`, error);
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
        }
        catch (auditError) {
            console.error("Failed to create audit log for session cleanup failure:", auditError);
        }
        // Re-throw to ensure the error is visible
        throw error;
    }
}
/**
 * Start the session cleanup cron job
 */
export function startSessionCleanupJob() {
    console.log(`[${new Date().toISOString()}] Initializing session cleanup job...`);
    console.log(`  - Schedule: ${SCHEDULE} (every midnight)`);
    console.log(`  - Cleanup age: ${CLEANUP_DAYS} days`);
    // Schedule the job
    cron.schedule(SCHEDULE, executeSessionCleanup, {
        scheduled: true,
        timezone: "UTC", // Use UTC to avoid timezone issues
        name: "session-cleanup",
    });
    console.log(`[${new Date().toISOString()}] Session cleanup job scheduled successfully`);
}
/**
 * Stop the session cleanup cron job
 */
export function stopSessionCleanupJob() {
    const task = cron.getTasks().get("session-cleanup");
    if (task) {
        task.stop();
        console.log(`[${new Date().toISOString()}] Session cleanup job stopped`);
    }
}
/**
 * Get the status of the session cleanup job
 */
export function getSessionCleanupJobStatus() {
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
export async function triggerSessionCleanupManually() {
    try {
        console.log(`[${new Date().toISOString()}] Manual session cleanup triggered`);
        await executeSessionCleanup();
        return {
            success: true,
        };
    }
    catch (error) {
        return {
            success: false,
            error: error instanceof Error ? error.message : String(error),
        };
    }
}
// Export the cleanup function for direct use
export { executeSessionCleanup };
//# sourceMappingURL=session-cleanup.js.map