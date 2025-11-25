import { Request, Response, NextFunction } from "express";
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
export async function getNotifications(req: Request, res: Response, next: NextFunction) {
  try {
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

    const result = await getAccountNotifications(accountId, {
      page,
      pageSize,
      type: type as any,
      priority: priority as any,
      is_read,
      is_archived,
    });

    res.status(200).json({
      success: true,
      message: rm.notification.retrieved(),
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get a single notification by ID
 * GET /api/notifications/:id
 */
export async function getNotificationById(req: Request, res: Response, next: NextFunction) {
  try {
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
  } catch (error) {
    next(error);
  }
}

/**
 * Mark notification as read
 * PATCH /api/notifications/:id/read
 */
export async function markNotificationAsRead(req: Request, res: Response, next: NextFunction) {
  try {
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
  } catch (error) {
    next(error);
  }
}

/**
 * Mark all notifications as read
 * PATCH /api/notifications/read-all
 */
export async function markAllNotificationsAsRead(req: Request, res: Response, next: NextFunction) {
  try {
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
  } catch (error) {
    next(error);
  }
}

/**
 * Archive notification
 * PATCH /api/notifications/:id/archive
 */
export async function archiveNotificationById(req: Request, res: Response, next: NextFunction) {
  try {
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
  } catch (error) {
    next(error);
  }
}

/**
 * Delete notification
 * DELETE /api/notifications/:id
 */
export async function deleteNotificationById(req: Request, res: Response, next: NextFunction) {
  try {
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
  } catch (error) {
    next(error);
  }
}

/**
 * Delete all notifications
 * DELETE /api/notifications
 */
export async function deleteAllNotificationsForUser(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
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
  } catch (error) {
    next(error);
  }
}

/**
 * Get unread count
 * GET /api/notifications/unread-count
 */
export async function getUnreadNotificationCount(req: Request, res: Response, next: NextFunction) {
  try {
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
  } catch (error) {
    next(error);
  }
}

/**
 * Get notification statistics
 * GET /api/notifications/stats
 */
export async function getNotificationStatistics(req: Request, res: Response, next: NextFunction) {
  try {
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
  } catch (error) {
    next(error);
  }
}
