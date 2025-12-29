/**
 * Booking Notification Helper
 * Creates in-app notifications for booking-related events
 *
 * This module provides a centralized way to create booking-related notifications.
 * All notification creation is wrapped in try-catch to prevent failures from
 * breaking the main booking flow.
 */

import { NotificationType, NotificationPriority } from "@prisma/client";
import { createNotification } from "./notification-service.js";
import { logger } from "@/utils/logger.js";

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
// Internal Helper Functions
// ============================================================================

/**
 * Create a booking notification with error handling
 * Centralizes the try-catch pattern to reduce duplication
 */
async function createBookingNotificationSafe(
  data: BookingNotificationData,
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
      entity_type: "booking_request",
      entity_id: data.bookingRequestId,
      action_url: config.actionUrl,
      metadata: config.metadata,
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
    "new booking request"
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
    "booking approved"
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
    "booking rejected"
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
    "booking cancelled"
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
    "booking expired"
  );
}

/**
 * Create notification for new lesson offer from instructor (sent to student)
 */
export async function createNewLessonOfferNotification(
  data: BookingNotificationData
): Promise<void> {
  try {
    await createNotification({
      account_id: data.accountId,
      type: NotificationType.APPOINTMENT,
      title: "Neues Fahrstundenangebot",
      message: `${data.instructorName} bietet Ihnen eine Fahrstunde am ${data.lessonDate} um ${data.lessonTime} an.`,
      priority: NotificationPriority.HIGH,
      entity_type: "booking_request",
      entity_id: data.bookingRequestId,
      action_url: "/(student)/requests-offers?tab=offers",
      metadata: {
        instructorName: data.instructorName,
        lessonDate: data.lessonDate,
        lessonTime: data.lessonTime,
        lessonType: data.lessonType,
      },
    });
  } catch (error) {
    logger.error("Failed to create new lesson offer notification", {
      error: error instanceof Error ? error.message : error,
      data,
    });
  }
}

/**
 * Create notification for accepted lesson offer (sent to instructor)
 */
export async function createLessonOfferAcceptedNotification(
  data: BookingNotificationData
): Promise<void> {
  try {
    await createNotification({
      account_id: data.accountId,
      type: NotificationType.SUCCESS,
      title: "Angebot angenommen",
      message: `${data.studentName} hat Ihr Fahrstundenangebot für den ${data.lessonDate} um ${data.lessonTime} angenommen.`,
      priority: NotificationPriority.NORMAL,
      entity_type: "booking_request",
      entity_id: data.bookingRequestId,
      action_url: "/(instructor)/lessons",
      metadata: {
        studentName: data.studentName,
        lessonDate: data.lessonDate,
        lessonTime: data.lessonTime,
        appointmentId: data.appointmentId,
      },
    });
  } catch (error) {
    logger.error("Failed to create lesson offer accepted notification", {
      error: error instanceof Error ? error.message : error,
      data,
    });
  }
}

/**
 * Create notification for declined lesson offer (sent to instructor)
 */
export async function createLessonOfferDeclinedNotification(
  data: BookingNotificationData
): Promise<void> {
  try {
    await createNotification({
      account_id: data.accountId,
      type: NotificationType.INFO,
      title: "Angebot abgelehnt",
      message: `${data.studentName} hat Ihr Fahrstundenangebot für den ${data.lessonDate} abgelehnt.`,
      priority: NotificationPriority.NORMAL,
      entity_type: "booking_request",
      entity_id: data.bookingRequestId,
      action_url: "/(instructor)/lessons/new",
      metadata: {
        studentName: data.studentName,
        lessonDate: data.lessonDate,
        lessonTime: data.lessonTime,
      },
    });
  } catch (error) {
    logger.error("Failed to create lesson offer declined notification", {
      error: error instanceof Error ? error.message : error,
      data,
    });
  }
}

/**
 * Create notification for withdrawn lesson offer (sent to student)
 */
export async function createLessonOfferWithdrawnNotification(
  data: BookingNotificationData
): Promise<void> {
  try {
    await createNotification({
      account_id: data.accountId,
      type: NotificationType.INFO,
      title: "Angebot zurückgezogen",
      message: `${data.instructorName} hat das Fahrstundenangebot für den ${data.lessonDate} um ${data.lessonTime} zurückgezogen.`,
      priority: NotificationPriority.NORMAL,
      entity_type: "booking_request",
      entity_id: data.bookingRequestId,
      action_url: "/(student)/requests-offers?tab=offers",
      metadata: {
        instructorName: data.instructorName,
        lessonDate: data.lessonDate,
        lessonTime: data.lessonTime,
      },
    });
  } catch (error) {
    logger.error("Failed to create lesson offer withdrawn notification", {
      error: error instanceof Error ? error.message : error,
      data,
    });
  }
}
