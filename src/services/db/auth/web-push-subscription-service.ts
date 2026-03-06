/**
 * Web Push Subscription Database Service
 * CRUD operations for WebPushSubscription model
 */

import prisma from "../../../prismaClient.js";
import { logger } from "../../../utils/logger.js";

/**
 * Create or update a web push subscription for an account.
 * Uses upsert on the unique constraint (account_id, endpoint).
 */
export async function createOrUpdateWebPushSubscription(data: {
  accountId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string;
}) {
  return prisma.webPushSubscription.upsert({
    where: {
      account_id_endpoint: {
        account_id: data.accountId,
        endpoint: data.endpoint,
      },
    },
    update: {
      p256dh: data.p256dh,
      auth: data.auth,
      user_agent: data.userAgent,
      is_active: true,
    },
    create: {
      account_id: data.accountId,
      endpoint: data.endpoint,
      p256dh: data.p256dh,
      auth: data.auth,
      user_agent: data.userAgent,
    },
  });
}

/**
 * Deactivate a specific web push subscription by endpoint
 */
export async function deactivateWebPushSubscription(
  accountId: string,
  endpoint: string
): Promise<void> {
  await prisma.webPushSubscription.updateMany({
    where: { account_id: accountId, endpoint },
    data: { is_active: false },
  });
  logger.info("Web push subscription deactivated", { accountId });
}

/**
 * Deactivate all web push subscriptions for an account (e.g., on logout)
 */
export async function deactivateAllWebPushSubscriptions(accountId: string): Promise<void> {
  const result = await prisma.webPushSubscription.updateMany({
    where: { account_id: accountId, is_active: true },
    data: { is_active: false },
  });
  if (result.count > 0) {
    logger.info("All web push subscriptions deactivated", {
      accountId,
      count: result.count,
    });
  }
}

/**
 * Get count of active web push subscriptions for an account
 */
export async function getActiveWebPushSubscriptionCount(accountId: string): Promise<number> {
  return prisma.webPushSubscription.count({
    where: { account_id: accountId, is_active: true },
  });
}

/**
 * Deactivate web push subscriptions for accounts with no active sessions.
 * This catches cases where the user's session expired or was revoked
 * without an explicit logout (e.g., browser closed, token expired).
 * Uses a single atomic updateMany to avoid TOCTOU race conditions.
 */
export async function deactivateOrphanedWebPushSubscriptions(): Promise<number> {
  const result = await prisma.webPushSubscription.updateMany({
    where: {
      is_active: true,
      account: {
        sessions: {
          none: {
            is_revoked: false,
            expires_at: { gt: new Date() },
          },
        },
      },
    },
    data: { is_active: false },
  });

  if (result.count > 0) {
    logger.info("Deactivated orphaned web push subscriptions", {
      count: result.count,
    });
  }

  return result.count;
}

/**
 * Clean up stale inactive subscriptions (for cron job use)
 */
export async function cleanupStaleWebPushSubscriptions(
  olderThanDays: number = 30
): Promise<number> {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - olderThanDays);

  const result = await prisma.webPushSubscription.deleteMany({
    where: {
      is_active: false,
      updated_at: { lt: cutoff },
    },
  });
  if (result.count > 0) {
    logger.info("Cleaned up stale web push subscriptions", {
      count: result.count,
      olderThanDays,
    });
  }
  return result.count;
}
