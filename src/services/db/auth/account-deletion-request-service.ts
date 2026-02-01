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
const EMAIL_NOTIFICATION_ROLES = ["SUPER_ADMIN", "ADMIN", "ADMINISTRATOR"];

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
    ? `${env.CLIENT_URL}/fs-manager/stammdaten/benutzerkonten`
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
        action_url: "/fs-manager/stammdaten/benutzerkonten",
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

export default requestAccountDeletion;
