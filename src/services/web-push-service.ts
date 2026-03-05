/**
 * Web Push Notification Service
 * Handles sending push notifications via the Web Push API (VAPID)
 * for browser-based push notifications in the bbm-client.
 */

import webpush from "web-push";
import prisma from "../prismaClient.js";
import { logger } from "../utils/logger.js";
import { isExternalServicesEnabled, getEnvironment } from "../utils/environment.js";
import { env } from "../config/env.js";

// Configure VAPID from validated env schema
const VAPID_PUBLIC_KEY = env.VAPID_PUBLIC_KEY ?? "";
const VAPID_PRIVATE_KEY = env.VAPID_PRIVATE_KEY ?? "";
const VAPID_SUBJECT = env.VAPID_SUBJECT ?? "mailto:support@ba-fahrschule.de";

if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
}

/**
 * Payload structure for web push notifications
 */
export interface WebPushPayload {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  tag?: string;
  data?: {
    type: string;
    entityType?: string;
    entityId?: string;
    url?: string;
    [key: string]: string | number | boolean | undefined;
  };
}

/**
 * Result of sending a web push notification
 */
export interface WebPushResult {
  success: boolean;
  accountId: string;
  error?: string;
  sentCount?: number;
}

/**
 * Send web push notification to all active subscriptions for an account
 */
export async function sendWebPushNotification(
  accountId: string,
  payload: WebPushPayload
): Promise<WebPushResult> {
  if (!isExternalServicesEnabled()) {
    logger.debug("Web push skipped - external services disabled", {
      environment: getEnvironment(),
      accountId,
    });
    return {
      success: false,
      accountId,
      sentCount: 0,
      error: `Web push skipped in ${getEnvironment()} environment`,
    };
  }

  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    logger.warn("Web push VAPID keys not configured");
    return { success: false, accountId, error: "VAPID keys not configured" };
  }

  try {
    const subscriptions = await prisma.webPushSubscription.findMany({
      where: { account_id: accountId, is_active: true },
    });

    if (subscriptions.length === 0) {
      return { success: false, accountId, error: "No web push subscriptions" };
    }

    let sentCount = 0;
    const payloadString = JSON.stringify(payload);

    for (const sub of subscriptions) {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payloadString,
          { TTL: 60 * 60 } // 1 hour TTL
        );
        sentCount++;
      } catch (error) {
        // 404 or 410 means subscription expired — deactivate it
        const statusCode =
          error instanceof Error && "statusCode" in error
            ? (error as webpush.WebPushError).statusCode
            : undefined;

        if (statusCode === 404 || statusCode === 410) {
          await prisma.webPushSubscription.update({
            where: { id: sub.id },
            data: { is_active: false },
          });
          logger.info("Deactivated expired web push subscription", {
            subscriptionId: sub.id,
            accountId,
          });
        } else {
          logger.error("Web push send failed", {
            subscriptionId: sub.id,
            accountId,
            statusCode,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    }

    return { success: sentCount > 0, accountId, sentCount };
  } catch (error) {
    logger.error("Web push service error", {
      accountId,
      error: error instanceof Error ? error.message : "Unknown",
    });
    return {
      success: false,
      accountId,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Get the VAPID public key (exposed to frontend for subscription)
 */
export function getVapidPublicKey(): string {
  return VAPID_PUBLIC_KEY;
}
