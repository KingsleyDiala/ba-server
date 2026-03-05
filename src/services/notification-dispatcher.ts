/**
 * Notification Dispatcher Service
 * Unified service for dispatching notifications across all channels (push, email, SMS, in-app)
 * with automatic preference checking and channel routing.
 *
 * Key features:
 * - Transactional notifications (invoices, receipts) ALWAYS send - no preference check
 * - Marketing/reminder notifications CHECK preferences before sending
 * - Unified interface for all notification types
 */

import { logger } from "@/utils/logger.js";
import {
  NOTIFICATION_EVENTS,
  NotificationEventType,
  NotificationChannel,
  isTransactionalEvent,
  getPreferenceKey,
  getDefaultChannels,
} from "@/types/notification-events.js";
import {
  isNotificationEnabledForChannel,
  NotificationChannel as PreferenceChannel,
} from "./notification-preference-service.js";
import { sendPushNotification, PushNotificationData } from "./push-notification-service.js";
import { sendWebPushNotification, WebPushPayload } from "./web-push-service.js";
import { mapScreenToWebUrl } from "@/utils/web-push-url-mapper.js";

// ============================================================
// Types
// ============================================================

/**
 * Data payload for notifications
 * Different events may require different data fields
 */
export interface NotificationData {
  // Common fields
  title?: string;
  body?: string;

  // Entity references
  entityType?: string;
  entityId?: string;

  // Screen for deep linking
  screen?: string;

  // Additional data fields
  [key: string]: string | number | boolean | undefined;
}

/**
 * Options for dispatching a notification
 */
export interface DispatchOptions {
  /** The notification event type */
  event: NotificationEventType;

  /** Account ID of the recipient */
  recipientAccountId: string;

  /** Notification data (title, body, etc.) */
  data: NotificationData;

  /** Override default channels (optional) */
  channels?: NotificationChannel[];

  /** Force bypass preference checks (for admin/system use only) */
  forceBypassPreferences?: boolean;
}

/**
 * Result for a single channel delivery attempt
 */
export interface ChannelResult {
  sent: boolean;
  skipped?: boolean;
  skipReason?: "preference_disabled" | "not_implemented" | "no_handler";
  error?: string;
  messageId?: string;
  notificationId?: string;
}

/**
 * Overall dispatch result
 */
export interface DispatchResult {
  /** Whether at least one channel succeeded */
  success: boolean;

  /** The event that was dispatched */
  event: NotificationEventType;

  /** The recipient account ID */
  recipientAccountId: string;

  /** Whether preferences were bypassed (transactional) */
  bypassedPreferences: boolean;

  /** Results per channel */
  channels: {
    push?: ChannelResult;
    email?: ChannelResult;
    sms?: ChannelResult;
    inapp?: ChannelResult;
  };
}

// ============================================================
// Channel Handlers
// ============================================================

/**
 * Handle push notification channel
 * Sends to BOTH mobile (Expo) and web (VAPID) push in parallel
 */
async function handlePushChannel(
  accountId: string,
  data: NotificationData,
  event: NotificationEventType
): Promise<ChannelResult> {
  try {
    // Build Expo push notification data (mobile)
    const pushData: PushNotificationData = {
      title: data.title || "",
      body: data.body || "",
      data: {
        type: event.toLowerCase(),
        entityType: data.entityType,
        entityId: data.entityId,
        screen: data.screen,
      },
    };

    // Build web push payload (browser)
    const webUrl = mapScreenToWebUrl(data.screen, data.entityType, data.entityId);
    const webPayload: WebPushPayload = {
      title: data.title || "",
      body: data.body || "",
      icon: "/android-chrome-192x192.png",
      tag: `${event.toLowerCase()}-${data.entityId || "general"}`,
      data: {
        type: event.toLowerCase(),
        entityType: data.entityType,
        entityId: data.entityId,
        url: webUrl,
      },
    };

    // Send to BOTH mobile (Expo) and web (VAPID) in parallel
    const [mobileResult, webResult] = await Promise.allSettled([
      sendPushNotification(accountId, pushData),
      sendWebPushNotification(accountId, webPayload),
    ]);

    const mobileSuccess = mobileResult.status === "fulfilled" && mobileResult.value.success;
    const webSuccess = webResult.status === "fulfilled" && webResult.value.success;

    const errors: string[] = [];
    if (!mobileSuccess) {
      if (mobileResult.status === "rejected") {
        const reason = mobileResult.reason;
        errors.push(`mobile: ${reason instanceof Error ? reason.message : "Unknown error"}`);
      } else if (mobileResult.value.error) {
        errors.push(`mobile: ${mobileResult.value.error}`);
      }
    }
    if (!webSuccess) {
      if (webResult.status === "rejected") {
        const reason = webResult.reason;
        errors.push(`web: ${reason instanceof Error ? reason.message : "Unknown error"}`);
      } else if (webResult.value.error) {
        errors.push(`web: ${webResult.value.error}`);
      }
    }

    return {
      sent: mobileSuccess || webSuccess,
      error: errors.length > 0 ? errors.join("; ") : undefined,
      messageId: mobileResult.status === "fulfilled" ? mobileResult.value.ticketId : undefined,
    };
  } catch (error) {
    logger.error("Push notification handler failed", {
      accountId,
      event,
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return {
      sent: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Handle email notification channel
 * Note: Email sending for specific events is handled by specialized services
 * (e.g., invoiceEmailService). This is a placeholder for future generic email notifications.
 */
async function handleEmailChannel(
  _accountId: string,
  _data: NotificationData,
  event: NotificationEventType
): Promise<ChannelResult> {
  // For now, email is handled by specialized services
  // This dispatcher can be extended to handle generic emails
  logger.debug("Email channel - delegated to specialized service", { event });

  return {
    sent: false,
    skipped: true,
    skipReason: "not_implemented",
  };
}

/**
 * Handle SMS notification channel (placeholder for Twilio integration)
 */
async function handleSmsChannel(
  _accountId: string,
  _data: NotificationData,
  _event: NotificationEventType
): Promise<ChannelResult> {
  // SMS is not yet implemented - placeholder for Twilio integration
  return {
    sent: false,
    skipped: true,
    skipReason: "not_implemented",
  };
}

/**
 * Handle in-app notification channel (placeholder)
 */
async function handleInAppChannel(
  _accountId: string,
  _data: NotificationData,
  _event: NotificationEventType
): Promise<ChannelResult> {
  // In-app notifications could be stored in database
  // For now, this is a placeholder
  return {
    sent: false,
    skipped: true,
    skipReason: "not_implemented",
  };
}

// ============================================================
// Main Dispatcher
// ============================================================

/**
 * Check if a channel is enabled for the given event and account
 */
async function isChannelEnabled(
  accountId: string,
  event: NotificationEventType,
  channel: NotificationChannel,
  bypassPreferences: boolean
): Promise<boolean> {
  // Transactional events always send
  if (bypassPreferences || isTransactionalEvent(event)) {
    return true;
  }

  // Get preference key for this event
  const preferenceKey = getPreferenceKey(event);

  // If no preference key, allow the notification
  if (!preferenceKey) {
    return true;
  }

  // Map channel to preference channel (inapp doesn't have preference)
  if (channel === "inapp") {
    return true; // In-app notifications always allowed
  }

  // Check preference
  const prefChannel = channel as PreferenceChannel;
  return isNotificationEnabledForChannel(accountId, preferenceKey, prefChannel);
}

/**
 * Dispatch a notification to the appropriate channels
 *
 * @param options - Dispatch options
 * @returns Result of the dispatch operation
 */
export async function dispatch(options: DispatchOptions): Promise<DispatchResult> {
  const { event, recipientAccountId, data, channels, forceBypassPreferences = false } = options;

  // Validate event type
  if (!NOTIFICATION_EVENTS[event]) {
    throw new Error(`Unknown notification event: ${event}`);
  }

  // Determine if we should bypass preferences
  const bypassPreferences = forceBypassPreferences || isTransactionalEvent(event);

  // Get channels to use (override or default)
  const targetChannels = channels || getDefaultChannels(event);

  logger.info("Dispatching notification", {
    event,
    recipientAccountId,
    channels: targetChannels,
    bypassPreferences,
  });

  // Initialize results
  const result: DispatchResult = {
    success: false,
    event,
    recipientAccountId,
    bypassedPreferences: bypassPreferences,
    channels: {},
  };

  // Process each channel
  for (const channel of targetChannels) {
    // Check if channel is enabled (preferences)
    const isEnabled = await isChannelEnabled(recipientAccountId, event, channel, bypassPreferences);

    if (!isEnabled) {
      result.channels[channel] = {
        sent: false,
        skipped: true,
        skipReason: "preference_disabled",
      };
      logger.debug("Channel skipped - preference disabled", {
        channel,
        event,
        recipientAccountId,
      });
      continue;
    }

    // Route to appropriate handler
    let channelResult: ChannelResult;

    switch (channel) {
      case "push":
        channelResult = await handlePushChannel(recipientAccountId, data, event);
        break;
      case "email":
        channelResult = await handleEmailChannel(recipientAccountId, data, event);
        break;
      case "sms":
        channelResult = await handleSmsChannel(recipientAccountId, data, event);
        break;
      case "inapp":
        channelResult = await handleInAppChannel(recipientAccountId, data, event);
        break;
      default:
        channelResult = {
          sent: false,
          skipped: true,
          skipReason: "no_handler",
        };
    }

    result.channels[channel] = channelResult;

    // Track overall success
    if (channelResult.sent) {
      result.success = true;
    }
  }

  // Log result
  logger.info("Notification dispatch completed", {
    event,
    recipientAccountId,
    success: result.success,
    channelResults: Object.entries(result.channels).map(([ch, res]) => ({
      channel: ch,
      sent: res.sent,
      skipped: res.skipped,
    })),
  });

  return result;
}

/**
 * Dispatch notifications to multiple recipients
 *
 * @param event - The notification event type
 * @param recipients - Array of recipient account IDs
 * @param data - Notification data
 * @param options - Additional options
 * @returns Array of dispatch results
 */
export async function dispatchBulk(
  event: NotificationEventType,
  recipients: string[],
  data: NotificationData,
  options?: {
    channels?: NotificationChannel[];
    forceBypassPreferences?: boolean;
  }
): Promise<DispatchResult[]> {
  const results = await Promise.all(
    recipients.map(recipientAccountId =>
      dispatch({
        event,
        recipientAccountId,
        data,
        channels: options?.channels,
        forceBypassPreferences: options?.forceBypassPreferences,
      })
    )
  );

  return results;
}

// ============================================================
// Helper Functions
// ============================================================

/**
 * Check if an email notification should be sent based on preferences
 * Use this for email services that send directly (not through dispatcher)
 *
 * @param accountId - The account to check
 * @param eventType - The notification event type
 * @returns true if email should be sent
 */
export async function shouldSendEmail(
  accountId: string,
  eventType: NotificationEventType
): Promise<boolean> {
  return isChannelEnabled(accountId, eventType, "email", false);
}

/**
 * Check if a notification event is transactional
 * Transactional emails should always be sent regardless of preferences
 */
export { isTransactionalEvent } from "@/types/notification-events.js";

/**
 * Get all available notification event types
 */
export function getAvailableEvents(): NotificationEventType[] {
  return Object.keys(NOTIFICATION_EVENTS) as NotificationEventType[];
}
