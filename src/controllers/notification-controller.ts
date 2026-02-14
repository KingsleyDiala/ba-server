import { Request, Response } from "express";
import expressAsyncHandler from "express-async-handler";
import {
  getAccountNotifications,
  getNotification,
  markAsRead,
  markAllAsRead,
  archiveNotification,
  deleteNotification,
  deleteAllNotifications,
  getUnreadCount,
  getNotificationStats,
} from "@/services/notification-service.js";
import { BadRequestError } from "@/middleware/appError.js";
import { createResponseMessages, getLanguageFromReq } from "@/utils/response-translation-helper.js";

/**
 * Get all notifications for authenticated user
 * GET /api/notifications
 */
export const getNotifications = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const accountId = req.user?.id;
  if (!accountId) {
    throw new BadRequestError("Account ID is required");
  }

  const page = parseInt(req.query.page as string) || 1;
  const pageSize = parseInt(req.query.pageSize as string) || 20;
  const type = req.query.type as string | undefined;
  const priority = req.query.priority as string | undefined;
  const is_read =
    req.query.is_read === "true" ? true : req.query.is_read === "false" ? false : undefined;
  const is_archived = req.query.is_archived === "true" ? true : false;

  const options: import("@/services/notification-service.js").GetNotificationsOptions = {
    page,
    pageSize,
    is_read,
    is_archived,
  };

  // Only add type and priority if they are valid
  if (type) {
    options.type = type as import("@prisma/client").NotificationType;
  }
  if (priority) {
    options.priority = priority as import("@prisma/client").NotificationPriority;
  }

  const result = await getAccountNotifications(accountId, options);

  res.status(200).json({
    success: true,
    message: rm.notification.retrieved(),
    data: result,
  });
});

/**
 * Get a single notification by ID
 * GET /api/notifications/:id
 */
export const getNotificationById = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const accountId = req.user?.id;
  if (!accountId) {
    throw new BadRequestError("Account ID is required");
  }

  const notificationId = req.params.id;
  const notification = await getNotification(notificationId, accountId);

  res.status(200).json({
    success: true,
    message: rm.notification.retrievedSingle(),
    data: notification,
  });
});

/**
 * Mark notification as read
 * PATCH /api/notifications/:id/read
 */
export const markNotificationAsRead = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const accountId = req.user?.id;
  if (!accountId) {
    throw new BadRequestError("Account ID is required");
  }

  const notificationId = req.params.id;
  const notification = await markAsRead(notificationId, accountId);

  res.status(200).json({
    success: true,
    message: rm.notification.markedRead(),
    data: notification,
  });
});

/**
 * Mark all notifications as read
 * PATCH /api/notifications/read-all
 */
export const markAllNotificationsAsRead = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const accountId = req.user?.id;
    if (!accountId) {
      throw new BadRequestError("Account ID is required");
    }

    const result = await markAllAsRead(accountId);

    res.status(200).json({
      success: true,
      message: rm.notification.markedAllRead(),
      data: result,
    });
  }
);

/**
 * Archive notification
 * PATCH /api/notifications/:id/archive
 */
export const archiveNotificationById = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const accountId = req.user?.id;
  if (!accountId) {
    throw new BadRequestError("Account ID is required");
  }

  const notificationId = req.params.id;
  const notification = await archiveNotification(notificationId, accountId);

  res.status(200).json({
    success: true,
    message: rm.notification.archived(),
    data: notification,
  });
});

/**
 * Delete notification
 * DELETE /api/notifications/:id
 */
export const deleteNotificationById = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const accountId = req.user?.id;
  if (!accountId) {
    throw new BadRequestError("Account ID is required");
  }

  const notificationId = req.params.id;
  await deleteNotification(notificationId, accountId);

  res.status(200).json({
    success: true,
    message: rm.notification.deleted(),
    data: null,
  });
});

/**
 * Delete all notifications
 * DELETE /api/notifications
 */
export const deleteAllNotificationsForUser = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const accountId = req.user?.id;
    if (!accountId) {
      throw new BadRequestError("Account ID is required");
    }

    const result = await deleteAllNotifications(accountId);

    res.status(200).json({
      success: true,
      message: rm.notification.deletedAll(),
      data: result,
    });
  }
);

/**
 * Get unread count
 * GET /api/notifications/unread-count
 */
export const getUnreadNotificationCount = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const accountId = req.user?.id;
    if (!accountId) {
      throw new BadRequestError("Account ID is required");
    }

    const count = await getUnreadCount(accountId);

    res.status(200).json({
      success: true,
      message: rm.notification.unreadCountRetrieved(),
      data: { count },
    });
  }
);

/**
 * Get notification statistics
 * GET /api/notifications/stats
 */
export const getNotificationStatistics = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const accountId = req.user?.id;
    if (!accountId) {
      throw new BadRequestError("Account ID is required");
    }

    const stats = await getNotificationStats(accountId);

    res.status(200).json({
      success: true,
      message: rm.notification.statsRetrieved(),
      data: stats,
    });
  }
);
