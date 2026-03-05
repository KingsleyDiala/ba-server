/**
 * Booking Notification Helper
 * Creates in-app notifications for booking-related events
 *
 * This module provides a centralized way to create booking-related notifications.
 * All notification creation is wrapped in try-catch to prevent failures from
 * breaking the main booking flow.
 */

import { NotificationType, NotificationPriority } from "@prisma/client";
import { createNotification, fireWebPushIfEnabled } from "./notification-service.js";
import { isInappNotificationEnabled } from "./notification-preference-service.js";
import { logger } from "@/utils/logger.js";
import { mapScreenToWebUrl } from "@/utils/web-push-url-mapper.js";

// ============================================================================
// Types
// ============================================================================

interface BookingNotificationData {
  accountId: string;
  bookingRequestId: string;
  studentName?: string;
  instructorName?: string;
  lessonDate: string;
  lessonTime: string;
  lessonType?: string;
  appointmentId?: string;
  rejectionReason?: string;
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
  /** Stable web push type identifier for the frontend. Falls back to operationName-derived string if omitted. */
  webPushType?: string;
}

// ============================================================================
// Action URL Constants
// ============================================================================

const ACTION_URLS = {
  instructorRequests: "/(instructor)/requests-offers?tab=requests",
  instructorLessons: "/(instructor)/lessons",
  instructorNewLesson: "/(instructor)/lessons/new",
  studentRequests: "/(student)/requests-offers?tab=requests",
  studentOffers: "/(student)/requests-offers?tab=offers",
  studentLessons: "/(student)/lessons",
} as const;

// ============================================================================
// Notification Preference Type Mapping
// ============================================================================

/**
 * Map notification functions to preference types
 * - lesson_confirmations: booking requests, approvals, rejections, cancellations, expirations, lesson offers
 * - schedule_changes: reschedule requests, approvals, rejections, expirations, withdrawals
 * - upcoming_lessons: lesson reminders (handled elsewhere)
 * - platform_updates: system announcements (handled elsewhere)
 */
type NotificationPreferenceType =
  | "lesson_confirmations"
  | "schedule_changes"
  | "upcoming_lessons"
  | "platform_updates";

// ============================================================================
// Internal Helper Functions
// ============================================================================

/**
 * Create a booking notification with error handling and preference check
 * Centralizes the try-catch pattern and respects user preferences
 */
async function createBookingNotificationSafe(
  data: BookingNotificationData,
  config: NotificationConfig,
  operationName: string,
  preferenceType: NotificationPreferenceType
): Promise<void> {
  try {
    // In-app notification (gated by in-app preference)
    const isEnabled = await isInappNotificationEnabled(data.accountId, preferenceType);
    if (isEnabled) {
      await createNotification({
        account_id: data.accountId,
        type: config.type,
        title: config.title,
        message: config.message,
        priority: config.priority,
        entity_type: "booking_request",
        entity_id: data.bookingRequestId,
        action_url: config.actionUrl,
        metadata: config.metadata,
      });
    } else {
      logger.debug(`Skipping ${operationName} in-app notification - disabled by user preference`, {
        accountId: data.accountId,
        preferenceType,
      });
    }

    // Web push (independent of in-app preference — checks push preference separately)
    const webUrl = mapScreenToWebUrl(config.actionUrl) || "/notifications";
    await fireWebPushIfEnabled(data.accountId, preferenceType, {
      title: config.title,
      body: config.message,
      type: config.webPushType ?? operationName.replace(/\s+/g, "_"),
      entityType: "BookingRequest",
      entityId: data.bookingRequestId,
      url: webUrl,
    });
  } catch (error) {
    logger.error(`Failed to create ${operationName} notification`, {
      error: error instanceof Error ? error.message : error,
      data,
    });
  }
}

// ============================================================================
// Student-Initiated Booking Request Notifications
// ============================================================================

/**
 * Create notification for new booking request (sent to instructor)
 */
export async function createNewBookingRequestNotification(
  data: BookingNotificationData
): Promise<void> {
  await createBookingNotificationSafe(
    data,
    {
      type: NotificationType.APPOINTMENT,
      title: "Neue Buchungsanfrage",
      message: `${data.studentName} möchte am ${data.lessonDate} um ${data.lessonTime} eine Fahrstunde buchen.`,
      priority: NotificationPriority.HIGH,
      actionUrl: ACTION_URLS.instructorRequests,
      metadata: {
        studentName: data.studentName,
        lessonDate: data.lessonDate,
        lessonTime: data.lessonTime,
        lessonType: data.lessonType,
      },
    },
    "new booking request",
    "lesson_confirmations"
  );
}

/**
 * Create notification for approved booking (sent to student)
 */
export async function createBookingApprovedNotification(
  data: BookingNotificationData
): Promise<void> {
  await createBookingNotificationSafe(
    data,
    {
      type: NotificationType.SUCCESS,
      title: "Buchung bestätigt",
      message: `Ihre Fahrstunde am ${data.lessonDate} um ${data.lessonTime} wurde bestätigt.`,
      priority: NotificationPriority.NORMAL,
      actionUrl: ACTION_URLS.studentLessons,
      metadata: {
        lessonDate: data.lessonDate,
        lessonTime: data.lessonTime,
        appointmentId: data.appointmentId,
      },
    },
    "booking approved",
    "lesson_confirmations"
  );
}

/**
 * Create notification for rejected booking (sent to student)
 */
export async function createBookingRejectedNotification(
  data: BookingNotificationData
): Promise<void> {
  const rejectionSuffix = data.rejectionReason ? ` Grund: ${data.rejectionReason}` : "";

  await createBookingNotificationSafe(
    data,
    {
      type: NotificationType.WARNING,
      title: "Buchung abgelehnt",
      message: `Ihre Buchungsanfrage für den ${data.lessonDate} wurde von ${data.instructorName} abgelehnt.${rejectionSuffix}`,
      priority: NotificationPriority.NORMAL,
      actionUrl: ACTION_URLS.studentRequests,
      metadata: {
        instructorName: data.instructorName,
        lessonDate: data.lessonDate,
        rejectionReason: data.rejectionReason,
      },
    },
    "booking rejected",
    "lesson_confirmations"
  );
}

/**
 * Create notification for cancelled booking (sent to instructor)
 */
export async function createBookingCancelledNotification(
  data: BookingNotificationData
): Promise<void> {
  await createBookingNotificationSafe(
    data,
    {
      type: NotificationType.INFO,
      title: "Buchung storniert",
      message: `${data.studentName} hat die Buchungsanfrage für den ${data.lessonDate} um ${data.lessonTime} storniert.`,
      priority: NotificationPriority.NORMAL,
      actionUrl: ACTION_URLS.instructorRequests,
      metadata: {
        studentName: data.studentName,
        lessonDate: data.lessonDate,
        lessonTime: data.lessonTime,
      },
    },
    "booking cancelled",
    "lesson_confirmations"
  );
}

/**
 * Create notification for expired booking (sent to student)
 */
export async function createBookingExpiredNotification(
  data: BookingNotificationData
): Promise<void> {
  await createBookingNotificationSafe(
    data,
    {
      type: NotificationType.INFO,
      title: "Buchungsanfrage abgelaufen",
      message: `Ihre Buchungsanfrage für den ${data.lessonDate} um ${data.lessonTime} ist abgelaufen.`,
      priority: NotificationPriority.LOW,
      actionUrl: ACTION_URLS.studentRequests,
      metadata: {
        lessonDate: data.lessonDate,
        lessonTime: data.lessonTime,
      },
    },
    "booking expired",
    "lesson_confirmations"
  );
}

/**
 * Create notification for new lesson offer from instructor (sent to student)
 */
export async function createNewLessonOfferNotification(
  data: BookingNotificationData
): Promise<void> {
  await createBookingNotificationSafe(
    data,
    {
      type: NotificationType.APPOINTMENT,
      title: "Neues Fahrstundenangebot",
      message: `${data.instructorName} bietet Ihnen eine Fahrstunde am ${data.lessonDate} um ${data.lessonTime} an.`,
      priority: NotificationPriority.HIGH,
      actionUrl: ACTION_URLS.studentOffers,
      metadata: {
        instructorName: data.instructorName,
        lessonDate: data.lessonDate,
        lessonTime: data.lessonTime,
        lessonType: data.lessonType,
      },
    },
    "new lesson offer",
    "lesson_confirmations"
  );
}

/**
 * Create notification for accepted lesson offer (sent to instructor)
 */
export async function createLessonOfferAcceptedNotification(
  data: BookingNotificationData
): Promise<void> {
  await createBookingNotificationSafe(
    data,
    {
      type: NotificationType.SUCCESS,
      title: "Angebot angenommen",
      message: `${data.studentName} hat Ihr Fahrstundenangebot für den ${data.lessonDate} um ${data.lessonTime} angenommen.`,
      priority: NotificationPriority.NORMAL,
      actionUrl: ACTION_URLS.instructorLessons,
      metadata: {
        studentName: data.studentName,
        lessonDate: data.lessonDate,
        lessonTime: data.lessonTime,
        appointmentId: data.appointmentId,
      },
    },
    "lesson offer accepted",
    "lesson_confirmations"
  );
}

/**
 * Create notification for declined lesson offer (sent to instructor)
 */
export async function createLessonOfferDeclinedNotification(
  data: BookingNotificationData
): Promise<void> {
  await createBookingNotificationSafe(
    data,
    {
      type: NotificationType.INFO,
      title: "Angebot abgelehnt",
      message: `${data.studentName} hat Ihr Fahrstundenangebot für den ${data.lessonDate} abgelehnt.`,
      priority: NotificationPriority.NORMAL,
      actionUrl: ACTION_URLS.instructorNewLesson,
      metadata: {
        studentName: data.studentName,
        lessonDate: data.lessonDate,
        lessonTime: data.lessonTime,
      },
    },
    "lesson offer declined",
    "lesson_confirmations"
  );
}

/**
 * Create notification for withdrawn lesson offer (sent to student)
 */
export async function createLessonOfferWithdrawnNotification(
  data: BookingNotificationData
): Promise<void> {
  await createBookingNotificationSafe(
    data,
    {
      type: NotificationType.INFO,
      title: "Angebot zurückgezogen",
      message: `${data.instructorName} hat das Fahrstundenangebot für den ${data.lessonDate} um ${data.lessonTime} zurückgezogen.`,
      priority: NotificationPriority.NORMAL,
      actionUrl: ACTION_URLS.studentOffers,
      metadata: {
        instructorName: data.instructorName,
        lessonDate: data.lessonDate,
        lessonTime: data.lessonTime,
      },
    },
    "lesson offer withdrawn",
    "lesson_confirmations"
  );
}

// ============================================================================
// Reschedule Request Notifications
// ============================================================================

interface RescheduleNotificationData extends BookingNotificationData {
  originalDate: string;
  originalTime: string;
  proposedDate: string;
  proposedTime: string;
}

/**
 * Create notification for new reschedule request (sent to student)
 * When instructor wants to reschedule an existing appointment
 */
export async function createRescheduleRequestNotification(
  data: RescheduleNotificationData
): Promise<void> {
  await createBookingNotificationSafe(
    data,
    {
      type: NotificationType.APPOINTMENT,
      title: "Verschiebungsanfrage",
      message: `${data.instructorName} möchte Ihre Fahrstunde verschieben: ${data.originalDate} ${data.originalTime} → ${data.proposedDate} ${data.proposedTime}. Bitte bis morgen antworten.`,
      priority: NotificationPriority.HIGH,
      actionUrl: "/(student)/requests-offers?tab=reschedules",
      metadata: {
        instructorName: data.instructorName,
        originalDate: data.originalDate,
        originalTime: data.originalTime,
        proposedDate: data.proposedDate,
        proposedTime: data.proposedTime,
        lessonType: data.lessonType,
      },
    },
    "reschedule request",
    "schedule_changes"
  );
}

/**
 * Create notification for approved reschedule request (sent to instructor)
 * When student accepts the reschedule
 */
export async function createRescheduleApprovedNotification(
  data: RescheduleNotificationData
): Promise<void> {
  await createBookingNotificationSafe(
    data,
    {
      type: NotificationType.SUCCESS,
      title: "Verschiebung bestätigt",
      message: `${data.studentName} hat die Verschiebung auf ${data.proposedDate} um ${data.proposedTime} akzeptiert.`,
      priority: NotificationPriority.NORMAL,
      actionUrl: ACTION_URLS.instructorLessons,
      metadata: {
        studentName: data.studentName,
        originalDate: data.originalDate,
        originalTime: data.originalTime,
        proposedDate: data.proposedDate,
        proposedTime: data.proposedTime,
        appointmentId: data.appointmentId,
      },
    },
    "reschedule approved",
    "schedule_changes"
  );
}

/**
 * Create notification for rejected reschedule request (sent to instructor)
 * When student declines the reschedule
 */
export async function createRescheduleRejectedNotification(
  data: RescheduleNotificationData
): Promise<void> {
  await createBookingNotificationSafe(
    data,
    {
      type: NotificationType.INFO,
      title: "Verschiebung abgelehnt",
      message: `${data.studentName} hat die Verschiebung abgelehnt. Ursprünglicher Termin bleibt: ${data.originalDate} ${data.originalTime}`,
      priority: NotificationPriority.NORMAL,
      actionUrl: ACTION_URLS.instructorLessons,
      metadata: {
        studentName: data.studentName,
        originalDate: data.originalDate,
        originalTime: data.originalTime,
        proposedDate: data.proposedDate,
        proposedTime: data.proposedTime,
        rejectionReason: data.rejectionReason,
      },
    },
    "reschedule rejected",
    "schedule_changes"
  );
}

/**
 * Create notification for expired reschedule request (sent to instructor)
 * When student doesn't respond within 24h
 */
export async function createRescheduleExpiredNotification(
  data: RescheduleNotificationData
): Promise<void> {
  await createBookingNotificationSafe(
    data,
    {
      type: NotificationType.INFO,
      title: "Verschiebungsanfrage abgelaufen",
      message: `${data.studentName} hat nicht reagiert. Ursprünglicher Termin bleibt: ${data.originalDate} ${data.originalTime}`,
      priority: NotificationPriority.NORMAL,
      actionUrl: ACTION_URLS.instructorLessons,
      metadata: {
        studentName: data.studentName,
        originalDate: data.originalDate,
        originalTime: data.originalTime,
        proposedDate: data.proposedDate,
        proposedTime: data.proposedTime,
      },
    },
    "reschedule expired",
    "schedule_changes"
  );
}

/**
 * Create notification for withdrawn reschedule request (sent to student)
 * When instructor cancels their own reschedule request
 */
export async function createRescheduleWithdrawnNotification(
  data: RescheduleNotificationData
): Promise<void> {
  await createBookingNotificationSafe(
    data,
    {
      type: NotificationType.INFO,
      title: "Verschiebungsanfrage zurückgezogen",
      message: `${data.instructorName} hat die Verschiebungsanfrage zurückgezogen. Ihr Termin am ${data.originalDate} um ${data.originalTime} bleibt bestehen.`,
      priority: NotificationPriority.NORMAL,
      actionUrl: ACTION_URLS.studentLessons,
      metadata: {
        instructorName: data.instructorName,
        originalDate: data.originalDate,
        originalTime: data.originalTime,
      },
    },
    "reschedule withdrawn",
    "schedule_changes"
  );
}

// ============================================================================
// Student-Initiated Reschedule Request Notifications
// ============================================================================

/**
 * Create notification for new student reschedule request (sent to instructor)
 * When student wants to reschedule an existing appointment
 */
export async function createStudentRescheduleRequestNotification(
  data: RescheduleNotificationData
): Promise<void> {
  await createBookingNotificationSafe(
    data,
    {
      type: NotificationType.APPOINTMENT,
      title: "Verschiebungsanfrage vom Fahrschüler",
      message: `${data.studentName} möchte die Fahrstunde vom ${data.originalDate} auf ${data.proposedDate} ${data.proposedTime} verschieben.`,
      priority: NotificationPriority.HIGH,
      actionUrl: ACTION_URLS.instructorRequests,
      metadata: {
        studentName: data.studentName,
        originalDate: data.originalDate,
        originalTime: data.originalTime,
        proposedDate: data.proposedDate,
        proposedTime: data.proposedTime,
        lessonType: data.lessonType,
      },
    },
    "student reschedule request",
    "schedule_changes"
  );
}

/**
 * Create notification for approved student reschedule request (sent to student)
 * When instructor accepts the student's reschedule request
 */
export async function createStudentRescheduleApprovedNotification(
  data: RescheduleNotificationData
): Promise<void> {
  await createBookingNotificationSafe(
    data,
    {
      type: NotificationType.SUCCESS,
      title: "Verschiebung genehmigt",
      message: `${data.instructorName} hat Ihre Verschiebungsanfrage genehmigt. Neuer Termin: ${data.proposedDate} um ${data.proposedTime}.`,
      priority: NotificationPriority.NORMAL,
      actionUrl: ACTION_URLS.studentLessons,
      metadata: {
        instructorName: data.instructorName,
        originalDate: data.originalDate,
        originalTime: data.originalTime,
        proposedDate: data.proposedDate,
        proposedTime: data.proposedTime,
        appointmentId: data.appointmentId,
      },
    },
    "student reschedule approved",
    "schedule_changes"
  );
}

/**
 * Create notification for rejected student reschedule request (sent to student)
 * When instructor declines the student's reschedule request
 */
export async function createStudentRescheduleRejectedNotification(
  data: RescheduleNotificationData
): Promise<void> {
  const rejectionSuffix = data.rejectionReason ? ` Grund: ${data.rejectionReason}` : "";

  await createBookingNotificationSafe(
    data,
    {
      type: NotificationType.INFO,
      title: "Verschiebung abgelehnt",
      message: `${data.instructorName} hat Ihre Verschiebungsanfrage abgelehnt. Ursprünglicher Termin bleibt: ${data.originalDate} ${data.originalTime}.${rejectionSuffix}`,
      priority: NotificationPriority.NORMAL,
      actionUrl: ACTION_URLS.studentLessons,
      metadata: {
        instructorName: data.instructorName,
        originalDate: data.originalDate,
        originalTime: data.originalTime,
        proposedDate: data.proposedDate,
        proposedTime: data.proposedTime,
        rejectionReason: data.rejectionReason,
      },
    },
    "student reschedule rejected",
    "schedule_changes"
  );
}

/**
 * Create notification for withdrawn student reschedule request (sent to instructor)
 * When student cancels their own reschedule request
 */
export async function createStudentRescheduleWithdrawnNotification(
  data: RescheduleNotificationData
): Promise<void> {
  await createBookingNotificationSafe(
    data,
    {
      type: NotificationType.INFO,
      title: "Verschiebungsanfrage zurückgezogen",
      message: `${data.studentName} hat die Verschiebungsanfrage für den ${data.originalDate} um ${data.originalTime} zurückgezogen.`,
      priority: NotificationPriority.NORMAL,
      actionUrl: ACTION_URLS.instructorLessons,
      metadata: {
        studentName: data.studentName,
        originalDate: data.originalDate,
        originalTime: data.originalTime,
      },
    },
    "student reschedule withdrawn",
    "schedule_changes"
  );
}
