import cron from "node-cron";
import prisma from "../prismaClient.js";
import { createAuditLogService } from "../services/db/auth/session-service.js";
/**
 * Course Status Update Job
 * Updates training course status to "Abgeschlossen" (Completed) when end_date has passed
 * Runs daily at midnight UTC
 */
let courseStatusUpdateTask = null;
/**
 * Execute course status update logic
 * Updates courses that have ended but are not yet marked as completed
 */
export async function executeCourseStatusUpdate() {
    try {
        console.log(`[${new Date().toISOString()}] Starting course status update job...`);
        const now = new Date();
        // Find courses that have ended but are not yet marked as completed
        const expiredCourses = await prisma.trainingCourse.findMany({
            where: {
                end_date: {
                    lte: now,
                },
                status: {
                    not: "Abgeschlossen",
                },
                deleted_at: null, // Only active courses
            },
            select: {
                id: true,
                name: true,
                status: true,
                end_date: true,
            },
        });
        if (expiredCourses.length === 0) {
            console.log(`[${new Date().toISOString()}] No courses to update`);
            return { success: true, updatedCount: 0 };
        }
        console.log(`[${new Date().toISOString()}] Found ${expiredCourses.length} courses to update`);
        // Update courses to completed status
        const updatePromises = expiredCourses.map((course) => prisma.trainingCourse.update({
            where: { id: course.id },
            data: {
                status: "Abgeschlossen",
                updated_at: new Date(),
            },
        }));
        await Promise.all(updatePromises);
        // Create audit log for the operation
        try {
            await createAuditLogService({
                account_id: "system", // System account for automated operations
                action: "BULK_UPDATE",
                entity: "TrainingCourse",
                entity_id: "bulk-update",
                new_values: {
                    job_type: "course_status_update",
                    updated_courses: expiredCourses.map((c) => ({
                        id: c.id,
                        name: c.name,
                        previous_status: c.status,
                        new_status: "Abgeschlossen",
                        end_date: c.end_date,
                    })),
                    execution_time: new Date().toISOString(),
                    updated_count: expiredCourses.length,
                },
            });
        }
        catch (auditError) {
            console.error(`[${new Date().toISOString()}] Failed to create audit log:`, auditError);
            // Don't fail the main operation if audit logging fails
        }
        console.log(`[${new Date().toISOString()}] Successfully updated ${expiredCourses.length} courses to completed status`);
        return { success: true, updatedCount: expiredCourses.length };
    }
    catch (error) {
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        console.error(`[${new Date().toISOString()}] Course status update job failed:`, error);
        // Create error audit log
        try {
            await createAuditLogService({
                account_id: "system", // System account for automated operations
                action: "ERROR",
                entity: "TrainingCourse",
                entity_id: "bulk-update-error",
                new_values: {
                    job_type: "course_status_update",
                    error: errorMessage,
                    execution_time: new Date().toISOString(),
                },
            });
        }
        catch (auditError) {
            console.error(`[${new Date().toISOString()}] Failed to create error audit log:`, auditError);
        }
        return { success: false, updatedCount: 0, error: errorMessage };
    }
}
/**
 * Start the course status update cron job
 * Runs daily at midnight UTC (00:00)
 */
export function startCourseStatusUpdateJob() {
    if (courseStatusUpdateTask) {
        console.log(`[${new Date().toISOString()}] Course status update job is already running`);
        return;
    }
    try {
        // Schedule job to run daily at midnight UTC
        courseStatusUpdateTask = cron.schedule("0 0 * * *", async () => {
            await executeCourseStatusUpdate();
        }, {
            scheduled: true,
            timezone: "UTC",
            name: "course-status-update", // Named task for better management
        });
        console.log(`[${new Date().toISOString()}] Course status update job scheduled successfully (daily at 00:00 UTC)`);
    }
    catch (error) {
        console.error(`[${new Date().toISOString()}] Failed to start course status update job:`, error);
    }
}
/**
 * Stop the course status update cron job
 */
export function stopCourseStatusUpdateJob() {
    const task = cron.getTasks().get("course-status-update");
    if (task) {
        task.stop();
        courseStatusUpdateTask = null;
        console.log(`[${new Date().toISOString()}] Course status update job stopped`);
    }
    else {
        console.log(`[${new Date().toISOString()}] Course status update job is not running`);
    }
}
/**
 * Get the status of the course status update job
 */
export function getCourseStatusUpdateJobStatus() {
    if (courseStatusUpdateTask) {
        return {
            isRunning: true,
            nextRun: "Daily at 00:00 UTC",
        };
    }
    return { isRunning: false };
}
/**
 * Manually trigger course status update (for testing/admin use)
 */
export async function triggerCourseStatusUpdate() {
    console.log(`[${new Date().toISOString()}] Manual course status update triggered`);
    return await executeCourseStatusUpdate();
}
//# sourceMappingURL=course-status-update.js.map