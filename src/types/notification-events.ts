/**
 * Notification Event Types
 * Defines all notification events and their categories for the unified NotificationDispatcher
 */

// ============================================================
// Notification Categories
// ============================================================

/**
 * Categories that determine how notifications are handled
 * - transactional: Always send (invoices, receipts, password resets) - no preference check
 * - booking: Booking-related notifications - check lesson_confirmations preference
 * - reminder: Reminder notifications - check appropriate preference
 * - schedule: Schedule change notifications - check schedule_changes preference
 * - announcement: Platform announcements - check platform_updates preference
 */
export type NotificationCategory =
  | "transactional"
  | "booking"
  | "reminder"
  | "schedule"
  | "announcement";

// ============================================================
// Notification Channels
// ============================================================

export type NotificationChannel = "push" | "email" | "sms" | "inapp";

// ============================================================
// Event Configuration
// ============================================================

export interface NotificationEventConfig {
  /** Category determines if/how preferences are checked */
  category: NotificationCategory;
  /** Preference key to check (null for transactional - always send) */
  preferenceKey:
    | "upcoming_lessons"
    | "lesson_confirmations"
    | "schedule_changes"
    | "platform_updates"
    | null;
  /** Default channels to use if not specified */
  defaultChannels: NotificationChannel[];
  /** Human-readable description */
  description: string;
}

// ============================================================
// Notification Events
// ============================================================

/**
 * All notification events in the system
 * Each event maps to a category and preference key
 */
export const NOTIFICATION_EVENTS = {
  // ============================================================
  // Transactional (Always send - no preference check)
  // ============================================================

  /** Invoice sent to student */
  INVOICE_SENT: {
    category: "transactional",
    preferenceKey: null,
    defaultChannels: ["email"],
    description: "Invoice sent to student",
  },

  /** Credit note issued */
  CREDIT_NOTE_SENT: {
    category: "transactional",
    preferenceKey: null,
    defaultChannels: ["email"],
    description: "Credit note issued to student",
  },

  /** Invoice voided */
  INVOICE_VOIDED: {
    category: "transactional",
    preferenceKey: null,
    defaultChannels: ["email"],
    description: "Invoice voided notification",
  },

  /** Password reset requested */
  PASSWORD_RESET: {
    category: "transactional",
    preferenceKey: null,
    defaultChannels: ["email"],
    description: "Password reset email",
  },

  /** Email verification */
  EMAIL_VERIFICATION: {
    category: "transactional",
    preferenceKey: null,
    defaultChannels: ["email"],
    description: "Email verification link",
  },

  /** Account created */
  ACCOUNT_CREATED: {
    category: "transactional",
    preferenceKey: null,
    defaultChannels: ["email"],
    description: "Welcome email on account creation",
  },

  // ============================================================
  // Booking (Check lesson_confirmations preference)
  // ============================================================

  /** Booking request approved by instructor */
  BOOKING_APPROVED: {
    category: "booking",
    preferenceKey: "lesson_confirmations",
    defaultChannels: ["push", "email"],
    description: "Booking request approved",
  },

  /** Booking request rejected by instructor */
  BOOKING_REJECTED: {
    category: "booking",
    preferenceKey: "lesson_confirmations",
    defaultChannels: ["push", "email"],
    description: "Booking request rejected",
  },

  /** Booking request cancelled */
  BOOKING_CANCELLED: {
    category: "booking",
    preferenceKey: "lesson_confirmations",
    defaultChannels: ["push"],
    description: "Booking cancelled",
  },

  /** Booking request expired */
  BOOKING_EXPIRED: {
    category: "booking",
    preferenceKey: "lesson_confirmations",
    defaultChannels: ["push"],
    description: "Booking request expired",
  },

  /** New booking request received (for instructor) */
  NEW_BOOKING_REQUEST: {
    category: "booking",
    preferenceKey: "lesson_confirmations",
    defaultChannels: ["push"],
    description: "New booking request from student",
  },

  /** Lesson offer from instructor (for student) */
  LESSON_OFFER: {
    category: "booking",
    preferenceKey: "lesson_confirmations",
    defaultChannels: ["push"],
    description: "Lesson offer from instructor",
  },

  /** Lesson offer accepted */
  LESSON_OFFER_ACCEPTED: {
    category: "booking",
    preferenceKey: "lesson_confirmations",
    defaultChannels: ["push"],
    description: "Lesson offer accepted by student",
  },

  /** Lesson offer declined */
  LESSON_OFFER_DECLINED: {
    category: "booking",
    preferenceKey: "lesson_confirmations",
    defaultChannels: ["push"],
    description: "Lesson offer declined by student",
  },

  /** Lesson offer withdrawn */
  LESSON_OFFER_WITHDRAWN: {
    category: "booking",
    preferenceKey: "lesson_confirmations",
    defaultChannels: ["push"],
    description: "Lesson offer withdrawn by instructor",
  },

  // ============================================================
  // Schedule Changes (Check schedule_changes preference)
  // ============================================================

  /** Lesson cancelled */
  LESSON_CANCELLED: {
    category: "schedule",
    preferenceKey: "schedule_changes",
    defaultChannels: ["push", "email"],
    description: "Lesson cancelled",
  },

  /** Reschedule request from instructor */
  RESCHEDULE_REQUEST: {
    category: "schedule",
    preferenceKey: "schedule_changes",
    defaultChannels: ["push"],
    description: "Reschedule request from instructor",
  },

  /** Reschedule approved */
  RESCHEDULE_APPROVED: {
    category: "schedule",
    preferenceKey: "schedule_changes",
    defaultChannels: ["push"],
    description: "Reschedule request approved",
  },

  /** Reschedule rejected */
  RESCHEDULE_REJECTED: {
    category: "schedule",
    preferenceKey: "schedule_changes",
    defaultChannels: ["push"],
    description: "Reschedule request rejected",
  },

  /** Reschedule withdrawn */
  RESCHEDULE_WITHDRAWN: {
    category: "schedule",
    preferenceKey: "schedule_changes",
    defaultChannels: ["push"],
    description: "Reschedule request withdrawn",
  },

  /** Reschedule expired */
  RESCHEDULE_EXPIRED: {
    category: "schedule",
    preferenceKey: "schedule_changes",
    defaultChannels: ["push"],
    description: "Reschedule request expired",
  },

  /** Student reschedule request */
  STUDENT_RESCHEDULE_REQUEST: {
    category: "schedule",
    preferenceKey: "schedule_changes",
    defaultChannels: ["push"],
    description: "Reschedule request from student",
  },

  /** Student reschedule approved */
  STUDENT_RESCHEDULE_APPROVED: {
    category: "schedule",
    preferenceKey: "schedule_changes",
    defaultChannels: ["push"],
    description: "Student reschedule approved",
  },

  /** Student reschedule rejected */
  STUDENT_RESCHEDULE_REJECTED: {
    category: "schedule",
    preferenceKey: "schedule_changes",
    defaultChannels: ["push"],
    description: "Student reschedule rejected",
  },

  /** Student reschedule withdrawn */
  STUDENT_RESCHEDULE_WITHDRAWN: {
    category: "schedule",
    preferenceKey: "schedule_changes",
    defaultChannels: ["push"],
    description: "Student reschedule withdrawn",
  },

  // ============================================================
  // Reminders (Check upcoming_lessons or schedule_changes)
  // ============================================================

  /** Lesson reminder (24h before) */
  LESSON_REMINDER: {
    category: "reminder",
    preferenceKey: "upcoming_lessons",
    defaultChannels: ["push"],
    description: "Upcoming lesson reminder",
  },

  /** Payment reminder */
  PAYMENT_REMINDER: {
    category: "reminder",
    preferenceKey: "schedule_changes", // Maps to schedule_changes as per preference system
    defaultChannels: ["email"],
    description: "Payment reminder for overdue invoice",
  },

  /** Final payment notice */
  FINAL_PAYMENT_NOTICE: {
    category: "reminder",
    preferenceKey: "schedule_changes",
    defaultChannels: ["email"],
    description: "Final payment notice before escalation",
  },

  // ============================================================
  // Announcements (Check platform_updates preference)
  // ============================================================

  /** Platform update announcement */
  PLATFORM_UPDATE: {
    category: "announcement",
    preferenceKey: "platform_updates",
    defaultChannels: ["push", "email"],
    description: "Platform update notification",
  },

  /** System announcement */
  SYSTEM_ANNOUNCEMENT: {
    category: "announcement",
    preferenceKey: "platform_updates",
    defaultChannels: ["push"],
    description: "System-wide announcement",
  },
} as const satisfies Record<string, NotificationEventConfig>;

// ============================================================
// Type Exports
// ============================================================

/** All possible notification event types */
export type NotificationEventType = keyof typeof NOTIFICATION_EVENTS;

/**
 * Get event configuration for a given event type
 */
export function getEventConfig(eventType: NotificationEventType): NotificationEventConfig {
  return NOTIFICATION_EVENTS[eventType];
}

/**
 * Check if an event is transactional (should bypass preference checks)
 */
export function isTransactionalEvent(eventType: NotificationEventType): boolean {
  return NOTIFICATION_EVENTS[eventType].category === "transactional";
}

/**
 * Get preference key for an event type
 */
export function getPreferenceKey(
  eventType: NotificationEventType
): "upcoming_lessons" | "lesson_confirmations" | "schedule_changes" | "platform_updates" | null {
  return NOTIFICATION_EVENTS[eventType].preferenceKey;
}

/**
 * Get default channels for an event type
 */
export function getDefaultChannels(eventType: NotificationEventType): NotificationChannel[] {
  return [...NOTIFICATION_EVENTS[eventType].defaultChannels];
}
