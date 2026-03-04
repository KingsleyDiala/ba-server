/**
 * Admin Notification Helper
 *
 * Utilities for sending notifications to admin accounts for system events,
 * errors, and important operations that require admin attention.
 */

import prisma from "../prismaClient.js";
import { createNotification, CreateNotificationData } from "@/services/notification-service.js";
import {
  createErrorNotification,
  createWarningNotification,
  createInfoNotification,
} from "./notification-templates.js";
import { NotificationPriority, NotificationType } from "@prisma/client";
import { translateError, translateSuccess } from "./translate.js";

/**
 * Get all admin account IDs
 */
export async function getAdminAccountIds(): Promise<string[]> {
  const adminAccounts = await prisma.account.findMany({
    where: {
      deleted_at: null,
      account_roles: {
        some: {
          role: {
            name: {
              in: ["ADMIN", "SUPER_ADMIN", "SYSTEM_ADMIN"],
            },
            deleted_at: null,
          },
          deleted_at: null,
        },
      },
    },
    select: { id: true },
  });

  return adminAccounts.map(a => a.id);
}

/**
 * Send a notification to all admin accounts
 */
export async function notifyAdmins(
  createNotificationData: (accountId: string) => CreateNotificationData
): Promise<void> {
  try {
    const adminIds = await getAdminAccountIds();

    for (const adminId of adminIds) {
      try {
        await createNotification(createNotificationData(adminId));
      } catch (error) {
        console.error(`Failed to send notification to admin ${adminId}:`, error);
      }
    }
  } catch (error) {
    console.error("Failed to get admin accounts for notification:", error);
  }
}

/**
 * Notify admins of a file operation error
 */
export async function notifyFileOperationError(params: {
  operation: "upload" | "delete" | "cleanup" | "presigned_url";
  fileName?: string;
  fileId?: string;
  errorMessage: string;
  language?: string;
}): Promise<void> {
  const lang = params.language || "en";
  const title = translateError("notification.file_operation_error_title", lang);
  const message = translateError("notification.file_operation_error_message", lang, {
    operation: params.operation,
    fileName: params.fileName || params.fileId || "Unknown",
    error: params.errorMessage,
  });

  await notifyAdmins(accountId =>
    createErrorNotification({
      account_id: accountId,
      title,
      message,
      entity_type: "file",
      entity_id: params.fileId,
      metadata: {
        operation: params.operation,
        fileName: params.fileName,
        fileId: params.fileId,
        errorMessage: params.errorMessage,
        priority: NotificationPriority.HIGH,
      },
    })
  );
}

/**
 * Notify admins of a job/cron failure
 */
export async function notifyJobFailure(params: {
  jobName: string;
  errorMessage: string;
  nextRunTime?: string;
  language?: string;
}): Promise<void> {
  const lang = params.language || "en";
  const title = translateError("notification.job_failure_title", lang);
  const message = translateError("notification.job_failure_message", lang, {
    jobName: params.jobName,
    error: params.errorMessage,
  });

  await notifyAdmins(accountId =>
    createErrorNotification({
      account_id: accountId,
      title,
      message,
      entity_type: "system",
      entity_id: `job-${params.jobName.toLowerCase().replace(/\s+/g, "-")}`,
      metadata: {
        jobName: params.jobName,
        errorMessage: params.errorMessage,
        nextRunTime: params.nextRunTime,
        priority: NotificationPriority.HIGH,
      },
    })
  );
}

/**
 * Notify admins of a signature cleanup error
 */
export async function notifySignatureCleanupError(params: {
  entityType: "appointment" | "attendance" | "document";
  entityId: string;
  errorMessage: string;
  language?: string;
}): Promise<void> {
  const lang = params.language || "en";
  const title = translateError("notification.signature_cleanup_error_title", lang);
  const message = translateError("notification.signature_cleanup_error_message", lang, {
    entityType: params.entityType,
    entityId: params.entityId,
    error: params.errorMessage,
  });

  await notifyAdmins(accountId =>
    createWarningNotification({
      account_id: accountId,
      title,
      message,
      entity_type: params.entityType,
      entity_id: params.entityId,
      metadata: {
        entityType: params.entityType,
        entityId: params.entityId,
        errorMessage: params.errorMessage,
        priority: NotificationPriority.NORMAL,
      },
    })
  );
}

/**
 * Notify admins of orphan file cleanup results
 */
export async function notifyOrphanCleanupComplete(params: {
  totalOrphans: number;
  deletedCount: number;
  failedCount: number;
  language?: string;
}): Promise<void> {
  const lang = params.language || "en";

  if (params.failedCount > 0) {
    const title = translateError("notification.orphan_cleanup_partial_title", lang);
    const message = translateError("notification.orphan_cleanup_partial_message", lang, {
      total: params.totalOrphans,
      deleted: params.deletedCount,
      failed: params.failedCount,
    });

    await notifyAdmins(accountId =>
      createWarningNotification({
        account_id: accountId,
        title,
        message,
        entity_type: "system",
        entity_id: "orphan-cleanup",
        metadata: {
          totalOrphans: params.totalOrphans,
          deletedCount: params.deletedCount,
          failedCount: params.failedCount,
          priority: NotificationPriority.NORMAL,
        },
      })
    );
  }
}

/**
 * Notify admins of system startup/shutdown events
 */
export async function notifySystemEvent(params: {
  event: "startup" | "shutdown" | "error" | "maintenance";
  message: string;
  language?: string;
}): Promise<void> {
  const lang = params.language || "en";
  const title = translateError(`notification.system_${params.event}_title`, lang);

  await notifyAdmins(accountId =>
    createInfoNotification({
      account_id: accountId,
      title,
      message: params.message,
      entity_type: "system",
      entity_id: `system-${params.event}`,
      metadata: {
        event: params.event,
        timestamp: new Date().toISOString(),
        priority:
          params.event === "error" ? NotificationPriority.HIGH : NotificationPriority.NORMAL,
      },
    })
  );
}

// ============================================================================
// Appointment/Booking Notifications
// ============================================================================

/**
 * Notify about appointment booking
 */
export async function notifyAppointmentBooked(params: {
  accountId: string;
  studentName: string;
  appointmentType: string;
  appointmentDate: string;
  appointmentTime: string;
  instructorName?: string;
  appointmentId: string;
  language?: string;
}): Promise<void> {
  const lang = params.language || "en";
  const title = translateSuccess("notification.appointment_booked_title", lang);
  const message = translateSuccess("notification.appointment_booked_message", lang, {
    studentName: params.studentName,
    type: params.appointmentType,
    date: params.appointmentDate,
    time: params.appointmentTime,
  });

  try {
    await createNotification({
      account_id: params.accountId,
      type: NotificationType.APPOINTMENT,
      title,
      message,
      priority: NotificationPriority.NORMAL,
      entity_type: "appointment",
      entity_id: params.appointmentId,
      action_url: `/fs-manager/calendar?date=${encodeURIComponent(params.appointmentDate)}&appointmentId=${params.appointmentId}`,
      metadata: {
        studentName: params.studentName,
        appointmentType: params.appointmentType,
        appointmentDate: params.appointmentDate,
        appointmentTime: params.appointmentTime,
        instructorName: params.instructorName,
      },
    });
  } catch (error) {
    console.error("Failed to send appointment booked notification:", error);
  }
}

/**
 * Notify about appointment cancellation
 */
export async function notifyAppointmentCancelled(params: {
  accountId: string;
  studentName: string;
  appointmentType: string;
  appointmentDate: string;
  appointmentTime: string;
  reason?: string;
  refunded?: boolean;
  refundAmount?: number;
  appointmentId: string;
  language?: string;
}): Promise<void> {
  const lang = params.language || "en";
  const title = translateError("notification.appointment_cancelled_title", lang);
  const message = translateError("notification.appointment_cancelled_message", lang, {
    studentName: params.studentName,
    type: params.appointmentType,
    date: params.appointmentDate,
    time: params.appointmentTime,
  });

  try {
    await createNotification({
      account_id: params.accountId,
      type: NotificationType.APPOINTMENT,
      title,
      message,
      priority: NotificationPriority.HIGH,
      entity_type: "appointment",
      entity_id: params.appointmentId,
      action_url: `/fs-manager/calendar?date=${encodeURIComponent(params.appointmentDate)}&appointmentId=${params.appointmentId}`,
      metadata: {
        studentName: params.studentName,
        appointmentType: params.appointmentType,
        appointmentDate: params.appointmentDate,
        appointmentTime: params.appointmentTime,
        reason: params.reason,
        refunded: params.refunded,
        refundAmount: params.refundAmount,
      },
    });
  } catch (error) {
    console.error("Failed to send appointment cancelled notification:", error);
  }
}

/**
 * Notify about appointment completion
 */
export async function notifyAppointmentCompleted(params: {
  accountId: string;
  studentName: string;
  appointmentType: string;
  appointmentDate: string;
  appointmentId: string;
  language?: string;
}): Promise<void> {
  const lang = params.language || "en";
  const title = translateSuccess("notification.appointment_completed_title", lang);
  const message = translateSuccess("notification.appointment_completed_message", lang, {
    studentName: params.studentName,
    type: params.appointmentType,
    date: params.appointmentDate,
  });

  try {
    await createNotification({
      account_id: params.accountId,
      type: NotificationType.APPOINTMENT,
      title,
      message,
      priority: NotificationPriority.NORMAL,
      entity_type: "appointment",
      entity_id: params.appointmentId,
      action_url: `/fs-manager/calendar?date=${encodeURIComponent(params.appointmentDate)}&appointmentId=${params.appointmentId}`,
      metadata: {
        studentName: params.studentName,
        appointmentType: params.appointmentType,
        appointmentDate: params.appointmentDate,
      },
    });
  } catch (error) {
    console.error("Failed to send appointment completed notification:", error);
  }
}

// ============================================================================
// Lesson Notifications
// ============================================================================

/**
 * Notify about lesson scheduled
 */
export async function notifyLessonScheduled(params: {
  accountId: string;
  lessonDescription?: string;
  lessonDate: string;
  lessonTime: string;
  instructorName?: string;
  lessonId: string;
  language?: string;
}): Promise<void> {
  const lang = params.language || "en";
  const title = translateSuccess("notification.lesson_scheduled_title", lang);
  const message = translateSuccess("notification.lesson_scheduled_message", lang, {
    description: params.lessonDescription || "Theory Lesson",
    date: params.lessonDate,
    time: params.lessonTime,
  });

  try {
    await createNotification({
      account_id: params.accountId,
      type: NotificationType.COURSE,
      title,
      message,
      priority: NotificationPriority.NORMAL,
      entity_type: "lesson",
      entity_id: params.lessonId,
      action_url: `/fs-manager/course-planner`,
      metadata: {
        lessonDescription: params.lessonDescription,
        lessonDate: params.lessonDate,
        lessonTime: params.lessonTime,
        instructorName: params.instructorName,
      },
    });
  } catch (error) {
    console.error("Failed to send lesson scheduled notification:", error);
  }
}

/**
 * Notify about lesson completion
 */
export async function notifyLessonCompleted(params: {
  accountId: string;
  lessonDescription?: string;
  lessonDate: string;
  studentName: string;
  lessonId: string;
  language?: string;
}): Promise<void> {
  const lang = params.language || "en";
  const title = translateSuccess("notification.lesson_completed_title", lang);
  const message = translateSuccess("notification.lesson_completed_message", lang, {
    description: params.lessonDescription || "Theory Lesson",
    date: params.lessonDate,
    studentName: params.studentName,
  });

  try {
    await createNotification({
      account_id: params.accountId,
      type: NotificationType.COURSE,
      title,
      message,
      priority: NotificationPriority.NORMAL,
      entity_type: "lesson",
      entity_id: params.lessonId,
      action_url: `/fs-manager/course-planner`,
      metadata: {
        lessonDescription: params.lessonDescription,
        lessonDate: params.lessonDate,
        studentName: params.studentName,
      },
    });
  } catch (error) {
    console.error("Failed to send lesson completed notification:", error);
  }
}

// ============================================================================
// Payment/Credit Notifications
// ============================================================================

/**
 * Notify about credit transaction
 */
export async function notifyCreditTransaction(params: {
  accountId: string;
  studentName: string;
  amount: number;
  currency: string;
  transactionType: "credit" | "debit";
  reason?: string;
  transactionId: string;
  language?: string;
}): Promise<void> {
  const lang = params.language || "en";
  const isCredit = params.transactionType === "credit";
  const title = isCredit
    ? translateSuccess("notification.credit_added_title", lang)
    : translateError("notification.credit_deducted_title", lang);
  const message = isCredit
    ? translateSuccess("notification.credit_added_message", lang, {
        amount: params.amount,
        currency: params.currency,
        studentName: params.studentName,
      })
    : translateError("notification.credit_deducted_message", lang, {
        amount: params.amount,
        currency: params.currency,
        studentName: params.studentName,
        reason: params.reason || "Service charge",
      });

  try {
    await createNotification({
      account_id: params.accountId,
      type: NotificationType.PAYMENT,
      title,
      message,
      priority: NotificationPriority.NORMAL,
      entity_type: "credit_transaction",
      entity_id: params.transactionId,
      action_url: `/fs-manager/finsuite/invoices`,
      metadata: {
        studentName: params.studentName,
        amount: params.amount,
        currency: params.currency,
        transactionType: params.transactionType,
        reason: params.reason,
      },
    });
  } catch (error) {
    console.error("Failed to send credit transaction notification:", error);
  }
}

// ============================================================================
// Progress Update Notifications
// ============================================================================

/**
 * Notify about training progress update
 */
export async function notifyProgressUpdate(params: {
  accountId: string;
  studentName: string;
  progressType: "theory" | "practical" | "overall";
  completedUnits: number;
  totalUnits: number;
  studentId: string;
  language?: string;
}): Promise<void> {
  const lang = params.language || "en";
  const title = translateSuccess("notification.progress_update_title", lang);
  const message = translateSuccess("notification.progress_update_message", lang, {
    studentName: params.studentName,
    progressType: params.progressType,
    completed: params.completedUnits,
    total: params.totalUnits,
  });

  try {
    await createNotification({
      account_id: params.accountId,
      type: NotificationType.COURSE,
      title,
      message,
      priority: NotificationPriority.LOW,
      entity_type: "student",
      entity_id: params.studentId,
      action_url: `/fs-manager/students/${params.studentId}`,
      metadata: {
        studentName: params.studentName,
        progressType: params.progressType,
        completedUnits: params.completedUnits,
        totalUnits: params.totalUnits,
      },
    });
  } catch (error) {
    console.error("Failed to send progress update notification:", error);
  }
}

// ============================================================================
// Attendance Notifications
// ============================================================================

/**
 * Notify about attendance confirmation (signature received)
 */
export async function notifyAttendanceSigned(params: {
  accountId: string;
  studentName: string;
  lessonDescription?: string;
  lessonDate: string;
  attendanceId: string;
  language?: string;
}): Promise<void> {
  const lang = params.language || "en";
  const title = translateSuccess("notification.attendance_signed_title", lang);
  const message = translateSuccess("notification.attendance_signed_message", lang, {
    studentName: params.studentName,
    description: params.lessonDescription || "Theory Lesson",
    date: params.lessonDate,
  });

  try {
    await createNotification({
      account_id: params.accountId,
      type: NotificationType.SUCCESS,
      title,
      message,
      priority: NotificationPriority.NORMAL,
      entity_type: "attendance",
      entity_id: params.attendanceId,
      action_url: `/fs-manager/course-planner`,
      metadata: {
        studentName: params.studentName,
        lessonDescription: params.lessonDescription,
        lessonDate: params.lessonDate,
      },
    });
  } catch (error) {
    console.error("Failed to send attendance signed notification:", error);
  }
}
