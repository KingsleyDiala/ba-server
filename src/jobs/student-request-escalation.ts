import cron from "node-cron";
import { escalatePendingRequests } from "@/services/db/fahrschule/studentInstructorRequest.js";
import { createAuditLogService } from "@/services/db/auth/session-service.js";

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
    console.log(`[${new Date().toISOString()}] Starting student request escalation job...`);

    // Escalate pending requests that have been waiting for 7+ days
    const escalatedCount = await escalatePendingRequests();

    const duration = Date.now() - startTime;

    console.log(`[${new Date().toISOString()}] Student request escalation completed:`);
    console.log(`  - Requests escalated: ${escalatedCount}`);
    console.log(`  - Duration: ${duration}ms`);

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
        console.error("Failed to create audit log for student request escalation:", auditError);
      }
    }
  } catch (error) {
    console.error(`[${new Date().toISOString()}] Student request escalation failed:`, error);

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
      console.error(
        "Failed to create audit log for student request escalation failure:",
        auditError
      );
    }

    throw error;
  }
}

/**
 * Start the student request escalation cron job
 */
export function startStudentRequestEscalationJob(): void {
  console.log(`[${new Date().toISOString()}] Initializing student request escalation job...`);
  console.log(`  - Schedule: ${SCHEDULE} (daily at 9:00 AM)`);

  // Schedule the job
  cron.schedule(SCHEDULE, executeStudentRequestEscalation, {
    scheduled: true,
    timezone: "Europe/Berlin", // German timezone
    name: "student-request-escalation",
  });

  console.log(
    `[${new Date().toISOString()}] Student request escalation job scheduled successfully`
  );
}

/**
 * Stop the student request escalation cron job
 */
export function stopStudentRequestEscalationJob(): void {
  const task = cron.getTasks().get("student-request-escalation");
  if (task) {
    task.stop();
    console.log(`[${new Date().toISOString()}] Student request escalation job stopped`);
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
    console.log(`[${new Date().toISOString()}] Manual student request escalation triggered`);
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
