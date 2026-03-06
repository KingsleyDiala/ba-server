/**
 * Notification Preference Service
 * Manages user notification preferences for push, email, and SMS channels
 */

import prisma from "../prismaClient.js";
import { NotificationPreference } from "@prisma/client";
import { logger } from "@/utils/logger.js";

// ============================================================
// Types
// ============================================================

/** Notification channel types */
export type NotificationChannel = "push" | "email" | "sms" | "inapp";

/** Notification type keys (what kind of notification) */
export type NotificationType =
  | "upcoming_lessons"
  | "lesson_confirmations"
  | "schedule_changes"
  | "platform_updates";

/** Input type for updating notification preferences */
export interface UpdateNotificationPreferenceInput {
  // Master toggles
  push_enabled?: boolean;
  email_enabled?: boolean;
  sms_enabled?: boolean;

  // Push preferences
  push_upcoming_lessons?: boolean;
  push_lesson_confirmations?: boolean;
  push_schedule_changes?: boolean;
  push_platform_updates?: boolean;

  // Email preferences
  email_upcoming_lessons?: boolean;
  email_lesson_confirmations?: boolean;
  email_schedule_changes?: boolean;
  email_platform_updates?: boolean;

  // SMS preferences
  sms_upcoming_lessons?: boolean;
  sms_lesson_confirmations?: boolean;
  sms_schedule_changes?: boolean;
  sms_platform_updates?: boolean;

  // In-app preferences (notification center)
  inapp_enabled?: boolean;
  inapp_upcoming_lessons?: boolean;
  inapp_lesson_confirmations?: boolean;
  inapp_schedule_changes?: boolean;
  inapp_platform_updates?: boolean;
}

/** Default values for new preference records */
const DEFAULT_PREFERENCES: Omit<
  NotificationPreference,
  "id" | "account_id" | "created_at" | "updated_at"
> = {
  // Master toggles
  push_enabled: true,
  email_enabled: true,
  sms_enabled: false, // Disabled by default until Twilio ready

  // Push preferences
  push_upcoming_lessons: true,
  push_lesson_confirmations: true,
  push_schedule_changes: true,
  push_platform_updates: true,

  // Email preferences
  email_upcoming_lessons: true,
  email_lesson_confirmations: true,
  email_schedule_changes: true,
  email_platform_updates: true,

  // SMS preferences (all false by default)
  sms_upcoming_lessons: false,
  sms_lesson_confirmations: false,
  sms_schedule_changes: false,
  sms_platform_updates: false,

  // In-app preferences (notification center - all true by default)
  inapp_enabled: true,
  inapp_upcoming_lessons: true,
  inapp_lesson_confirmations: true,
  inapp_schedule_changes: true,
  inapp_platform_updates: true,
};

// ============================================================
// Notification Type Mapping
// ============================================================

/**
 * Maps notification template types to preference keys
 * Used to check if user wants this type of notification
 */
export const NOTIFICATION_TYPE_TO_PREFERENCE: Record<string, NotificationType> = {
  // Identity mappings (preference types can be passed directly)
  upcoming_lessons: "upcoming_lessons",
  lesson_confirmations: "lesson_confirmations",
  schedule_changes: "schedule_changes",
  platform_updates: "platform_updates",

  // Lesson reminders
  lesson_reminder: "upcoming_lessons",

  // Booking confirmations
  booking_approved: "lesson_confirmations",
  booking_rejected: "lesson_confirmations",
  booking_expired: "lesson_confirmations",
  booking_cancelled: "lesson_confirmations",
  booking_request_student: "lesson_confirmations",

  // Schedule changes
  lesson_cancelled: "schedule_changes",
  lesson_rescheduled: "schedule_changes",
  leave_request: "schedule_changes",

  // Lesson offers (instructor-initiated)
  lesson_offer: "lesson_confirmations",

  // Platform updates
  system_announcement: "platform_updates",
  platform_update: "platform_updates",
};

// ============================================================
// Service Functions
// ============================================================

/**
 * Get notification preferences for an account
 * Returns default values if no preferences exist yet
 */
export async function getNotificationPreference(
  accountId: string
): Promise<NotificationPreference> {
  const preference = await prisma.notificationPreference.findUnique({
    where: { account_id: accountId },
  });

  // If no preferences exist, return defaults (but don't create yet)
  if (!preference) {
    return {
      id: "",
      account_id: accountId,
      ...DEFAULT_PREFERENCES,
      created_at: new Date(),
      updated_at: new Date(),
    };
  }

  return preference;
}

/**
 * Update notification preferences for an account
 * Creates the record if it doesn't exist (upsert)
 */
export async function updateNotificationPreference(
  accountId: string,
  data: UpdateNotificationPreferenceInput
): Promise<NotificationPreference> {
  try {
    const preference = await prisma.notificationPreference.upsert({
      where: { account_id: accountId },
      update: {
        ...data,
        updated_at: new Date(),
      },
      create: {
        account_id: accountId,
        ...DEFAULT_PREFERENCES,
        ...data,
      },
    });

    return preference;
  } catch (error) {
    logger.error("Failed to update notification preferences", {
      accountId,
      error: error instanceof Error ? error.message : "Unknown error",
    });
    throw error;
  }
}

/**
 * Check if a specific notification type is enabled for a channel
 *
 * @param accountId - The account to check
 * @param notificationType - The type of notification (maps to preference key)
 * @param channel - The notification channel (push, email, sms)
 * @returns true if the notification should be sent, false otherwise
 */
export async function isNotificationEnabledForChannel(
  accountId: string,
  notificationType: string,
  channel: NotificationChannel
): Promise<boolean> {
  const preference = await getNotificationPreference(accountId);

  // First check master toggle for the channel
  const masterToggleKey = `${channel}_enabled` as keyof NotificationPreference;
  if (!preference[masterToggleKey]) {
    return false;
  }

  // Map notification type to preference key
  const preferenceType = NOTIFICATION_TYPE_TO_PREFERENCE[notificationType];

  // If no mapping exists, allow the notification (don't block unknown types)
  if (!preferenceType) {
    return true;
  }

  // Check the specific preference for this channel
  const channelPreferenceKey = `${channel}_${preferenceType}` as keyof NotificationPreference;
  return preference[channelPreferenceKey] as boolean;
}

/**
 * Check if a push notification is enabled for an account
 * Convenience wrapper for push channel
 *
 * @param accountId - The account to check
 * @param notificationType - The type of notification
 * @returns true if the notification should be sent, false otherwise
 */
export async function isNotificationEnabled(
  accountId: string,
  notificationType: string
): Promise<boolean> {
  return isNotificationEnabledForChannel(accountId, notificationType, "push");
}

/**
 * Get default preferences
 * Useful for displaying defaults to users
 */
export function getDefaultPreferences(): typeof DEFAULT_PREFERENCES {
  return { ...DEFAULT_PREFERENCES };
}

/**
 * Delete notification preferences for an account
 * Called when an account is deleted
 */
export async function deleteNotificationPreference(accountId: string): Promise<void> {
  await prisma.notificationPreference.deleteMany({
    where: { account_id: accountId },
  });
}

/**
 * Check if email notification is enabled for an account
 * Convenience wrapper for email channel
 *
 * @param accountId - The account to check
 * @param notificationType - The type of notification
 * @returns true if the email notification should be sent, false otherwise
 */
export async function isEmailNotificationEnabled(
  accountId: string,
  notificationType: string
): Promise<boolean> {
  return isNotificationEnabledForChannel(accountId, notificationType, "email");
}

/**
 * Check if SMS notification is enabled for an account
 * Convenience wrapper for SMS channel
 *
 * @param accountId - The account to check
 * @param notificationType - The type of notification
 * @returns true if the SMS notification should be sent, false otherwise
 */
export async function isSmsNotificationEnabled(
  accountId: string,
  notificationType: string
): Promise<boolean> {
  return isNotificationEnabledForChannel(accountId, notificationType, "sms");
}

/**
 * Check if in-app notification is enabled for an account
 * Convenience wrapper for in-app channel (notification center / bell icon)
 *
 * @param accountId - The account to check
 * @param notificationType - The type of notification
 * @returns true if the in-app notification should be created, false otherwise
 */
export async function isInappNotificationEnabled(
  accountId: string,
  notificationType: string
): Promise<boolean> {
  return isNotificationEnabledForChannel(accountId, notificationType, "inapp");
}
