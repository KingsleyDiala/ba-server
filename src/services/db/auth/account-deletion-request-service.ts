/**
 * Account Deletion Request Service
 * Handles user-initiated account deletion requests.
 * Notifies admins via email and in-app notifications.
 */

import prisma from "../../../prismaClient.js";
import { createNotification, CreateNotificationData } from "../../notification-service.js";
import { NotificationPriority, NotificationType } from "@prisma/client";
import {
  accountDeletionRequestEmail,
  accountDeletionRequestEmailPlainText,
  accountDeletionResolvedEmail,
  accountDeletionResolvedEmailPlainText,
  buildEmailTemplate,
  getEmailCompanyData,
} from "../../../templates/email/index.js";
import { sendEmail } from "../../../templates/email/email-service.js";
import { env } from "../../../config/env.js";
import { logger } from "../../../utils/logger.js";
import { format } from "date-fns";
import { de } from "date-fns/locale";

/**
 * Roles that should receive email notifications
 */
const EMAIL_NOTIFICATION_ROLES = ["SUPER_ADMIN"];

/**
 * Roles that should receive in-app notifications
 */
const IN_APP_NOTIFICATION_ROLES = ["SUPER_ADMIN", "ADMIN", "MANAGER"];

/**
 * Get account IDs for accounts with specific roles
 */
async function getAccountIdsByRoles(roleNames: string[]): Promise<string[]> {
  const accounts = await prisma.account.findMany({
    where: {
      deleted_at: null,
      is_active: true,
      account_roles: {
        some: {
          role: {
            name: { in: roleNames },
            deleted_at: null,
          },
          deleted_at: null,
        },
      },
    },
    select: { id: true, email: true },
  });

  return accounts.map(a => a.id);
}

/**
 * Get account emails for accounts with specific roles
 */
async function getAccountEmailsByRoles(roleNames: string[]): Promise<string[]> {
  const accounts = await prisma.account.findMany({
    where: {
      deleted_at: null,
      is_active: true,
      account_roles: {
        some: {
          role: {
            name: { in: roleNames },
            deleted_at: null,
          },
          deleted_at: null,
        },
      },
    },
    select: { email: true },
  });

  return accounts.map(a => a.email);
}

/**
 * Get user details for the deletion request
 */
async function getUserDetails(accountId: string): Promise<{
  userName: string;
  userEmail: string;
  userType: "student" | "instructor";
} | null> {
  const account = await prisma.account.findFirst({
    where: { id: accountId, deleted_at: null },
    select: {
      email: true,
      entity_type: true,
      entity_id: true,
    },
  });

  if (!account) {
    return null;
  }

  let userName = "Unbekannter Benutzer";

  // Get user name based on entity type
  if (account.entity_type === "STUDENT" && account.entity_id) {
    const student = await prisma.student.findFirst({
      where: { id: account.entity_id, deleted_at: null },
      select: { first_name: true, last_name: true },
    });
    if (student) {
      userName = `${student.first_name} ${student.last_name}`;
    }
  } else if (account.entity_type === "INSTRUCTOR" && account.entity_id) {
    const instructor = await prisma.drivingInstructor.findFirst({
      where: { id: account.entity_id, deleted_at: null },
      select: { first_name: true, last_name: true },
    });
    if (instructor) {
      userName = `${instructor.first_name} ${instructor.last_name}`;
    }
  }

  return {
    userName,
    userEmail: account.email,
    userType: account.entity_type === "INSTRUCTOR" ? "instructor" : "student",
  };
}

export interface RequestAccountDeletionParams {
  accountId: string;
  reason?: string;
}

export interface RequestAccountDeletionResult {
  success: boolean;
  message: string;
  emailsSent: number;
  notificationsCreated: number;
}

/**
 * Request account deletion
 * Sends email to admins and creates in-app notifications
 */
export async function requestAccountDeletion(
  params: RequestAccountDeletionParams
): Promise<RequestAccountDeletionResult> {
  const { accountId, reason } = params;

  // Get user details
  const userDetails = await getUserDetails(accountId);
  if (!userDetails) {
    throw new Error("Account not found");
  }

  const requestDate = format(new Date(), "dd. MMMM yyyy 'um' HH:mm 'Uhr'", { locale: de });

  // Get company data for email branding
  const companyData = await getEmailCompanyData();

  // Build admin panel URL
  const adminPanelUrl = env.CLIENT_URL
    ? `${env.CLIENT_URL}/fs-manager/deletion-requests`
    : undefined;

  // Prepare email data
  const emailData = {
    userName: userDetails.userName,
    userEmail: userDetails.userEmail,
    userType: userDetails.userType,
    requestDate,
    reason,
    adminPanelUrl,
    language: "de" as const,
  };

  // 1. Send emails to all admins
  const adminEmails = await getAccountEmailsByRoles(EMAIL_NOTIFICATION_ROLES);
  let emailsSent = 0;

  for (const email of adminEmails) {
    try {
      const html = accountDeletionRequestEmail(emailData, companyData);
      const text = accountDeletionRequestEmailPlainText(emailData, companyData);

      await sendEmail({
        to: email,
        subject: `Konto-Löschungsanfrage: ${userDetails.userName}`,
        html,
        text,
      });
      emailsSent++;
    } catch (error) {
      logger.error(`Failed to send deletion request email to ${email}`, error);
    }
  }

  // 2. Create in-app notifications for managers and admins
  const notifyAccountIds = await getAccountIdsByRoles(IN_APP_NOTIFICATION_ROLES);
  let notificationsCreated = 0;

  for (const adminAccountId of notifyAccountIds) {
    try {
      const notificationData: CreateNotificationData = {
        account_id: adminAccountId,
        type: NotificationType.WARNING,
        title: "Konto-Löschungsanfrage",
        message: `${userDetails.userName} (${userDetails.userType === "student" ? "Fahrschüler" : "Fahrlehrer"}) hat die Löschung seines Kontos beantragt.${reason ? ` Begründung: ${reason}` : ""}`,
        priority: NotificationPriority.HIGH,
        entity_type: "account",
        entity_id: accountId,
        action_url: "/fs-manager/requests/deletion-requests",
        metadata: {
          userName: userDetails.userName,
          userEmail: userDetails.userEmail,
          userType: userDetails.userType,
          requestDate,
          reason: reason || null,
          requestType: "ACCOUNT_DELETION",
        },
      };

      await createNotification(notificationData);
      notificationsCreated++;
    } catch (error) {
      logger.error(
        `Failed to create deletion request notification for admin ${adminAccountId}`,
        error
      );
    }
  }

  logger.info(`Account deletion request processed`, {
    context: {
      accountId,
      userName: userDetails.userName,
      emailsSent,
      notificationsCreated,
    },
  });

  return {
    success: true,
    message:
      "Ihre Löschungsanfrage wurde erfolgreich übermittelt. Das Team wird sich in Kürze bei Ihnen melden.",
    emailsSent,
    notificationsCreated,
  };
}

/**
 * Get the status of an active deletion request for an account
 * Queries Notification table for active deletion requests
 */
export interface DeletionRequestStatus {
  hasActiveRequest: boolean;
  requestDate: string | null;
  reason: string | null;
}

export async function getDeletionRequestStatus(accountId: string): Promise<DeletionRequestStatus> {
  // Find all non-archived deletion request notifications for this account
  // Deletion requests are created as notifications with metadata.requestType = "ACCOUNT_DELETION"
  // They are targeted at admin accounts but reference the requesting user via entity_id
  const notifications = await prisma.notification.findMany({
    where: {
      entity_type: "account",
      entity_id: accountId,
      is_archived: false,
      metadata: {
        path: ["requestType"],
        equals: "ACCOUNT_DELETION",
      },
    },
    orderBy: { created_at: "desc" },
    select: {
      created_at: true,
      metadata: true,
    },
  });

  // Filter out resolved requests in application code
  // (Prisma JSON NOT filters on nested paths are unreliable)
  const activeNotification = notifications.find(n => {
    const meta = n.metadata as Record<string, unknown> | null;
    return !meta?.resolvedAction;
  });

  if (!activeNotification) {
    return {
      hasActiveRequest: false,
      requestDate: null,
      reason: null,
    };
  }

  const metadata = activeNotification.metadata as Record<string, unknown> | null;

  return {
    hasActiveRequest: true,
    requestDate: activeNotification.created_at.toISOString(),
    reason: (metadata?.reason as string) || null,
  };
}

/**
 * Cancel an active deletion request
 * Archives all active deletion notifications for this account
 * and notifies super admins via email and in-app notification
 */
export async function cancelDeletionRequest(accountId: string): Promise<void> {
  // Find all active deletion request notifications for this account
  const notifications = await prisma.notification.findMany({
    where: {
      entity_type: "account",
      entity_id: accountId,
      is_archived: false,
      metadata: {
        path: ["requestType"],
        equals: "ACCOUNT_DELETION",
      },
    },
    select: { id: true },
  });

  if (notifications.length === 0) {
    throw new Error("No active deletion request found");
  }

  // Archive all matching notifications
  await prisma.notification.updateMany({
    where: {
      id: { in: notifications.map(n => n.id) },
    },
    data: {
      is_archived: true,
      archived_at: new Date(),
    },
  });

  // Notify super admins about the cancellation
  const userDetails = await getUserDetails(accountId);
  if (!userDetails) {
    return;
  }

  const cancelDate = format(new Date(), "dd. MMMM yyyy 'um' HH:mm 'Uhr'", { locale: de });

  // Send in-app notifications to managers and admins
  const notifyAccountIds = await getAccountIdsByRoles(IN_APP_NOTIFICATION_ROLES);
  for (const adminAccountId of notifyAccountIds) {
    try {
      const notificationData: CreateNotificationData = {
        account_id: adminAccountId,
        type: NotificationType.INFO,
        title: "Löschungsanfrage zurückgezogen",
        message: `${userDetails.userName} (${userDetails.userType === "student" ? "Fahrschüler" : "Fahrlehrer"}) hat die Löschungsanfrage zurückgezogen.`,
        priority: NotificationPriority.NORMAL,
        entity_type: "account",
        entity_id: accountId,
        action_url: "/fs-manager/requests/deletion-requests",
        metadata: {
          userName: userDetails.userName,
          userEmail: userDetails.userEmail,
          userType: userDetails.userType,
          cancelDate,
          requestType: "ACCOUNT_DELETION_CANCELLED",
        },
      };
      await createNotification(notificationData);
    } catch (error) {
      logger.error(`Failed to create cancellation notification for admin ${adminAccountId}`, error);
    }
  }

  // Send email to super admins
  const adminEmails = await getAccountEmailsByRoles(EMAIL_NOTIFICATION_ROLES);
  const companyData = await getEmailCompanyData();

  for (const email of adminEmails) {
    try {
      const userTypeLabel = userDetails.userType === "student" ? "Fahrschüler" : "Fahrlehrer";
      const html = buildEmailTemplate(
        {
          title: "Löschungsanfrage zurückgezogen",
          heading: "Löschungsanfrage zurückgezogen",
          content: `
          <tr>
            <td style="font-size: 16px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; line-height: 26px; text-align: center; padding-bottom: 25px;">
              Die folgende Konto-Löschungsanfrage wurde vom Benutzer zurückgezogen:
            </td>
          </tr>
          <tr>
            <td style="padding-bottom: 25px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f0fdf4; border-radius: 10px; border-left: 4px solid #16a34a;">
                <tr>
                  <td style="padding: 20px;">
                    <table width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="font-size: 14px; color: #4a5568; font-family: 'PT Sans', Arial, sans-serif; line-height: 28px;">
                          <strong>Name:</strong> ${userDetails.userName}<br/>
                          <strong>E-Mail:</strong> ${userDetails.userEmail}<br/>
                          <strong>Typ:</strong> ${userTypeLabel}<br/>
                          <strong>Zurückgezogen am:</strong> ${cancelDate}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="font-size: 14px; color: #16a34a; font-family: 'PT Sans', Arial, sans-serif; font-weight: 600; text-align: center; padding-bottom: 15px;">
              Es ist keine weitere Aktion erforderlich.
            </td>
          </tr>
        `,
          language: "de",
        },
        companyData
      );

      const text = `Löschungsanfrage zurückgezogen\n\n${userDetails.userName} (${userTypeLabel}) hat die Löschungsanfrage zurückgezogen.\n\nZurückgezogen am: ${cancelDate}\n\nEs ist keine weitere Aktion erforderlich.`;

      await sendEmail({
        to: email,
        subject: `Löschungsanfrage zurückgezogen: ${userDetails.userName}`,
        html,
        text,
      });
    } catch (error) {
      logger.error(`Failed to send cancellation email to ${email}`, error);
    }
  }

  logger.info("Deletion request cancelled with admin notifications", {
    context: { accountId, userName: userDetails.userName },
  });
}

/**
 * Resolve a deletion request (approve or reject) by storing the resolution status
 * in metadata and sending an email to the user.
 * Notifications are NOT archived so they remain visible in the admin table with status.
 * getDeletionRequestStatus excludes resolved requests via metadata check.
 */
export async function resolveDeletionRequest(
  accountId: string,
  action?: "approved" | "rejected",
  rejectionReason?: string
): Promise<number> {
  // Get all non-archived deletion request notifications for this account
  const allNotifications = await prisma.notification.findMany({
    where: {
      entity_type: "account",
      entity_id: accountId,
      is_archived: false,
      metadata: {
        path: ["requestType"],
        equals: "ACCOUNT_DELETION",
      },
    },
    orderBy: { created_at: "asc" },
    select: { id: true, metadata: true, created_at: true },
  });

  // Filter out already-resolved notifications in application code
  // (Prisma JSON NOT filters on nested paths are unreliable)
  const notifications = allNotifications.filter(n => {
    const meta = n.metadata as Record<string, unknown> | null;
    return !meta?.resolvedAction;
  });

  const resolvedAt = new Date().toISOString();

  // Update each notification individually to merge resolution status into metadata
  for (const n of notifications) {
    const existingMetadata = (n.metadata as Record<string, unknown>) || {};
    await prisma.notification.update({
      where: { id: n.id },
      data: {
        is_read: true,
        metadata: {
          ...existingMetadata,
          ...(action ? { resolvedAction: action, resolvedAt } : {}),
          ...(rejectionReason ? { rejectionReason } : {}),
        },
      },
    });
  }

  const notification = notifications[0] ?? null;

  // Send resolution email to the user if action is specified
  if (action && notification) {
    try {
      const userDetails = await getUserDetails(accountId);
      if (userDetails) {
        const metadata = notification.metadata as Record<string, unknown> | null;
        const requestDate =
          (metadata?.requestDate as string) ||
          format(notification.created_at, "dd. MMMM yyyy 'um' HH:mm 'Uhr'", { locale: de });

        const companyData = await getEmailCompanyData();

        const emailData = {
          userName: userDetails.userName,
          userEmail: userDetails.userEmail,
          requestDate,
          action,
          rejectionReason: action === "rejected" ? rejectionReason : undefined,
          language: "de" as const,
        };

        const html = accountDeletionResolvedEmail(emailData, companyData);
        const text = accountDeletionResolvedEmailPlainText(emailData, companyData);

        const subjectPrefix = action === "approved" ? "genehmigt" : "abgelehnt";

        await sendEmail({
          to: userDetails.userEmail,
          subject: `Konto-Löschungsanfrage ${subjectPrefix}`,
          html,
          text,
        });

        logger.info(`Deletion request resolution email sent`, {
          context: {
            accountId,
            action,
            userEmail: userDetails.userEmail,
          },
        });
      }
    } catch (error) {
      logger.error(`Failed to send deletion resolution email to user`, error);
    }
  }

  return notifications.length;
}

export default requestAccountDeletion;
