import prisma from "../prismaClient.js";
import { Notification, NotificationType, NotificationPriority, Prisma } from "@prisma/client";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import { logger } from "@/utils/logger.js";
import { sendWebPushNotification } from "./web-push-service.js";
import { isNotificationEnabledForChannel } from "./notification-preference-service.js";

// Types
export interface CreateNotificationData {
  account_id: string;
  type: NotificationType;
  title: string;
  message: string;
  priority?: NotificationPriority;
  entity_type?: string;
  entity_id?: string;
  action_url?: string;
  metadata?: Record<string, any>;
  expires_at?: Date;
}

export interface GetNotificationsOptions {
  page?: number;
  pageSize?: number;
  type?: NotificationType;
  priority?: NotificationPriority;
  is_read?: boolean;
  is_archived?: boolean;
}

export interface NotificationResponse {
  notifications: Notification[];
  unreadCount: number;
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/**
 * Create a single notification
 */
export async function createNotification(data: CreateNotificationData): Promise<Notification> {
  try {
    // Set default expiration to 90 days if not provided
    const expiresAt = data.expires_at || new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);

    const notification = await prisma.notification.create({
      data: {
        account_id: data.account_id,
        type: data.type,
        title: data.title,
        message: data.message,
        priority: data.priority || NotificationPriority.NORMAL,
        entity_type: data.entity_type,
        entity_id: data.entity_id,
        action_url: data.action_url,
        metadata: data.metadata as Prisma.InputJsonValue,
        expires_at: expiresAt,
      },
    });

    // Web push is handled independently by notification helpers via fireWebPushIfEnabled().
    // This avoids duplicate pushes when both createNotification() and fireWebPushIfEnabled() are called.

    return notification;
  } catch (error) {
    logger.error("Failed to create notification", error instanceof Error ? error : { error });
    throw new BadRequestError(serviceMessages.general.recordCreationFailed());
  }
}

/**
 * Create multiple notifications at once
 */
export async function createBulkNotifications(
  dataArray: CreateNotificationData[]
): Promise<Notification[]> {
  try {
    const notifications = await Promise.all(dataArray.map(data => createNotification(data)));
    return notifications;
  } catch (error) {
    logger.error("Failed to create bulk notifications", error instanceof Error ? error : { error });
    throw new BadRequestError(serviceMessages.general.recordCreationFailed());
  }
}

/**
 * Get notifications for an account with pagination and filters
 */
export async function getAccountNotifications(
  accountId: string,
  options: GetNotificationsOptions = {}
): Promise<NotificationResponse> {
  const { page = 1, pageSize = 20, type, priority, is_read, is_archived = false } = options;

  const skip = (page - 1) * pageSize;

  // Build where clause
  const where: Prisma.NotificationWhereInput = {
    account_id: accountId,
    is_archived,
    ...(type && { type }),
    ...(priority && { priority }),
    ...(is_read !== undefined && { is_read }),
  };

  // Get notifications and counts in parallel
  const [notifications, totalCount, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { created_at: "desc" },
      skip,
      take: pageSize,
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({
      where: {
        account_id: accountId,
        is_read: false,
        is_archived: false,
      },
    }),
  ]);

  const totalPages = Math.ceil(totalCount / pageSize);

  return {
    notifications,
    unreadCount,
    totalCount,
    page,
    pageSize,
    totalPages,
  };
}

/**
 * Get a single notification by ID
 */
export async function getNotification(
  notificationId: string,
  accountId: string
): Promise<Notification> {
  const notification = await prisma.notification.findFirst({
    where: {
      id: notificationId,
      account_id: accountId,
    },
  });

  if (!notification) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Notification"));
  }

  return notification;
}

/**
 * Mark a notification as read
 */
export async function markAsRead(notificationId: string, accountId: string): Promise<Notification> {
  // Verify notification belongs to account
  await getNotification(notificationId, accountId);

  const notification = await prisma.notification.update({
    where: { id: notificationId },
    data: {
      is_read: true,
      read_at: new Date(),
    },
  });

  return notification;
}

/**
 * Mark all notifications as read for an account
 */
export async function markAllAsRead(accountId: string): Promise<{ count: number }> {
  const result = await prisma.notification.updateMany({
    where: {
      account_id: accountId,
      is_read: false,
    },
    data: {
      is_read: true,
      read_at: new Date(),
    },
  });

  return { count: result.count };
}

/**
 * Archive a notification
 */
export async function archiveNotification(
  notificationId: string,
  accountId: string
): Promise<Notification> {
  // Verify notification belongs to account
  await getNotification(notificationId, accountId);

  const notification = await prisma.notification.update({
    where: { id: notificationId },
    data: {
      is_archived: true,
      archived_at: new Date(),
    },
  });

  return notification;
}

/**
 * Delete a notification
 */
export async function deleteNotification(notificationId: string, accountId: string): Promise<void> {
  // Verify notification belongs to account
  await getNotification(notificationId, accountId);

  await prisma.notification.delete({
    where: { id: notificationId },
  });
}

/**
 * Delete all notifications for an account
 */
export async function deleteAllNotifications(accountId: string): Promise<{ count: number }> {
  const result = await prisma.notification.deleteMany({
    where: { account_id: accountId },
  });

  return { count: result.count };
}

/**
 * Get unread notification count
 */
export async function getUnreadCount(accountId: string): Promise<number> {
  const count = await prisma.notification.count({
    where: {
      account_id: accountId,
      is_read: false,
      is_archived: false,
    },
  });

  return count;
}

/**
 * Cleanup expired notifications (for cron job)
 * Deletes notifications older than their expiration date
 */
export async function cleanupExpiredNotifications(): Promise<{ count: number }> {
  const now = new Date();

  const result = await prisma.notification.deleteMany({
    where: {
      expires_at: {
        lte: now,
      },
    },
  });

  logger.info(`Cleaned up ${result.count} expired notifications`);
  return { count: result.count };
}

/**
 * Get notification statistics for an account
 */
export async function getNotificationStats(accountId: string) {
  const [total, unread, byType, byPriority] = await Promise.all([
    prisma.notification.count({
      where: { account_id: accountId, is_archived: false },
    }),
    prisma.notification.count({
      where: { account_id: accountId, is_read: false, is_archived: false },
    }),
    prisma.notification.groupBy({
      by: ["type"],
      where: { account_id: accountId, is_archived: false },
      _count: true,
    }),
    prisma.notification.groupBy({
      by: ["priority"],
      where: { account_id: accountId, is_read: false, is_archived: false },
      _count: true,
    }),
  ]);

  return {
    total,
    unread,
    byType: byType.reduce(
      (acc, item) => {
        acc[item.type] = item._count;
        return acc;
      },
      {} as Record<string, number>
    ),
    byPriority: byPriority.reduce(
      (acc, item) => {
        acc[item.priority] = item._count;
        return acc;
      },
      {} as Record<string, number>
    ),
  };
}

/**
 * Fire a web push notification if the user has push enabled for the given event type.
 * Standalone function — can be called independently of createNotification().
 * Best-effort: never throws.
 *
 * @param accountId - Target account
 * @param preferenceEvent - The event key for preference lookup (e.g. "lesson_cancelled" → schedule_changes)
 * @param payload - Notification content
 */
export async function fireWebPushIfEnabled(
  accountId: string,
  preferenceEvent: string,
  payload: {
    title: string;
    body: string;
    type: string;
    entityType?: string;
    entityId?: string;
    url?: string;
  }
): Promise<void> {
  try {
    const enabled = await isNotificationEnabledForChannel(accountId, preferenceEvent, "push");
    if (!enabled) {
      return;
    }

    await sendWebPushNotification(accountId, {
      title: payload.title,
      body: payload.body,
      icon: "/android-chrome-192x192.png",
      tag: `${payload.type}-${payload.entityId || "general"}`,
      data: {
        type: payload.type,
        entityType: payload.entityType,
        entityId: payload.entityId,
        url: payload.url,
      },
    });
  } catch (err) {
    logger.error("Web push fire failed", err instanceof Error ? err : { err });
  }
}
