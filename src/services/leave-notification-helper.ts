/**
 * Leave Request Notification Helper
 *
 * Creates in-app + push notifications for leave request events.
 * All functions are fire-and-forget (wrapped in try-catch).
 * Follows the booking-notification-helper.ts pattern.
 */

import { NotificationType, NotificationPriority, BlockReason } from "@prisma/client";
import { createNotification } from "./notification-service.js";
import { sendPushNotification } from "./push-notification-service.js";
import { isInappNotificationEnabled } from "./notification-preference-service.js";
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
  adminLeaveRequests: (requestId: string) =>
    `/fs-manager/requests/leave-requests?requestId=${requestId}`,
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

  for (const accountId of approverAccountIds) {
    try {
      const isEnabled = await isInappNotificationEnabled(accountId, "schedule_changes");
      if (isEnabled) {
        await createNotification({
          account_id: accountId,
          type: NotificationType.INSTRUCTOR,
          title: "Neuer Urlaubsantrag",
          message: `${instructorName} hat ${label} beantragt: ${dateRange} (${totalDays} Tage)`,
          priority: NotificationPriority.NORMAL,
          entity_type: "leave_request",
          entity_id: leaveRequestId,
          action_url: ACTION_URLS.adminLeaveRequests(leaveRequestId),
          metadata: { instructorName, leaveType, dateRange, totalDays },
        });
      }

      // Push notification
      await sendPushNotification(accountId, {
        title: "Neuer Urlaubsantrag",
        body: `${instructorName} hat ${label} beantragt: ${dateRange} (${totalDays} Tage)`,
        data: {
          type: "new_leave_request",
          entityType: "LeaveRequest",
          entityId: leaveRequestId,
          screen: ACTION_URLS.adminLeaveRequests(leaveRequestId),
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

  try {
    const isEnabled = await isInappNotificationEnabled(instructorAccountId, "schedule_changes");
    if (isEnabled) {
      await createNotification({
        account_id: instructorAccountId,
        type: NotificationType.INSTRUCTOR,
        title: "Urlaubsantrag genehmigt",
        message: `Dein ${label} (${dateRange}) wurde von ${reviewerName} genehmigt.`,
        priority: NotificationPriority.HIGH,
        entity_type: "leave_request",
        entity_id: leaveRequestId,
        action_url: ACTION_URLS.instructorVacation,
        metadata: { leaveType, dateRange, reviewerName },
      });
    }

    await sendPushNotification(instructorAccountId, {
      title: "Urlaubsantrag genehmigt",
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

  try {
    const isEnabled = await isInappNotificationEnabled(instructorAccountId, "schedule_changes");
    if (isEnabled) {
      await createNotification({
        account_id: instructorAccountId,
        type: NotificationType.INSTRUCTOR,
        title: "Urlaubsantrag abgelehnt",
        message: `Dein ${label} (${dateRange}) wurde von ${reviewerName} abgelehnt.${reasonSuffix}`,
        priority: NotificationPriority.HIGH,
        entity_type: "leave_request",
        entity_id: leaveRequestId,
        action_url: ACTION_URLS.instructorVacation,
        metadata: { leaveType, dateRange, reviewerName, reason },
      });
    }

    await sendPushNotification(instructorAccountId, {
      title: "Urlaubsantrag abgelehnt",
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

  for (const accountId of approverAccountIds) {
    try {
      const isEnabled = await isInappNotificationEnabled(accountId, "schedule_changes");
      if (isEnabled) {
        await createNotification({
          account_id: accountId,
          type: NotificationType.INSTRUCTOR,
          title: "Urlaubsantrag zurückgezogen",
          message: `${instructorName} hat den ${label} (${dateRange}) zurückgezogen.`,
          priority: NotificationPriority.LOW,
          entity_type: "leave_request",
          entity_id: leaveRequestId,
          action_url: ACTION_URLS.adminLeaveRequests(leaveRequestId),
          metadata: { instructorName, leaveType, dateRange },
        });
      }

      await sendPushNotification(accountId, {
        title: "Urlaubsantrag zurückgezogen",
        body: `${instructorName} hat den ${label} (${dateRange}) zurückgezogen.`,
        data: {
          type: "leave_request_cancelled",
          entityType: "LeaveRequest",
          entityId: leaveRequestId,
          screen: ACTION_URLS.adminLeaveRequests(leaveRequestId),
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
