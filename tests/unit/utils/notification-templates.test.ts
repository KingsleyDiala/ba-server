import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { NotificationType, NotificationPriority } from "@prisma/client";

// Mock the translate utility
jest.unstable_mockModule("../../../src/utils/translate.js", () => ({
  __esModule: true,
  translateError: jest.fn((key: string, _lang: string, params?: Record<string, any>) => {
    // Simulate translation by returning a formatted string with params
    if (params) {
      let result = key;
      Object.entries(params).forEach(([k, v]) => {
        result = `${result} [${k}=${v}]`;
      });
      return result;
    }
    return key;
  }),
  translateSuccess: jest.fn((key: string, _lang: string, params?: Record<string, any>) => {
    if (params) {
      let result = key;
      Object.entries(params).forEach(([k, v]) => {
        result = `${result} [${k}=${v}]`;
      });
      return result;
    }
    return key;
  }),
}));

describe("Notification Templates", () => {
  let templates: typeof import("../../../src/utils/notification-templates.js");

  beforeEach(async () => {
    jest.clearAllMocks();
    templates = await import("../../../src/utils/notification-templates.js");
  });

  describe("createDocumentGenerationFailureNotification", () => {
    it("should create error notification with correct type and priority", () => {
      const result = templates.createDocumentGenerationFailureNotification({
        account_id: "account-123",
        studentName: "John Doe",
        templateName: "Training Contract",
        errorMessage: "Template parsing error",
      });

      expect(result.account_id).toBe("account-123");
      expect(result.type).toBe(NotificationType.ERROR);
      expect(result.priority).toBe(NotificationPriority.HIGH);
      expect(result.entity_type).toBe("document");
      expect(result.metadata).toEqual({
        studentName: "John Doe",
        templateName: "Training Contract",
        errorMessage: "Template parsing error",
      });
    });

    it("should use English as default language", () => {
      const result = templates.createDocumentGenerationFailureNotification({
        account_id: "account-123",
        studentName: "Max Mustermann",
        templateName: "Datenschutz",
      });

      expect(result.title).toContain("notification.document_generation_failed_title");
    });

    it("should use provided language", () => {
      const result = templates.createDocumentGenerationFailureNotification({
        account_id: "account-123",
        language: "de",
        studentName: "Max Mustermann",
        templateName: "Datenschutz",
      });

      expect(result.message).toContain("Max Mustermann");
      expect(result.message).toContain("Datenschutz");
    });
  });

  describe("createDocumentGenerationSuccessNotification", () => {
    it("should create success notification", () => {
      const result = templates.createDocumentGenerationSuccessNotification({
        account_id: "account-123",
        studentName: "John Doe",
        documentCount: 3,
      });

      expect(result.type).toBe(NotificationType.SUCCESS);
      expect(result.priority).toBe(NotificationPriority.NORMAL);
      expect(result.metadata?.documentCount).toBe(3);
    });
  });

  describe("createStudentRegistrationNotification", () => {
    it("should create student notification with action URL", () => {
      const result = templates.createStudentRegistrationNotification({
        account_id: "account-123",
        studentName: "Jane Smith",
        studentId: "student-456",
      });

      expect(result.type).toBe(NotificationType.STUDENT);
      expect(result.entity_type).toBe("student");
      expect(result.entity_id).toBe("student-456");
      expect(result.action_url).toBe("/fs-manager/fahrschueler/student-456");
    });

    it("should use custom action URL when provided", () => {
      const result = templates.createStudentRegistrationNotification({
        account_id: "account-123",
        studentName: "Jane Smith",
        studentId: "student-456",
        action_url: "/custom/url",
      });

      expect(result.action_url).toBe("/custom/url");
    });
  });

  describe("createAppointmentReminderNotification", () => {
    it("should create high priority appointment notification", () => {
      const result = templates.createAppointmentReminderNotification({
        account_id: "account-123",
        appointmentDate: "2024-03-15",
        appointmentTime: "14:00",
        studentName: "John Doe",
        instructorName: "Max Lehrer",
      });

      expect(result.type).toBe(NotificationType.APPOINTMENT);
      expect(result.priority).toBe(NotificationPriority.HIGH);
      expect(result.metadata?.instructorName).toBe("Max Lehrer");
    });
  });

  describe("createPaymentReceivedNotification", () => {
    it("should create payment notification with amount details", () => {
      const result = templates.createPaymentReceivedNotification({
        account_id: "account-123",
        amount: 150.5,
        currency: "EUR",
        studentName: "John Doe",
      });

      expect(result.type).toBe(NotificationType.PAYMENT);
      expect(result.priority).toBe(NotificationPriority.NORMAL);
      expect(result.metadata?.amount).toBe(150.5);
      expect(result.metadata?.currency).toBe("EUR");
    });
  });

  describe("createPaymentDueNotification", () => {
    it("should create high priority warning notification", () => {
      const result = templates.createPaymentDueNotification({
        account_id: "account-123",
        amount: 250,
        currency: "EUR",
        dueDate: "2024-03-30",
        studentName: "John Doe",
      });

      expect(result.type).toBe(NotificationType.WARNING);
      expect(result.priority).toBe(NotificationPriority.HIGH);
      expect(result.metadata?.dueDate).toBe("2024-03-30");
    });
  });

  describe("createExamScheduledNotification", () => {
    it("should create exam notification with all details", () => {
      const result = templates.createExamScheduledNotification({
        account_id: "account-123",
        examType: "Theoretical",
        examDate: "2024-04-01",
        examTime: "10:00",
        studentName: "John Doe",
      });

      expect(result.type).toBe(NotificationType.EXAM);
      expect(result.priority).toBe(NotificationPriority.HIGH);
      expect(result.metadata?.examType).toBe("Theoretical");
    });
  });

  describe("createCourseCompletedNotification", () => {
    it("should create course completion notification", () => {
      const result = templates.createCourseCompletedNotification({
        account_id: "account-123",
        courseName: "First Aid Course",
        studentName: "John Doe",
      });

      expect(result.type).toBe(NotificationType.COURSE);
      expect(result.priority).toBe(NotificationPriority.NORMAL);
      expect(result.metadata?.courseName).toBe("First Aid Course");
    });
  });

  describe("createSystemMaintenanceNotification", () => {
    it("should create system notification with duration", () => {
      const result = templates.createSystemMaintenanceNotification({
        account_id: "account-123",
        maintenanceDate: "2024-03-20",
        maintenanceTime: "02:00",
        duration: "2 hours",
      });

      expect(result.type).toBe(NotificationType.SYSTEM);
      expect(result.priority).toBe(NotificationPriority.HIGH);
      expect(result.metadata?.duration).toBe("2 hours");
    });
  });

  describe("Generic notification functions", () => {
    describe("createInfoNotification", () => {
      it("should create info notification with provided title and message", () => {
        const result = templates.createInfoNotification({
          account_id: "account-123",
          title: "Custom Title",
          message: "Custom message body",
        });

        expect(result.type).toBe(NotificationType.INFO);
        expect(result.title).toBe("Custom Title");
        expect(result.message).toBe("Custom message body");
        expect(result.priority).toBe(NotificationPriority.NORMAL);
      });

      it("should use priority from metadata if provided", () => {
        const result = templates.createInfoNotification({
          account_id: "account-123",
          title: "Urgent Info",
          message: "Important message",
          metadata: { priority: NotificationPriority.HIGH },
        });

        expect(result.priority).toBe(NotificationPriority.HIGH);
      });
    });

    describe("createErrorNotification", () => {
      it("should create error notification with high priority default", () => {
        const result = templates.createErrorNotification({
          account_id: "account-123",
          title: "Error Title",
          message: "Error message",
        });

        expect(result.type).toBe(NotificationType.ERROR);
        expect(result.priority).toBe(NotificationPriority.HIGH);
      });
    });

    describe("createSuccessNotification", () => {
      it("should create success notification with normal priority", () => {
        const result = templates.createSuccessNotification({
          account_id: "account-123",
          title: "Success!",
          message: "Operation completed",
        });

        expect(result.type).toBe(NotificationType.SUCCESS);
        expect(result.priority).toBe(NotificationPriority.NORMAL);
      });
    });

    describe("createWarningNotification", () => {
      it("should create warning notification with high priority default", () => {
        const result = templates.createWarningNotification({
          account_id: "account-123",
          title: "Warning",
          message: "Please review",
        });

        expect(result.type).toBe(NotificationType.WARNING);
        expect(result.priority).toBe(NotificationPriority.HIGH);
      });
    });
  });

  describe("Critical admin notifications", () => {
    describe("createSystemErrorNotification", () => {
      it("should create urgent system error notification", () => {
        const result = templates.createSystemErrorNotification({
          account_id: "admin-123",
          errorType: "DATABASE_CONNECTION",
          errorMessage: "Connection timeout",
          stackTrace: "Error at line 42...",
          affectedResource: "PostgreSQL",
        });

        expect(result.type).toBe(NotificationType.ERROR);
        expect(result.priority).toBe(NotificationPriority.URGENT);
        expect(result.entity_type).toBe("system");
        expect(result.action_url).toBe("/admin/system/logs");
        expect(result.metadata?.errorType).toBe("DATABASE_CONNECTION");
        expect(result.metadata?.timestamp).toBeDefined();
      });

      it("should use default affected resource if not provided", () => {
        const result = templates.createSystemErrorNotification({
          account_id: "admin-123",
          errorType: "UNKNOWN",
          errorMessage: "Something went wrong",
        });

        expect(result.message).toContain("System");
      });
    });

    describe("createJobFailureNotification", () => {
      it("should create job failure notification", () => {
        const result = templates.createJobFailureNotification({
          account_id: "admin-123",
          jobName: "invoice-generator",
          errorMessage: "Timeout exceeded",
          nextRunTime: "2024-03-15T03:00:00Z",
        });

        expect(result.priority).toBe(NotificationPriority.HIGH);
        expect(result.entity_type).toBe("job");
        expect(result.metadata?.failedAt).toBeDefined();
      });
    });

    describe("createSecurityAlertNotification", () => {
      it("should create urgent security alert", () => {
        const result = templates.createSecurityAlertNotification({
          account_id: "admin-123",
          alertType: "SUSPICIOUS_LOGIN",
          description: "Multiple failed login attempts",
          ipAddress: "192.168.1.1",
          userAgent: "Mozilla/5.0...",
          affectedAccountId: "user-456",
        });

        expect(result.type).toBe(NotificationType.WARNING);
        expect(result.priority).toBe(NotificationPriority.URGENT);
        expect(result.entity_type).toBe("security");
        expect(result.metadata?.ipAddress).toBe("192.168.1.1");
        expect(result.metadata?.detectedAt).toBeDefined();
      });
    });

    describe("createBulkOperationNotification", () => {
      it("should create success notification when no failures", () => {
        const result = templates.createBulkOperationNotification({
          account_id: "admin-123",
          operationType: "DELETE",
          totalRecords: 100,
          successCount: 100,
          failureCount: 0,
          entityType: "Student",
        });

        expect(result.type).toBe(NotificationType.SUCCESS);
        expect(result.priority).toBe(NotificationPriority.NORMAL);
        expect(result.metadata?.completedAt).toBeDefined();
      });

      it("should create warning notification when there are failures", () => {
        const result = templates.createBulkOperationNotification({
          account_id: "admin-123",
          operationType: "UPDATE",
          totalRecords: 100,
          successCount: 95,
          failureCount: 5,
          entityType: "Invoice",
        });

        expect(result.type).toBe(NotificationType.WARNING);
        expect(result.priority).toBe(NotificationPriority.HIGH);
        expect(result.metadata?.failureCount).toBe(5);
      });
    });

    describe("createPaymentProcessingFailureNotification", () => {
      it("should create payment failure notification", () => {
        const result = templates.createPaymentProcessingFailureNotification({
          account_id: "admin-123",
          paymentId: "pay-123",
          studentName: "John Doe",
          amount: 250,
          currency: "EUR",
          errorMessage: "Card declined",
          paymentMethod: "card",
        });

        expect(result.type).toBe(NotificationType.ERROR);
        expect(result.priority).toBe(NotificationPriority.HIGH);
        expect(result.entity_type).toBe("payment");
        expect(result.entity_id).toBe("pay-123");
        expect(result.action_url).toBe("/payments/pay-123");
        expect(result.metadata?.failedAt).toBeDefined();
      });

      it("should use Unknown for missing student name", () => {
        const result = templates.createPaymentProcessingFailureNotification({
          account_id: "admin-123",
          paymentId: "pay-123",
          amount: 100,
          currency: "EUR",
          errorMessage: "Processing error",
        });

        expect(result.message).toContain("Unknown");
      });
    });
  });

  describe("Appointment notifications", () => {
    describe("createAppointmentCreatedNotification", () => {
      it("should create appointment created notification", () => {
        const result = templates.createAppointmentCreatedNotification({
          account_id: "account-123",
          appointmentType: "Driving Lesson",
          studentName: "John Doe",
          appointmentDate: "2024-03-15",
          appointmentTime: "14:00",
          instructorName: "Max Lehrer",
        });

        expect(result.type).toBe(NotificationType.APPOINTMENT);
        expect(result.priority).toBe(NotificationPriority.NORMAL);
        expect(result.metadata?.instructorName).toBe("Max Lehrer");
      });
    });

    describe("createAppointmentCancelledNotification", () => {
      it("should create high priority cancellation notification", () => {
        const result = templates.createAppointmentCancelledNotification({
          account_id: "account-123",
          appointmentType: "Driving Lesson",
          studentName: "John Doe",
          appointmentDate: "2024-03-15",
          appointmentTime: "14:00",
          cancelledBy: "instructor",
          reason: "Illness",
        });

        expect(result.type).toBe(NotificationType.APPOINTMENT);
        expect(result.priority).toBe(NotificationPriority.HIGH);
        expect(result.metadata?.reason).toBe("Illness");
      });
    });

    describe("createAppointmentCompletedNotification", () => {
      it("should create completion notification with duration", () => {
        const result = templates.createAppointmentCompletedNotification({
          account_id: "account-123",
          appointmentType: "Theory Lesson",
          studentName: "John Doe",
          appointmentDate: "2024-03-15",
          duration: 90,
        });

        expect(result.type).toBe(NotificationType.APPOINTMENT);
        expect(result.metadata?.duration).toBe(90);
      });
    });
  });

  describe("Lesson notifications", () => {
    describe("createLessonScheduledNotification", () => {
      it("should create lesson scheduled notification", () => {
        const result = templates.createLessonScheduledNotification({
          account_id: "account-123",
          lessonType: "B",
          studentName: "John Doe",
          lessonDate: "2024-03-15",
          lessonTime: "14:00",
          instructorName: "Max Lehrer",
        });

        expect(result.type).toBe(NotificationType.APPOINTMENT);
        expect(result.metadata?.lessonType).toBe("B");
      });
    });

    describe("createLessonRescheduledNotification", () => {
      it("should create reschedule notification with old and new dates", () => {
        const result = templates.createLessonRescheduledNotification({
          account_id: "account-123",
          lessonType: "B",
          studentName: "John Doe",
          oldDate: "2024-03-15",
          newDate: "2024-03-20",
          newTime: "15:00",
          reason: "Instructor unavailable",
        });

        expect(result.priority).toBe(NotificationPriority.HIGH);
        expect(result.metadata?.oldDate).toBe("2024-03-15");
        expect(result.metadata?.newDate).toBe("2024-03-20");
        expect(result.metadata?.reason).toBe("Instructor unavailable");
      });
    });
  });

  describe("Attendance notifications", () => {
    describe("createAttendanceSignedNotification", () => {
      it("should create attendance signed notification", () => {
        const result = templates.createAttendanceSignedNotification({
          account_id: "account-123",
          lessonType: "Theory Basic",
          lessonDate: "2024-03-15",
          studentName: "John Doe",
        });

        expect(result.type).toBe(NotificationType.SUCCESS);
        expect(result.entity_type).toBe("attendance");
        expect(result.metadata?.studentName).toBe("John Doe");
      });
    });
  });

  describe("Credit notifications", () => {
    describe("createCreditTopupNotification", () => {
      it("should create credit topup notification", () => {
        const result = templates.createCreditTopupNotification({
          account_id: "account-123",
          amount: 200,
          currency: "EUR",
          studentName: "John Doe",
          newBalance: 350,
        });

        expect(result.type).toBe(NotificationType.PAYMENT);
        expect(result.entity_type).toBe("credit");
        expect(result.metadata?.newBalance).toBe(350);
      });
    });

    describe("createCreditDeductionNotification", () => {
      it("should create credit deduction notification", () => {
        const result = templates.createCreditDeductionNotification({
          account_id: "account-123",
          amount: 50,
          currency: "EUR",
          studentName: "John Doe",
          reason: "Driving lesson",
          newBalance: 150,
        });

        expect(result.type).toBe(NotificationType.PAYMENT);
        expect(result.metadata?.reason).toBe("Driving lesson");
        expect(result.metadata?.newBalance).toBe(150);
      });
    });
  });

  describe("Document notifications", () => {
    describe("createDocumentSignedNotification", () => {
      it("should create document signed notification", () => {
        const result = templates.createDocumentSignedNotification({
          account_id: "account-123",
          documentName: "Training Contract",
          signerName: "John Doe",
          signedAt: "2024-03-15T14:30:00Z",
        });

        expect(result.type).toBe(NotificationType.SUCCESS);
        expect(result.entity_type).toBe("document");
        expect(result.metadata?.signedAt).toBe("2024-03-15T14:30:00Z");
      });

      it("should use current timestamp if signedAt not provided", () => {
        const result = templates.createDocumentSignedNotification({
          account_id: "account-123",
          documentName: "Contract",
          signerName: "John Doe",
        });

        expect(result.metadata?.signedAt).toBeDefined();
      });
    });
  });

  describe("Progress notifications", () => {
    describe("createProgressUpdateNotification", () => {
      it("should create progress update notification", () => {
        const result = templates.createProgressUpdateNotification({
          account_id: "account-123",
          studentName: "John Doe",
          milestone: "50% Complete",
          percentComplete: 50,
          courseId: "course-456",
        });

        expect(result.type).toBe(NotificationType.INFO);
        expect(result.entity_type).toBe("progress");
        expect(result.metadata?.percentComplete).toBe(50);
        expect(result.metadata?.courseId).toBe("course-456");
      });
    });
  });

  describe("File operation notifications", () => {
    describe("createFileCleanupErrorNotification", () => {
      it("should create file cleanup error notification", () => {
        const result = templates.createFileCleanupErrorNotification({
          account_id: "admin-123",
          fileName: "document.pdf",
          operation: "delete",
          errorMessage: "File in use",
        });

        expect(result.type).toBe(NotificationType.ERROR);
        expect(result.priority).toBe(NotificationPriority.HIGH);
        expect(result.entity_type).toBe("file");
        expect(result.metadata?.occurredAt).toBeDefined();
      });
    });

    describe("createOrphanCleanupPartialNotification", () => {
      it("should create orphan cleanup partial notification", () => {
        const result = templates.createOrphanCleanupPartialNotification({
          account_id: "admin-123",
          totalFiles: 100,
          deletedCount: 95,
          failedCount: 5,
          failedFiles: ["file1.pdf", "file2.pdf"],
        });

        expect(result.type).toBe(NotificationType.WARNING);
        expect(result.priority).toBe(NotificationPriority.HIGH);
        expect(result.metadata?.failedFiles).toEqual(["file1.pdf", "file2.pdf"]);
        expect(result.metadata?.completedAt).toBeDefined();
      });
    });
  });
});
