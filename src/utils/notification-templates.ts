import { NotificationType, NotificationPriority } from "@prisma/client";
import { CreateNotificationData } from "@/services/notification-service.js";
import { translateError, translateSuccess } from "./translate.js";

interface NotificationTemplateParams {
  account_id: string;
  language?: string;
  entity_type?: string;
  entity_id?: string;
  action_url?: string;
  metadata?: Record<string, any>;
  [key: string]: any; // For template-specific parameters
}

/**
 * Document generation failure notification
 */
export function createDocumentGenerationFailureNotification(
  params: NotificationTemplateParams & {
    studentName: string;
    templateName: string;
    errorMessage?: string;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateError("notification.document_generation_failed_title", lang);
  const message = translateError("notification.document_generation_failed_message", lang, {
    studentName: params.studentName,
    templateName: params.templateName,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.ERROR,
    title,
    message,
    priority: NotificationPriority.HIGH,
    entity_type: "document",
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: {
      studentName: params.studentName,
      templateName: params.templateName,
      errorMessage: params.errorMessage,
    },
  };
}

/**
 * Document generation success notification
 */
export function createDocumentGenerationSuccessNotification(
  params: NotificationTemplateParams & {
    studentName: string;
    documentCount: number;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateSuccess("notification.documents_generated_title", lang);
  const message = translateSuccess("notification.documents_generated_message", lang, {
    studentName: params.studentName,
    count: params.documentCount,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.SUCCESS,
    title,
    message,
    priority: NotificationPriority.NORMAL,
    entity_type: "document",
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: {
      studentName: params.studentName,
      documentCount: params.documentCount,
    },
  };
}

/**
 * Student registration notification
 */
export function createStudentRegistrationNotification(
  params: NotificationTemplateParams & {
    studentName: string;
    studentId: string;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateSuccess("notification.student_registered_title", lang);
  const message = translateSuccess("notification.student_registered_message", lang, {
    studentName: params.studentName,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.STUDENT,
    title,
    message,
    priority: NotificationPriority.NORMAL,
    entity_type: "student",
    entity_id: params.studentId,
    action_url: params.action_url || `/fs-manager/fahrschueler/${params.studentId}`,
    metadata: {
      studentName: params.studentName,
    },
  };
}

/**
 * Appointment reminder notification
 */
export function createAppointmentReminderNotification(
  params: NotificationTemplateParams & {
    appointmentDate: string;
    appointmentTime: string;
    studentName: string;
    instructorName?: string;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateError("notification.appointment_reminder_title", lang);
  const message = translateError("notification.appointment_reminder_message", lang, {
    date: params.appointmentDate,
    time: params.appointmentTime,
    studentName: params.studentName,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.APPOINTMENT,
    title,
    message,
    priority: NotificationPriority.HIGH,
    entity_type: "appointment",
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: {
      appointmentDate: params.appointmentDate,
      appointmentTime: params.appointmentTime,
      studentName: params.studentName,
      instructorName: params.instructorName,
    },
  };
}

/**
 * Payment received notification
 */
export function createPaymentReceivedNotification(
  params: NotificationTemplateParams & {
    amount: number;
    currency: string;
    studentName: string;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateSuccess("notification.payment_received_title", lang);
  const message = translateSuccess("notification.payment_received_message", lang, {
    amount: params.amount,
    currency: params.currency,
    studentName: params.studentName,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.PAYMENT,
    title,
    message,
    priority: NotificationPriority.NORMAL,
    entity_type: "payment",
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: {
      amount: params.amount,
      currency: params.currency,
      studentName: params.studentName,
    },
  };
}

/**
 * Payment due notification
 */
export function createPaymentDueNotification(
  params: NotificationTemplateParams & {
    amount: number;
    currency: string;
    dueDate: string;
    studentName: string;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateError("notification.payment_due_title", lang);
  const message = translateError("notification.payment_due_message", lang, {
    amount: params.amount,
    currency: params.currency,
    dueDate: params.dueDate,
    studentName: params.studentName,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.WARNING,
    title,
    message,
    priority: NotificationPriority.HIGH,
    entity_type: "payment",
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: {
      amount: params.amount,
      currency: params.currency,
      dueDate: params.dueDate,
      studentName: params.studentName,
    },
  };
}

/**
 * Exam scheduled notification
 */
export function createExamScheduledNotification(
  params: NotificationTemplateParams & {
    examType: string;
    examDate: string;
    examTime: string;
    studentName: string;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateSuccess("notification.exam_scheduled_title", lang);
  const message = translateSuccess("notification.exam_scheduled_message", lang, {
    examType: params.examType,
    date: params.examDate,
    time: params.examTime,
    studentName: params.studentName,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.EXAM,
    title,
    message,
    priority: NotificationPriority.HIGH,
    entity_type: "exam",
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: {
      examType: params.examType,
      examDate: params.examDate,
      examTime: params.examTime,
      studentName: params.studentName,
    },
  };
}

/**
 * Course completed notification
 */
export function createCourseCompletedNotification(
  params: NotificationTemplateParams & {
    courseName: string;
    studentName: string;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateSuccess("notification.course_completed_title", lang);
  const message = translateSuccess("notification.course_completed_message", lang, {
    courseName: params.courseName,
    studentName: params.studentName,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.COURSE,
    title,
    message,
    priority: NotificationPriority.NORMAL,
    entity_type: "course",
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: {
      courseName: params.courseName,
      studentName: params.studentName,
    },
  };
}

/**
 * System maintenance notification
 */
export function createSystemMaintenanceNotification(
  params: NotificationTemplateParams & {
    maintenanceDate: string;
    maintenanceTime: string;
    duration: string;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateError("notification.system_maintenance_title", lang);
  const message = translateError("notification.system_maintenance_message", lang, {
    date: params.maintenanceDate,
    time: params.maintenanceTime,
    duration: params.duration,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.SYSTEM,
    title,
    message,
    priority: NotificationPriority.HIGH,
    entity_type: "system",
    metadata: {
      maintenanceDate: params.maintenanceDate,
      maintenanceTime: params.maintenanceTime,
      duration: params.duration,
    },
  };
}

/**
 * Generic info notification
 */
export function createInfoNotification(
  params: NotificationTemplateParams & {
    title: string;
    message: string;
  }
): CreateNotificationData {
  return {
    account_id: params.account_id,
    type: NotificationType.INFO,
    title: params.title,
    message: params.message,
    priority: params.metadata?.priority || NotificationPriority.NORMAL,
    entity_type: params.entity_type,
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: params.metadata,
  };
}

/**
 * Generic error notification
 */
export function createErrorNotification(
  params: NotificationTemplateParams & {
    title: string;
    message: string;
  }
): CreateNotificationData {
  return {
    account_id: params.account_id,
    type: NotificationType.ERROR,
    title: params.title,
    message: params.message,
    priority: params.metadata?.priority || NotificationPriority.HIGH,
    entity_type: params.entity_type,
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: params.metadata,
  };
}

/**
 * Generic success notification
 */
export function createSuccessNotification(
  params: NotificationTemplateParams & {
    title: string;
    message: string;
  }
): CreateNotificationData {
  return {
    account_id: params.account_id,
    type: NotificationType.SUCCESS,
    title: params.title,
    message: params.message,
    priority: params.metadata?.priority || NotificationPriority.NORMAL,
    entity_type: params.entity_type,
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: params.metadata,
  };
}

/**
 * Generic warning notification
 */
export function createWarningNotification(
  params: NotificationTemplateParams & {
    title: string;
    message: string;
  }
): CreateNotificationData {
  return {
    account_id: params.account_id,
    type: NotificationType.WARNING,
    title: params.title,
    message: params.message,
    priority: params.metadata?.priority || NotificationPriority.HIGH,
    entity_type: params.entity_type,
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: params.metadata,
  };
}

// ============================================
// CRITICAL ADMIN NOTIFICATIONS (NON-NEGOTIABLE)
// ============================================

/**
 * Critical system error notification
 * Used for system-level errors that require immediate admin attention
 */
export function createSystemErrorNotification(
  params: NotificationTemplateParams & {
    errorType: string;
    errorMessage: string;
    stackTrace?: string;
    affectedResource?: string;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateError("notification.system_error_title", lang);
  const message = translateError("notification.system_error_message", lang, {
    errorType: params.errorType,
    errorMessage: params.errorMessage,
    affectedResource: params.affectedResource || "System",
  });

  return {
    account_id: params.account_id,
    type: NotificationType.ERROR,
    title,
    message,
    priority: NotificationPriority.URGENT,
    entity_type: "system",
    entity_id: params.entity_id,
    action_url: params.action_url || "/admin/system/logs",
    metadata: {
      errorType: params.errorType,
      errorMessage: params.errorMessage,
      stackTrace: params.stackTrace,
      affectedResource: params.affectedResource,
      timestamp: new Date().toISOString(),
    },
  };
}

/**
 * Scheduled job failure notification
 * Used when cron jobs or scheduled tasks fail
 */
export function createJobFailureNotification(
  params: NotificationTemplateParams & {
    jobName: string;
    errorMessage: string;
    nextRunTime?: string;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateError("notification.job_failure_title", lang);
  const message = translateError("notification.job_failure_message", lang, {
    jobName: params.jobName,
    errorMessage: params.errorMessage,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.ERROR,
    title,
    message,
    priority: NotificationPriority.HIGH,
    entity_type: "job",
    entity_id: params.entity_id,
    action_url: params.action_url || "/admin/system/jobs",
    metadata: {
      jobName: params.jobName,
      errorMessage: params.errorMessage,
      nextRunTime: params.nextRunTime,
      failedAt: new Date().toISOString(),
    },
  };
}

/**
 * Audit security alert notification
 * Used for suspicious activity or unauthorized access attempts
 */
export function createSecurityAlertNotification(
  params: NotificationTemplateParams & {
    alertType: string;
    description: string;
    ipAddress?: string;
    userAgent?: string;
    affectedAccountId?: string;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateError("notification.security_alert_title", lang);
  const message = translateError("notification.security_alert_message", lang, {
    alertType: params.alertType,
    description: params.description,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.WARNING,
    title,
    message,
    priority: NotificationPriority.URGENT,
    entity_type: "security",
    entity_id: params.entity_id,
    action_url: params.action_url || "/admin/audit-logs",
    metadata: {
      alertType: params.alertType,
      description: params.description,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      affectedAccountId: params.affectedAccountId,
      detectedAt: new Date().toISOString(),
    },
  };
}

/**
 * Bulk operation completion notification
 * Used when bulk operations complete (success or partial failure)
 */
export function createBulkOperationNotification(
  params: NotificationTemplateParams & {
    operationType: string;
    totalRecords: number;
    successCount: number;
    failureCount: number;
    entityType: string;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const isSuccess = params.failureCount === 0;
  const title = isSuccess
    ? translateSuccess("notification.bulk_operation_success_title", lang)
    : translateError("notification.bulk_operation_partial_failure_title", lang);

  const message = isSuccess
    ? translateSuccess("notification.bulk_operation_success_message", lang, {
        operationType: params.operationType,
        successCount: params.successCount,
        entityType: params.entityType,
      })
    : translateError("notification.bulk_operation_partial_failure_message", lang, {
        operationType: params.operationType,
        successCount: params.successCount,
        failureCount: params.failureCount,
        entityType: params.entityType,
      });

  return {
    account_id: params.account_id,
    type: isSuccess ? NotificationType.SUCCESS : NotificationType.WARNING,
    title,
    message,
    priority: isSuccess ? NotificationPriority.NORMAL : NotificationPriority.HIGH,
    entity_type: params.entityType.toLowerCase(),
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: {
      operationType: params.operationType,
      totalRecords: params.totalRecords,
      successCount: params.successCount,
      failureCount: params.failureCount,
      entityType: params.entityType,
      completedAt: new Date().toISOString(),
    },
  };
}

/**
 * Payment processing failure notification
 * Used when payment/invoice processing fails and requires admin intervention
 */
export function createPaymentProcessingFailureNotification(
  params: NotificationTemplateParams & {
    paymentId: string;
    studentName?: string;
    amount: number;
    currency: string;
    errorMessage: string;
    paymentMethod?: string;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateError("notification.payment_processing_failure_title", lang);
  const message = translateError("notification.payment_processing_failure_message", lang, {
    paymentId: params.paymentId,
    studentName: params.studentName || "Unknown",
    amount: params.amount,
    currency: params.currency,
    errorMessage: params.errorMessage,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.ERROR,
    title,
    message,
    priority: NotificationPriority.HIGH,
    entity_type: "payment",
    entity_id: params.paymentId,
    action_url: params.action_url || `/payments/${params.paymentId}`,
    metadata: {
      paymentId: params.paymentId,
      studentName: params.studentName,
      amount: params.amount,
      currency: params.currency,
      errorMessage: params.errorMessage,
      paymentMethod: params.paymentMethod,
      failedAt: new Date().toISOString(),
    },
  };
}

// ============================================
// APPOINTMENT NOTIFICATIONS
// ============================================

/**
 * Appointment created notification
 * Used when a new appointment is successfully scheduled
 */
export function createAppointmentCreatedNotification(
  params: NotificationTemplateParams & {
    appointmentType: string;
    studentName: string;
    appointmentDate: string;
    appointmentTime: string;
    instructorName?: string;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateSuccess("notification.appointment_created_title", lang);
  const message = translateSuccess("notification.appointment_created_message", lang, {
    appointmentType: params.appointmentType,
    studentName: params.studentName,
    date: params.appointmentDate,
    time: params.appointmentTime,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.APPOINTMENT,
    title,
    message,
    priority: NotificationPriority.NORMAL,
    entity_type: "appointment",
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: {
      appointmentType: params.appointmentType,
      studentName: params.studentName,
      appointmentDate: params.appointmentDate,
      appointmentTime: params.appointmentTime,
      instructorName: params.instructorName,
    },
  };
}

/**
 * Appointment cancelled notification
 * Used when an appointment is cancelled
 */
export function createAppointmentCancelledNotification(
  params: NotificationTemplateParams & {
    appointmentType: string;
    studentName: string;
    appointmentDate: string;
    appointmentTime: string;
    cancelledBy?: string;
    reason?: string;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateSuccess("notification.appointment_cancelled_title", lang);
  const message = translateSuccess("notification.appointment_cancelled_message", lang, {
    appointmentType: params.appointmentType,
    studentName: params.studentName,
    date: params.appointmentDate,
    time: params.appointmentTime,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.APPOINTMENT,
    title,
    message,
    priority: NotificationPriority.HIGH,
    entity_type: "appointment",
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: {
      appointmentType: params.appointmentType,
      studentName: params.studentName,
      appointmentDate: params.appointmentDate,
      appointmentTime: params.appointmentTime,
      cancelledBy: params.cancelledBy,
      reason: params.reason,
    },
  };
}

/**
 * Appointment completed notification
 * Used when an appointment is successfully completed
 */
export function createAppointmentCompletedNotification(
  params: NotificationTemplateParams & {
    appointmentType: string;
    studentName: string;
    appointmentDate: string;
    duration?: number;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateSuccess("notification.appointment_completed_title", lang);
  const message = translateSuccess("notification.appointment_completed_message", lang, {
    appointmentType: params.appointmentType,
    studentName: params.studentName,
    date: params.appointmentDate,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.APPOINTMENT,
    title,
    message,
    priority: NotificationPriority.NORMAL,
    entity_type: "appointment",
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: {
      appointmentType: params.appointmentType,
      studentName: params.studentName,
      appointmentDate: params.appointmentDate,
      duration: params.duration,
    },
  };
}

// ============================================
// LESSON NOTIFICATIONS
// ============================================

/**
 * Lesson scheduled notification
 * Used when a new lesson is scheduled
 */
export function createLessonScheduledNotification(
  params: NotificationTemplateParams & {
    lessonType: string;
    studentName: string;
    lessonDate: string;
    lessonTime: string;
    instructorName?: string;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateSuccess("notification.lesson_scheduled_title", lang);
  const message = translateSuccess("notification.lesson_scheduled_message", lang, {
    lessonType: params.lessonType,
    studentName: params.studentName,
    date: params.lessonDate,
    time: params.lessonTime,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.APPOINTMENT,
    title,
    message,
    priority: NotificationPriority.NORMAL,
    entity_type: "lesson",
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: {
      lessonType: params.lessonType,
      studentName: params.studentName,
      lessonDate: params.lessonDate,
      lessonTime: params.lessonTime,
      instructorName: params.instructorName,
    },
  };
}

/**
 * Lesson rescheduled notification
 * Used when a lesson is rescheduled
 */
export function createLessonRescheduledNotification(
  params: NotificationTemplateParams & {
    lessonType: string;
    studentName: string;
    oldDate: string;
    newDate: string;
    newTime: string;
    reason?: string;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateSuccess("notification.lesson_rescheduled_title", lang);
  const message = translateSuccess("notification.lesson_rescheduled_message", lang, {
    lessonType: params.lessonType,
    studentName: params.studentName,
    oldDate: params.oldDate,
    newDate: params.newDate,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.APPOINTMENT,
    title,
    message,
    priority: NotificationPriority.HIGH,
    entity_type: "lesson",
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: {
      lessonType: params.lessonType,
      studentName: params.studentName,
      oldDate: params.oldDate,
      newDate: params.newDate,
      newTime: params.newTime,
      reason: params.reason,
    },
  };
}

// ============================================
// ATTENDANCE NOTIFICATIONS
// ============================================

/**
 * Attendance signed notification
 * Used when attendance is confirmed with a signature
 */
export function createAttendanceSignedNotification(
  params: NotificationTemplateParams & {
    lessonType: string;
    lessonDate: string;
    studentName?: string;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateSuccess("notification.attendance_signed_title", lang);
  const message = translateSuccess("notification.attendance_signed_message", lang, {
    lessonType: params.lessonType,
    date: params.lessonDate,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.SUCCESS,
    title,
    message,
    priority: NotificationPriority.NORMAL,
    entity_type: "attendance",
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: {
      lessonType: params.lessonType,
      lessonDate: params.lessonDate,
      studentName: params.studentName,
    },
  };
}

// ============================================
// CREDIT/PAYMENT NOTIFICATIONS
// ============================================

/**
 * Credit top-up notification
 * Used when credit is added to a student account
 */
export function createCreditTopupNotification(
  params: NotificationTemplateParams & {
    amount: number;
    currency: string;
    studentName: string;
    newBalance?: number;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateSuccess("notification.credit_topup_title", lang);
  const message = translateSuccess("notification.credit_topup_message", lang, {
    amount: params.amount,
    currency: params.currency,
    studentName: params.studentName,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.PAYMENT,
    title,
    message,
    priority: NotificationPriority.NORMAL,
    entity_type: "credit",
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: {
      amount: params.amount,
      currency: params.currency,
      studentName: params.studentName,
      newBalance: params.newBalance,
    },
  };
}

/**
 * Credit deduction notification
 * Used when credit is deducted from a student account
 */
export function createCreditDeductionNotification(
  params: NotificationTemplateParams & {
    amount: number;
    currency: string;
    studentName: string;
    reason: string;
    newBalance?: number;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateSuccess("notification.credit_deduction_title", lang);
  const message = translateSuccess("notification.credit_deduction_message", lang, {
    amount: params.amount,
    currency: params.currency,
    studentName: params.studentName,
    reason: params.reason,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.PAYMENT,
    title,
    message,
    priority: NotificationPriority.NORMAL,
    entity_type: "credit",
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: {
      amount: params.amount,
      currency: params.currency,
      studentName: params.studentName,
      reason: params.reason,
      newBalance: params.newBalance,
    },
  };
}

// ============================================
// DOCUMENT NOTIFICATIONS
// ============================================

/**
 * Document signed notification
 * Used when a document is signed by a student or instructor
 */
export function createDocumentSignedNotification(
  params: NotificationTemplateParams & {
    documentName: string;
    signerName: string;
    signedAt?: string;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateSuccess("notification.document_signed_title", lang);
  const message = translateSuccess("notification.document_signed_message", lang, {
    documentName: params.documentName,
    signerName: params.signerName,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.SUCCESS,
    title,
    message,
    priority: NotificationPriority.NORMAL,
    entity_type: "document",
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: {
      documentName: params.documentName,
      signerName: params.signerName,
      signedAt: params.signedAt || new Date().toISOString(),
    },
  };
}

// ============================================
// PROGRESS NOTIFICATIONS
// ============================================

/**
 * Training progress update notification
 * Used when a student completes a milestone or significant progress update
 */
export function createProgressUpdateNotification(
  params: NotificationTemplateParams & {
    studentName: string;
    milestone: string;
    percentComplete: number;
    courseId?: string;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateSuccess("notification.progress_update_title", lang);
  const message = translateSuccess("notification.progress_update_message", lang, {
    studentName: params.studentName,
    milestone: params.milestone,
    percentComplete: params.percentComplete,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.INFO,
    title,
    message,
    priority: NotificationPriority.NORMAL,
    entity_type: "progress",
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: {
      studentName: params.studentName,
      milestone: params.milestone,
      percentComplete: params.percentComplete,
      courseId: params.courseId,
    },
  };
}

// ============================================
// FILE OPERATION NOTIFICATIONS
// ============================================

/**
 * File cleanup error notification
 * Used when file cleanup/deletion fails
 */
export function createFileCleanupErrorNotification(
  params: NotificationTemplateParams & {
    fileName: string;
    operation: string;
    errorMessage: string;
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateError("notification.file_operation_error_title", lang);
  const message = translateError("notification.file_operation_error_message", lang, {
    fileName: params.fileName,
    operation: params.operation,
    error: params.errorMessage,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.ERROR,
    title,
    message,
    priority: NotificationPriority.HIGH,
    entity_type: "file",
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: {
      fileName: params.fileName,
      operation: params.operation,
      errorMessage: params.errorMessage,
      occurredAt: new Date().toISOString(),
    },
  };
}

/**
 * Orphan cleanup partial failure notification
 * Used when orphan file cleanup has some failures
 */
export function createOrphanCleanupPartialNotification(
  params: NotificationTemplateParams & {
    totalFiles: number;
    deletedCount: number;
    failedCount: number;
    failedFiles?: string[];
  }
): CreateNotificationData {
  const lang = params.language || "en";
  const title = translateError("notification.orphan_cleanup_partial_title", lang);
  const message = translateError("notification.orphan_cleanup_partial_message", lang, {
    total: params.totalFiles,
    deleted: params.deletedCount,
    failed: params.failedCount,
  });

  return {
    account_id: params.account_id,
    type: NotificationType.WARNING,
    title,
    message,
    priority: NotificationPriority.HIGH,
    entity_type: "file",
    entity_id: params.entity_id,
    action_url: params.action_url,
    metadata: {
      totalFiles: params.totalFiles,
      deletedCount: params.deletedCount,
      failedCount: params.failedCount,
      failedFiles: params.failedFiles,
      completedAt: new Date().toISOString(),
    },
  };
}
