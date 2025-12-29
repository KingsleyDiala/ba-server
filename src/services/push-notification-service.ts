/**
 * Push Notification Service
 * Handles sending push notifications via Expo's push notification service
 */

import { Expo, ExpoPushMessage, ExpoPushTicket, ExpoPushReceipt } from "expo-server-sdk";
import {
  getAccountsWithPushTokensService,
  deactivatePushTokenService,
} from "./db/auth/account-service.js";
import { logger } from "../utils/logger.js";

// Create a new Expo SDK client
const expo = new Expo();

/**
 * Push notification data structure
 */
export interface PushNotificationData {
  title: string;
  body: string;
  data?: {
    type: string; // e.g., "booking_approved", "lesson_reminder"
    entityType?: string; // e.g., "BookingRequest", "TrainingAppointment"
    entityId?: string;
    screen?: string; // Deep link screen path
    [key: string]: string | number | boolean | undefined;
  };
  badge?: number;
  sound?: "default" | null;
  priority?: "default" | "high";
  channelId?: string; // For Android
}

/**
 * Result of sending a push notification
 */
export interface PushNotificationResult {
  success: boolean;
  accountId: string;
  error?: string;
  ticketId?: string;
}

/**
 * Validates if a token is a valid Expo push token
 */
export function isValidExpoPushToken(token: string | null | undefined): boolean {
  if (!token) {
    return false;
  }
  return Expo.isExpoPushToken(token);
}

/**
 * Send a push notification to a single account (multi-device support)
 * Sends to all registered devices for the account
 * @param accountId - The account ID to send the notification to
 * @param notification - The notification data
 * @returns Result indicating success or failure
 */
export async function sendPushNotification(
  accountId: string,
  notification: PushNotificationData
): Promise<PushNotificationResult> {
  try {
    // Get the account's push tokens (multi-device)
    const accounts = await getAccountsWithPushTokensService([accountId]);

    if (accounts.length === 0 || accounts[0].tokens.length === 0) {
      return {
        success: false,
        accountId,
        error: "No push token found for account",
      };
    }

    const tokens = accounts[0].tokens;

    // Filter valid tokens
    const validTokens = tokens.filter(t => isValidExpoPushToken(t.token));

    if (validTokens.length === 0) {
      return {
        success: false,
        accountId,
        error: "Invalid push token format",
      };
    }

    // Create messages for all valid tokens (multi-device)
    const messages: ExpoPushMessage[] = validTokens.map(t => ({
      to: t.token,
      title: notification.title,
      body: notification.body,
      data: notification.data,
      sound: notification.sound ?? "default",
      priority: notification.priority ?? "high",
      channelId: notification.channelId,
      badge: notification.badge,
    }));

    // Send the notifications
    const tickets = await expo.sendPushNotificationsAsync(messages);

    // Check if at least one succeeded
    let anySuccess = false;
    let lastError: string | undefined;
    let ticketId: string | undefined;

    for (let i = 0; i < tickets.length; i++) {
      const ticket = tickets[i];
      const token = validTokens[i].token;

      if (ticket.status === "ok") {
        anySuccess = true;
        ticketId = ticket.id;
      } else {
        lastError = ticket.message || "Unknown error from Expo";
        // If token is invalid, deactivate it
        if (ticket.details?.error === "DeviceNotRegistered") {
          deactivatePushTokenService(token).catch(err =>
            logger.error(
              "Failed to deactivate invalid token",
              err instanceof Error ? err : { error: err }
            )
          );
        }
      }
    }

    return {
      success: anySuccess,
      accountId,
      ticketId,
      error: anySuccess ? undefined : lastError,
    };
  } catch (error) {
    logger.error(
      `Failed to send push notification to account ${accountId}`,
      error instanceof Error ? error : { error }
    );
    return {
      success: false,
      accountId,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Send push notifications to multiple accounts (multi-device support)
 * Sends to all registered devices for each account
 * @param notifications - Array of account IDs and notification data
 * @returns Array of results for each notification (one per account)
 */
export async function sendBulkPushNotifications(
  notifications: Array<{ accountId: string; data: PushNotificationData }>
): Promise<PushNotificationResult[]> {
  if (notifications.length === 0) {
    return [];
  }

  try {
    // Get all account IDs
    const accountIds = notifications.map(n => n.accountId);

    // Fetch all push tokens at once (multi-device)
    const accounts = await getAccountsWithPushTokensService(accountIds);

    // Create a map of account ID to tokens array
    const tokenMap = new Map(accounts.map(a => [a.id, a.tokens]));

    // Build messages for accounts with valid tokens
    const messages: ExpoPushMessage[] = [];
    const messageToAccount: Array<{ accountId: string; token: string }> = [];
    const accountsWithNoTokens = new Set<string>();

    for (const { accountId, data } of notifications) {
      const tokens = tokenMap.get(accountId) || [];

      if (tokens.length === 0) {
        accountsWithNoTokens.add(accountId);
        continue;
      }

      // Add message for each valid token (multi-device)
      for (const tokenInfo of tokens) {
        if (!isValidExpoPushToken(tokenInfo.token)) {
          continue;
        }

        messages.push({
          to: tokenInfo.token,
          title: data.title,
          body: data.body,
          data: data.data,
          sound: data.sound ?? "default",
          priority: data.priority ?? "high",
          channelId: data.channelId,
          badge: data.badge,
        });
        messageToAccount.push({ accountId, token: tokenInfo.token });
      }

      // If no valid tokens were added for this account, mark as no tokens
      if (!messageToAccount.some(m => m.accountId === accountId)) {
        accountsWithNoTokens.add(accountId);
      }
    }

    // Initialize results with failures for accounts with no tokens
    const resultsByAccount = new Map<string, PushNotificationResult>();

    for (const accountId of accountsWithNoTokens) {
      resultsByAccount.set(accountId, {
        success: false,
        accountId,
        error: "No push token found",
      });
    }

    if (messages.length === 0) {
      return Array.from(resultsByAccount.values());
    }

    // Chunk messages (Expo recommends max 100 per request)
    const chunks = expo.chunkPushNotifications(messages);
    const tickets: ExpoPushTicket[] = [];

    for (const chunk of chunks) {
      const chunkTickets = await expo.sendPushNotificationsAsync(chunk);
      tickets.push(...chunkTickets);
    }

    // Process tickets and aggregate by account
    for (let i = 0; i < tickets.length; i++) {
      const ticket = tickets[i];
      const { accountId, token } = messageToAccount[i];

      const existingResult = resultsByAccount.get(accountId);

      if (ticket.status === "ok") {
        // Mark as success if any device succeeds
        resultsByAccount.set(accountId, {
          success: true,
          accountId,
          ticketId: ticket.id,
        });
      } else {
        // Handle invalid tokens
        if (ticket.details?.error === "DeviceNotRegistered") {
          deactivatePushTokenService(token).catch(err =>
            logger.error(
              "Failed to deactivate invalid token",
              err instanceof Error ? err : { error: err }
            )
          );
        }

        // Only set failure if we don't already have a success
        if (!existingResult || !existingResult.success) {
          resultsByAccount.set(accountId, {
            success: false,
            accountId,
            error: ticket.message || "Unknown error from Expo",
          });
        }
      }
    }

    return Array.from(resultsByAccount.values());
  } catch (error) {
    logger.error(
      "Failed to send bulk push notifications",
      error instanceof Error ? error : { error }
    );
    // Return failure for all notifications
    return notifications.map(({ accountId }) => ({
      success: false,
      accountId,
      error: error instanceof Error ? error.message : "Unknown error",
    }));
  }
}

/**
 * Get receipts for sent notifications (for debugging/monitoring)
 * @param ticketIds - Array of ticket IDs from previous sends
 * @returns Map of ticket ID to receipt
 */
export async function getPushNotificationReceipts(
  ticketIds: string[]
): Promise<Map<string, ExpoPushReceipt>> {
  const receiptIdChunks = expo.chunkPushNotificationReceiptIds(ticketIds);
  const receipts = new Map<string, ExpoPushReceipt>();

  for (const chunk of receiptIdChunks) {
    const chunkReceipts = await expo.getPushNotificationReceiptsAsync(chunk);
    for (const [id, receipt] of Object.entries(chunkReceipts)) {
      receipts.set(id, receipt as ExpoPushReceipt);
    }
  }

  return receipts;
}

/**
 * Notification templates for common events
 */
export const notificationTemplates = {
  bookingApproved: (_studentName: string, lessonDate: string, lessonTime: string) => ({
    title: "Buchung bestätigt! ✅",
    body: `Deine Fahrstunde am ${lessonDate} um ${lessonTime} wurde bestätigt.`,
    data: {
      type: "booking_approved",
      entityType: "BookingRequest",
    },
  }),

  bookingRejected: (instructorName: string, lessonDate: string) => ({
    title: "Buchungsanfrage abgelehnt",
    body: `Deine Buchungsanfrage für ${lessonDate} wurde von ${instructorName} abgelehnt.`,
    data: {
      type: "booking_rejected",
      entityType: "BookingRequest",
    },
  }),

  bookingExpired: (lessonDate: string) => ({
    title: "Buchungsanfrage abgelaufen",
    body: `Deine Buchungsanfrage für ${lessonDate} ist abgelaufen.`,
    data: {
      type: "booking_expired",
      entityType: "BookingRequest",
    },
  }),

  newBookingRequest: (studentName: string, lessonDate: string, lessonTime: string) => ({
    title: "Neue Buchungsanfrage 📅",
    body: `${studentName} möchte am ${lessonDate} um ${lessonTime} eine Fahrstunde buchen.`,
    data: {
      type: "new_booking_request",
      entityType: "BookingRequest",
    },
  }),

  lessonReminder: (
    _lessonDate: string,
    lessonTime: string,
    pickupLocation?: string
  ): PushNotificationData => ({
    title: "Erinnerung: Fahrstunde morgen 🚗",
    body: pickupLocation
      ? `Morgen um ${lessonTime} – Abholort: ${pickupLocation}`
      : `Morgen um ${lessonTime}`,
    data: {
      type: "lesson_reminder",
      entityType: "TrainingAppointment",
    },
  }),

  lessonCancelled: (lessonDate: string, lessonTime: string, cancelledBy: string) => ({
    title: "Fahrstunde abgesagt",
    body: `Die Fahrstunde am ${lessonDate} um ${lessonTime} wurde von ${cancelledBy} abgesagt.`,
    data: {
      type: "lesson_cancelled",
      entityType: "TrainingAppointment",
    },
  }),

  bookingCancelledByStudent: (studentName: string, lessonDate: string, lessonTime: string) => ({
    title: "Buchungsanfrage storniert",
    body: `${studentName} hat die Buchungsanfrage für ${lessonDate} um ${lessonTime} storniert.`,
    data: {
      type: "booking_cancelled",
      entityType: "BookingRequest",
    },
  }),

  // Instructor-initiated lesson offer (sent to student)
  newLessonOffer: (instructorName: string, lessonDate: string, lessonTime: string) => ({
    title: "Neues Fahrstundenangebot 🚗",
    body: `${instructorName} bietet dir eine Fahrstunde am ${lessonDate} um ${lessonTime} an.`,
    data: {
      type: "new_lesson_offer",
      entityType: "BookingRequest",
    },
  }),

  // Student accepted lesson offer (sent to instructor)
  lessonOfferAccepted: (studentName: string, lessonDate: string, lessonTime: string) => ({
    title: "Angebot angenommen! ✅",
    body: `${studentName} hat dein Fahrstundenangebot für ${lessonDate} um ${lessonTime} angenommen.`,
    data: {
      type: "lesson_offer_accepted",
      entityType: "BookingRequest",
    },
  }),

  // Student declined lesson offer (sent to instructor)
  lessonOfferDeclined: (studentName: string, lessonDate: string) => ({
    title: "Angebot abgelehnt",
    body: `${studentName} hat dein Fahrstundenangebot für ${lessonDate} abgelehnt.`,
    data: {
      type: "lesson_offer_declined",
      entityType: "BookingRequest",
    },
  }),

  // Instructor withdrew lesson offer (sent to student)
  lessonOfferWithdrawn: (instructorName: string, lessonDate: string) => ({
    title: "Angebot zurückgezogen",
    body: `${instructorName} hat das Fahrstundenangebot für ${lessonDate} zurückgezogen.`,
    data: {
      type: "lesson_offer_withdrawn",
      entityType: "BookingRequest",
    },
  }),
};

export { expo };
