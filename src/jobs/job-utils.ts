import cron, { ScheduledTask } from "node-cron";
import { createAuditLogService } from "@/services/db/auth/session-service.js";

/**
 * Job Utilities
 * Shared utilities for cron job management to ensure consistent patterns
 * and reduce code duplication across all scheduled jobs.
 */

// =============================================================================
// Constants
// =============================================================================

/** System account ID used for audit logs from automated jobs */
export const SYSTEM_ACCOUNT_ID = "system";

/** Default timezone for jobs (German business hours) */
export const DEFAULT_TIMEZONE = "Europe/Berlin";

/** UTC timezone for jobs that should run at consistent global times */
export const UTC_TIMEZONE = "UTC";

// =============================================================================
// Types
// =============================================================================

/** Configuration for a cron job */
export interface JobConfig {
  /** Unique identifier for the job */
  name: string;
  /** Cron schedule expression */
  schedule: string;
  /** Human-readable description of the schedule */
  scheduleDescription: string;
  /** Timezone for the job */
  timezone?: string;
  /** Entity type for audit logs */
  entity: string;
  /** Additional configuration options */
  config?: Record<string, unknown>;
}

/** Result from a job execution */
export interface JobResult<T = Record<string, unknown>> {
  /** Whether the job completed successfully */
  success: boolean;
  /** Duration in milliseconds */
  durationMs: number;
  /** Additional result data */
  data?: T;
  /** Error message if failed */
  error?: string;
}

/** Status of a scheduled job */
export interface JobStatus {
  /** Whether the job is currently scheduled */
  isScheduled: boolean;
  /** The cron schedule expression */
  schedule: string;
  /** Human-readable schedule description */
  scheduleDescription: string;
  /** Whether the task exists in the cron registry */
  taskExists: boolean;
  /** Additional configuration info */
  config?: Record<string, unknown>;
}

/** Options for job execution wrapper */
export interface JobExecutionOptions {
  /** Skip audit logging for this execution */
  skipAuditLog?: boolean;
  /** Only log audit on success if count > 0 */
  auditOnlyIfChanged?: boolean;
}

// =============================================================================
// Logging Utilities
// =============================================================================

/**
 * Format a timestamp for consistent job logging
 */
export function formatTimestamp(): string {
  return new Date().toISOString();
}

/**
 * Log a job message with consistent formatting
 */
export function logJob(jobName: string, message: string, details?: Record<string, unknown>): void {
  const timestamp = formatTimestamp();
  console.log(`[${timestamp}] [${jobName}] ${message}`);
  if (details) {
    Object.entries(details).forEach(([key, value]) => {
      console.log(`  - ${key}: ${value}`);
    });
  }
}

/**
 * Log a job error with consistent formatting
 */
export function logJobError(jobName: string, message: string, error?: unknown): void {
  const timestamp = formatTimestamp();
  console.error(`[${timestamp}] [${jobName}] ${message}`);
  if (error) {
    console.error(error);
  }
}

// =============================================================================
// Audit Logging
// =============================================================================

/**
 * Create a success audit log for a job
 */
export async function createJobSuccessAuditLog(
  config: JobConfig,
  data: Record<string, unknown>
): Promise<void> {
  try {
    await createAuditLogService({
      account_id: SYSTEM_ACCOUNT_ID,
      action: `${toUpperSnakeCase(config.name)}_SUCCESS`,
      entity: config.entity,
      entity_id: "bulk",
      new_values: data,
    });
  } catch (error) {
    logJobError(config.name, "Failed to create success audit log", error);
  }
}

/**
 * Create a failure audit log for a job
 */
export async function createJobFailureAuditLog(
  config: JobConfig,
  error: unknown,
  durationMs: number
): Promise<void> {
  try {
    await createAuditLogService({
      account_id: SYSTEM_ACCOUNT_ID,
      action: `${toUpperSnakeCase(config.name)}_FAILED`,
      entity: config.entity,
      entity_id: "bulk",
      new_values: {
        error_message: error instanceof Error ? error.message : String(error),
        duration_ms: durationMs,
      },
    });
  } catch (auditError) {
    logJobError(config.name, "Failed to create failure audit log", auditError);
  }
}

// =============================================================================
// Job Execution Wrapper
// =============================================================================

/**
 * Wrap a job execution function with consistent logging and error handling
 *
 * @param config - Job configuration
 * @param executor - The actual job execution function
 * @param options - Execution options
 * @returns Job result with timing and status information
 */
export async function executeJob<T extends Record<string, unknown>>(
  config: JobConfig,
  executor: () => Promise<T>,
  options: JobExecutionOptions = {}
): Promise<JobResult<T>> {
  const startTime = Date.now();

  try {
    logJob(config.name, "Starting job execution...");

    const data = await executor();
    const durationMs = Date.now() - startTime;

    logJob(config.name, "Job completed successfully", { ...data, duration_ms: durationMs });

    // Create audit log if enabled
    if (!options.skipAuditLog) {
      const shouldAudit =
        !options.auditOnlyIfChanged ||
        Object.values(data).some(v => typeof v === "number" && v > 0);

      if (shouldAudit) {
        await createJobSuccessAuditLog(config, { ...data, duration_ms: durationMs });
      }
    }

    return {
      success: true,
      durationMs,
      data,
    };
  } catch (error) {
    const durationMs = Date.now() - startTime;
    const errorMessage = error instanceof Error ? error.message : String(error);

    logJobError(config.name, "Job execution failed", error);

    if (!options.skipAuditLog) {
      await createJobFailureAuditLog(config, error, durationMs);
    }

    return {
      success: false,
      durationMs,
      error: errorMessage,
    };
  }
}

// =============================================================================
// Job Scheduling
// =============================================================================

/**
 * Create and schedule a cron job with consistent configuration
 */
export function scheduleJob(config: JobConfig, executor: () => Promise<void>): ScheduledTask {
  logJob(config.name, "Initializing job...", {
    schedule: `${config.schedule} (${config.scheduleDescription})`,
    timezone: config.timezone ?? DEFAULT_TIMEZONE,
  });

  const task = cron.schedule(config.schedule, executor, {
    scheduled: true,
    timezone: config.timezone ?? DEFAULT_TIMEZONE,
    name: config.name,
  });

  logJob(config.name, "Job scheduled successfully");

  return task;
}

/**
 * Stop a scheduled job by name
 */
export function stopJob(jobName: string): boolean {
  const task = cron.getTasks().get(jobName);
  if (task) {
    task.stop();
    logJob(jobName, "Job stopped");
    return true;
  }
  return false;
}

/**
 * Get the status of a scheduled job
 */
export function getJobStatus(config: JobConfig): JobStatus {
  const task = cron.getTasks().get(config.name);

  return {
    isScheduled: !!task,
    schedule: config.schedule,
    scheduleDescription: config.scheduleDescription,
    taskExists: !!task,
    config: config.config,
  };
}

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Convert a string to UPPER_SNAKE_CASE
 */
function toUpperSnakeCase(str: string): string {
  return str.replace(/-/g, "_").toUpperCase();
}

/**
 * Create a manual trigger function for a job
 */
export function createManualTrigger<T extends Record<string, unknown>>(
  config: JobConfig,
  executor: () => Promise<T>
): () => Promise<JobResult<T>> {
  return async () => {
    logJob(config.name, "Manual trigger initiated");
    return executeJob(config, executor, { skipAuditLog: true });
  };
}
