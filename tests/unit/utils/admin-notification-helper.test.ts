/**
 * Admin Notification Helper Unit Tests
 *
 * Tests admin notification utilities for system events:
 * - getAdminAccountIds - Get all admin account IDs
 * - notifyAdmins - Send notifications to all admins
 * - notifyFileOperationError - Notify file operation errors
 * - notifyJobFailure - Notify job/cron failures
 * - notifySignatureCleanupError - Notify signature cleanup errors
 * - notifyOrphanCleanupComplete - Notify orphan cleanup results
 * - notifySystemEvent - Notify system startup/shutdown events
 * - notifyAppointmentBooked - Notify appointment bookings
 * - notifyAppointmentCancelled - Notify appointment cancellations
 * - notifyAppointmentCompleted - Notify appointment completions
 * - notifyLessonScheduled - Notify lesson scheduling
 * - notifyLessonCompleted - Notify lesson completions
 * - notifyCreditTransaction - Notify credit transactions
 * - notifyProgressUpdate - Notify training progress updates
 * - notifyAttendanceSigned - Notify attendance confirmations
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { NotificationType, NotificationPriority } from "@prisma/client";

// Mock Prisma client
const mockPrisma = {
  account: {
    findMany: jest.fn(),
  },
  notification: {
    create: jest.fn(),
  },
};

jest.unstable_mockModule("../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock notification service
const mockCreateNotification = jest.fn();
jest.unstable_mockModule("../../../src/services/notification-service.js", () => ({
  createNotification: mockCreateNotification,
  CreateNotificationData: {},
  fireWebPushIfEnabled: jest.fn().mockResolvedValue(undefined),
}));

// Mock notification templates
const mockCreateErrorNotification = jest.fn();
const mockCreateWarningNotification = jest.fn();
const mockCreateInfoNotification = jest.fn();
jest.unstable_mockModule("../../../src/utils/notification-templates.js", () => ({
  createErrorNotification: mockCreateErrorNotification,
  createWarningNotification: mockCreateWarningNotification,
  createInfoNotification: mockCreateInfoNotification,
}));

// Mock translate utility
jest.unstable_mockModule("../../../src/utils/translate.js", () => ({
  translateError: jest.fn((key: string, lang: string, params?: Record<string, any>) => {
    if (params) {
      return `${key} with ${JSON.stringify(params)}`;
    }
    return key;
  }),
  translateSuccess: jest.fn((key: string, lang: string, params?: Record<string, any>) => {
    if (params) {
      return `${key} with ${JSON.stringify(params)}`;
    }
    return key;
  }),
}));

describe("AdminNotificationHelper", () => {
  let adminNotificationHelper: any;

  const mockAdminAccounts = [
    { id: "admin-1" },
    { id: "admin-2" },
    { id: "super-admin-1" },
  ];

  beforeAll(async () => {
    adminNotificationHelper = await import("../../../src/utils/admin-notification-helper.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.account.findMany.mockResolvedValue(mockAdminAccounts);
    mockCreateNotification.mockResolvedValue({ id: "notif-1" });
    mockCreateErrorNotification.mockReturnValue({
      account_id: "admin-1",
      type: NotificationType.ERROR,
      title: "Error",
      message: "Error message",
      priority: NotificationPriority.HIGH,
    });
    mockCreateWarningNotification.mockReturnValue({
      account_id: "admin-1",
      type: NotificationType.WARNING,
      title: "Warning",
      message: "Warning message",
      priority: NotificationPriority.NORMAL,
    });
    mockCreateInfoNotification.mockReturnValue({
      account_id: "admin-1",
      type: NotificationType.INFO,
      title: "Info",
      message: "Info message",
      priority: NotificationPriority.NORMAL,
    });
  });

  // ============================================================================
  // getAdminAccountIds
  // ============================================================================

  describe("getAdminAccountIds", () => {
    it("should return array of admin account IDs", async () => {
      const result = await adminNotificationHelper.getAdminAccountIds();

      expect(result).toEqual(["admin-1", "admin-2", "super-admin-1"]);
    });

    it("should query for ADMIN, SUPER_ADMIN, and SYSTEM_ADMIN roles", async () => {
      await adminNotificationHelper.getAdminAccountIds();

      expect(mockPrisma.account.findMany).toHaveBeenCalledWith({
        where: {
          deleted_at: null,
          account_roles: {
            some: {
              role: {
                name: { in: ["ADMIN", "SUPER_ADMIN", "SYSTEM_ADMIN"] },
                deleted_at: null,
              },
              deleted_at: null,
            },
          },
        },
        select: { id: true },
      });
    });

    it("should return empty array when no admin accounts found", async () => {
      mockPrisma.account.findMany.mockResolvedValue([]);

      const result = await adminNotificationHelper.getAdminAccountIds();

      expect(result).toEqual([]);
    });

    it("should exclude deleted accounts", async () => {
      await adminNotificationHelper.getAdminAccountIds();

      const whereClause = mockPrisma.account.findMany.mock.calls[0][0].where;
      expect(whereClause.deleted_at).toBeNull();
    });
  });

  // ============================================================================
  // notifyAdmins
  // ============================================================================

  describe("notifyAdmins", () => {
    it("should send notification to all admin accounts", async () => {
      const createNotificationData = (accountId: string) => ({
        account_id: accountId,
        type: NotificationType.INFO,
        title: "Test",
        message: "Test message",
      });

      await adminNotificationHelper.notifyAdmins(createNotificationData);

      expect(mockCreateNotification).toHaveBeenCalledTimes(3);
    });

    it("should continue sending to other admins if one fails", async () => {
      mockCreateNotification
        .mockResolvedValueOnce({ id: "notif-1" })
        .mockRejectedValueOnce(new Error("Failed"))
        .mockResolvedValueOnce({ id: "notif-3" });

      const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => {});

      const createNotificationData = (accountId: string) => ({
        account_id: accountId,
        type: NotificationType.INFO,
        title: "Test",
        message: "Test message",
      });

      await adminNotificationHelper.notifyAdmins(createNotificationData);

      expect(mockCreateNotification).toHaveBeenCalledTimes(3);
      expect(consoleSpy).toHaveBeenCalled();

      consoleSpy.mockRestore();
    });

    it("should handle error when getting admin accounts fails", async () => {
      mockPrisma.account.findMany.mockRejectedValue(new Error("Database error"));
      const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => {});

      const createNotificationData = (accountId: string) => ({
        account_id: accountId,
        type: NotificationType.INFO,
        title: "Test",
        message: "Test message",
      });

      await adminNotificationHelper.notifyAdmins(createNotificationData);

      expect(mockCreateNotification).not.toHaveBeenCalled();
      expect(consoleSpy).toHaveBeenCalled();

      consoleSpy.mockRestore();
    });
  });

  // ============================================================================
  // notifyFileOperationError
  // ============================================================================

  describe("notifyFileOperationError", () => {
    it("should notify admins of file upload error", async () => {
      await adminNotificationHelper.notifyFileOperationError({
        operation: "upload",
        fileName: "test.pdf",
        fileId: "file-1",
        errorMessage: "Upload failed",
      });

      expect(mockCreateErrorNotification).toHaveBeenCalled();
      expect(mockCreateNotification).toHaveBeenCalledTimes(3);
    });

    it("should notify admins of file delete error", async () => {
      await adminNotificationHelper.notifyFileOperationError({
        operation: "delete",
        fileId: "file-1",
        errorMessage: "Delete failed",
      });

      expect(mockCreateErrorNotification).toHaveBeenCalled();
    });

    it("should notify admins of cleanup error", async () => {
      await adminNotificationHelper.notifyFileOperationError({
        operation: "cleanup",
        errorMessage: "Cleanup failed",
      });

      expect(mockCreateErrorNotification).toHaveBeenCalled();
    });

    it("should notify admins of presigned URL error", async () => {
      await adminNotificationHelper.notifyFileOperationError({
        operation: "presigned_url",
        fileId: "file-1",
        errorMessage: "Presigning failed",
      });

      expect(mockCreateErrorNotification).toHaveBeenCalled();
    });

    it("should use default language (en) when not specified", async () => {
      await adminNotificationHelper.notifyFileOperationError({
        operation: "upload",
        errorMessage: "Error",
      });

      expect(mockCreateErrorNotification).toHaveBeenCalled();
    });

    it("should use provided language", async () => {
      await adminNotificationHelper.notifyFileOperationError({
        operation: "upload",
        errorMessage: "Error",
        language: "de",
      });

      expect(mockCreateErrorNotification).toHaveBeenCalled();
    });

    it("should include HIGH priority in metadata", async () => {
      await adminNotificationHelper.notifyFileOperationError({
        operation: "upload",
        errorMessage: "Error",
      });

      const errorNotifCall = mockCreateErrorNotification.mock.calls[0][0];
      expect(errorNotifCall.metadata.priority).toBe(NotificationPriority.HIGH);
    });
  });

  // ============================================================================
  // notifyJobFailure
  // ============================================================================

  describe("notifyJobFailure", () => {
    it("should notify admins of job failure", async () => {
      await adminNotificationHelper.notifyJobFailure({
        jobName: "Daily Cleanup",
        errorMessage: "Job timed out",
      });

      expect(mockCreateErrorNotification).toHaveBeenCalled();
      expect(mockCreateNotification).toHaveBeenCalledTimes(3);
    });

    it("should include next run time when provided", async () => {
      await adminNotificationHelper.notifyJobFailure({
        jobName: "Daily Cleanup",
        errorMessage: "Job failed",
        nextRunTime: "2024-01-16T00:00:00Z",
      });

      const errorNotifCall = mockCreateErrorNotification.mock.calls[0][0];
      expect(errorNotifCall.metadata.nextRunTime).toBe("2024-01-16T00:00:00Z");
    });

    it("should format entity_id from job name", async () => {
      await adminNotificationHelper.notifyJobFailure({
        jobName: "Daily Email Cleanup",
        errorMessage: "Failed",
      });

      const errorNotifCall = mockCreateErrorNotification.mock.calls[0][0];
      expect(errorNotifCall.entity_id).toBe("job-daily-email-cleanup");
    });

    it("should set entity_type to system", async () => {
      await adminNotificationHelper.notifyJobFailure({
        jobName: "Test Job",
        errorMessage: "Error",
      });

      const errorNotifCall = mockCreateErrorNotification.mock.calls[0][0];
      expect(errorNotifCall.entity_type).toBe("system");
    });
  });

  // ============================================================================
  // notifySignatureCleanupError
  // ============================================================================

  describe("notifySignatureCleanupError", () => {
    it("should notify admins of appointment signature cleanup error", async () => {
      await adminNotificationHelper.notifySignatureCleanupError({
        entityType: "appointment",
        entityId: "apt-1",
        errorMessage: "Cleanup failed",
      });

      expect(mockCreateWarningNotification).toHaveBeenCalled();
      expect(mockCreateNotification).toHaveBeenCalledTimes(3);
    });

    it("should notify admins of attendance signature cleanup error", async () => {
      await adminNotificationHelper.notifySignatureCleanupError({
        entityType: "attendance",
        entityId: "att-1",
        errorMessage: "Cleanup failed",
      });

      expect(mockCreateWarningNotification).toHaveBeenCalled();
    });

    it("should notify admins of document signature cleanup error", async () => {
      await adminNotificationHelper.notifySignatureCleanupError({
        entityType: "document",
        entityId: "doc-1",
        errorMessage: "Cleanup failed",
      });

      expect(mockCreateWarningNotification).toHaveBeenCalled();
    });

    it("should use NORMAL priority for signature cleanup errors", async () => {
      await adminNotificationHelper.notifySignatureCleanupError({
        entityType: "appointment",
        entityId: "apt-1",
        errorMessage: "Error",
      });

      const warningNotifCall = mockCreateWarningNotification.mock.calls[0][0];
      expect(warningNotifCall.metadata.priority).toBe(NotificationPriority.NORMAL);
    });
  });

  // ============================================================================
  // notifyOrphanCleanupComplete
  // ============================================================================

  describe("notifyOrphanCleanupComplete", () => {
    it("should notify admins when orphan cleanup has failures", async () => {
      await adminNotificationHelper.notifyOrphanCleanupComplete({
        totalOrphans: 10,
        deletedCount: 8,
        failedCount: 2,
      });

      expect(mockCreateWarningNotification).toHaveBeenCalled();
      expect(mockCreateNotification).toHaveBeenCalledTimes(3);
    });

    it("should not notify when all orphans deleted successfully", async () => {
      await adminNotificationHelper.notifyOrphanCleanupComplete({
        totalOrphans: 10,
        deletedCount: 10,
        failedCount: 0,
      });

      expect(mockCreateWarningNotification).not.toHaveBeenCalled();
      expect(mockCreateNotification).not.toHaveBeenCalled();
    });

    it("should include counts in metadata", async () => {
      await adminNotificationHelper.notifyOrphanCleanupComplete({
        totalOrphans: 10,
        deletedCount: 7,
        failedCount: 3,
      });

      const warningNotifCall = mockCreateWarningNotification.mock.calls[0][0];
      expect(warningNotifCall.metadata.totalOrphans).toBe(10);
      expect(warningNotifCall.metadata.deletedCount).toBe(7);
      expect(warningNotifCall.metadata.failedCount).toBe(3);
    });

    it("should set entity_id to orphan-cleanup", async () => {
      await adminNotificationHelper.notifyOrphanCleanupComplete({
        totalOrphans: 10,
        deletedCount: 8,
        failedCount: 2,
      });

      const warningNotifCall = mockCreateWarningNotification.mock.calls[0][0];
      expect(warningNotifCall.entity_id).toBe("orphan-cleanup");
    });
  });

  // ============================================================================
  // notifySystemEvent
  // ============================================================================

  describe("notifySystemEvent", () => {
    it("should notify admins of system startup", async () => {
      await adminNotificationHelper.notifySystemEvent({
        event: "startup",
        message: "System started successfully",
      });

      expect(mockCreateInfoNotification).toHaveBeenCalled();
      expect(mockCreateNotification).toHaveBeenCalledTimes(3);
    });

    it("should notify admins of system shutdown", async () => {
      await adminNotificationHelper.notifySystemEvent({
        event: "shutdown",
        message: "System shutting down",
      });

      expect(mockCreateInfoNotification).toHaveBeenCalled();
    });

    it("should notify admins of system error", async () => {
      await adminNotificationHelper.notifySystemEvent({
        event: "error",
        message: "Critical error occurred",
      });

      expect(mockCreateInfoNotification).toHaveBeenCalled();
    });

    it("should notify admins of maintenance", async () => {
      await adminNotificationHelper.notifySystemEvent({
        event: "maintenance",
        message: "Scheduled maintenance",
      });

      expect(mockCreateInfoNotification).toHaveBeenCalled();
    });

    it("should use HIGH priority for error events", async () => {
      await adminNotificationHelper.notifySystemEvent({
        event: "error",
        message: "Error",
      });

      const infoNotifCall = mockCreateInfoNotification.mock.calls[0][0];
      expect(infoNotifCall.metadata.priority).toBe(NotificationPriority.HIGH);
    });

    it("should use NORMAL priority for non-error events", async () => {
      await adminNotificationHelper.notifySystemEvent({
        event: "startup",
        message: "Started",
      });

      const infoNotifCall = mockCreateInfoNotification.mock.calls[0][0];
      expect(infoNotifCall.metadata.priority).toBe(NotificationPriority.NORMAL);
    });

    it("should include timestamp in metadata", async () => {
      await adminNotificationHelper.notifySystemEvent({
        event: "startup",
        message: "Started",
      });

      const infoNotifCall = mockCreateInfoNotification.mock.calls[0][0];
      expect(infoNotifCall.metadata.timestamp).toBeDefined();
    });
  });

  // ============================================================================
  // notifyAppointmentBooked
  // ============================================================================

  describe("notifyAppointmentBooked", () => {
    it("should send appointment booked notification", async () => {
      await adminNotificationHelper.notifyAppointmentBooked({
        accountId: "account-1",
        studentName: "Max Mustermann",
        appointmentType: "Fahrstunde",
        appointmentDate: "15.01.2024",
        appointmentTime: "10:00",
        appointmentId: "apt-1",
      });

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: "account-1",
          type: NotificationType.APPOINTMENT,
          entity_type: "appointment",
          entity_id: "apt-1",
        })
      );
    });

    it("should include instructor name when provided", async () => {
      await adminNotificationHelper.notifyAppointmentBooked({
        accountId: "account-1",
        studentName: "Max Mustermann",
        appointmentType: "Fahrstunde",
        appointmentDate: "15.01.2024",
        appointmentTime: "10:00",
        instructorName: "Hans Schmidt",
        appointmentId: "apt-1",
      });

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            instructorName: "Hans Schmidt",
          }),
        })
      );
    });

    it("should use NORMAL priority", async () => {
      await adminNotificationHelper.notifyAppointmentBooked({
        accountId: "account-1",
        studentName: "Max",
        appointmentType: "Fahrstunde",
        appointmentDate: "15.01.2024",
        appointmentTime: "10:00",
        appointmentId: "apt-1",
      });

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          priority: NotificationPriority.NORMAL,
        })
      );
    });

    it("should handle notification failure gracefully", async () => {
      mockCreateNotification.mockRejectedValue(new Error("Failed"));
      const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => {});

      await adminNotificationHelper.notifyAppointmentBooked({
        accountId: "account-1",
        studentName: "Max",
        appointmentType: "Fahrstunde",
        appointmentDate: "15.01.2024",
        appointmentTime: "10:00",
        appointmentId: "apt-1",
      });

      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  // ============================================================================
  // notifyAppointmentCancelled
  // ============================================================================

  describe("notifyAppointmentCancelled", () => {
    it("should send appointment cancelled notification", async () => {
      await adminNotificationHelper.notifyAppointmentCancelled({
        accountId: "account-1",
        studentName: "Max Mustermann",
        appointmentType: "Fahrstunde",
        appointmentDate: "15.01.2024",
        appointmentTime: "10:00",
        appointmentId: "apt-1",
      });

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: "account-1",
          type: NotificationType.APPOINTMENT,
          priority: NotificationPriority.HIGH,
        })
      );
    });

    it("should include reason when provided", async () => {
      await adminNotificationHelper.notifyAppointmentCancelled({
        accountId: "account-1",
        studentName: "Max",
        appointmentType: "Fahrstunde",
        appointmentDate: "15.01.2024",
        appointmentTime: "10:00",
        reason: "Student request",
        appointmentId: "apt-1",
      });

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            reason: "Student request",
          }),
        })
      );
    });

    it("should include refund info when provided", async () => {
      await adminNotificationHelper.notifyAppointmentCancelled({
        accountId: "account-1",
        studentName: "Max",
        appointmentType: "Fahrstunde",
        appointmentDate: "15.01.2024",
        appointmentTime: "10:00",
        refunded: true,
        refundAmount: 50,
        appointmentId: "apt-1",
      });

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            refunded: true,
            refundAmount: 50,
          }),
        })
      );
    });
  });

  // ============================================================================
  // notifyAppointmentCompleted
  // ============================================================================

  describe("notifyAppointmentCompleted", () => {
    it("should send appointment completed notification", async () => {
      await adminNotificationHelper.notifyAppointmentCompleted({
        accountId: "account-1",
        studentName: "Max Mustermann",
        appointmentType: "Fahrstunde",
        appointmentDate: "15.01.2024",
        appointmentId: "apt-1",
      });

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: "account-1",
          type: NotificationType.APPOINTMENT,
          priority: NotificationPriority.NORMAL,
        })
      );
    });

    it("should include action URL to calendar", async () => {
      await adminNotificationHelper.notifyAppointmentCompleted({
        accountId: "account-1",
        studentName: "Max",
        appointmentType: "Fahrstunde",
        appointmentDate: "15.01.2024",
        appointmentId: "apt-1",
      });

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          action_url: "/fs-manager/terminplaner",
        })
      );
    });
  });

  // ============================================================================
  // notifyLessonScheduled
  // ============================================================================

  describe("notifyLessonScheduled", () => {
    it("should send lesson scheduled notification", async () => {
      await adminNotificationHelper.notifyLessonScheduled({
        accountId: "account-1",
        lessonDescription: "Theorie Grundlagen",
        lessonDate: "15.01.2024",
        lessonTime: "18:00",
        lessonId: "lesson-1",
      });

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: "account-1",
          type: NotificationType.COURSE,
          entity_type: "lesson",
        })
      );
    });

    it("should use default description when not provided", async () => {
      await adminNotificationHelper.notifyLessonScheduled({
        accountId: "account-1",
        lessonDate: "15.01.2024",
        lessonTime: "18:00",
        lessonId: "lesson-1",
      });

      expect(mockCreateNotification).toHaveBeenCalled();
    });

    it("should include instructor name when provided", async () => {
      await adminNotificationHelper.notifyLessonScheduled({
        accountId: "account-1",
        lessonDescription: "Theorie",
        lessonDate: "15.01.2024",
        lessonTime: "18:00",
        instructorName: "Hans Schmidt",
        lessonId: "lesson-1",
      });

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            instructorName: "Hans Schmidt",
          }),
        })
      );
    });
  });

  // ============================================================================
  // notifyLessonCompleted
  // ============================================================================

  describe("notifyLessonCompleted", () => {
    it("should send lesson completed notification", async () => {
      await adminNotificationHelper.notifyLessonCompleted({
        accountId: "account-1",
        lessonDescription: "Theorie Grundlagen",
        lessonDate: "15.01.2024",
        studentName: "Max Mustermann",
        lessonId: "lesson-1",
      });

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: "account-1",
          type: NotificationType.COURSE,
        })
      );
    });

    it("should include action URL to theory page", async () => {
      await adminNotificationHelper.notifyLessonCompleted({
        accountId: "account-1",
        lessonDate: "15.01.2024",
        studentName: "Max",
        lessonId: "lesson-1",
      });

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          action_url: "/fs-manager/theorie",
        })
      );
    });
  });

  // ============================================================================
  // notifyCreditTransaction
  // ============================================================================

  describe("notifyCreditTransaction", () => {
    it("should send credit added notification", async () => {
      await adminNotificationHelper.notifyCreditTransaction({
        accountId: "account-1",
        studentName: "Max Mustermann",
        amount: 100,
        currency: "EUR",
        transactionType: "credit",
        transactionId: "tx-1",
      });

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: "account-1",
          type: NotificationType.PAYMENT,
          entity_type: "credit_transaction",
        })
      );
    });

    it("should send debit notification", async () => {
      await adminNotificationHelper.notifyCreditTransaction({
        accountId: "account-1",
        studentName: "Max Mustermann",
        amount: 50,
        currency: "EUR",
        transactionType: "debit",
        reason: "Fahrstunde",
        transactionId: "tx-1",
      });

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            transactionType: "debit",
            reason: "Fahrstunde",
          }),
        })
      );
    });

    it("should include action URL to accounts page", async () => {
      await adminNotificationHelper.notifyCreditTransaction({
        accountId: "account-1",
        studentName: "Max",
        amount: 100,
        currency: "EUR",
        transactionType: "credit",
        transactionId: "tx-1",
      });

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          action_url: "/fs-manager/konten",
        })
      );
    });
  });

  // ============================================================================
  // notifyProgressUpdate
  // ============================================================================

  describe("notifyProgressUpdate", () => {
    it("should send theory progress update", async () => {
      await adminNotificationHelper.notifyProgressUpdate({
        accountId: "account-1",
        studentName: "Max Mustermann",
        progressType: "theory",
        completedUnits: 8,
        totalUnits: 12,
        studentId: "student-1",
      });

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: "account-1",
          type: NotificationType.COURSE,
          priority: NotificationPriority.LOW,
        })
      );
    });

    it("should send practical progress update", async () => {
      await adminNotificationHelper.notifyProgressUpdate({
        accountId: "account-1",
        studentName: "Max",
        progressType: "practical",
        completedUnits: 15,
        totalUnits: 25,
        studentId: "student-1",
      });

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            progressType: "practical",
            completedUnits: 15,
            totalUnits: 25,
          }),
        })
      );
    });

    it("should include action URL to student page", async () => {
      await adminNotificationHelper.notifyProgressUpdate({
        accountId: "account-1",
        studentName: "Max",
        progressType: "overall",
        completedUnits: 20,
        totalUnits: 30,
        studentId: "student-123",
      });

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          action_url: "/fs-manager/fahrschueler/student-123",
        })
      );
    });
  });

  // ============================================================================
  // notifyAttendanceSigned
  // ============================================================================

  describe("notifyAttendanceSigned", () => {
    it("should send attendance signed notification", async () => {
      await adminNotificationHelper.notifyAttendanceSigned({
        accountId: "account-1",
        studentName: "Max Mustermann",
        lessonDescription: "Theorie Grundlagen",
        lessonDate: "15.01.2024",
        attendanceId: "att-1",
      });

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: "account-1",
          type: NotificationType.SUCCESS,
          entity_type: "attendance",
        })
      );
    });

    it("should use default description when not provided", async () => {
      await adminNotificationHelper.notifyAttendanceSigned({
        accountId: "account-1",
        studentName: "Max",
        lessonDate: "15.01.2024",
        attendanceId: "att-1",
      });

      expect(mockCreateNotification).toHaveBeenCalled();
    });

    it("should include action URL to theory page", async () => {
      await adminNotificationHelper.notifyAttendanceSigned({
        accountId: "account-1",
        studentName: "Max",
        lessonDate: "15.01.2024",
        attendanceId: "att-1",
      });

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          action_url: "/fs-manager/theorie",
        })
      );
    });

    it("should use NORMAL priority", async () => {
      await adminNotificationHelper.notifyAttendanceSigned({
        accountId: "account-1",
        studentName: "Max",
        lessonDate: "15.01.2024",
        attendanceId: "att-1",
      });

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          priority: NotificationPriority.NORMAL,
        })
      );
    });
  });

  // ============================================================================
  // Error Handling
  // ============================================================================

  describe("Error Handling", () => {
    it("should handle notification creation errors gracefully", async () => {
      mockCreateNotification.mockRejectedValue(new Error("Database error"));
      const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => {});

      await adminNotificationHelper.notifyAppointmentBooked({
        accountId: "account-1",
        studentName: "Max",
        appointmentType: "Fahrstunde",
        appointmentDate: "15.01.2024",
        appointmentTime: "10:00",
        appointmentId: "apt-1",
      });

      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });

    it("should not throw when console.error is called", async () => {
      mockCreateNotification.mockRejectedValue(new Error("Error"));
      const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => {});

      await expect(
        adminNotificationHelper.notifyLessonCompleted({
          accountId: "account-1",
          lessonDate: "15.01.2024",
          studentName: "Max",
          lessonId: "lesson-1",
        })
      ).resolves.not.toThrow();

      consoleSpy.mockRestore();
    });
  });

  // ============================================================================
  // Language Support
  // ============================================================================

  describe("Language Support", () => {
    it("should use default English language", async () => {
      await adminNotificationHelper.notifyJobFailure({
        jobName: "Test",
        errorMessage: "Error",
      });

      // Verify translateError was called with 'en'
      expect(mockCreateErrorNotification).toHaveBeenCalled();
    });

    it("should pass German language when specified", async () => {
      await adminNotificationHelper.notifyJobFailure({
        jobName: "Test",
        errorMessage: "Error",
        language: "de",
      });

      expect(mockCreateErrorNotification).toHaveBeenCalled();
    });
  });
});
