/**
 * Leave Request Notification Helper
 *
 * Creates in-app + push notifications for leave request events.
 * All functions are fire-and-forget (wrapped in try-catch).
 * Follows the booking-notification-helper.ts pattern.
 */

import { NotificationType, NotificationPriority, BlockReason } from "@prisma/client";
import { createNotification, fireWebPushIfEnabled } from "./notification-service.js";
import { sendPushNotification } from "./push-notification-service.js";
import { isInappNotificationEnabled } from "./notification-preference-service.js";
import { mapScreenToWebUrl } from "@/utils/web-push-url-mapper.js";
import { logger } from "@/utils/logger.js";

// ============================================================================
// Leave Type Labels (German)
// ============================================================================

const LEAVE_TYPE_LABELS: Record<string, string> = {
  VACATION: "Urlaub",
  SICK_LEAVE: "Krankheit",
  PERSONAL_DAY: "Persönlicher Tag",
  TRAINING: "Fortbildung",
  OTHER: "Sonstiges",
};

function getLeaveTypeLabel(leaveType: BlockReason): string {
  return LEAVE_TYPE_LABELS[leaveType] || leaveType;
}

// ============================================================================
// Action URLs
// ============================================================================

const ACTION_URLS = {
  instructorVacation: "/(instructor)/vacation-requests",
  adminLeaveRequests: "/leave-requests",
} as const;

// ============================================================================
// Notification Functions
// ============================================================================

/**
 * Notify all approvers when a new leave request is submitted
 */
export async function createNewLeaveRequestNotifications(
  approverAccountIds: string[],
  leaveRequestId: string,
  instructorName: string,
  leaveType: BlockReason,
  dateRange: string,
  totalDays: number
): Promise<void> {
  const label = getLeaveTypeLabel(leaveType);

  const title = "Neuer Urlaubsantrag";
  const body = `${instructorName} hat ${label} beantragt: ${dateRange} (${totalDays} Tage)`;
  const basePath =
    mapScreenToWebUrl(ACTION_URLS.adminLeaveRequests) || "/fs-manager/requests/leave-requests";
  const webUrl = `${basePath}?requestId=${leaveRequestId}`;

  for (const accountId of approverAccountIds) {
    try {
      const isEnabled = await isInappNotificationEnabled(accountId, "schedule_changes");
      if (isEnabled) {
        await createNotification({
          account_id: accountId,
          type: NotificationType.INSTRUCTOR,
          title,
          message: body,
          priority: NotificationPriority.NORMAL,
          entity_type: "leave_request",
          entity_id: leaveRequestId,
          action_url: ACTION_URLS.adminLeaveRequests,
          metadata: { instructorName, leaveType, dateRange, totalDays },
        });
      }

      // Web push (independent of in-app preference)
      await fireWebPushIfEnabled(accountId, "leave_request", {
        title,
        body,
        type: "new_leave_request",
        entityType: "LeaveRequest",
        entityId: leaveRequestId,
        url: webUrl,
      });

      // Mobile push (Expo)
      await sendPushNotification(accountId, {
        title,
        body,
        data: {
          type: "new_leave_request",
          entityType: "LeaveRequest",
          entityId: leaveRequestId,
          screen: ACTION_URLS.adminLeaveRequests,
        },
        priority: "high",
      });
    } catch (error) {
      logger.error("Failed to send new leave request notification", {
        error: error instanceof Error ? error.message : error,
        accountId,
        leaveRequestId,
      });
    }
  }
}

/**
 * Notify instructor when their leave request is approved
 */
export async function createLeaveApprovedNotification(
  instructorAccountId: string,
  leaveRequestId: string,
  leaveType: BlockReason,
  dateRange: string,
  reviewerName: string
): Promise<void> {
  const label = getLeaveTypeLabel(leaveType);
  const title = "Urlaubsantrag genehmigt";
  const body = `Dein ${label} (${dateRange}) wurde von ${reviewerName} genehmigt.`;
  const basePath =
    mapScreenToWebUrl(ACTION_URLS.instructorVacation) || "/fs-manager/requests/leave-requests";
  const webUrl = `${basePath}?requestId=${leaveRequestId}`;

  try {
    const isEnabled = await isInappNotificationEnabled(instructorAccountId, "schedule_changes");
    if (isEnabled) {
      await createNotification({
        account_id: instructorAccountId,
        type: NotificationType.INSTRUCTOR,
        title,
        message: body,
        priority: NotificationPriority.HIGH,
        entity_type: "leave_request",
        entity_id: leaveRequestId,
        action_url: ACTION_URLS.instructorVacation,
        metadata: { leaveType, dateRange, reviewerName },
      });
    }

    // Web push (independent of in-app preference)
    await fireWebPushIfEnabled(instructorAccountId, "leave_request", {
      title,
      body,
      type: "leave_request_approved",
      entityType: "LeaveRequest",
      entityId: leaveRequestId,
      url: webUrl,
    });

    // Mobile push (Expo)
    await sendPushNotification(instructorAccountId, {
      title,
      body: `Dein ${label} (${dateRange}) wurde genehmigt.`,
      data: {
        type: "leave_request_approved",
        entityType: "LeaveRequest",
        entityId: leaveRequestId,
        screen: ACTION_URLS.instructorVacation,
      },
      priority: "high",
    });
  } catch (error) {
    logger.error("Failed to send leave approval notification", {
      error: error instanceof Error ? error.message : error,
      instructorAccountId,
      leaveRequestId,
    });
  }
}

/**
 * Notify instructor when their leave request is rejected
 */
export async function createLeaveRejectedNotification(
  instructorAccountId: string,
  leaveRequestId: string,
  leaveType: BlockReason,
  dateRange: string,
  reviewerName: string,
  reason?: string
): Promise<void> {
  const label = getLeaveTypeLabel(leaveType);
  const reasonSuffix = reason ? ` Grund: ${reason}` : "";
  const title = "Urlaubsantrag abgelehnt";
  const body = `Dein ${label} (${dateRange}) wurde von ${reviewerName} abgelehnt.${reasonSuffix}`;
  const basePath =
    mapScreenToWebUrl(ACTION_URLS.instructorVacation) || "/fs-manager/requests/leave-requests";
  const webUrl = `${basePath}?requestId=${leaveRequestId}`;

  try {
    const isEnabled = await isInappNotificationEnabled(instructorAccountId, "schedule_changes");
    if (isEnabled) {
      await createNotification({
        account_id: instructorAccountId,
        type: NotificationType.INSTRUCTOR,
        title,
        message: body,
        priority: NotificationPriority.HIGH,
        entity_type: "leave_request",
        entity_id: leaveRequestId,
        action_url: ACTION_URLS.instructorVacation,
        metadata: { leaveType, dateRange, reviewerName, reason },
      });
    }

    // Web push (independent of in-app preference)
    await fireWebPushIfEnabled(instructorAccountId, "leave_request", {
      title,
      body,
      type: "leave_request_rejected",
      entityType: "LeaveRequest",
      entityId: leaveRequestId,
      url: webUrl,
    });

    // Mobile push (Expo)
    await sendPushNotification(instructorAccountId, {
      title,
      body: `Dein ${label} (${dateRange}) wurde abgelehnt.${reasonSuffix}`,
      data: {
        type: "leave_request_rejected",
        entityType: "LeaveRequest",
        entityId: leaveRequestId,
        screen: ACTION_URLS.instructorVacation,
      },
      priority: "high",
    });
  } catch (error) {
    logger.error("Failed to send leave rejection notification", {
      error: error instanceof Error ? error.message : error,
      instructorAccountId,
      leaveRequestId,
    });
  }
}

/**
 * Notify approvers when an instructor cancels a pending leave request
 */
export async function createLeaveCancelledNotifications(
  approverAccountIds: string[],
  leaveRequestId: string,
  instructorName: string,
  leaveType: BlockReason,
  dateRange: string
): Promise<void> {
  const label = getLeaveTypeLabel(leaveType);
  const title = "Urlaubsantrag zurückgezogen";
  const body = `${instructorName} hat den ${label} (${dateRange}) zurückgezogen.`;
  const basePath =
    mapScreenToWebUrl(ACTION_URLS.adminLeaveRequests) || "/fs-manager/requests/leave-requests";
  const webUrl = `${basePath}?requestId=${leaveRequestId}`;

  for (const accountId of approverAccountIds) {
    try {
      const isEnabled = await isInappNotificationEnabled(accountId, "schedule_changes");
      if (isEnabled) {
        await createNotification({
          account_id: accountId,
          type: NotificationType.INSTRUCTOR,
          title,
          message: body,
          priority: NotificationPriority.LOW,
          entity_type: "leave_request",
          entity_id: leaveRequestId,
          action_url: ACTION_URLS.adminLeaveRequests,
          metadata: { instructorName, leaveType, dateRange },
        });
      }

      // Web push (independent of in-app preference)
      await fireWebPushIfEnabled(accountId, "leave_request", {
        title,
        body,
        type: "leave_request_cancelled",
        entityType: "LeaveRequest",
        entityId: leaveRequestId,
        url: webUrl,
      });

      // Mobile push (Expo)
      await sendPushNotification(accountId, {
        title,
        body,
        data: {
          type: "leave_request_cancelled",
          entityType: "LeaveRequest",
          entityId: leaveRequestId,
          screen: ACTION_URLS.adminLeaveRequests,
        },
      });
    } catch (error) {
      logger.error("Failed to send leave cancellation notification", {
        error: error instanceof Error ? error.message : error,
        accountId,
        leaveRequestId,
      });
    }
  }
}
