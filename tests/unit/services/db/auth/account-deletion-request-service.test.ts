/**
 * Account Deletion Request Service Tests
 * Tests for account deletion request creation, admin notifications, and GDPR compliance
 */

import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { NotificationPriority, NotificationType } from "@prisma/client";

// Mock format from date-fns
jest.unstable_mockModule("date-fns", () => ({
  __esModule: true,
  format: jest.fn((date, formatStr) => `01. Februar 2026 um 14:30 Uhr`),
}));

jest.unstable_mockModule("date-fns/locale", () => ({
  __esModule: true,
  de: {},
}));

// Mock env
jest.unstable_mockModule("../../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    CLIENT_URL: "https://example.com",
  },
}));

// Mock logger
const mockLoggerInfo = jest.fn();
const mockLoggerError = jest.fn();
jest.unstable_mockModule("../../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: mockLoggerInfo,
    warn: jest.fn(),
    error: mockLoggerError,
    debug: jest.fn(),
  },
}));

// Mock notification service
const mockCreateNotification = jest.fn();
jest.unstable_mockModule("../../../../../src/services/notification-service.js", () => ({
  __esModule: true,
  createNotification: mockCreateNotification,
  fireWebPushIfEnabled: jest.fn().mockResolvedValue(undefined),
}));

// Mock email templates
const mockAccountDeletionRequestEmail = jest.fn().mockReturnValue("<html>Email content</html>");
const mockAccountDeletionRequestEmailPlainText = jest.fn().mockReturnValue("Email content");
const mockGetEmailCompanyData = jest.fn().mockResolvedValue({
  companyName: "Test Driving School",
  logoUrl: "https://example.com/logo.png",
});

const mockAccountDeletionResolvedEmail = jest.fn().mockReturnValue("<html>Resolved email</html>");
const mockAccountDeletionResolvedEmailPlainText = jest.fn().mockReturnValue("Resolved email");

const mockBuildEmailTemplate = jest.fn().mockReturnValue("<html>Built email</html>");

jest.unstable_mockModule("../../../../../src/templates/email/index.js", () => ({
  __esModule: true,
  accountDeletionRequestEmail: mockAccountDeletionRequestEmail,
  accountDeletionRequestEmailPlainText: mockAccountDeletionRequestEmailPlainText,
  accountDeletionResolvedEmail: mockAccountDeletionResolvedEmail,
  accountDeletionResolvedEmailPlainText: mockAccountDeletionResolvedEmailPlainText,
  buildEmailTemplate: mockBuildEmailTemplate,
  getEmailCompanyData: mockGetEmailCompanyData,
}));

// Mock email service
const mockSendEmail = jest.fn();
jest.unstable_mockModule("../../../../../src/templates/email/email-service.js", () => ({
  __esModule: true,
  sendEmail: mockSendEmail,
}));

// Mock Prisma client
const mockAccountFindMany = jest.fn();
const mockAccountFindFirst = jest.fn();
const mockStudentFindFirst = jest.fn();
const mockInstructorFindFirst = jest.fn();

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    account: {
      findMany: mockAccountFindMany,
      findFirst: mockAccountFindFirst,
    },
    student: {
      findFirst: mockStudentFindFirst,
    },
    drivingInstructor: {
      findFirst: mockInstructorFindFirst,
    },
  },
}));

// Import after mocking
const { requestAccountDeletion } = await import(
  "../../../../../src/services/db/auth/account-deletion-request-service.js"
);

describe("Account Deletion Request Service Tests", () => {
  const mockAccountId = "account-123";
  const mockStudentAccount = {
    id: mockAccountId,
    email: "student@example.com",
    entity_type: "STUDENT",
    entity_id: "student-456",
    deleted_at: null,
  };

  const mockInstructorAccount = {
    id: "account-instructor-123",
    email: "instructor@example.com",
    entity_type: "INSTRUCTOR",
    entity_id: "instructor-456",
    deleted_at: null,
  };

  const mockStudent = {
    id: "student-456",
    first_name: "Max",
    last_name: "Mustermann",
    deleted_at: null,
  };

  const mockInstructor = {
    id: "instructor-456",
    first_name: "Hans",
    last_name: "Fahrlehrer",
    deleted_at: null,
  };

  const mockAdminAccounts = [
    { id: "admin-1", email: "admin1@example.com" },
    { id: "admin-2", email: "admin2@example.com" },
  ];

  const mockManagerAccounts = [
    { id: "admin-1", email: "admin1@example.com" },
    { id: "manager-1", email: "manager@example.com" },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    mockSendEmail.mockResolvedValue(undefined);
    mockCreateNotification.mockResolvedValue({ id: "notification-1" });
  });

  describe("requestAccountDeletion", () => {
    describe("Student Deletion Request", () => {
      it("should process deletion request for a student account", async () => {
        mockAccountFindFirst.mockResolvedValue(mockStudentAccount);
        mockStudentFindFirst.mockResolvedValue(mockStudent);
        mockAccountFindMany.mockResolvedValue(mockAdminAccounts);

        const result = await requestAccountDeletion({
          accountId: mockAccountId,
          reason: "I no longer need the service",
        });

        expect(result.success).toBe(true);
        expect(result.message).toContain("erfolgreich");
        expect(result.emailsSent).toBeGreaterThan(0);
        expect(result.notificationsCreated).toBeGreaterThan(0);
      });

      it("should send emails to all admin accounts", async () => {
        mockAccountFindFirst.mockResolvedValue(mockStudentAccount);
        mockStudentFindFirst.mockResolvedValue(mockStudent);
        mockAccountFindMany.mockResolvedValue(mockAdminAccounts);

        await requestAccountDeletion({ accountId: mockAccountId });

        expect(mockSendEmail).toHaveBeenCalledTimes(mockAdminAccounts.length);
        expect(mockSendEmail).toHaveBeenCalledWith(
          expect.objectContaining({
            to: "admin1@example.com",
            subject: expect.stringContaining("Max Mustermann"),
          })
        );
        expect(mockSendEmail).toHaveBeenCalledWith(
          expect.objectContaining({
            to: "admin2@example.com",
          })
        );
      });

      it("should create in-app notifications for managers and admins", async () => {
        mockAccountFindFirst.mockResolvedValue(mockStudentAccount);
        mockStudentFindFirst.mockResolvedValue(mockStudent);
        mockAccountFindMany
          .mockResolvedValueOnce(mockAdminAccounts) // For email
          .mockResolvedValueOnce(mockManagerAccounts); // For notifications

        await requestAccountDeletion({ accountId: mockAccountId });

        expect(mockCreateNotification).toHaveBeenCalledTimes(mockManagerAccounts.length);
        expect(mockCreateNotification).toHaveBeenCalledWith(
          expect.objectContaining({
            account_id: "admin-1",
            type: NotificationType.WARNING,
            title: "Konto-Löschungsanfrage",
            priority: NotificationPriority.HIGH,
            entity_type: "account",
            entity_id: mockAccountId,
          })
        );
      });

      it("should include reason in notification if provided", async () => {
        mockAccountFindFirst.mockResolvedValue(mockStudentAccount);
        mockStudentFindFirst.mockResolvedValue(mockStudent);
        mockAccountFindMany.mockResolvedValue(mockAdminAccounts);

        await requestAccountDeletion({
          accountId: mockAccountId,
          reason: "Moving to another country",
        });

        expect(mockCreateNotification).toHaveBeenCalledWith(
          expect.objectContaining({
            message: expect.stringContaining("Moving to another country"),
            metadata: expect.objectContaining({
              reason: "Moving to another country",
            }),
          })
        );
      });

      it("should handle missing reason gracefully", async () => {
        mockAccountFindFirst.mockResolvedValue(mockStudentAccount);
        mockStudentFindFirst.mockResolvedValue(mockStudent);
        mockAccountFindMany.mockResolvedValue(mockAdminAccounts);

        const result = await requestAccountDeletion({ accountId: mockAccountId });

        expect(result.success).toBe(true);
        expect(mockCreateNotification).toHaveBeenCalledWith(
          expect.objectContaining({
            metadata: expect.objectContaining({
              reason: null,
            }),
          })
        );
      });
    });

    describe("Instructor Deletion Request", () => {
      it("should process deletion request for an instructor account", async () => {
        mockAccountFindFirst.mockResolvedValue(mockInstructorAccount);
        mockInstructorFindFirst.mockResolvedValue(mockInstructor);
        mockAccountFindMany.mockResolvedValue(mockAdminAccounts);

        const result = await requestAccountDeletion({
          accountId: "account-instructor-123",
        });

        expect(result.success).toBe(true);
        expect(mockAccountDeletionRequestEmail).toHaveBeenCalledWith(
          expect.objectContaining({
            userName: "Hans Fahrlehrer",
            userType: "instructor",
          }),
          expect.any(Object)
        );
      });

      it("should correctly identify user type in notification", async () => {
        mockAccountFindFirst.mockResolvedValue(mockInstructorAccount);
        mockInstructorFindFirst.mockResolvedValue(mockInstructor);
        mockAccountFindMany.mockResolvedValue(mockAdminAccounts);

        await requestAccountDeletion({ accountId: "account-instructor-123" });

        expect(mockCreateNotification).toHaveBeenCalledWith(
          expect.objectContaining({
            message: expect.stringContaining("Fahrlehrer"),
            metadata: expect.objectContaining({
              userType: "instructor",
            }),
          })
        );
      });
    });

    describe("Error Handling", () => {
      it("should throw error if account not found", async () => {
        mockAccountFindFirst.mockResolvedValue(null);

        await expect(
          requestAccountDeletion({ accountId: "non-existent" })
        ).rejects.toThrow("Account not found");
      });

      it("should continue if some emails fail to send", async () => {
        mockAccountFindFirst.mockResolvedValue(mockStudentAccount);
        mockStudentFindFirst.mockResolvedValue(mockStudent);
        mockAccountFindMany.mockResolvedValue(mockAdminAccounts);

        // First email succeeds, second fails
        mockSendEmail
          .mockResolvedValueOnce(undefined)
          .mockRejectedValueOnce(new Error("Email failed"));

        const result = await requestAccountDeletion({ accountId: mockAccountId });

        expect(result.emailsSent).toBe(1);
        expect(mockLoggerError).toHaveBeenCalled();
      });

      it("should continue if some notifications fail to create", async () => {
        mockAccountFindFirst.mockResolvedValue(mockStudentAccount);
        mockStudentFindFirst.mockResolvedValue(mockStudent);
        mockAccountFindMany.mockResolvedValue(mockAdminAccounts);

        // First notification succeeds, second fails
        mockCreateNotification
          .mockResolvedValueOnce({ id: "n-1" })
          .mockRejectedValueOnce(new Error("Notification failed"));

        const result = await requestAccountDeletion({ accountId: mockAccountId });

        expect(result.notificationsCreated).toBe(1);
        expect(mockLoggerError).toHaveBeenCalled();
      });

      it("should handle missing student entity gracefully", async () => {
        mockAccountFindFirst.mockResolvedValue(mockStudentAccount);
        mockStudentFindFirst.mockResolvedValue(null);
        mockAccountFindMany.mockResolvedValue(mockAdminAccounts);

        const result = await requestAccountDeletion({ accountId: mockAccountId });

        expect(result.success).toBe(true);
        // Should use default name
        expect(mockAccountDeletionRequestEmail).toHaveBeenCalledWith(
          expect.objectContaining({
            userName: "Unbekannter Benutzer",
          }),
          expect.any(Object)
        );
      });

      it("should handle missing instructor entity gracefully", async () => {
        mockAccountFindFirst.mockResolvedValue(mockInstructorAccount);
        mockInstructorFindFirst.mockResolvedValue(null);
        mockAccountFindMany.mockResolvedValue(mockAdminAccounts);

        const result = await requestAccountDeletion({ accountId: "account-instructor-123" });

        expect(result.success).toBe(true);
        expect(mockAccountDeletionRequestEmail).toHaveBeenCalledWith(
          expect.objectContaining({
            userName: "Unbekannter Benutzer",
          }),
          expect.any(Object)
        );
      });
    });

    describe("Email Content", () => {
      it("should include correct data in email template", async () => {
        mockAccountFindFirst.mockResolvedValue(mockStudentAccount);
        mockStudentFindFirst.mockResolvedValue(mockStudent);
        mockAccountFindMany.mockResolvedValue(mockAdminAccounts);

        await requestAccountDeletion({
          accountId: mockAccountId,
          reason: "Test reason",
        });

        expect(mockAccountDeletionRequestEmail).toHaveBeenCalledWith(
          {
            userName: "Max Mustermann",
            userEmail: "student@example.com",
            userType: "student",
            requestDate: expect.any(String),
            reason: "Test reason",
            adminPanelUrl: "https://example.com/fs-manager/deletion-requests",
            language: "de",
          },
          expect.any(Object)
        );
      });

      it("should generate plain text version of email", async () => {
        mockAccountFindFirst.mockResolvedValue(mockStudentAccount);
        mockStudentFindFirst.mockResolvedValue(mockStudent);
        mockAccountFindMany.mockResolvedValue(mockAdminAccounts);

        await requestAccountDeletion({ accountId: mockAccountId });

        expect(mockAccountDeletionRequestEmailPlainText).toHaveBeenCalled();
        expect(mockSendEmail).toHaveBeenCalledWith(
          expect.objectContaining({
            html: "<html>Email content</html>",
            text: "Email content",
          })
        );
      });

      it("should use company branding from getEmailCompanyData", async () => {
        mockAccountFindFirst.mockResolvedValue(mockStudentAccount);
        mockStudentFindFirst.mockResolvedValue(mockStudent);
        mockAccountFindMany.mockResolvedValue(mockAdminAccounts);

        await requestAccountDeletion({ accountId: mockAccountId });

        expect(mockGetEmailCompanyData).toHaveBeenCalled();
        expect(mockAccountDeletionRequestEmail).toHaveBeenCalledWith(
          expect.any(Object),
          {
            companyName: "Test Driving School",
            logoUrl: "https://example.com/logo.png",
          }
        );
      });
    });

    describe("Notification Content", () => {
      it("should create notification with correct metadata", async () => {
        mockAccountFindFirst.mockResolvedValue(mockStudentAccount);
        mockStudentFindFirst.mockResolvedValue(mockStudent);
        mockAccountFindMany.mockResolvedValue(mockAdminAccounts);

        await requestAccountDeletion({
          accountId: mockAccountId,
          reason: "Test reason",
        });

        expect(mockCreateNotification).toHaveBeenCalledWith(
          expect.objectContaining({
            metadata: {
              userName: "Max Mustermann",
              userEmail: "student@example.com",
              userType: "student",
              requestDate: expect.any(String),
              reason: "Test reason",
              requestType: "ACCOUNT_DELETION",
            },
          })
        );
      });

      it("should include action URL to user accounts page", async () => {
        mockAccountFindFirst.mockResolvedValue(mockStudentAccount);
        mockStudentFindFirst.mockResolvedValue(mockStudent);
        mockAccountFindMany.mockResolvedValue(mockAdminAccounts);

        await requestAccountDeletion({ accountId: mockAccountId });

        expect(mockCreateNotification).toHaveBeenCalledWith(
          expect.objectContaining({
            action_url: "/fs-manager/deletion-requests",
          })
        );
      });
    });

    describe("Audit Logging", () => {
      it("should log successful deletion request", async () => {
        mockAccountFindFirst.mockResolvedValue(mockStudentAccount);
        mockStudentFindFirst.mockResolvedValue(mockStudent);
        mockAccountFindMany.mockResolvedValue(mockAdminAccounts);

        await requestAccountDeletion({ accountId: mockAccountId });

        expect(mockLoggerInfo).toHaveBeenCalledWith(
          "Account deletion request processed",
          expect.objectContaining({
            context: expect.objectContaining({
              accountId: mockAccountId,
              userName: "Max Mustermann",
            }),
          })
        );
      });
    });

    describe("Role-based Notifications", () => {
      it("should query admins for email notifications", async () => {
        mockAccountFindFirst.mockResolvedValue(mockStudentAccount);
        mockStudentFindFirst.mockResolvedValue(mockStudent);
        mockAccountFindMany.mockResolvedValue(mockAdminAccounts);

        await requestAccountDeletion({ accountId: mockAccountId });

        // First call is for email recipients (SUPER_ADMIN only)
        expect(mockAccountFindMany).toHaveBeenNthCalledWith(
          1,
          expect.objectContaining({
            where: expect.objectContaining({
              account_roles: {
                some: {
                  role: {
                    name: { in: ["SUPER_ADMIN"] },
                    deleted_at: null,
                  },
                  deleted_at: null,
                },
              },
            }),
          })
        );
      });

      it("should query managers for in-app notifications", async () => {
        mockAccountFindFirst.mockResolvedValue(mockStudentAccount);
        mockStudentFindFirst.mockResolvedValue(mockStudent);
        mockAccountFindMany.mockResolvedValue(mockAdminAccounts);

        await requestAccountDeletion({ accountId: mockAccountId });

        // Second call is for notification recipients (SUPER_ADMIN, ADMIN, MANAGER)
        expect(mockAccountFindMany).toHaveBeenNthCalledWith(
          2,
          expect.objectContaining({
            where: expect.objectContaining({
              account_roles: {
                some: {
                  role: {
                    name: { in: ["SUPER_ADMIN", "ADMIN", "MANAGER"] },
                    deleted_at: null,
                  },
                  deleted_at: null,
                },
              },
            }),
          })
        );
      });

      it("should only include active accounts", async () => {
        mockAccountFindFirst.mockResolvedValue(mockStudentAccount);
        mockStudentFindFirst.mockResolvedValue(mockStudent);
        mockAccountFindMany.mockResolvedValue(mockAdminAccounts);

        await requestAccountDeletion({ accountId: mockAccountId });

        expect(mockAccountFindMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              deleted_at: null,
              is_active: true,
            }),
          })
        );
      });
    });

    describe("No Admins Scenario", () => {
      it("should handle case with no admin emails", async () => {
        mockAccountFindFirst.mockResolvedValue(mockStudentAccount);
        mockStudentFindFirst.mockResolvedValue(mockStudent);
        mockAccountFindMany.mockResolvedValue([]);

        const result = await requestAccountDeletion({ accountId: mockAccountId });

        expect(result.success).toBe(true);
        expect(result.emailsSent).toBe(0);
        expect(result.notificationsCreated).toBe(0);
      });
    });

    describe("Admin Panel URL", () => {
      it("should construct admin panel URL from CLIENT_URL", async () => {
        mockAccountFindFirst.mockResolvedValue(mockStudentAccount);
        mockStudentFindFirst.mockResolvedValue(mockStudent);
        mockAccountFindMany.mockResolvedValue(mockAdminAccounts);

        await requestAccountDeletion({ accountId: mockAccountId });

        expect(mockAccountDeletionRequestEmail).toHaveBeenCalledWith(
          expect.objectContaining({
            adminPanelUrl: "https://example.com/fs-manager/deletion-requests",
          }),
          expect.any(Object)
        );
      });
    });
  });
});
