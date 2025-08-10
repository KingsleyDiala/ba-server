import {
  startSessionCleanupJob,
  stopSessionCleanupJob,
} from "./session-cleanup.js";
import {
  startCourseStatusUpdateJob,
  stopCourseStatusUpdateJob,
} from "./course-status-update.js";
import {
  startLoginLogCleanupJob,
  stopLoginLogCleanupJob,
} from "./login-log-cleanup.js";

/**
 * Central cron job manager
 * Handles starting and stopping all scheduled jobs
 */

/**
 * Check if cron jobs should be enabled based on environment
 */
export function isJobsEnabled(): boolean {
  const environment = process.env.NODE_ENV || "development";

  // Only enable jobs in production and staging environments
  return environment === "production" || environment === "staging";
}

/**
 * Get current environment info for jobs
 */
export function getJobsEnvironmentInfo(): {
  environment: string;
  jobsEnabled: boolean;
  reason?: string;
} {
  const environment = process.env.NODE_ENV || "development";
  const jobsEnabled = isJobsEnabled();

  return {
    environment,
    jobsEnabled,
    reason: jobsEnabled
      ? undefined
      : `Cron jobs are disabled in ${environment} environment`,
  };
}

/**
 * Start all cron jobs
 */
export function startAllJobs(): void {
  const { environment, jobsEnabled, reason } = getJobsEnvironmentInfo();

  console.log(`[${new Date().toISOString()}] Environment: ${environment}`);

  if (!jobsEnabled) {
    console.log(`[${new Date().toISOString()}] ${reason}`);
    return;
  }

  console.log(`[${new Date().toISOString()}] Starting all cron jobs...`);

  try {
    // Start session cleanup job
    startSessionCleanupJob();

    // Start course status update job
    startCourseStatusUpdateJob();

    // Start login log cleanup job
    startLoginLogCleanupJob();

    console.log(
      `[${new Date().toISOString()}] All cron jobs started successfully`
    );
  } catch (error) {
    console.error(
      `[${new Date().toISOString()}] Failed to start cron jobs:`,
      error
    );
    throw error;
  }
}

/**
 * Stop all cron jobs
 */
export function stopAllJobs(): void {
  const { environment, jobsEnabled } = getJobsEnvironmentInfo();

  if (!jobsEnabled) {
    console.log(
      `[${new Date().toISOString()}] No cron jobs to stop in ${environment} environment`
    );
    return;
  }

  console.log(`[${new Date().toISOString()}] Stopping all cron jobs...`);

  try {
    // Stop session cleanup job
    stopSessionCleanupJob();

    // Stop course status update job
    stopCourseStatusUpdateJob();

    // Stop login log cleanup job
    stopLoginLogCleanupJob();

    console.log(
      `[${new Date().toISOString()}] All cron jobs stopped successfully`
    );
  } catch (error) {
    console.error(
      `[${new Date().toISOString()}] Failed to stop cron jobs:`,
      error
    );
    throw error;
  }
}

// Export individual job controllers
export * from "./session-cleanup.js";
export * from "./course-status-update.js";
export * from "./login-log-cleanup.js";
