import cron from "node-cron";
import prisma from "@/prismaClient.js";
import { TrainingCourseStatus } from "@prisma/client";
import { createAuditLogService } from "@/services/db/auth/session-service.js";
import { logger } from "@/utils/logger.js";

/**
 * Course Status Update Job
 * Updates training course status to COMPLETED when end_date has passed
 * Runs daily at midnight UTC
 */

let courseStatusUpdateTask: cron.ScheduledTask | null = null;

/**
 * Execute course status update logic
 * Updates courses that have ended but are not yet marked as completed
 */
export async function executeCourseStatusUpdate(): Promise<{
  success: boolean;
  updatedCount: number;
  error?: string;
}> {
  try {
    logger.info("Starting course status update job");

    const now = new Date();

    // Find courses that have ended but are not yet marked as completed
    const expiredCourses = await prisma.trainingCourse.findMany({
      where: {
        end_date: {
          lte: now,
        },
        status: {
          not: TrainingCourseStatus.COMPLETED,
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
      logger.info("No courses to update");
      return { success: true, updatedCount: 0 };
    }

    logger.info("Found courses to update", { count: expiredCourses.length });

    // Update courses to completed status
    const updatePromises = expiredCourses.map(course =>
      prisma.trainingCourse.update({
        where: { id: course.id },
        data: {
          status: TrainingCourseStatus.COMPLETED,
          updated_at: new Date(),
        },
      })
    );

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
          updated_courses: expiredCourses.map(c => ({
            id: c.id,
            name: c.name,
            previous_status: c.status,
            new_status: TrainingCourseStatus.COMPLETED,
            end_date: c.end_date,
          })),
          execution_time: new Date().toISOString(),
          updated_count: expiredCourses.length,
        },
      });
    } catch (auditError) {
      logger.error("Failed to create audit log", auditError as Error);
      // Don't fail the main operation if audit logging fails
    }

    logger.info("Successfully updated courses to completed status", {
      updatedCount: expiredCourses.length,
    });

    return { success: true, updatedCount: expiredCourses.length };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    logger.error("Course status update job failed", error as Error);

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
    } catch (auditError) {
      logger.error("Failed to create error audit log", auditError as Error);
    }

    return { success: false, updatedCount: 0, error: errorMessage };
  }
}

/**
 * Start the course status update cron job
 * Runs daily at midnight UTC (00:00)
 */
export function startCourseStatusUpdateJob(): void {
  if (courseStatusUpdateTask) {
    logger.info("Course status update job is already running");
    return;
  }

  try {
    // Schedule job to run daily at midnight UTC
    courseStatusUpdateTask = cron.schedule(
      "0 0 * * *",
      async () => {
        await executeCourseStatusUpdate();
      },
      {
        scheduled: true,
        timezone: "UTC",
        name: "course-status-update", // Named task for better management
      }
    );

    logger.info("Course status update job scheduled successfully", {
      schedule: "daily at 00:00 UTC",
    });
  } catch (error) {
    logger.error("Failed to start course status update job", error as Error);
  }
}

/**
 * Stop the course status update cron job
 */
export function stopCourseStatusUpdateJob(): void {
  const task = cron.getTasks().get("course-status-update");
  if (task) {
    task.stop();
    courseStatusUpdateTask = null;
    logger.info("Course status update job stopped");
  } else {
    logger.info("Course status update job is not running");
  }
}

/**
 * Get the status of the course status update job
 */
export function getCourseStatusUpdateJobStatus(): {
  isRunning: boolean;
  nextRun?: string;
} {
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
export async function triggerCourseStatusUpdate(): Promise<{
  success: boolean;
  updatedCount: number;
  error?: string;
}> {
  logger.info("Manual course status update triggered");
  return await executeCourseStatusUpdate();
}
