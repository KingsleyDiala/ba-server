import express from "express";
import {
  getNotifications,
  getNotificationById,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  archiveNotificationById,
  deleteNotificationById,
  deleteAllNotificationsForUser,
  getUnreadNotificationCount,
  getNotificationStatistics,
} from "@/controllers/notification-controller.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const router = express.Router();

// All notification routes require authentication
router.use(authenticateAccount);

/**
 * @route   GET /api/notifications
 * @desc    Get all notifications for authenticated user
 * @access  Private
 * @query   page, pageSize, type, priority, is_read, is_archived
 */
router.get("/", getNotifications);

/**
 * @route   GET /api/notifications/unread-count
 * @desc    Get unread notification count
 * @access  Private
 */
router.get("/unread-count", getUnreadNotificationCount);

/**
 * @route   GET /api/notifications/stats
 * @desc    Get notification statistics
 * @access  Private
 */
router.get("/stats", getNotificationStatistics);

/**
 * @route   PATCH /api/notifications/read-all
 * @desc    Mark all notifications as read
 * @access  Private
 */
router.patch("/read-all", markAllNotificationsAsRead);

/**
 * @route   DELETE /api/notifications
 * @desc    Delete all notifications
 * @access  Private
 */
router.delete("/", auditLogMiddleware("Notification"), deleteAllNotificationsForUser);

/**
 * @route   GET /api/notifications/:id
 * @desc    Get a single notification by ID
 * @access  Private
 */
router.get("/:id", getNotificationById);

/**
 * @route   PATCH /api/notifications/:id/read
 * @desc    Mark notification as read
 * @access  Private
 */
router.patch("/:id/read", markNotificationAsRead);

/**
 * @route   PATCH /api/notifications/:id/archive
 * @desc    Archive notification
 * @access  Private
 */
router.patch("/:id/archive", archiveNotificationById);

/**
 * @route   DELETE /api/notifications/:id
 * @desc    Delete notification
 * @access  Private
 */
router.delete("/:id", auditLogMiddleware("Notification"), deleteNotificationById);

export default router;
