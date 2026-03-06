/**
 * Notification Controller Unit Tests
 *
 * Tests for notification-related HTTP handlers:
 * - Get notifications with pagination/filtering
 * - Get single notification
 * - Mark as read (single/all)
 * - Archive and delete notifications
 * - Unread count and statistics
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock notification service
const mockGetAccountNotifications = jest.fn();
const mockGetNotification = jest.fn();
const mockMarkAsRead = jest.fn();
const mockMarkAllAsRead = jest.fn();
const mockArchiveNotification = jest.fn();
const mockDeleteNotification = jest.fn();
const mockDeleteAllNotifications = jest.fn();
const mockGetUnreadCount = jest.fn();
const mockGetNotificationStats = jest.fn();

jest.unstable_mockModule("@/services/notification-service.js", () => ({
  __esModule: true,
  getAccountNotifications: mockGetAccountNotifications,
  getNotification: mockGetNotification,
  markAsRead: mockMarkAsRead,
  markAllAsRead: mockMarkAllAsRead,
  archiveNotification: mockArchiveNotification,
  deleteNotification: mockDeleteNotification,
  deleteAllNotifications: mockDeleteAllNotifications,
  getUnreadCount: mockGetUnreadCount,
  getNotificationStats: mockGetNotificationStats,
  fireWebPushIfEnabled: jest.fn().mockResolvedValue(undefined),
}));

// Mock app error
jest.unstable_mockModule("@/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
}));

// Mock translation helper
jest.unstable_mockModule("@/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({
    notification: {
      retrieved: () => "Notifications retrieved successfully",
      retrievedSingle: () => "Notification retrieved successfully",
      markedRead: () => "Notification marked as read",
      markedAllRead: () => "All notifications marked as read",
      archived: () => "Notification archived",
      deleted: () => "Notification deleted",
      deletedAll: () => "All notifications deleted",
      unreadCountRetrieved: () => "Unread count retrieved",
      statsRetrieved: () => "Statistics retrieved",
    },
  })),
}));

describe("Notification Controller Tests", () => {
  let getNotifications: any;
  let getNotificationById: any;
  let markNotificationAsRead: any;
  let markAllNotificationsAsRead: any;
  let archiveNotificationById: any;
  let deleteNotificationById: any;
  let deleteAllNotificationsForUser: any;
  let getUnreadNotificationCount: any;
  let getNotificationStatistics: any;

  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeAll(async () => {
    const controller = await import("../../../src/controllers/notification-controller.js");
    getNotifications = controller.getNotifications;
    getNotificationById = controller.getNotificationById;
    markNotificationAsRead = controller.markNotificationAsRead;
    markAllNotificationsAsRead = controller.markAllNotificationsAsRead;
    archiveNotificationById = controller.archiveNotificationById;
    deleteNotificationById = controller.deleteNotificationById;
    deleteAllNotificationsForUser = controller.deleteAllNotificationsForUser;
    getUnreadNotificationCount = controller.getUnreadNotificationCount;
    getNotificationStatistics = controller.getNotificationStatistics;
  });

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      user: { id: "account-123" },
      get: jest.fn().mockReturnValue("Mozilla/5.0"),
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("getNotifications", () => {
    const mockNotificationsData = {
      notifications: [
        {
          id: "notif-1",
          title: "Lesson Reminder",
          body: "Your lesson is tomorrow",
          type: "LESSON_REMINDER",
          is_read: false,
          created_at: new Date(),
        },
        {
          id: "notif-2",
          title: "Payment Received",
          body: "Payment of 50 EUR received",
          type: "PAYMENT",
          is_read: true,
          created_at: new Date(),
        },
      ],
      pagination: {
        page: 1,
        pageSize: 20,
        total: 2,
        totalPages: 1,
      },
    };

    it("should get notifications successfully with default pagination", async () => {
      mockGetAccountNotifications.mockResolvedValue(mockNotificationsData);

      await getNotifications(mockReq, mockRes, mockNext);

      expect(mockGetAccountNotifications).toHaveBeenCalledWith("account-123", {
        page: 1,
        pageSize: 20,
        is_read: undefined,
        is_archived: false,
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Notifications retrieved successfully",
        data: mockNotificationsData,
      });
    });

    it("should get notifications with custom pagination", async () => {
      mockReq.query = { page: "2", pageSize: "10" };
      mockGetAccountNotifications.mockResolvedValue(mockNotificationsData);

      await getNotifications(mockReq, mockRes, mockNext);

      expect(mockGetAccountNotifications).toHaveBeenCalledWith("account-123", {
        page: 2,
        pageSize: 10,
        is_read: undefined,
        is_archived: false,
      });
    });

    it("should filter notifications by type", async () => {
      mockReq.query = { type: "LESSON_REMINDER" };
      mockGetAccountNotifications.mockResolvedValue(mockNotificationsData);

      await getNotifications(mockReq, mockRes, mockNext);

      expect(mockGetAccountNotifications).toHaveBeenCalledWith("account-123", {
        page: 1,
        pageSize: 20,
        is_read: undefined,
        is_archived: false,
        type: "LESSON_REMINDER",
      });
    });

    it("should filter notifications by priority", async () => {
      mockReq.query = { priority: "HIGH" };
      mockGetAccountNotifications.mockResolvedValue(mockNotificationsData);

      await getNotifications(mockReq, mockRes, mockNext);

      expect(mockGetAccountNotifications).toHaveBeenCalledWith("account-123", {
        page: 1,
        pageSize: 20,
        is_read: undefined,
        is_archived: false,
        priority: "HIGH",
      });
    });

    it("should filter notifications by is_read=true", async () => {
      mockReq.query = { is_read: "true" };
      mockGetAccountNotifications.mockResolvedValue(mockNotificationsData);

      await getNotifications(mockReq, mockRes, mockNext);

      expect(mockGetAccountNotifications).toHaveBeenCalledWith("account-123", {
        page: 1,
        pageSize: 20,
        is_read: true,
        is_archived: false,
      });
    });

    it("should filter notifications by is_read=false", async () => {
      mockReq.query = { is_read: "false" };
      mockGetAccountNotifications.mockResolvedValue(mockNotificationsData);

      await getNotifications(mockReq, mockRes, mockNext);

      expect(mockGetAccountNotifications).toHaveBeenCalledWith("account-123", {
        page: 1,
        pageSize: 20,
        is_read: false,
        is_archived: false,
      });
    });

    it("should filter archived notifications", async () => {
      mockReq.query = { is_archived: "true" };
      mockGetAccountNotifications.mockResolvedValue(mockNotificationsData);

      await getNotifications(mockReq, mockRes, mockNext);

      expect(mockGetAccountNotifications).toHaveBeenCalledWith("account-123", {
        page: 1,
        pageSize: 20,
        is_read: undefined,
        is_archived: true,
      });
    });

    it("should throw BadRequestError when account ID is missing", async () => {
      mockReq.user = null;

      await expect(getNotifications(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Account ID is required"
      );
    });
  });

  describe("getNotificationById", () => {
    const mockNotification = {
      id: "notif-123",
      title: "Lesson Reminder",
      body: "Your lesson is tomorrow at 10:00",
      type: "LESSON_REMINDER",
      is_read: false,
      priority: "NORMAL",
      created_at: new Date(),
    };

    it("should get a single notification by ID", async () => {
      mockReq.params = { id: "notif-123" };
      mockGetNotification.mockResolvedValue(mockNotification);

      await getNotificationById(mockReq, mockRes, mockNext);

      expect(mockGetNotification).toHaveBeenCalledWith("notif-123", "account-123");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Notification retrieved successfully",
        data: mockNotification,
      });
    });

    it("should throw BadRequestError when account ID is missing", async () => {
      mockReq.user = null;
      mockReq.params = { id: "notif-123" };

      await expect(getNotificationById(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Account ID is required"
      );
    });
  });

  describe("markNotificationAsRead", () => {
    const mockUpdatedNotification = {
      id: "notif-123",
      title: "Lesson Reminder",
      is_read: true,
      read_at: new Date(),
    };

    it("should mark notification as read", async () => {
      mockReq.params = { id: "notif-123" };
      mockMarkAsRead.mockResolvedValue(mockUpdatedNotification);

      await markNotificationAsRead(mockReq, mockRes, mockNext);

      expect(mockMarkAsRead).toHaveBeenCalledWith("notif-123", "account-123");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Notification marked as read",
        data: mockUpdatedNotification,
      });
    });

    it("should throw BadRequestError when account ID is missing", async () => {
      mockReq.user = null;
      mockReq.params = { id: "notif-123" };

      await expect(markNotificationAsRead(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Account ID is required"
      );
    });
  });

  describe("markAllNotificationsAsRead", () => {
    const mockResult = { count: 5 };

    it("should mark all notifications as read", async () => {
      mockMarkAllAsRead.mockResolvedValue(mockResult);

      await markAllNotificationsAsRead(mockReq, mockRes, mockNext);

      expect(mockMarkAllAsRead).toHaveBeenCalledWith("account-123");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "All notifications marked as read",
        data: mockResult,
      });
    });

    it("should throw BadRequestError when account ID is missing", async () => {
      mockReq.user = null;

      await expect(markAllNotificationsAsRead(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Account ID is required"
      );
    });
  });

  describe("archiveNotificationById", () => {
    const mockArchivedNotification = {
      id: "notif-123",
      title: "Lesson Reminder",
      is_archived: true,
      archived_at: new Date(),
    };

    it("should archive notification", async () => {
      mockReq.params = { id: "notif-123" };
      mockArchiveNotification.mockResolvedValue(mockArchivedNotification);

      await archiveNotificationById(mockReq, mockRes, mockNext);

      expect(mockArchiveNotification).toHaveBeenCalledWith("notif-123", "account-123");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Notification archived",
        data: mockArchivedNotification,
      });
    });

    it("should throw BadRequestError when account ID is missing", async () => {
      mockReq.user = null;
      mockReq.params = { id: "notif-123" };

      await expect(archiveNotificationById(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Account ID is required"
      );
    });
  });

  describe("deleteNotificationById", () => {
    it("should delete notification", async () => {
      mockReq.params = { id: "notif-123" };
      mockDeleteNotification.mockResolvedValue(undefined);

      await deleteNotificationById(mockReq, mockRes, mockNext);

      expect(mockDeleteNotification).toHaveBeenCalledWith("notif-123", "account-123");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Notification deleted",
        data: null,
      });
    });

    it("should throw BadRequestError when account ID is missing", async () => {
      mockReq.user = null;
      mockReq.params = { id: "notif-123" };

      await expect(deleteNotificationById(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Account ID is required"
      );
    });
  });

  describe("deleteAllNotificationsForUser", () => {
    const mockResult = { count: 10 };

    it("should delete all notifications for user", async () => {
      mockDeleteAllNotifications.mockResolvedValue(mockResult);

      await deleteAllNotificationsForUser(mockReq, mockRes, mockNext);

      expect(mockDeleteAllNotifications).toHaveBeenCalledWith("account-123");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "All notifications deleted",
        data: mockResult,
      });
    });

    it("should throw BadRequestError when account ID is missing", async () => {
      mockReq.user = null;

      await expect(deleteAllNotificationsForUser(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Account ID is required"
      );
    });
  });

  describe("getUnreadNotificationCount", () => {
    it("should get unread notification count", async () => {
      mockGetUnreadCount.mockResolvedValue(7);

      await getUnreadNotificationCount(mockReq, mockRes, mockNext);

      expect(mockGetUnreadCount).toHaveBeenCalledWith("account-123");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Unread count retrieved",
        data: { count: 7 },
      });
    });

    it("should return 0 when no unread notifications", async () => {
      mockGetUnreadCount.mockResolvedValue(0);

      await getUnreadNotificationCount(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Unread count retrieved",
        data: { count: 0 },
      });
    });

    it("should throw BadRequestError when account ID is missing", async () => {
      mockReq.user = null;

      await expect(getUnreadNotificationCount(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Account ID is required"
      );
    });
  });

  describe("getNotificationStatistics", () => {
    const mockStats = {
      total: 50,
      unread: 10,
      read: 40,
      archived: 5,
      by_type: {
        LESSON_REMINDER: 20,
        PAYMENT: 15,
        GENERAL: 15,
      },
      by_priority: {
        HIGH: 5,
        NORMAL: 40,
        LOW: 5,
      },
    };

    it("should get notification statistics", async () => {
      mockGetNotificationStats.mockResolvedValue(mockStats);

      await getNotificationStatistics(mockReq, mockRes, mockNext);

      expect(mockGetNotificationStats).toHaveBeenCalledWith("account-123");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Statistics retrieved",
        data: mockStats,
      });
    });

    it("should throw BadRequestError when account ID is missing", async () => {
      mockReq.user = null;

      await expect(getNotificationStatistics(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Account ID is required"
      );
    });
  });
});
