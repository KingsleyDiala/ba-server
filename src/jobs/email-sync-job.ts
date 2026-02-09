/**
 * Email Sync Job
 * Background cron job that syncs emails from IMAP servers based on each account's sync_frequency_minutes
 *
 * This job:
 * - Runs every minute to check which accounts need syncing
 * - Syncs accounts based on their individual sync_frequency_minutes setting
 * - Updates last_sync_at after successful sync
 * - Handles errors gracefully and logs them
 */

import cron, { ScheduledTask } from "node-cron";
import { logger } from "@/utils/logger.js";
import { createAuditLogService } from "@/services/db/auth/session-service.js";
import prisma from "../prismaClient.js";
import { syncMailbox } from "@/services/email/imap-service.js";

// =============================================================================
// Configuration
// =============================================================================

/** Cron schedule: Every 5 minutes */
const SCHEDULE = "*/5 * * * *";

/** Job name for tracking */
const JOB_NAME = "email-sync";

/** System account ID for audit logs */
const SYSTEM_ACCOUNT_ID = "system";

/** Maximum accounts to sync in parallel */
const MAX_PARALLEL_SYNCS = 3;

/** Default sync frequency if not set (5 minutes) */
const DEFAULT_SYNC_FREQUENCY_MINUTES = 5;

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
 * Check if an email account needs to be synced based on its sync frequency
 */
function needsSync(lastSyncAt: Date | null, syncFrequencyMinutes: number): boolean {
  if (!lastSyncAt) {
    return true;
  }

  const now = new Date();
  const minutesSinceLastSync = (now.getTime() - lastSyncAt.getTime()) / (1000 * 60);

  return minutesSinceLastSync >= syncFrequencyMinutes;
}

/**
 * Get all active email accounts that need syncing
 */
async function getAccountsToSync(): Promise<
  Array<{
    id: string;
    name: string;
    email_address: string;
    sync_frequency_minutes: number;
    last_sync_at: Date | null;
  }>
> {
  const accounts = await prisma.emailAccount.findMany({
    where: {
      is_active: true,
      deleted_at: null,
    },
    select: {
      id: true,
      name: true,
      email_address: true,
      sync_frequency_minutes: true,
      last_sync_at: true,
    },
    orderBy: {
      last_sync_at: "asc", // Prioritize accounts that haven't been synced recently
    },
  });

  // Filter to only accounts that need syncing
  return accounts.filter(account =>
    needsSync(
      account.last_sync_at,
      account.sync_frequency_minutes || DEFAULT_SYNC_FREQUENCY_MINUTES
    )
  );
}

/**
 * Sync a single email account
 */
async function syncAccount(accountId: string): Promise<{
  success: boolean;
  synced: number;
  errors: string[];
}> {
  try {
    // Sync INBOX folder (primary mailbox)
    const result = await syncMailbox(accountId, { folder: "INBOX", limit: 50 });

    return {
      success: result.errors.length === 0,
      synced: result.synced,
      errors: result.errors,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown sync error";
    return {
      success: false,
      synced: 0,
      errors: [errorMessage],
    };
  }
}

/**
 * Execute the email sync job
 */
async function executeEmailSync(): Promise<void> {
  // Prevent overlapping runs
  if (isRunning) {
    logger.debug("[email-sync] Job already running, skipping this execution");
    return;
  }

  isRunning = true;
  const startTime = Date.now();
  let totalSynced = 0;
  let accountsSynced = 0;
  let accountsFailed = 0;
  const errors: string[] = [];

  try {
    logger.info("[email-sync] Starting email sync job");

    // Get accounts that need syncing
    const accountsToSync = await getAccountsToSync();

    if (accountsToSync.length === 0) {
      logger.debug("[email-sync] No accounts need syncing at this time");
      lastRunAt = new Date();
      isRunning = false;
      return;
    }

    logger.info(`[email-sync] Found ${accountsToSync.length} accounts to sync`);

    // Process accounts in batches to avoid overwhelming the system
    for (let i = 0; i < accountsToSync.length; i += MAX_PARALLEL_SYNCS) {
      const batch = accountsToSync.slice(i, i + MAX_PARALLEL_SYNCS);

      const batchResults = await Promise.allSettled(
        batch.map(async account => {
          logger.debug(`[email-sync] Syncing account: ${account.email_address}`);

          const result = await syncAccount(account.id);

          if (result.success) {
            logger.info(
              `[email-sync] Successfully synced ${result.synced} emails for ${account.email_address}`
            );
          } else {
            logger.warn(
              `[email-sync] Sync completed with errors for ${account.email_address}: ${result.errors.join(", ")}`
            );
          }

          return { account, result };
        })
      );

      // Process batch results
      for (const settledResult of batchResults) {
        if (settledResult.status === "fulfilled") {
          const { account, result } = settledResult.value;
          totalSynced += result.synced;

          if (result.success) {
            accountsSynced++;
          } else {
            accountsFailed++;
            errors.push(`${account.email_address}: ${result.errors.join(", ")}`);
          }
        } else {
          accountsFailed++;
          errors.push(`Batch error: ${settledResult.reason}`);
        }
      }
    }

    const duration = Date.now() - startTime;
    lastRunAt = new Date();
    consecutiveFailures = 0;

    logger.info("[email-sync] Email sync job completed", {
      duration_ms: duration,
      accounts_synced: accountsSynced,
      accounts_failed: accountsFailed,
      total_emails_synced: totalSynced,
      errors_count: errors.length,
    });

    logger.debug("[EmailSync] Job completed", {
      duration_ms: duration,
      accounts_synced: accountsSynced,
      accounts_failed: accountsFailed,
      total_emails_synced: totalSynced,
    });

    // Create audit log for significant syncs
    if (totalSynced > 0 || accountsFailed > 0) {
      try {
        await createAuditLogService({
          account_id: SYSTEM_ACCOUNT_ID,
          action: "EMAIL_SYNC_COMPLETED",
          entity: "EmailAccount",
          entity_id: "bulk",
          new_values: {
            accounts_synced: accountsSynced,
            accounts_failed: accountsFailed,
            total_emails_synced: totalSynced,
            duration_ms: duration,
            errors: errors.slice(0, 10), // Limit errors to prevent bloat
          },
        });
      } catch (auditError) {
        logger.error("[email-sync] Failed to create audit log", auditError as Error);
      }
    }
  } catch (error) {
    const duration = Date.now() - startTime;
    consecutiveFailures++;

    logger.error("[email-sync] Email sync job failed", error as Error);

    // Create failure audit log
    try {
      await createAuditLogService({
        account_id: SYSTEM_ACCOUNT_ID,
        action: "EMAIL_SYNC_FAILED",
        entity: "EmailAccount",
        entity_id: "bulk",
        new_values: {
          error_message: error instanceof Error ? error.message : String(error),
          duration_ms: duration,
          consecutive_failures: consecutiveFailures,
        },
      });
    } catch (auditError) {
      logger.error("[email-sync] Failed to create failure audit log", auditError as Error);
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
 * Start the email sync cron job
 */
export function startEmailSyncJob(): void {
  scheduledTask = cron.schedule(SCHEDULE, executeEmailSync, {
    scheduled: true,
    timezone: "UTC",
    name: JOB_NAME,
  });

  logger.info("[email-sync] Job started (runs every 5 minutes)");
}

/**
 * Stop the email sync cron job
 */
export function stopEmailSyncJob(): void {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
    logger.info("[email-sync] Email sync job stopped");
  }

  // Also check by name
  const task = cron.getTasks().get(JOB_NAME);
  if (task) {
    task.stop();
    logger.info("[email-sync] Email sync job stopped (by name)");
  }
}

/**
 * Get the status of the email sync job
 */
export function getEmailSyncJobStatus(): {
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
 * Manually trigger email sync for a specific account
 */
export async function triggerAccountSyncManually(accountId: string): Promise<{
  success: boolean;
  synced: number;
  errors: string[];
}> {
  logger.info("[email-sync] Manual sync triggered", { accountId });
  return syncAccount(accountId);
}

/**
 * Manually trigger full email sync for all accounts
 */
export async function triggerFullSyncManually(): Promise<{
  success: boolean;
  accountsSynced: number;
  accountsFailed: number;
  totalSynced: number;
  errors: string[];
}> {
  logger.info("[email-sync] Manual full sync triggered");

  if (isRunning) {
    return {
      success: false,
      accountsSynced: 0,
      accountsFailed: 0,
      totalSynced: 0,
      errors: ["Sync job is already running"],
    };
  }

  // Get all active accounts (not just those due for sync)
  const accounts = await prisma.emailAccount.findMany({
    where: {
      is_active: true,
      deleted_at: null,
    },
    select: {
      id: true,
      email_address: true,
    },
  });

  let totalSynced = 0;
  let accountsSynced = 0;
  let accountsFailed = 0;
  const errors: string[] = [];

  for (const account of accounts) {
    const result = await syncAccount(account.id);

    if (result.success) {
      accountsSynced++;
      totalSynced += result.synced;
    } else {
      accountsFailed++;
      errors.push(`${account.email_address}: ${result.errors.join(", ")}`);
    }
  }

  return {
    success: accountsFailed === 0,
    accountsSynced,
    accountsFailed,
    totalSynced,
    errors,
  };
}

// Export the execute function for testing
export { executeEmailSync };
