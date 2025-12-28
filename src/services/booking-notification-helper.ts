/**
 * Booking Notification Helper
 * Creates in-app notifications for booking-related events
 */

import { NotificationType, NotificationPriority } from "@prisma/client";
import { createNotification } from "./notification-service.js";
import { logger } from "@/utils/logger.js";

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
 * Create notification for new booking request (sent to instructor)
 */
export async function createNewBookingRequestNotification(
  data: BookingNotificationData
): Promise<void> {
  try {
    await createNotification({
      account_id: data.accountId,
      type: NotificationType.APPOINTMENT,
      title: "Neue Buchungsanfrage",
      message: `${data.studentName} möchte am ${data.lessonDate} um ${data.lessonTime} eine Fahrstunde buchen.`,
      priority: NotificationPriority.HIGH,
      entity_type: "booking_request",
      entity_id: data.bookingRequestId,
      action_url: "/(instructor)/requests",
      metadata: {
        studentName: data.studentName,
        lessonDate: data.lessonDate,
        lessonTime: data.lessonTime,
        lessonType: data.lessonType,
      },
    });
  } catch (error) {
    logger.error("Failed to create new booking request notification", {
      error: error instanceof Error ? error.message : error,
      data,
    });
  }
}

/**
 * Create notification for approved booking (sent to student)
 */
export async function createBookingApprovedNotification(
  data: BookingNotificationData
): Promise<void> {
  try {
    await createNotification({
      account_id: data.accountId,
      type: NotificationType.SUCCESS,
      title: "Buchung bestätigt",
      message: `Ihre Fahrstunde am ${data.lessonDate} um ${data.lessonTime} wurde bestätigt.`,
      priority: NotificationPriority.NORMAL,
      entity_type: "booking_request",
      entity_id: data.bookingRequestId,
      action_url: "/(student)/lessons",
      metadata: {
        lessonDate: data.lessonDate,
        lessonTime: data.lessonTime,
        appointmentId: data.appointmentId,
      },
    });
  } catch (error) {
    logger.error("Failed to create booking approved notification", {
      error: error instanceof Error ? error.message : error,
      data,
    });
  }
}

/**
 * Create notification for rejected booking (sent to student)
 */
export async function createBookingRejectedNotification(
  data: BookingNotificationData
): Promise<void> {
  try {
    await createNotification({
      account_id: data.accountId,
      type: NotificationType.WARNING,
      title: "Buchung abgelehnt",
      message: `Ihre Buchungsanfrage für den ${data.lessonDate} wurde von ${data.instructorName} abgelehnt.${data.rejectionReason ? ` Grund: ${data.rejectionReason}` : ""}`,
      priority: NotificationPriority.NORMAL,
      entity_type: "booking_request",
      entity_id: data.bookingRequestId,
      action_url: "/(student)/requests",
      metadata: {
        instructorName: data.instructorName,
        lessonDate: data.lessonDate,
        rejectionReason: data.rejectionReason,
      },
    });
  } catch (error) {
    logger.error("Failed to create booking rejected notification", {
      error: error instanceof Error ? error.message : error,
      data,
    });
  }
}

/**
 * Create notification for cancelled booking (sent to instructor)
 */
export async function createBookingCancelledNotification(
  data: BookingNotificationData
): Promise<void> {
  try {
    await createNotification({
      account_id: data.accountId,
      type: NotificationType.INFO,
      title: "Buchung storniert",
      message: `${data.studentName} hat die Buchungsanfrage für den ${data.lessonDate} um ${data.lessonTime} storniert.`,
      priority: NotificationPriority.NORMAL,
      entity_type: "booking_request",
      entity_id: data.bookingRequestId,
      action_url: "/(instructor)/requests",
      metadata: {
        studentName: data.studentName,
        lessonDate: data.lessonDate,
        lessonTime: data.lessonTime,
      },
    });
  } catch (error) {
    logger.error("Failed to create booking cancelled notification", {
      error: error instanceof Error ? error.message : error,
      data,
    });
  }
}

/**
 * Create notification for expired booking (sent to student)
 */
export async function createBookingExpiredNotification(
  data: BookingNotificationData
): Promise<void> {
  try {
    await createNotification({
      account_id: data.accountId,
      type: NotificationType.INFO,
      title: "Buchungsanfrage abgelaufen",
      message: `Ihre Buchungsanfrage für den ${data.lessonDate} um ${data.lessonTime} ist abgelaufen.`,
      priority: NotificationPriority.LOW,
      entity_type: "booking_request",
      entity_id: data.bookingRequestId,
      action_url: "/(student)/requests",
      metadata: {
        lessonDate: data.lessonDate,
        lessonTime: data.lessonTime,
      },
    });
  } catch (error) {
    logger.error("Failed to create booking expired notification", {
      error: error instanceof Error ? error.message : error,
      data,
    });
  }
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
      action_url: "/(student)/offers",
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
