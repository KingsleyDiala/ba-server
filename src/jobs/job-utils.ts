import cron, { ScheduledTask } from "node-cron";
import { CronExpressionParser } from "cron-parser";
import { createAuditLogService } from "@/services/db/auth/session-service.js";
import { logger } from "@/utils/logger.js";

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

/** Record of a job execution */
export interface JobExecutionRecord {
  /** When the job started */
  startedAt: Date;
  /** When the job completed */
  completedAt: Date;
  /** Duration in milliseconds */
  durationMs: number;
  /** Whether the job succeeded */
  success: boolean;
  /** Error message if failed */
  error?: string;
  /** Result summary (e.g., records processed) */
  summary?: Record<string, unknown>;
}

/** Status of a scheduled job */
export interface JobStatus {
  /** Job name/identifier */
  jobName: string;
  /** Whether the job is currently scheduled */
  isScheduled: boolean;
  /** Whether the job is currently running */
  isRunning: boolean;
  /** The cron schedule expression */
  schedule: string;
  /** Human-readable schedule description */
  scheduleDescription: string;
  /** Timezone for the job */
  timezone: string;
  /** When the job last ran */
  lastRunAt: Date | null;
  /** When the job will run next */
  nextRunAt: Date | null;
  /** Result of the last execution */
  lastRunResult?: {
    success: boolean;
    durationMs: number;
    error?: string;
    summary?: Record<string, unknown>;
  };
  /** Number of consecutive failures */
  consecutiveFailures: number;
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
// Job State Tracking (In-Memory)
// =============================================================================

/** In-memory state for each job */
interface JobState {
  /** Whether the job is currently executing */
  isRunning: boolean;
  /** Last execution record */
  lastExecution: JobExecutionRecord | null;
  /** Number of consecutive failures */
  consecutiveFailures: number;
  /** Execution history (keep last 10) */
  history: JobExecutionRecord[];
}

/** Map of job name to state */
const jobStates = new Map<string, JobState>();

/**
 * Get or create job state
 */
function getJobState(jobName: string): JobState {
  let state = jobStates.get(jobName);
  if (!state) {
    state = {
      isRunning: false,
      lastExecution: null,
      consecutiveFailures: 0,
      history: [],
    };
    jobStates.set(jobName, state);
  }
  return state;
}

/**
 * Mark a job as started
 */
export function markJobStarted(jobName: string): void {
  const state = getJobState(jobName);
  state.isRunning = true;
}

/**
 * Record a job execution result
 */
export function recordJobExecution(jobName: string, record: JobExecutionRecord): void {
  const state = getJobState(jobName);
  state.isRunning = false;
  state.lastExecution = record;

  // Update consecutive failures counter
  if (record.success) {
    state.consecutiveFailures = 0;
  } else {
    state.consecutiveFailures++;
  }

  // Keep last 10 executions in history
  state.history.unshift(record);
  if (state.history.length > 10) {
    state.history.pop();
  }
}

/**
 * Calculate the next run time for a cron expression
 */
export function getNextRunTime(schedule: string, timezone: string): Date | null {
  try {
    const expression = CronExpressionParser.parse(schedule, {
      tz: timezone,
      currentDate: new Date(),
    });
    const nextDate = expression.next();
    return nextDate.toDate();
  } catch (error) {
    logJobError("cron-parser", "Failed to parse cron expression", error);
    return null;
  }
}

/**
 * Get execution history for a job
 */
export function getJobHistory(jobName: string): JobExecutionRecord[] {
  return getJobState(jobName).history;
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
  logger.info(`[${jobName}] ${message}`, details);
}

/**
 * Log a job error with consistent formatting
 */
export function logJobError(jobName: string, message: string, error?: unknown): void {
  if (error instanceof Error) {
    logger.error(`[${jobName}] ${message}`, error);
  } else if (error) {
    logger.error(`[${jobName}] ${message}`, { error });
  } else {
    logger.error(`[${jobName}] ${message}`);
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
  const startedAt = new Date();

  // Mark job as running
  markJobStarted(config.name);

  try {
    logJob(config.name, "Starting job execution...");

    const data = await executor();
    const durationMs = Date.now() - startTime;
    const completedAt = new Date();

    logJob(config.name, "Job completed successfully", { ...data, duration_ms: durationMs });

    // Record successful execution
    recordJobExecution(config.name, {
      startedAt,
      completedAt,
      durationMs,
      success: true,
      summary: data,
    });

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
    const completedAt = new Date();
    const errorMessage = error instanceof Error ? error.message : String(error);

    logJobError(config.name, "Job execution failed", error);

    // Record failed execution
    recordJobExecution(config.name, {
      startedAt,
      completedAt,
      durationMs,
      success: false,
      error: errorMessage,
    });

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
  const timezone = config.timezone ?? DEFAULT_TIMEZONE;

  logger.info(`[${config.name}] Initializing job`, {
    schedule: config.schedule,
    scheduleDescription: config.scheduleDescription,
    timezone,
  });

  const task = cron.schedule(config.schedule, executor, {
    scheduled: true,
    timezone,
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
  const state = getJobState(config.name);
  const timezone = config.timezone ?? DEFAULT_TIMEZONE;

  return {
    jobName: config.name,
    isScheduled: !!task,
    isRunning: state.isRunning,
    schedule: config.schedule,
    scheduleDescription: config.scheduleDescription,
    timezone,
    lastRunAt: state.lastExecution?.completedAt ?? null,
    nextRunAt: getNextRunTime(config.schedule, timezone),
    lastRunResult: state.lastExecution
      ? {
          success: state.lastExecution.success,
          durationMs: state.lastExecution.durationMs,
          error: state.lastExecution.error,
          summary: state.lastExecution.summary,
        }
      : undefined,
    consecutiveFailures: state.consecutiveFailures,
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
