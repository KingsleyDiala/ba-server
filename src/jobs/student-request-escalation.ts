import cron from "node-cron";
import { escalatePendingRequests } from "@/services/db/fahrschule/studentInstructorRequest.js";
import { createAuditLogService } from "@/services/db/auth/session-service.js";
import { logger } from "@/utils/logger.js";

/**
 * Student Request Escalation Job
 * Runs daily to escalate student requests that have been pending for 7+ days
 * Schedule: "0 9 * * *" = At 9:00 AM every day
 */

// Configuration
const SCHEDULE = "0 9 * * *"; // Every day at 9:00 AM
const SYSTEM_ACCOUNT_ID = "system"; // System account for audit logs

/**
 * Execute the student request escalation
 */
async function executeStudentRequestEscalation(): Promise<void> {
  const startTime = Date.now();

  try {
    logger.info("Starting student request escalation job");

    // Escalate pending requests that have been waiting for 7+ days
    const escalatedCount = await escalatePendingRequests();

    const duration = Date.now() - startTime;

    logger.info("Student request escalation completed", {
      requestsEscalated: escalatedCount,
      durationMs: duration,
    });

    // Log the operation for audit purposes (only if any were escalated)
    if (escalatedCount > 0) {
      try {
        await createAuditLogService({
          account_id: SYSTEM_ACCOUNT_ID,
          action: "STUDENT_REQUEST_ESCALATION_SUCCESS",
          entity: "StudentInstructorRequest",
          entity_id: "bulk",
          new_values: {
            escalated_requests: escalatedCount,
            duration_ms: duration,
          },
        });
      } catch (auditError) {
        logger.error(
          "Failed to create audit log for student request escalation",
          auditError as Error
        );
      }
    }
  } catch (error) {
    logger.error("Student request escalation failed", error as Error);

    // Log the failure for audit purposes
    try {
      await createAuditLogService({
        account_id: SYSTEM_ACCOUNT_ID,
        action: "STUDENT_REQUEST_ESCALATION_FAILED",
        entity: "StudentInstructorRequest",
        entity_id: "bulk",
        new_values: {
          error_message: error instanceof Error ? error.message : String(error),
          duration_ms: Date.now() - startTime,
        },
      });
    } catch (auditError) {
      logger.error(
        "Failed to create audit log for student request escalation failure",
        auditError as Error
      );
    }

    throw error;
  }
}

/**
 * Start the student request escalation cron job
 */
export function startStudentRequestEscalationJob(): void {
  logger.info("Initializing student request escalation job", {
    schedule: SCHEDULE,
    timezone: "Europe/Berlin",
  });

  // Schedule the job
  cron.schedule(SCHEDULE, executeStudentRequestEscalation, {
    scheduled: true,
    timezone: "Europe/Berlin", // German timezone
    name: "student-request-escalation",
  });

  logger.info("Student request escalation job scheduled successfully");
}

/**
 * Stop the student request escalation cron job
 */
export function stopStudentRequestEscalationJob(): void {
  const task = cron.getTasks().get("student-request-escalation");
  if (task) {
    task.stop();
    logger.info("Student request escalation job stopped");
  }
}

/**
 * Get the status of the student request escalation job
 */
export function getStudentRequestEscalationJobStatus(): {
  isScheduled: boolean;
  schedule: string;
  taskExists: boolean;
} {
  const task = cron.getTasks().get("student-request-escalation");

  return {
    isScheduled: !!task,
    schedule: SCHEDULE,
    taskExists: !!task,
  };
}

/**
 * Manually trigger student request escalation (for testing)
 */
export async function triggerStudentRequestEscalationManually(): Promise<{
  success: boolean;
  escalatedCount?: number;
  error?: string;
}> {
  try {
    logger.info("Manual student request escalation triggered");
    const escalatedCount = await escalatePendingRequests();

    return {
      success: true,
      escalatedCount,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export { executeStudentRequestEscalation };
