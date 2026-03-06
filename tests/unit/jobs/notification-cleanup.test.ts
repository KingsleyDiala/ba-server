import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock the notification service
const mockCleanupExpiredNotifications = jest.fn();

jest.unstable_mockModule("@/services/notification-service.js", () => ({
  __esModule: true,
  cleanupExpiredNotifications: mockCleanupExpiredNotifications,
  createNotification: jest.fn(),
  fireWebPushIfEnabled: jest.fn().mockResolvedValue(undefined),
}));

// Mock session service
jest.unstable_mockModule("@/services/db/auth/session-service.js", () => ({
  __esModule: true,
  createAuditLogService: jest.fn(),
}));

// Mock notification templates
jest.unstable_mockModule("@/utils/notification-templates.js", () => ({
  __esModule: true,
  createJobFailureNotification: jest.fn(() => ({})),
}));

// Mock prisma
jest.unstable_mockModule("@/prismaClient.js", () => ({
  __esModule: true,
  default: {
    account: {
      findMany: jest.fn().mockResolvedValue([]),
    },
  },
}));

// Mock node-cron
const mockCronSchedule = jest.fn(() => ({
  start: jest.fn(),
  stop: jest.fn(),
}));

jest.unstable_mockModule("node-cron", () => ({
  __esModule: true,
  default: {
    schedule: mockCronSchedule,
    getTasks: jest.fn(() => new Map()),
  },
}));

// Mock logger
jest.unstable_mockModule("@/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  },
}));

describe("Notification Cleanup Job", () => {
  let notificationCleanupJob: typeof import("../../../src/jobs/notification-cleanup.js");
  let createAuditLogService: jest.Mock<any>;

  beforeAll(async () => {
    const sessionModule = await import("@/services/db/auth/session-service.js");
    createAuditLogService = sessionModule.createAuditLogService as jest.Mock<any>;

    notificationCleanupJob = await import("../../../src/jobs/notification-cleanup.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("triggerNotificationCleanup", () => {
    it("should clean up notifications successfully", async () => {
      mockCleanupExpiredNotifications.mockResolvedValue({ count: 15 });

      const result = await notificationCleanupJob.triggerNotificationCleanup();

      expect(result.success).toBe(true);
      expect(result.deletedCount).toBe(15);
      expect(mockCleanupExpiredNotifications).toHaveBeenCalled();
    });

    it("should return success when no notifications to delete", async () => {
      mockCleanupExpiredNotifications.mockResolvedValue({ count: 0 });

      const result = await notificationCleanupJob.triggerNotificationCleanup();

      expect(result.success).toBe(true);
      expect(result.deletedCount).toBe(0);
    });

    it("should handle errors gracefully", async () => {
      mockCleanupExpiredNotifications.mockRejectedValue(new Error("Database error"));

      const result = await notificationCleanupJob.triggerNotificationCleanup();

      expect(result.success).toBe(false);
      expect(result.error).toBe("Database error");
    });
  });

  describe("startNotificationCleanupJob", () => {
    it("should start the job successfully", () => {
      expect(() => {
        notificationCleanupJob.startNotificationCleanupJob();
      }).not.toThrow();
    });
  });

  describe("stopNotificationCleanupJob", () => {
    it("should stop the job successfully", () => {
      expect(() => {
        notificationCleanupJob.stopNotificationCleanupJob();
      }).not.toThrow();
    });
  });

  describe("notificationCleanupJob", () => {
    it("should export the cron scheduled task", () => {
      expect(notificationCleanupJob.notificationCleanupJob).toBeDefined();
    });
  });
});
