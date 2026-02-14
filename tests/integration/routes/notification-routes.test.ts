/**
 * Notification Routes Integration Tests
 *
 * Tests the notification API endpoints for:
 * - Get all notifications with pagination and filtering
 * - Get single notification
 * - Mark notifications as read
 * - Archive and delete notifications
 * - Unread count and statistics
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import request from "supertest";
import express from "express";

// Mock express-rate-limit
jest.unstable_mockModule("express-rate-limit", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn: any) => fn),
}));

// Mock notification controller
const mockGetNotifications = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: [], pagination: {} })
);
const mockGetNotificationById = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);
const mockMarkNotificationAsRead = jest.fn((req: any, res: any) =>
  res.json({ success: true, message: "Marked as read" })
);
const mockMarkAllNotificationsAsRead = jest.fn((req: any, res: any) =>
  res.json({ success: true, message: "All marked as read" })
);
const mockArchiveNotificationById = jest.fn((req: any, res: any) =>
  res.json({ success: true, message: "Archived" })
);
const mockDeleteNotificationById = jest.fn((req: any, res: any) =>
  res.json({ success: true, message: "Deleted" })
);
const mockDeleteAllNotificationsForUser = jest.fn((req: any, res: any) =>
  res.json({ success: true, message: "All deleted" })
);
const mockGetUnreadNotificationCount = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: { count: 0 } })
);
const mockGetNotificationStatistics = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);

jest.unstable_mockModule("../../../src/controllers/notification-controller.js", () => ({
  __esModule: true,
  getNotifications: mockGetNotifications,
  getNotificationById: mockGetNotificationById,
  markNotificationAsRead: mockMarkNotificationAsRead,
  markAllNotificationsAsRead: mockMarkAllNotificationsAsRead,
  archiveNotificationById: mockArchiveNotificationById,
  deleteNotificationById: mockDeleteNotificationById,
  deleteAllNotificationsForUser: mockDeleteAllNotificationsForUser,
  getUnreadNotificationCount: mockGetUnreadNotificationCount,
  getNotificationStatistics: mockGetNotificationStatistics,
}));

// Control flags
let shouldAuthenticate = true;

const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "account-123",
    entity_type: "STUDENT",
    entity_id: "student-123",
    permissions: [],
  };
  next();
});

jest.unstable_mockModule("../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
}));

describe("Notification Routes Integration Tests", () => {
  let app: express.Express;
  let notificationRoutes: any;

  beforeAll(async () => {
    const routeModule = await import("../../../src/routes/notification-routes.js");
    notificationRoutes = routeModule.default;

    app = express();
    app.use(express.json());
    app.use("/api/notifications", notificationRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/notifications").expect(401);
    });

    it("should allow authenticated requests", async () => {
      const response = await request(app).get("/api/notifications").expect(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /notifications", () => {
    it("should get all notifications for authenticated user", async () => {
      const mockData = [
        { id: "notif-1", title: "Lesson reminder", is_read: false },
        { id: "notif-2", title: "Payment received", is_read: true },
      ];
      mockGetNotifications.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: mockData,
          pagination: { page: 1, pageSize: 10, total: 2 },
        });
      });

      const response = await request(app).get("/api/notifications").expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(response.body.pagination).toBeDefined();
    });

    it("should support pagination parameters", async () => {
      mockGetNotifications.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [],
          pagination: { page: 2, pageSize: 5, total: 15 },
        });
      });

      const response = await request(app)
        .get("/api/notifications")
        .query({ page: 2, pageSize: 5 })
        .expect(200);

      expect(response.body.pagination.page).toBe(2);
      expect(response.body.pagination.pageSize).toBe(5);
    });

    it("should support filtering by type", async () => {
      mockGetNotifications.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], pagination: {} });
      });

      await request(app)
        .get("/api/notifications")
        .query({ type: "LESSON_REMINDER" })
        .expect(200);

      expect(mockGetNotifications).toHaveBeenCalled();
    });

    it("should support filtering by is_read status", async () => {
      mockGetNotifications.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], pagination: {} });
      });

      await request(app)
        .get("/api/notifications")
        .query({ is_read: "false" })
        .expect(200);

      expect(mockGetNotifications).toHaveBeenCalled();
    });
  });

  describe("GET /notifications/unread-count", () => {
    it("should get unread notification count", async () => {
      mockGetUnreadNotificationCount.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { count: 5 } });
      });

      const response = await request(app)
        .get("/api/notifications/unread-count")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.count).toBe(5);
    });

    it("should return 0 when no unread notifications", async () => {
      mockGetUnreadNotificationCount.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { count: 0 } });
      });

      const response = await request(app)
        .get("/api/notifications/unread-count")
        .expect(200);

      expect(response.body.data.count).toBe(0);
    });
  });

  describe("GET /notifications/stats", () => {
    it("should get notification statistics", async () => {
      const mockStats = {
        total: 50,
        unread: 10,
        by_type: {
          LESSON_REMINDER: 20,
          PAYMENT: 15,
          GENERAL: 15,
        },
      };
      mockGetNotificationStatistics.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockStats });
      });

      const response = await request(app)
        .get("/api/notifications/stats")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.total).toBe(50);
      expect(response.body.data.unread).toBe(10);
    });
  });

  describe("PATCH /notifications/read-all", () => {
    it("should mark all notifications as read", async () => {
      mockMarkAllNotificationsAsRead.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "All notifications marked as read", count: 10 });
      });

      const response = await request(app)
        .patch("/api/notifications/read-all")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockMarkAllNotificationsAsRead).toHaveBeenCalled();
    });
  });

  describe("DELETE /notifications", () => {
    it("should delete all notifications for user", async () => {
      mockDeleteAllNotificationsForUser.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "All notifications deleted", count: 25 });
      });

      const response = await request(app)
        .delete("/api/notifications")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteAllNotificationsForUser).toHaveBeenCalled();
    });
  });

  describe("GET /notifications/:id", () => {
    it("should get a single notification by ID", async () => {
      const mockNotification = {
        id: "notif-123",
        title: "Lesson Reminder",
        body: "Your lesson is tomorrow at 10:00",
        type: "LESSON_REMINDER",
        is_read: false,
        created_at: "2024-01-15T10:00:00Z",
      };
      mockGetNotificationById.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockNotification });
      });

      const response = await request(app)
        .get("/api/notifications/notif-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("notif-123");
      expect(response.body.data.title).toBe("Lesson Reminder");
    });

    it("should return 404 for non-existent notification", async () => {
      mockGetNotificationById.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Notification not found" });
      });

      const response = await request(app)
        .get("/api/notifications/non-existent")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("PATCH /notifications/:id/read", () => {
    it("should mark notification as read", async () => {
      mockMarkNotificationAsRead.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "Notification marked as read" });
      });

      const response = await request(app)
        .patch("/api/notifications/notif-123/read")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockMarkNotificationAsRead).toHaveBeenCalled();
    });

    it("should return 404 for non-existent notification", async () => {
      mockMarkNotificationAsRead.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Notification not found" });
      });

      const response = await request(app)
        .patch("/api/notifications/non-existent/read")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("PATCH /notifications/:id/archive", () => {
    it("should archive notification", async () => {
      mockArchiveNotificationById.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "Notification archived" });
      });

      const response = await request(app)
        .patch("/api/notifications/notif-123/archive")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockArchiveNotificationById).toHaveBeenCalled();
    });
  });

  describe("DELETE /notifications/:id", () => {
    it("should delete notification", async () => {
      mockDeleteNotificationById.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "Notification deleted" });
      });

      const response = await request(app)
        .delete("/api/notifications/notif-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteNotificationById).toHaveBeenCalled();
    });

    it("should return 404 for non-existent notification", async () => {
      mockDeleteNotificationById.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Notification not found" });
      });

      const response = await request(app)
        .delete("/api/notifications/non-existent")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetNotifications.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], pagination: {} });
      });

      const response = await request(app).get("/api/notifications").expect(200);

      expect(response.body).toHaveProperty("success", true);
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;
      const response = await request(app).get("/api/notifications").expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });
});
