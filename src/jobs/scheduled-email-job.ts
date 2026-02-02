/**
 * Scheduled Email Job
 * Background cron job that sends scheduled emails when their scheduled_for time arrives
 *
 * This job:
 * - Runs every minute to check for due emails
 * - Finds scheduled emails with status PENDING and scheduled_for <= now
 * - Sends them via SMTP using the smtp-service
 * - Updates status to SENT or FAILED
 * - Saves sent emails to the database in the SENT folder
 * - Handles errors gracefully with retry logic
 */

import cron, { ScheduledTask } from "node-cron";
import { logger } from "@/utils/logger.js";
import { createAuditLogService } from "@/services/db/auth/session-service.js";
import prisma from "../prismaClient.js";
import { sendEmail } from "@/services/email/smtp-service.js";
import { ScheduledEmailStatus } from "@prisma/client";
import { v4 as uuidv4 } from "uuid";

// =============================================================================
// Configuration
// =============================================================================

/** Cron schedule: Every minute */
const SCHEDULE = "* * * * *";

/** Job name for tracking */
const JOB_NAME = "scheduled-email";

/** System account ID for audit logs */
const SYSTEM_ACCOUNT_ID = "system";

/** Maximum emails to process per run */
const MAX_EMAILS_PER_RUN = 20;

/** Maximum retry attempts before marking as failed */
const MAX_RETRY_ATTEMPTS = 3;

// =============================================================================
// Job State
// =============================================================================

let isRunning = false;
let lastRunAt: Date | null = null;
let consecutiveFailures = 0;

// =============================================================================
// Main Job Logic
// =============================================================================

/**
 * Get scheduled emails that are due to be sent
 */
async function getDueScheduledEmails() {
  return prisma.scheduledEmail.findMany({
    where: {
      status: ScheduledEmailStatus.PENDING,
      scheduled_for: {
        lte: new Date(),
      },
    },
    include: {
      email_account: {
        select: {
          id: true,
          email_address: true,
          name: true,
          is_active: true,
        },
      },
      attachments: true,
    },
    orderBy: {
      scheduled_for: "asc",
    },
    take: MAX_EMAILS_PER_RUN,
  });
}

/**
 * Send a single scheduled email
 */
async function sendScheduledEmail(
  scheduledEmail: Awaited<ReturnType<typeof getDueScheduledEmails>>[0]
): Promise<{
  success: boolean;
  messageId?: string;
  error?: string;
}> {
  const { email_account } = scheduledEmail;

  // Check if the email account is still active
  if (!email_account.is_active) {
    return {
      success: false,
      error: "Email account is no longer active",
    };
  }

  try {
    // Load attachments if any (from S3 or storage)
    const attachments =
      scheduledEmail.attachments.length > 0
        ? await Promise.all(
            scheduledEmail.attachments.map(async attachment => {
              // In a real implementation, you would fetch the file content from S3
              // For now, we'll just skip attachments that need to be fetched
              logger.debug(
                `[scheduled-email] Attachment: ${attachment.filename} (${attachment.storage_key})`
              );
              return {
                filename: attachment.filename,
                content: Buffer.from(""), // Placeholder - would fetch from storage
                contentType: attachment.content_type,
              };
            })
          )
        : undefined;

    // Send the email via SMTP
    const result = await sendEmail({
      emailAccountId: email_account.id,
      to: scheduledEmail.to_addresses,
      cc: scheduledEmail.cc_addresses.length > 0 ? scheduledEmail.cc_addresses : undefined,
      bcc: scheduledEmail.bcc_addresses.length > 0 ? scheduledEmail.bcc_addresses : undefined,
      subject: scheduledEmail.subject,
      html: scheduledEmail.body_html,
      attachments: attachments?.filter(a => a.content.length > 0), // Only include non-empty attachments
    });

    if (result.success) {
      return {
        success: true,
        messageId: result.messageId,
      };
    } else {
      return {
        success: false,
        error: result.error || "Failed to send email",
      };
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown send error";
    return {
      success: false,
      error: errorMessage,
    };
  }
}

/**
 * Save the sent email to the database
 */
async function saveSentEmail(
  scheduledEmail: Awaited<ReturnType<typeof getDueScheduledEmails>>[0],
  messageId: string
): Promise<void> {
  const { email_account } = scheduledEmail;

  try {
    await prisma.email.create({
      data: {
        email_account_id: email_account.id,
        message_id: messageId || `${uuidv4()}@local`,
        from_address: email_account.email_address,
        from_name: email_account.name,
        to_addresses: scheduledEmail.to_addresses,
        cc_addresses: scheduledEmail.cc_addresses,
        bcc_addresses: scheduledEmail.bcc_addresses,
        subject: scheduledEmail.subject,
        body_html: scheduledEmail.body_html,
        body_text: null, // HTML only for now
        folder: "SENT",
        is_read: true,
        is_starred: false,
        is_flagged: false,
        sent_at: new Date(),
        received_at: new Date(),
      },
    });

    logger.debug(`[scheduled-email] Saved sent email to database: ${messageId}`);
  } catch (error) {
    // Log but don't fail - the email was sent successfully
    logger.error("[scheduled-email] Failed to save sent email to database", error as Error);
  }
}

/**
 * Update scheduled email status
 */
async function updateScheduledEmailStatus(
  id: string,
  status: ScheduledEmailStatus,
  options: {
    errorMessage?: string;
    sentAt?: Date;
    incrementRetry?: boolean;
  } = {}
): Promise<void> {
  const updateData: Parameters<typeof prisma.scheduledEmail.update>[0]["data"] = {
    status,
    updated_at: new Date(),
  };

  if (options.errorMessage !== undefined) {
    updateData.error_message = options.errorMessage;
  }

  if (options.sentAt) {
    updateData.sent_at = options.sentAt;
  }

  if (options.incrementRetry) {
    updateData.retry_count = { increment: 1 };
  }

  await prisma.scheduledEmail.update({
    where: { id },
    data: updateData,
  });
}

/**
 * Execute the scheduled email job
 */
async function executeScheduledEmailJob(): Promise<void> {
  // Prevent overlapping runs
  if (isRunning) {
    logger.debug("[scheduled-email] Job already running, skipping this execution");
    return;
  }

  isRunning = true;
  const startTime = Date.now();
  let emailsSent = 0;
  let emailsFailed = 0;
  const errors: string[] = [];

  try {
    // Get due scheduled emails
    const dueEmails = await getDueScheduledEmails();

    if (dueEmails.length === 0) {
      lastRunAt = new Date();
      isRunning = false;
      return;
    }

    logger.info(`[scheduled-email] Found ${dueEmails.length} scheduled emails to send`);

    // Process each scheduled email
    for (const scheduledEmail of dueEmails) {
      try {
        logger.debug(
          `[scheduled-email] Processing scheduled email ${scheduledEmail.id} for ${scheduledEmail.to_addresses.join(", ")}`
        );

        const result = await sendScheduledEmail(scheduledEmail);

        if (result.success) {
          // Mark as sent
          await updateScheduledEmailStatus(scheduledEmail.id, ScheduledEmailStatus.SENT, {
            sentAt: new Date(),
            errorMessage: undefined,
          });

          // Save to sent folder
          await saveSentEmail(scheduledEmail, result.messageId || "");

          emailsSent++;
          logger.info(
            `[scheduled-email] Successfully sent scheduled email ${scheduledEmail.id} to ${scheduledEmail.to_addresses.join(", ")}`
          );
        } else {
          // Handle failure with retry logic
          const newRetryCount = (scheduledEmail.retry_count || 0) + 1;

          if (newRetryCount >= MAX_RETRY_ATTEMPTS) {
            // Max retries reached, mark as failed
            await updateScheduledEmailStatus(scheduledEmail.id, ScheduledEmailStatus.FAILED, {
              errorMessage: result.error,
              incrementRetry: true,
            });

            emailsFailed++;
            errors.push(`${scheduledEmail.id}: ${result.error} (max retries reached)`);
            logger.error(
              `[scheduled-email] Failed to send scheduled email ${scheduledEmail.id} after ${MAX_RETRY_ATTEMPTS} attempts: ${result.error}`
            );
          } else {
            // Keep as pending for retry
            await updateScheduledEmailStatus(scheduledEmail.id, ScheduledEmailStatus.PENDING, {
              errorMessage: result.error,
              incrementRetry: true,
            });

            logger.warn(
              `[scheduled-email] Failed to send scheduled email ${scheduledEmail.id}, will retry (attempt ${newRetryCount}/${MAX_RETRY_ATTEMPTS}): ${result.error}`
            );
          }
        }
      } catch (error) {
        emailsFailed++;
        const errorMessage = error instanceof Error ? error.message : String(error);
        errors.push(`${scheduledEmail.id}: ${errorMessage}`);
        logger.error(
          `[scheduled-email] Error processing scheduled email ${scheduledEmail.id}`,
          error as Error
        );

        // Update with error
        try {
          await updateScheduledEmailStatus(scheduledEmail.id, ScheduledEmailStatus.PENDING, {
            errorMessage,
            incrementRetry: true,
          });
        } catch (updateError) {
          logger.error(
            `[scheduled-email] Failed to update scheduled email status`,
            updateError as Error
          );
        }
      }
    }

    const duration = Date.now() - startTime;
    lastRunAt = new Date();
    consecutiveFailures = 0;

    if (emailsSent > 0 || emailsFailed > 0) {
      logger.info("[scheduled-email] Scheduled email job completed", {
        duration_ms: duration,
        emails_sent: emailsSent,
        emails_failed: emailsFailed,
      });

      // Create audit log
      try {
        await createAuditLogService({
          account_id: SYSTEM_ACCOUNT_ID,
          action: "SCHEDULED_EMAIL_SEND_COMPLETED",
          entity: "ScheduledEmail",
          entity_id: "bulk",
          new_values: {
            emails_sent: emailsSent,
            emails_failed: emailsFailed,
            duration_ms: duration,
            errors: errors.slice(0, 10),
          },
        });
      } catch (auditError) {
        logger.error("[scheduled-email] Failed to create audit log", auditError as Error);
      }
    }
  } catch (error) {
    const duration = Date.now() - startTime;
    consecutiveFailures++;

    logger.error("[scheduled-email] Scheduled email job failed", error as Error);

    // Create failure audit log
    try {
      await createAuditLogService({
        account_id: SYSTEM_ACCOUNT_ID,
        action: "SCHEDULED_EMAIL_SEND_FAILED",
        entity: "ScheduledEmail",
        entity_id: "bulk",
        new_values: {
          error_message: error instanceof Error ? error.message : String(error),
          duration_ms: duration,
          consecutive_failures: consecutiveFailures,
        },
      });
    } catch (auditError) {
      logger.error("[scheduled-email] Failed to create failure audit log", auditError as Error);
    }
  } finally {
    isRunning = false;
  }
}

// =============================================================================
// Job Lifecycle
// =============================================================================

let scheduledTask: ScheduledTask | null = null;

/**
 * Start the scheduled email cron job
 */
export function startScheduledEmailJob(): void {
  logger.info("[scheduled-email] Initializing scheduled email job", {
    schedule: SCHEDULE,
    maxEmailsPerRun: MAX_EMAILS_PER_RUN,
    maxRetryAttempts: MAX_RETRY_ATTEMPTS,
  });

  scheduledTask = cron.schedule(SCHEDULE, executeScheduledEmailJob, {
    scheduled: true,
    timezone: "UTC",
    name: JOB_NAME,
  });

  logger.info("[scheduled-email] Scheduled email job started successfully");
}

/**
 * Stop the scheduled email cron job
 */
export function stopScheduledEmailJob(): void {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
    logger.info("[scheduled-email] Scheduled email job stopped");
  }

  // Also check by name
  const task = cron.getTasks().get(JOB_NAME);
  if (task) {
    task.stop();
    logger.info("[scheduled-email] Scheduled email job stopped (by name)");
  }
}

/**
 * Get the status of the scheduled email job
 */
export function getScheduledEmailJobStatus(): {
  isScheduled: boolean;
  isRunning: boolean;
  lastRunAt: Date | null;
  consecutiveFailures: number;
  schedule: string;
} {
  const task = cron.getTasks().get(JOB_NAME);

  return {
    isScheduled: !!task || !!scheduledTask,
    isRunning,
    lastRunAt,
    consecutiveFailures,
    schedule: SCHEDULE,
  };
}

/**
 * Manually trigger processing of scheduled emails
 */
export async function triggerScheduledEmailJobManually(): Promise<{
  success: boolean;
  emailsSent?: number;
  emailsFailed?: number;
  error?: string;
}> {
  logger.info("[scheduled-email] Manual trigger initiated");

  if (isRunning) {
    return {
      success: false,
      error: "Job is already running",
    };
  }

  try {
    await executeScheduledEmailJob();
    return {
      success: true,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Get count of pending scheduled emails
 */
export async function getPendingScheduledEmailsCount(): Promise<number> {
  return prisma.scheduledEmail.count({
    where: {
      status: ScheduledEmailStatus.PENDING,
    },
  });
}

/**
 * Get count of overdue scheduled emails (scheduled_for < now)
 */
export async function getOverdueScheduledEmailsCount(): Promise<number> {
  return prisma.scheduledEmail.count({
    where: {
      status: ScheduledEmailStatus.PENDING,
      scheduled_for: {
        lt: new Date(),
      },
    },
  });
}

// Export the execute function for testing
export { executeScheduledEmailJob };
