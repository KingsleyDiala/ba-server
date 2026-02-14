/**
 * Payment Notification Helper
 * Creates in-app notifications for payment-related events
 *
 * This module provides a centralized way to create payment-related notifications.
 * All notification creation is wrapped in try-catch to prevent failures from
 * breaking the main payment flow.
 */

import { NotificationType, NotificationPriority } from "@prisma/client";
import { createNotification } from "./notification-service.js";
import { logger } from "@/utils/logger.js";

// ============================================================================
// Types
// ============================================================================

interface PaymentNotificationData {
  accountId: string;
  receiptId: string;
  receiptNumber: string;
  amount: string;
  newBalance: string;
  paymentMethod?: string;
}

interface RefundNotificationData {
  accountId: string;
  creditNoteId: string;
  creditNoteNumber: string;
  amount: string;
  newBalance: string;
  reason?: string;
}

/**
 * Internal notification config for building notifications
 */
interface NotificationConfig {
  type: NotificationType;
  title: string;
  message: string;
  priority: NotificationPriority;
  actionUrl: string;
  metadata: Record<string, unknown>;
}

// ============================================================================
// Action URL Constants
// ============================================================================

const ACTION_URLS = {
  studentBalance: "/(student)/balance",
} as const;

// ============================================================================
// Internal Helper Functions
// ============================================================================

/**
 * Create a payment notification with error handling
 * Centralizes the try-catch pattern
 *
 * Note: Payment notifications are TRANSACTIONAL - they are always sent
 * regardless of user notification preferences. Receipt notifications
 * are required for financial/legal purposes.
 */
async function createPaymentNotificationSafe(
  data: PaymentNotificationData,
  config: NotificationConfig,
  operationName: string
): Promise<void> {
  try {
    await createNotification({
      account_id: data.accountId,
      type: config.type,
      title: config.title,
      message: config.message,
      priority: config.priority,
      entity_type: "receipt",
      entity_id: data.receiptId,
      action_url: config.actionUrl,
      metadata: config.metadata,
    });
  } catch (error) {
    // Log error but don't throw - we don't want to break the payment flow
    logger.error(`Failed to create ${operationName} notification`, {
      error: error instanceof Error ? error.message : error,
      data: {
        accountId: data.accountId,
        receiptNumber: data.receiptNumber,
        amount: data.amount,
      },
    });
  }
}

// ============================================================================
// Payment Received Notifications
// ============================================================================

/**
 * Create notification for payment received / receipt generated
 * Sent to student or benefactor when their account is topped up
 *
 * @param data - Payment notification data
 */
export async function createPaymentReceivedNotification(
  data: PaymentNotificationData
): Promise<void> {
  await createPaymentNotificationSafe(
    data,
    {
      type: NotificationType.SUCCESS,
      title: "Zahlung erhalten",
      message: `${data.amount} € wurden deinem Konto gutgeschrieben. Neuer Kontostand: ${data.newBalance} €`,
      priority: NotificationPriority.NORMAL,
      actionUrl: ACTION_URLS.studentBalance,
      metadata: {
        receiptId: data.receiptId,
        receiptNumber: data.receiptNumber,
        amount: data.amount,
        newBalance: data.newBalance,
        paymentMethod: data.paymentMethod,
      },
    },
    "payment received"
  );
}

// ============================================================================
// Refund Notifications
// ============================================================================

/**
 * Create a refund notification with error handling
 * Centralizes the try-catch pattern for refund notifications
 */
async function createRefundNotificationSafe(
  data: RefundNotificationData,
  config: NotificationConfig,
  operationName: string
): Promise<void> {
  try {
    await createNotification({
      account_id: data.accountId,
      type: config.type,
      title: config.title,
      message: config.message,
      priority: config.priority,
      entity_type: "credit_note",
      entity_id: data.creditNoteId,
      action_url: config.actionUrl,
      metadata: config.metadata,
    });
  } catch (error) {
    // Log error but don't throw - we don't want to break the refund flow
    logger.error(`Failed to create ${operationName} notification`, {
      error: error instanceof Error ? error.message : error,
      data: {
        accountId: data.accountId,
        creditNoteNumber: data.creditNoteNumber,
        amount: data.amount,
      },
    });
  }
}

/**
 * Create notification for refund processed / credit note generated
 * Sent to student when a refund is issued
 *
 * @param data - Refund notification data
 */
export async function createRefundNotification(data: RefundNotificationData): Promise<void> {
  await createRefundNotificationSafe(
    data,
    {
      type: NotificationType.INFO,
      title: "Rückerstattung verarbeitet",
      message: `${data.amount} € wurden von deinem Konto abgebucht. Neuer Kontostand: ${data.newBalance} €`,
      priority: NotificationPriority.NORMAL,
      actionUrl: ACTION_URLS.studentBalance,
      metadata: {
        creditNoteId: data.creditNoteId,
        creditNoteNumber: data.creditNoteNumber,
        amount: data.amount,
        newBalance: data.newBalance,
        reason: data.reason,
      },
    },
    "refund processed"
  );
}

/**
 * Format a number as German currency string (e.g., "150,00")
 *
 * @param amount - The numeric amount
 * @returns Formatted string with comma decimal separator
 */
export function formatGermanAmount(amount: number): string {
  return amount.toLocaleString("de-DE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
