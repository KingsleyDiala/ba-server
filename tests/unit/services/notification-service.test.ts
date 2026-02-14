import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { NotificationType, NotificationPriority } from "@prisma/client";

// =============================================================================
// Mocks
// =============================================================================

// Mock Prisma client
const mockPrisma = {
  notification: {
    create: jest.fn(),
    findMany: jest.fn(),
    findFirst: jest.fn(),
    count: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    delete: jest.fn(),
    deleteMany: jest.fn(),
    groupBy: jest.fn(),
  },
};

jest.unstable_mockModule("../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock logger
const mockLogger = {
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn(),
};

jest.unstable_mockModule("../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: mockLogger,
}));

// Mock service-translation-helper
jest.unstable_mockModule("../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    general: {
      recordCreationFailed: () => "Failed to create record",
    },
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
    },
  },
}));

// =============================================================================
// Test Variables
// =============================================================================

let createNotification: typeof import("../../../src/services/notification-service.js").createNotification;
let createBulkNotifications: typeof import("../../../src/services/notification-service.js").createBulkNotifications;
let getAccountNotifications: typeof import("../../../src/services/notification-service.js").getAccountNotifications;
let getNotification: typeof import("../../../src/services/notification-service.js").getNotification;
let markAsRead: typeof import("../../../src/services/notification-service.js").markAsRead;
let markAllAsRead: typeof import("../../../src/services/notification-service.js").markAllAsRead;
let archiveNotification: typeof import("../../../src/services/notification-service.js").archiveNotification;
let deleteNotification: typeof import("../../../src/services/notification-service.js").deleteNotification;
let deleteAllNotifications: typeof import("../../../src/services/notification-service.js").deleteAllNotifications;
let getUnreadCount: typeof import("../../../src/services/notification-service.js").getUnreadCount;
let cleanupExpiredNotifications: typeof import("../../../src/services/notification-service.js").cleanupExpiredNotifications;
let getNotificationStats: typeof import("../../../src/services/notification-service.js").getNotificationStats;

// =============================================================================
// Test Helpers
// =============================================================================

function createMockNotification(overrides: Partial<{
  id: string;
  account_id: string;
  type: NotificationType;
  title: string;
  message: string;
  priority: NotificationPriority;
  entity_type: string | null;
  entity_id: string | null;
  action_url: string | null;
  metadata: Record<string, any> | null;
  is_read: boolean;
  read_at: Date | null;
  is_archived: boolean;
  archived_at: Date | null;
  expires_at: Date;
  created_at: Date;
  updated_at: Date;
}> = {}) {
  const now = new Date();
  return {
    id: "notification-1",
    account_id: "account-1",
    type: "BOOKING" as NotificationType,
    title: "Test Notification",
    message: "This is a test notification",
    priority: "NORMAL" as NotificationPriority,
    entity_type: null,
    entity_id: null,
    action_url: null,
    metadata: null,
    is_read: false,
    read_at: null,
    is_archived: false,
    archived_at: null,
    expires_at: new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000),
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

// =============================================================================
// Import Service After Mocks
// =============================================================================

beforeAll(async () => {
  const service = await import("../../../src/services/notification-service.js");
  createNotification = service.createNotification;
  createBulkNotifications = service.createBulkNotifications;
  getAccountNotifications = service.getAccountNotifications;
  getNotification = service.getNotification;
  markAsRead = service.markAsRead;
  markAllAsRead = service.markAllAsRead;
  archiveNotification = service.archiveNotification;
  deleteNotification = service.deleteNotification;
  deleteAllNotifications = service.deleteAllNotifications;
  getUnreadCount = service.getUnreadCount;
  cleanupExpiredNotifications = service.cleanupExpiredNotifications;
  getNotificationStats = service.getNotificationStats;
});

// =============================================================================
// Test Suites
// =============================================================================

describe("Notification Service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ===========================================================================
  // createNotification
  // ===========================================================================
  describe("createNotification", () => {
    it("should create a notification with all required fields", async () => {
      const mockNotification = createMockNotification();
      mockPrisma.notification.create.mockResolvedValue(mockNotification);

      const result = await createNotification({
        account_id: "account-1",
        type: "BOOKING" as NotificationType,
        title: "Test Notification",
        message: "This is a test notification",
      });

      expect(mockPrisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          account_id: "account-1",
          type: "BOOKING",
          title: "Test Notification",
          message: "This is a test notification",
          priority: "NORMAL",
        }),
      });
      expect(result).toEqual(mockNotification);
    });

    it("should create a notification with custom priority", async () => {
      const mockNotification = createMockNotification({
        priority: "HIGH" as NotificationPriority,
      });
      mockPrisma.notification.create.mockResolvedValue(mockNotification);

      const result = await createNotification({
        account_id: "account-1",
        type: "BOOKING" as NotificationType,
        title: "Urgent Notification",
        message: "This is urgent",
        priority: "HIGH" as NotificationPriority,
      });

      expect(mockPrisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          priority: "HIGH",
        }),
      });
      expect(result.priority).toBe("HIGH");
    });

    it("should create a notification with entity information", async () => {
      const mockNotification = createMockNotification({
        entity_type: "APPOINTMENT",
        entity_id: "appointment-123",
      });
      mockPrisma.notification.create.mockResolvedValue(mockNotification);

      const result = await createNotification({
        account_id: "account-1",
        type: "BOOKING" as NotificationType,
        title: "Booking Confirmed",
        message: "Your booking has been confirmed",
        entity_type: "APPOINTMENT",
        entity_id: "appointment-123",
      });

      expect(mockPrisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          entity_type: "APPOINTMENT",
          entity_id: "appointment-123",
        }),
      });
      expect(result.entity_type).toBe("APPOINTMENT");
      expect(result.entity_id).toBe("appointment-123");
    });

    it("should create a notification with action URL", async () => {
      const mockNotification = createMockNotification({
        action_url: "/appointments/123",
      });
      mockPrisma.notification.create.mockResolvedValue(mockNotification);

      const result = await createNotification({
        account_id: "account-1",
        type: "BOOKING" as NotificationType,
        title: "View Appointment",
        message: "Click to view your appointment",
        action_url: "/appointments/123",
      });

      expect(mockPrisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          action_url: "/appointments/123",
        }),
      });
      expect(result.action_url).toBe("/appointments/123");
    });

    it("should create a notification with metadata", async () => {
      const metadata = { appointmentId: "123", instructorName: "Max" };
      const mockNotification = createMockNotification({ metadata });
      mockPrisma.notification.create.mockResolvedValue(mockNotification);

      const result = await createNotification({
        account_id: "account-1",
        type: "BOOKING" as NotificationType,
        title: "Test",
        message: "Test",
        metadata,
      });

      expect(mockPrisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          metadata,
        }),
      });
      expect(result.metadata).toEqual(metadata);
    });

    it("should use default expiration of 90 days if not provided", async () => {
      const mockNotification = createMockNotification();
      mockPrisma.notification.create.mockResolvedValue(mockNotification);

      await createNotification({
        account_id: "account-1",
        type: "BOOKING" as NotificationType,
        title: "Test",
        message: "Test",
      });

      const createCall = mockPrisma.notification.create.mock.calls[0][0];
      const expiresAt = createCall.data.expires_at;
      const now = new Date();
      const expectedExpiry = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);

      // Check that expiry is approximately 90 days from now (within 1 minute tolerance)
      expect(Math.abs(expiresAt.getTime() - expectedExpiry.getTime())).toBeLessThan(60000);
    });

    it("should use custom expiration date if provided", async () => {
      const customExpiry = new Date("2025-12-31");
      const mockNotification = createMockNotification({ expires_at: customExpiry });
      mockPrisma.notification.create.mockResolvedValue(mockNotification);

      await createNotification({
        account_id: "account-1",
        type: "BOOKING" as NotificationType,
        title: "Test",
        message: "Test",
        expires_at: customExpiry,
      });

      expect(mockPrisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          expires_at: customExpiry,
        }),
      });
    });

    it("should throw BadRequestError when creation fails", async () => {
      mockPrisma.notification.create.mockRejectedValue(new Error("Database error"));

      await expect(
        createNotification({
          account_id: "account-1",
          type: "BOOKING" as NotificationType,
          title: "Test",
          message: "Test",
        })
      ).rejects.toThrow();

      expect(mockLogger.error).toHaveBeenCalledWith(
        "Failed to create notification",
        expect.any(Error)
      );
    });

    it("should handle non-Error objects in catch block", async () => {
      mockPrisma.notification.create.mockRejectedValue("String error");

      await expect(
        createNotification({
          account_id: "account-1",
          type: "BOOKING" as NotificationType,
          title: "Test",
          message: "Test",
        })
      ).rejects.toThrow();

      expect(mockLogger.error).toHaveBeenCalledWith(
        "Failed to create notification",
        { error: "String error" }
      );
    });
  });

  // ===========================================================================
  // createBulkNotifications
  // ===========================================================================
  describe("createBulkNotifications", () => {
    it("should create multiple notifications", async () => {
      const mockNotification1 = createMockNotification({ id: "notification-1" });
      const mockNotification2 = createMockNotification({ id: "notification-2" });

      mockPrisma.notification.create
        .mockResolvedValueOnce(mockNotification1)
        .mockResolvedValueOnce(mockNotification2);

      const result = await createBulkNotifications([
        {
          account_id: "account-1",
          type: "BOOKING" as NotificationType,
          title: "Notification 1",
          message: "Message 1",
        },
        {
          account_id: "account-2",
          type: "SYSTEM" as NotificationType,
          title: "Notification 2",
          message: "Message 2",
        },
      ]);

      expect(mockPrisma.notification.create).toHaveBeenCalledTimes(2);
      expect(result).toHaveLength(2);
      expect(result[0].id).toBe("notification-1");
      expect(result[1].id).toBe("notification-2");
    });

    it("should return empty array for empty input", async () => {
      const result = await createBulkNotifications([]);

      expect(result).toEqual([]);
      expect(mockPrisma.notification.create).not.toHaveBeenCalled();
    });

    it("should throw BadRequestError when any creation fails", async () => {
      mockPrisma.notification.create
        .mockResolvedValueOnce(createMockNotification())
        .mockRejectedValueOnce(new Error("Database error"));

      await expect(
        createBulkNotifications([
          {
            account_id: "account-1",
            type: "BOOKING" as NotificationType,
            title: "Notification 1",
            message: "Message 1",
          },
          {
            account_id: "account-2",
            type: "SYSTEM" as NotificationType,
            title: "Notification 2",
            message: "Message 2",
          },
        ])
      ).rejects.toThrow();

      expect(mockLogger.error).toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // getAccountNotifications
  // ===========================================================================
  describe("getAccountNotifications", () => {
    it("should return notifications with default pagination", async () => {
      const mockNotifications = [
        createMockNotification({ id: "notification-1" }),
        createMockNotification({ id: "notification-2" }),
      ];

      mockPrisma.notification.findMany.mockResolvedValue(mockNotifications);
      mockPrisma.notification.count
        .mockResolvedValueOnce(10) // totalCount
        .mockResolvedValueOnce(5);  // unreadCount

      const result = await getAccountNotifications("account-1");

      expect(mockPrisma.notification.findMany).toHaveBeenCalledWith({
        where: {
          account_id: "account-1",
          is_archived: false,
        },
        orderBy: { created_at: "desc" },
        skip: 0,
        take: 20,
      });
      expect(result.notifications).toHaveLength(2);
      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(20);
      expect(result.totalCount).toBe(10);
      expect(result.unreadCount).toBe(5);
      expect(result.totalPages).toBe(1);
    });

    it("should apply custom pagination", async () => {
      mockPrisma.notification.findMany.mockResolvedValue([]);
      mockPrisma.notification.count
        .mockResolvedValueOnce(100)
        .mockResolvedValueOnce(50);

      const result = await getAccountNotifications("account-1", {
        page: 3,
        pageSize: 10,
      });

      expect(mockPrisma.notification.findMany).toHaveBeenCalledWith({
        where: expect.any(Object),
        orderBy: { created_at: "desc" },
        skip: 20, // (3-1) * 10
        take: 10,
      });
      expect(result.page).toBe(3);
      expect(result.pageSize).toBe(10);
      expect(result.totalPages).toBe(10); // 100 / 10
    });

    it("should filter by notification type", async () => {
      mockPrisma.notification.findMany.mockResolvedValue([]);
      mockPrisma.notification.count
        .mockResolvedValueOnce(5)
        .mockResolvedValueOnce(3);

      await getAccountNotifications("account-1", {
        type: "BOOKING" as NotificationType,
      });

      expect(mockPrisma.notification.findMany).toHaveBeenCalledWith({
        where: expect.objectContaining({
          type: "BOOKING",
        }),
        orderBy: expect.any(Object),
        skip: expect.any(Number),
        take: expect.any(Number),
      });
    });

    it("should filter by priority", async () => {
      mockPrisma.notification.findMany.mockResolvedValue([]);
      mockPrisma.notification.count
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(2);

      await getAccountNotifications("account-1", {
        priority: "HIGH" as NotificationPriority,
      });

      expect(mockPrisma.notification.findMany).toHaveBeenCalledWith({
        where: expect.objectContaining({
          priority: "HIGH",
        }),
        orderBy: expect.any(Object),
        skip: expect.any(Number),
        take: expect.any(Number),
      });
    });

    it("should filter by read status", async () => {
      mockPrisma.notification.findMany.mockResolvedValue([]);
      mockPrisma.notification.count
        .mockResolvedValueOnce(5)
        .mockResolvedValueOnce(5);

      await getAccountNotifications("account-1", {
        is_read: false,
      });

      expect(mockPrisma.notification.findMany).toHaveBeenCalledWith({
        where: expect.objectContaining({
          is_read: false,
        }),
        orderBy: expect.any(Object),
        skip: expect.any(Number),
        take: expect.any(Number),
      });
    });

    it("should filter by archived status", async () => {
      mockPrisma.notification.findMany.mockResolvedValue([]);
      mockPrisma.notification.count
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(0);

      await getAccountNotifications("account-1", {
        is_archived: true,
      });

      expect(mockPrisma.notification.findMany).toHaveBeenCalledWith({
        where: expect.objectContaining({
          is_archived: true,
        }),
        orderBy: expect.any(Object),
        skip: expect.any(Number),
        take: expect.any(Number),
      });
    });

    it("should apply multiple filters simultaneously", async () => {
      mockPrisma.notification.findMany.mockResolvedValue([]);
      mockPrisma.notification.count
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(2);

      await getAccountNotifications("account-1", {
        type: "BOOKING" as NotificationType,
        priority: "HIGH" as NotificationPriority,
        is_read: false,
        is_archived: false,
      });

      expect(mockPrisma.notification.findMany).toHaveBeenCalledWith({
        where: expect.objectContaining({
          account_id: "account-1",
          type: "BOOKING",
          priority: "HIGH",
          is_read: false,
          is_archived: false,
        }),
        orderBy: expect.any(Object),
        skip: expect.any(Number),
        take: expect.any(Number),
      });
    });

    it("should calculate total pages correctly with partial page", async () => {
      mockPrisma.notification.findMany.mockResolvedValue([]);
      mockPrisma.notification.count
        .mockResolvedValueOnce(25) // totalCount
        .mockResolvedValueOnce(10);

      const result = await getAccountNotifications("account-1", {
        pageSize: 10,
      });

      expect(result.totalPages).toBe(3); // ceil(25/10) = 3
    });
  });

  // ===========================================================================
  // getNotification
  // ===========================================================================
  describe("getNotification", () => {
    it("should return notification if found and belongs to account", async () => {
      const mockNotification = createMockNotification();
      mockPrisma.notification.findFirst.mockResolvedValue(mockNotification);

      const result = await getNotification("notification-1", "account-1");

      expect(mockPrisma.notification.findFirst).toHaveBeenCalledWith({
        where: {
          id: "notification-1",
          account_id: "account-1",
        },
      });
      expect(result).toEqual(mockNotification);
    });

    it("should throw NotFoundError if notification does not exist", async () => {
      mockPrisma.notification.findFirst.mockResolvedValue(null);

      await expect(
        getNotification("non-existent", "account-1")
      ).rejects.toThrow();
    });

    it("should throw NotFoundError if notification belongs to different account", async () => {
      mockPrisma.notification.findFirst.mockResolvedValue(null);

      await expect(
        getNotification("notification-1", "wrong-account")
      ).rejects.toThrow();
    });
  });

  // ===========================================================================
  // markAsRead
  // ===========================================================================
  describe("markAsRead", () => {
    it("should mark notification as read", async () => {
      const mockNotification = createMockNotification();
      const mockUpdatedNotification = createMockNotification({
        is_read: true,
        read_at: new Date(),
      });

      mockPrisma.notification.findFirst.mockResolvedValue(mockNotification);
      mockPrisma.notification.update.mockResolvedValue(mockUpdatedNotification);

      const result = await markAsRead("notification-1", "account-1");

      expect(mockPrisma.notification.findFirst).toHaveBeenCalledWith({
        where: {
          id: "notification-1",
          account_id: "account-1",
        },
      });
      expect(mockPrisma.notification.update).toHaveBeenCalledWith({
        where: { id: "notification-1" },
        data: {
          is_read: true,
          read_at: expect.any(Date),
        },
      });
      expect(result.is_read).toBe(true);
      expect(result.read_at).not.toBeNull();
    });

    it("should throw NotFoundError if notification does not exist", async () => {
      mockPrisma.notification.findFirst.mockResolvedValue(null);

      await expect(
        markAsRead("non-existent", "account-1")
      ).rejects.toThrow();

      expect(mockPrisma.notification.update).not.toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // markAllAsRead
  // ===========================================================================
  describe("markAllAsRead", () => {
    it("should mark all unread notifications as read", async () => {
      mockPrisma.notification.updateMany.mockResolvedValue({ count: 5 });

      const result = await markAllAsRead("account-1");

      expect(mockPrisma.notification.updateMany).toHaveBeenCalledWith({
        where: {
          account_id: "account-1",
          is_read: false,
        },
        data: {
          is_read: true,
          read_at: expect.any(Date),
        },
      });
      expect(result).toEqual({ count: 5 });
    });

    it("should return count 0 if no unread notifications", async () => {
      mockPrisma.notification.updateMany.mockResolvedValue({ count: 0 });

      const result = await markAllAsRead("account-1");

      expect(result).toEqual({ count: 0 });
    });
  });

  // ===========================================================================
  // archiveNotification
  // ===========================================================================
  describe("archiveNotification", () => {
    it("should archive notification", async () => {
      const mockNotification = createMockNotification();
      const mockArchivedNotification = createMockNotification({
        is_archived: true,
        archived_at: new Date(),
      });

      mockPrisma.notification.findFirst.mockResolvedValue(mockNotification);
      mockPrisma.notification.update.mockResolvedValue(mockArchivedNotification);

      const result = await archiveNotification("notification-1", "account-1");

      expect(mockPrisma.notification.findFirst).toHaveBeenCalledWith({
        where: {
          id: "notification-1",
          account_id: "account-1",
        },
      });
      expect(mockPrisma.notification.update).toHaveBeenCalledWith({
        where: { id: "notification-1" },
        data: {
          is_archived: true,
          archived_at: expect.any(Date),
        },
      });
      expect(result.is_archived).toBe(true);
      expect(result.archived_at).not.toBeNull();
    });

    it("should throw NotFoundError if notification does not exist", async () => {
      mockPrisma.notification.findFirst.mockResolvedValue(null);

      await expect(
        archiveNotification("non-existent", "account-1")
      ).rejects.toThrow();

      expect(mockPrisma.notification.update).not.toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // deleteNotification
  // ===========================================================================
  describe("deleteNotification", () => {
    it("should delete notification", async () => {
      const mockNotification = createMockNotification();
      mockPrisma.notification.findFirst.mockResolvedValue(mockNotification);
      mockPrisma.notification.delete.mockResolvedValue(mockNotification);

      await deleteNotification("notification-1", "account-1");

      expect(mockPrisma.notification.findFirst).toHaveBeenCalledWith({
        where: {
          id: "notification-1",
          account_id: "account-1",
        },
      });
      expect(mockPrisma.notification.delete).toHaveBeenCalledWith({
        where: { id: "notification-1" },
      });
    });

    it("should throw NotFoundError if notification does not exist", async () => {
      mockPrisma.notification.findFirst.mockResolvedValue(null);

      await expect(
        deleteNotification("non-existent", "account-1")
      ).rejects.toThrow();

      expect(mockPrisma.notification.delete).not.toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // deleteAllNotifications
  // ===========================================================================
  describe("deleteAllNotifications", () => {
    it("should delete all notifications for an account", async () => {
      mockPrisma.notification.deleteMany.mockResolvedValue({ count: 10 });

      const result = await deleteAllNotifications("account-1");

      expect(mockPrisma.notification.deleteMany).toHaveBeenCalledWith({
        where: { account_id: "account-1" },
      });
      expect(result).toEqual({ count: 10 });
    });

    it("should return count 0 if no notifications to delete", async () => {
      mockPrisma.notification.deleteMany.mockResolvedValue({ count: 0 });

      const result = await deleteAllNotifications("account-1");

      expect(result).toEqual({ count: 0 });
    });
  });

  // ===========================================================================
  // getUnreadCount
  // ===========================================================================
  describe("getUnreadCount", () => {
    it("should return count of unread notifications", async () => {
      mockPrisma.notification.count.mockResolvedValue(5);

      const result = await getUnreadCount("account-1");

      expect(mockPrisma.notification.count).toHaveBeenCalledWith({
        where: {
          account_id: "account-1",
          is_read: false,
          is_archived: false,
        },
      });
      expect(result).toBe(5);
    });

    it("should return 0 if no unread notifications", async () => {
      mockPrisma.notification.count.mockResolvedValue(0);

      const result = await getUnreadCount("account-1");

      expect(result).toBe(0);
    });
  });

  // ===========================================================================
  // cleanupExpiredNotifications
  // ===========================================================================
  describe("cleanupExpiredNotifications", () => {
    it("should delete expired notifications", async () => {
      mockPrisma.notification.deleteMany.mockResolvedValue({ count: 15 });

      const result = await cleanupExpiredNotifications();

      expect(mockPrisma.notification.deleteMany).toHaveBeenCalledWith({
        where: {
          expires_at: {
            lte: expect.any(Date),
          },
        },
      });
      expect(result).toEqual({ count: 15 });
      expect(mockLogger.info).toHaveBeenCalledWith(
        "Cleaned up 15 expired notifications"
      );
    });

    it("should return count 0 if no expired notifications", async () => {
      mockPrisma.notification.deleteMany.mockResolvedValue({ count: 0 });

      const result = await cleanupExpiredNotifications();

      expect(result).toEqual({ count: 0 });
      expect(mockLogger.info).toHaveBeenCalledWith(
        "Cleaned up 0 expired notifications"
      );
    });
  });

  // ===========================================================================
  // getNotificationStats
  // ===========================================================================
  describe("getNotificationStats", () => {
    it("should return comprehensive statistics", async () => {
      mockPrisma.notification.count
        .mockResolvedValueOnce(50) // total
        .mockResolvedValueOnce(20); // unread

      mockPrisma.notification.groupBy
        .mockResolvedValueOnce([
          { type: "BOOKING", _count: 25 },
          { type: "SYSTEM", _count: 15 },
          { type: "PAYMENT", _count: 10 },
        ])
        .mockResolvedValueOnce([
          { priority: "HIGH", _count: 5 },
          { priority: "NORMAL", _count: 12 },
          { priority: "LOW", _count: 3 },
        ]);

      const result = await getNotificationStats("account-1");

      expect(mockPrisma.notification.count).toHaveBeenCalledTimes(2);
      expect(mockPrisma.notification.groupBy).toHaveBeenCalledTimes(2);

      expect(result.total).toBe(50);
      expect(result.unread).toBe(20);
      expect(result.byType).toEqual({
        BOOKING: 25,
        SYSTEM: 15,
        PAYMENT: 10,
      });
      expect(result.byPriority).toEqual({
        HIGH: 5,
        NORMAL: 12,
        LOW: 3,
      });
    });

    it("should return empty objects for accounts with no notifications", async () => {
      mockPrisma.notification.count
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(0);

      mockPrisma.notification.groupBy
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      const result = await getNotificationStats("account-1");

      expect(result.total).toBe(0);
      expect(result.unread).toBe(0);
      expect(result.byType).toEqual({});
      expect(result.byPriority).toEqual({});
    });

    it("should exclude archived notifications from stats", async () => {
      mockPrisma.notification.count
        .mockResolvedValueOnce(30)
        .mockResolvedValueOnce(10);

      mockPrisma.notification.groupBy
        .mockResolvedValueOnce([{ type: "BOOKING", _count: 30 }])
        .mockResolvedValueOnce([{ priority: "NORMAL", _count: 10 }]);

      await getNotificationStats("account-1");

      // Verify that is_archived: false is included in the where clause
      expect(mockPrisma.notification.count).toHaveBeenCalledWith({
        where: { account_id: "account-1", is_archived: false },
      });

      expect(mockPrisma.notification.groupBy).toHaveBeenCalledWith({
        by: ["type"],
        where: { account_id: "account-1", is_archived: false },
        _count: true,
      });
    });
  });

  // ===========================================================================
  // Edge Cases and Integration Scenarios
  // ===========================================================================
  describe("Edge Cases", () => {
    it("should handle concurrent notification creation", async () => {
      const notifications = Array.from({ length: 10 }, (_, i) =>
        createMockNotification({ id: `notification-${i}` })
      );

      notifications.forEach((notif, i) => {
        mockPrisma.notification.create.mockResolvedValueOnce(notifications[i]);
      });

      const result = await createBulkNotifications(
        Array.from({ length: 10 }, (_, i) => ({
          account_id: `account-${i}`,
          type: "BOOKING" as NotificationType,
          title: `Notification ${i}`,
          message: `Message ${i}`,
        }))
      );

      expect(result).toHaveLength(10);
    });

    it("should handle notification with all optional fields", async () => {
      const fullNotification = createMockNotification({
        entity_type: "LESSON",
        entity_id: "lesson-123",
        action_url: "/lessons/123",
        metadata: { key: "value", nested: { data: true } },
        priority: "URGENT" as NotificationPriority,
      });

      mockPrisma.notification.create.mockResolvedValue(fullNotification);

      const result = await createNotification({
        account_id: "account-1",
        type: "SCHEDULE" as NotificationType,
        title: "Full Notification",
        message: "This notification has all fields",
        priority: "URGENT" as NotificationPriority,
        entity_type: "LESSON",
        entity_id: "lesson-123",
        action_url: "/lessons/123",
        metadata: { key: "value", nested: { data: true } },
        expires_at: new Date("2025-12-31"),
      });

      expect(result.entity_type).toBe("LESSON");
      expect(result.entity_id).toBe("lesson-123");
      expect(result.action_url).toBe("/lessons/123");
      expect(result.metadata).toEqual({ key: "value", nested: { data: true } });
    });

    it("should handle special characters in notification content", async () => {
      const mockNotification = createMockNotification({
        title: "Termin mit <script>alert('xss')</script>",
        message: "Treffpunkt: Hauptstraße 123 & Nebenstraße",
      });

      mockPrisma.notification.create.mockResolvedValue(mockNotification);

      const result = await createNotification({
        account_id: "account-1",
        type: "BOOKING" as NotificationType,
        title: "Termin mit <script>alert('xss')</script>",
        message: "Treffpunkt: Hauptstraße 123 & Nebenstraße",
      });

      expect(result.title).toBe("Termin mit <script>alert('xss')</script>");
      expect(result.message).toBe("Treffpunkt: Hauptstraße 123 & Nebenstraße");
    });

    it("should handle empty string in optional fields", async () => {
      const mockNotification = createMockNotification({
        action_url: "",
        entity_type: "",
        entity_id: "",
      });

      mockPrisma.notification.create.mockResolvedValue(mockNotification);

      const result = await createNotification({
        account_id: "account-1",
        type: "BOOKING" as NotificationType,
        title: "Test",
        message: "Test",
        action_url: "",
        entity_type: "",
        entity_id: "",
      });

      expect(result.action_url).toBe("");
      expect(result.entity_type).toBe("");
      expect(result.entity_id).toBe("");
    });
  });

  // ===========================================================================
  // Pagination Edge Cases
  // ===========================================================================
  describe("Pagination Edge Cases", () => {
    it("should handle page beyond total pages", async () => {
      mockPrisma.notification.findMany.mockResolvedValue([]);
      mockPrisma.notification.count
        .mockResolvedValueOnce(10)
        .mockResolvedValueOnce(5);

      const result = await getAccountNotifications("account-1", {
        page: 100,
        pageSize: 10,
      });

      expect(result.notifications).toHaveLength(0);
      expect(result.page).toBe(100);
      expect(result.totalPages).toBe(1);
    });

    it("should handle pageSize of 1", async () => {
      const mockNotification = createMockNotification();
      mockPrisma.notification.findMany.mockResolvedValue([mockNotification]);
      mockPrisma.notification.count
        .mockResolvedValueOnce(50)
        .mockResolvedValueOnce(25);

      const result = await getAccountNotifications("account-1", {
        page: 1,
        pageSize: 1,
      });

      expect(result.notifications).toHaveLength(1);
      expect(result.pageSize).toBe(1);
      expect(result.totalPages).toBe(50);
    });

    it("should handle large pageSize", async () => {
      const mockNotifications = Array.from({ length: 10 }, (_, i) =>
        createMockNotification({ id: `notification-${i}` })
      );

      mockPrisma.notification.findMany.mockResolvedValue(mockNotifications);
      mockPrisma.notification.count
        .mockResolvedValueOnce(10)
        .mockResolvedValueOnce(5);

      const result = await getAccountNotifications("account-1", {
        page: 1,
        pageSize: 1000,
      });

      expect(result.notifications).toHaveLength(10);
      expect(result.pageSize).toBe(1000);
      expect(result.totalPages).toBe(1);
    });
  });
});
