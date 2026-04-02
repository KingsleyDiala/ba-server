import { startSessionCleanupJob, stopSessionCleanupJob } from "./session-cleanup.js";
import { startCourseStatusUpdateJob, stopCourseStatusUpdateJob } from "./course-status-update.js";
import { startLoginLogCleanupJob, stopLoginLogCleanupJob } from "./login-log-cleanup.js";
import { startNotificationCleanupJob, stopNotificationCleanupJob } from "./notification-cleanup.js";
import {
  startBookingRequestExpirationJob,
  stopBookingRequestExpirationJob,
} from "./booking-request-expiration.js";
import {
  startStudentRequestEscalationJob,
  stopStudentRequestEscalationJob,
} from "./student-request-escalation.js";
import { startLessonRatingDigestJob, stopLessonRatingDigestJob } from "./lesson-rating-digest.js";
import {
  startDataRetentionCleanupJob,
  stopDataRetentionCleanupJob,
} from "./data-retention-cleanup.js";
import { startPaymentReminderJob, stopPaymentReminderJob } from "./payment-reminder.js";
import { startInvoiceStatusJob, stopInvoiceStatusJob } from "./invoice-status.js";
import { startReconciliationJob, stopReconciliationJob } from "./reconciliation-job.js";
import {
  startCostEstimateCleanupJob,
  stopCostEstimateCleanupJob,
} from "./cost-estimate-cleanup.js";
import { startEmailSyncJob, stopEmailSyncJob } from "./email-sync-job.js";
import { startScheduledEmailJob, stopScheduledEmailJob } from "./scheduled-email-job.js";
import {
  startTheoryLessonReminderJob,
  stopTheoryLessonReminderJob,
} from "./theory-lesson-reminder.js";
import { startVehicleExpiryCheckJob, stopVehicleExpiryCheckJob } from "./vehicle-expiry-check.js";
import { startTokenCleanupJob, stopTokenCleanupJob } from "./token-cleanup.js";
import {
  startInstructorExpiryCheckJob,
  stopInstructorExpiryCheckJob,
} from "./instructor-expiry-check.js";
import {
  startRegistrationUploadCleanupJob,
  stopRegistrationUploadCleanupJob,
} from "./registration-upload-cleanup.js";
import { logger } from "../utils/logger.js";

/**
 * Central cron job manager
 * Handles starting and stopping all scheduled jobs
 */

/**
 * Check if cron jobs should be enabled based on environment
 */
export function isJobsEnabled(): boolean {
  const environment = process.env.NODE_ENV as string | undefined;

  // Only enable jobs in production and staging environments
  // Prevents jobs from running during local development and testing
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
    reason: jobsEnabled ? undefined : `Cron jobs are disabled in ${environment} environment`,
  };
}

/**
 * Start all cron jobs
 */
export function startAllJobs(): void {
  const { jobsEnabled } = getJobsEnvironmentInfo();

  if (!jobsEnabled) {
    return;
  }

  try {
    // Start session cleanup job
    startSessionCleanupJob();

    // Start course status update job
    startCourseStatusUpdateJob();

    // Start login log cleanup job
    startLoginLogCleanupJob();

    // Start notification cleanup job
    startNotificationCleanupJob();

    // Start booking request expiration job
    startBookingRequestExpirationJob();

    // Start student request escalation job
    startStudentRequestEscalationJob();

    // Start lesson rating digest job
    startLessonRatingDigestJob();

    // Start data retention cleanup job
    startDataRetentionCleanupJob();

    // Start payment reminder job
    startPaymentReminderJob();

    // Start invoice status job (auto-mark overdue)
    startInvoiceStatusJob();

    // Start financial reconciliation job (every 6 hours)
    startReconciliationJob();

    // Start cost estimate cleanup job (daily at 2 AM)
    startCostEstimateCleanupJob();

    // Start email sync job (every 5 minutes)
    startEmailSyncJob();

    // Start scheduled email job (every minute)
    startScheduledEmailJob();

    // Start theory lesson attendance reminder job (every 5 minutes)
    startTheoryLessonReminderJob();

    // Start vehicle expiry check job (daily at 7:00 AM)
    startVehicleExpiryCheckJob();

    // Start token cleanup job (every hour)
    startTokenCleanupJob();

    // Start instructor expiry check job (daily at 1:00 AM)
    startInstructorExpiryCheckJob();

    // Start registration upload cleanup job (daily at 3:00 AM)
    startRegistrationUploadCleanupJob();
  } catch (error) {
    logger.error("Failed to start cron jobs", error as Error);
    throw error;
  }
}

/**
 * Stop all cron jobs
 */
export function stopAllJobs(): void {
  const { jobsEnabled } = getJobsEnvironmentInfo();

  if (!jobsEnabled) {
    return;
  }

  try {
    // Stop session cleanup job
    stopSessionCleanupJob();

    // Stop course status update job
    stopCourseStatusUpdateJob();

    // Stop login log cleanup job
    stopLoginLogCleanupJob();

    // Stop notification cleanup job
    stopNotificationCleanupJob();

    // Stop booking request expiration job
    stopBookingRequestExpirationJob();

    // Stop student request escalation job
    stopStudentRequestEscalationJob();

    // Stop lesson rating digest job
    stopLessonRatingDigestJob();

    // Stop data retention cleanup job
    stopDataRetentionCleanupJob();

    // Stop payment reminder job
    stopPaymentReminderJob();

    // Stop invoice status job
    stopInvoiceStatusJob();

    // Stop financial reconciliation job
    stopReconciliationJob();

    // Stop cost estimate cleanup job
    stopCostEstimateCleanupJob();

    // Stop email sync job
    stopEmailSyncJob();

    // Stop scheduled email job
    stopScheduledEmailJob();

    // Stop theory lesson attendance reminder job
    stopTheoryLessonReminderJob();

    // Stop vehicle expiry check job
    stopVehicleExpiryCheckJob();

    // Stop token cleanup job
    stopTokenCleanupJob();

    // Stop instructor expiry check job
    stopInstructorExpiryCheckJob();

    // Stop registration upload cleanup job
    stopRegistrationUploadCleanupJob();
  } catch (error) {
    logger.error("Failed to stop cron jobs", error as Error);
    throw error;
  }
}

// Export individual job controllers
export * from "./session-cleanup.js";
export * from "./course-status-update.js";
export * from "./login-log-cleanup.js";
export * from "./booking-request-expiration.js";
export * from "./student-request-escalation.js";
export * from "./lesson-rating-digest.js";
export * from "./data-retention-cleanup.js";
export * from "./payment-reminder.js";
export * from "./invoice-status.js";
export * from "./reconciliation-job.js";
export * from "./cost-estimate-cleanup.js";
export * from "./email-sync-job.js";
export * from "./scheduled-email-job.js";
export * from "./theory-lesson-reminder.js";
export * from "./vehicle-expiry-check.js";
export * from "./token-cleanup.js";
export * from "./instructor-expiry-check.js";
export * from "./registration-upload-cleanup.js";
