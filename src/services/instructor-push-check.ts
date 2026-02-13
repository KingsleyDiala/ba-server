/**
 * Instructor Push Notification Check
 * Checks if push notifications should be sent to an instructor account
 * based on admin mobile settings.
 */

import prisma from "@/prismaClient.js";

/**
 * Check if push notifications are enabled for an instructor account.
 * Returns true for non-instructor accounts (always allowed).
 * Returns false if mobile_access_enabled OR push_notifications_enabled is false.
 */
export async function isInstructorPushEnabled(accountId: string): Promise<boolean> {
  const account = await prisma.account.findUnique({
    where: { id: accountId },
    select: { entity_type: true, entity_id: true },
  });

  // Non-instructor accounts always get push notifications
  if (!account || account.entity_type !== "INSTRUCTOR" || !account.entity_id) {
    return true;
  }

  const settings = await prisma.instructorMobileSettings.findUnique({
    where: { instructor_id: account.entity_id },
    select: { push_notifications_enabled: true, mobile_access_enabled: true },
  });

  // If no settings exist, default to enabled
  if (!settings) {
    return true;
  }

  // If mobile access is disabled, push is also disabled
  if (!settings.mobile_access_enabled) {
    return false;
  }

  return settings.push_notifications_enabled;
}
