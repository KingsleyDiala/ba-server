import cron from "node-cron";
import prisma from "../prismaClient.js";
import { createAuditLogService } from "../services/db/auth/session-service.js";
import { logger } from "../utils/logger.js";

/**
 * Token Cleanup Job
 *
 * Runs every hour to clean up revoked and expired refresh tokens.
 * This prevents orphaned tokens from accumulating in the database.
 *
 * Orphaned tokens arise when:
 * - The backend refreshes tokens during validation but the proxy doesn't
 *   forward cookies — the new tokens are never used by the client.
 * - Token rotation revokes the old token and creates a new one, but the
 *   client never receives the new one (network error, race condition, etc.)
 * - Session is revoked but individual tokens remain in the table.
 *
 * Schedule: "0 * * * *" = At minute 0 of every hour
 */

// Configuration
const SCHEDULE = "0 * * * *"; // Every hour
const REVOKED_RETENTION_HOURS = 1; // Keep revoked tokens for 1 hour (for race condition detection)
const EXPIRED_RETENTION_HOURS = 0; // Delete expired tokens immediately
const SYSTEM_ACCOUNT_ID = "system";
const DELETE_BATCH_SIZE = 5000; // Max tokens to delete per batch to avoid long-running queries

interface CleanupResult {
  revokedDeleted: number;
  expiredDeleted: number;
  orphanedDeleted: number;
  totalDeleted: number;
  durationMs: number;
}

/**
 * Delete tokens in batches to avoid long-running queries that could lock the table.
 * Uses findMany + deleteMany(ids) since Prisma deleteMany doesn't support LIMIT.
 */
async function batchDelete(
  where: Parameters<typeof prisma.refreshToken.deleteMany>[0]["where"]
): Promise<number> {
  let totalDeleted = 0;

  while (true) {
    const batch = await prisma.refreshToken.findMany({
      where,
      select: { id: true },
      take: DELETE_BATCH_SIZE,
    });

    if (batch.length === 0) {
      break;
    }

    const result = await prisma.refreshToken.deleteMany({
      where: { id: { in: batch.map(t => t.id) } },
    });

    totalDeleted += result.count;

    if (batch.length < DELETE_BATCH_SIZE) {
      break;
    }
  }

  return totalDeleted;
}

/**
 * Execute the token cleanup
 */
async function executeTokenCleanup(): Promise<CleanupResult> {
  const startTime = Date.now();

  // 1. Delete revoked tokens older than retention period
  // Keep recent revoked tokens so the race condition detector can still find them
  const revokedCutoff = new Date(Date.now() - REVOKED_RETENTION_HOURS * 60 * 60 * 1000);
  const revokedDeleted = await batchDelete({
    is_revoked: true,
    updated_at: { lt: revokedCutoff },
  });

  // 2. Delete expired tokens (past their expires_at)
  const expiredCutoff = new Date(Date.now() - EXPIRED_RETENTION_HOURS * 60 * 60 * 1000);
  const expiredDeleted = await batchDelete({
    is_revoked: false,
    expires_at: { lt: expiredCutoff },
  });

  // 3. Delete tokens whose sessions have been revoked (orphans)
  const orphanedDeleted = await batchDelete({
    is_revoked: false,
    session: {
      is_revoked: true,
    },
  });

  const durationMs = Date.now() - startTime;

  return {
    revokedDeleted,
    expiredDeleted,
    orphanedDeleted,
    totalDeleted: revokedDeleted + expiredDeleted + orphanedDeleted,
    durationMs,
  };
}

/**
 * Start the token cleanup cron job
 */
export function startTokenCleanupJob(): void {
  cron.schedule(
    SCHEDULE,
    async () => {
      try {
        logger.info("[TokenCleanup] Starting hourly token cleanup");

        const result = await executeTokenCleanup();

        if (result.totalDeleted > 0) {
          logger.info("[TokenCleanup] Cleanup completed", {
            revokedDeleted: result.revokedDeleted,
            expiredDeleted: result.expiredDeleted,
            orphanedDeleted: result.orphanedDeleted,
            totalDeleted: result.totalDeleted,
            durationMs: result.durationMs,
          });
        } else {
          logger.debug("[TokenCleanup] No tokens to clean up");
        }

        // Audit log
        try {
          await createAuditLogService({
            account_id: SYSTEM_ACCOUNT_ID,
            action: "TOKEN_CLEANUP_SUCCESS",
            entity: "RefreshToken",
            entity_id: "bulk",
            new_values: { ...result },
          });
        } catch {
          // Audit log failure shouldn't stop cleanup
        }
      } catch (error) {
        logger.error("[TokenCleanup] Cleanup failed", error as Error);

        try {
          await createAuditLogService({
            account_id: SYSTEM_ACCOUNT_ID,
            action: "TOKEN_CLEANUP_FAILED",
            entity: "RefreshToken",
            entity_id: "bulk",
            new_values: {
              error_message: error instanceof Error ? error.message : String(error),
            },
          });
        } catch {
          // Ignore audit log errors
        }
      }
    },
    {
      scheduled: true,
      timezone: "UTC",
      name: "token-cleanup",
    }
  );

  logger.info("[TokenCleanup] Hourly token cleanup job started");
}

/**
 * Stop the token cleanup cron job
 */
export function stopTokenCleanupJob(): void {
  const task = cron.getTasks().get("token-cleanup");
  if (task) {
    task.stop();
    logger.info("[TokenCleanup] Token cleanup job stopped");
  }
}

/**
 * Get the status of the token cleanup job
 */
export function getTokenCleanupJobStatus(): {
  isScheduled: boolean;
  schedule: string;
  revokedRetentionHours: number;
} {
  const task = cron.getTasks().get("token-cleanup");
  return {
    isScheduled: !!task,
    schedule: SCHEDULE,
    revokedRetentionHours: REVOKED_RETENTION_HOURS,
  };
}

/**
 * Manually trigger token cleanup (for testing or emergency cleanup)
 */
export async function triggerTokenCleanupManually(): Promise<{
  success: boolean;
  result?: CleanupResult;
  error?: string;
}> {
  try {
    logger.info("[TokenCleanup] Manual cleanup triggered");
    const result = await executeTokenCleanup();
    return { success: true, result };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
