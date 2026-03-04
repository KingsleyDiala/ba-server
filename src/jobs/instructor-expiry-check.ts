import cron from "node-cron";
import prisma from "../prismaClient.js";
import { InstructorStatus, NotificationType, NotificationPriority } from "@prisma/client";
import { createNotification } from "@/services/notification-service.js";
import { createAuditLogService } from "@/services/db/auth/session-service.js";
import { logger } from "@/utils/logger.js";

// Run daily at 1:00 AM Berlin time
const SCHEDULE = "0 1 * * *";
const SYSTEM_ACCOUNT_ID = "system";

/**
 * Check for instructors whose active_till date has passed
 * and auto-archive them (set status to ARCHIVED, disable account).
 */
async function executeInstructorExpiryCheck(): Promise<void> {
  const startTime = Date.now();

  try {
    logger.info("[InstructorExpiryCheck] Starting instructor expiry check job");

    const now = new Date();

    // Find all active instructors whose contract has expired
    const expiredInstructors = await prisma.drivingInstructor.findMany({
      where: {
        deleted_at: null,
        status: InstructorStatus.ACTIVE,
        active_till: {
          not: null,
          lt: now,
        },
      },
      select: {
        id: true,
        first_name: true,
        last_name: true,
        active_till: true,
      },
    });

    if (expiredInstructors.length === 0) {
      const duration = Date.now() - startTime;
      logger.info("[InstructorExpiryCheck] No expired instructors found", {
        duration_ms: duration,
      });
      return;
    }

    logger.info(`[InstructorExpiryCheck] Found ${expiredInstructors.length} expired instructor(s)`);

    // Get admin accounts for notifications
    const adminAccounts = await prisma.account.findMany({
      where: {
        is_active: true,
        deleted_at: null,
        account_roles: {
          some: {
            role: {
              name: { in: ["SUPER_ADMIN", "ADMIN"] },
            },
          },
        },
      },
      select: { id: true },
    });

    let archivedCount = 0;
    let notificationCount = 0;

    for (const instructor of expiredInstructors) {
      try {
        // Archive the instructor and disable their account atomically
        const account = await prisma.account.findFirst({
          where: {
            entity_type: "INSTRUCTOR",
            entity_id: instructor.id,
            deleted_at: null,
          },
        });

        const txOps = [
          prisma.drivingInstructor.update({
            where: { id: instructor.id },
            data: { status: InstructorStatus.ARCHIVED },
          }),
        ];

        if (account) {
          txOps.push(
            prisma.account.update({
              where: { id: account.id },
              data: { is_active: false },
            }) as any
          );
        }

        await prisma.$transaction(txOps);

        archivedCount++;

        // Format date for notification message
        const expiryDate = instructor.active_till
          ? instructor.active_till.toLocaleDateString("de-DE", {
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
            })
          : "unbekannt";

        // Notify admins
        for (const admin of adminAccounts) {
          try {
            await createNotification({
              account_id: admin.id,
              type: NotificationType.WARNING,
              title: `Fahrlehrer deaktiviert: ${instructor.first_name} ${instructor.last_name}`,
              message: `Der Vertrag von ${instructor.first_name} ${instructor.last_name} ist am ${expiryDate} abgelaufen. Der Fahrlehrer wurde automatisch archiviert.`,
              priority: NotificationPriority.HIGH,
              entity_type: "DrivingInstructor",
              entity_id: instructor.id,
              action_url: `/fs-manager/instructors/details/${instructor.id}`,
              metadata: {
                reason: "contract_expired",
                active_till: instructor.active_till?.toISOString(),
              },
            });
            notificationCount++;
          } catch (notifError) {
            logger.debug("[InstructorExpiryCheck] Failed to send notification", {
              adminId: admin.id,
              instructorId: instructor.id,
              error: (notifError as Error).message,
            });
          }
        }

        logger.info(
          `[InstructorExpiryCheck] Archived instructor: ${instructor.first_name} ${instructor.last_name} (${instructor.id})`
        );
      } catch (instructorError) {
        logger.warn("[InstructorExpiryCheck] Failed to archive instructor", {
          instructorId: instructor.id,
          error: (instructorError as Error).message,
        });
      }
    }

    const duration = Date.now() - startTime;
    logger.info(
      `[InstructorExpiryCheck] Completed: ${archivedCount} instructor(s) archived, ${notificationCount} notifications sent`,
      { duration_ms: duration }
    );

    await createAuditLogService({
      account_id: SYSTEM_ACCOUNT_ID,
      action: "INSTRUCTOR_EXPIRY_CHECK_SUCCESS",
      entity: "DrivingInstructor",
      entity_id: "bulk",
      new_values: {
        expiredCount: expiredInstructors.length,
        archivedCount,
        notificationsSent: notificationCount,
        duration_ms: duration,
      },
    });
  } catch (error) {
    const duration = Date.now() - startTime;
    logger.error("[InstructorExpiryCheck] Job failed", error as Error);

    try {
      await createAuditLogService({
        account_id: SYSTEM_ACCOUNT_ID,
        action: "INSTRUCTOR_EXPIRY_CHECK_FAILURE",
        entity: "DrivingInstructor",
        entity_id: "bulk",
        new_values: {
          error: (error as Error).message,
          duration_ms: duration,
        },
      });
    } catch {
      // Silently fail audit logging
    }
  }
}

let scheduledTask: cron.ScheduledTask | null = null;

export function startInstructorExpiryCheckJob(): void {
  scheduledTask = cron.schedule(SCHEDULE, async () => {
    try {
      await executeInstructorExpiryCheck();
    } catch {
      // Error already logged in executeInstructorExpiryCheck
    }
  });
  logger.info("[InstructorExpiryCheck] Cron job started (daily at 1:00 AM)");
}

export function stopInstructorExpiryCheckJob(): void {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
}

// Export for manual triggering from admin endpoints
export { executeInstructorExpiryCheck };
