import cron from "node-cron";
import prisma from "../prismaClient.js";
import { NotificationType, NotificationPriority } from "@prisma/client";
import { createNotification } from "@/services/notification-service.js";
import { getUpcomingMaintenance } from "@/services/db/fahrschule/vehicleMaintenance.js";
import { createAuditLogService } from "@/services/db/auth/session-service.js";
import { logger } from "@/utils/logger.js";

// Run daily at 7:00 AM
const SCHEDULE = "0 7 * * *";
const SYSTEM_ACCOUNT_ID = "system";
const DAYS_BEFORE_EXPIRY = 30;

/**
 * Check for vehicles with upcoming insurance/inspection/TUV expiry
 * and send notifications to admins and relevant instructors.
 */
async function executeVehicleExpiryCheck(): Promise<void> {
  const startTime = Date.now();

  try {
    logger.info("[VehicleExpiryCheck] Starting vehicle expiry check job");

    let totalNotifications = 0;

    // 1. Check upcoming maintenance due dates (TUV, insurance, inspections)
    const upcomingMaintenance = await getUpcomingMaintenance(DAYS_BEFORE_EXPIRY);

    // 2. Check vehicles with registration_date or insurance-related fields expiring
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + DAYS_BEFORE_EXPIRY);

    // 3. Get admin accounts to notify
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

    // Send notifications for upcoming maintenance
    for (const log of upcomingMaintenance) {
      const daysUntilDue = Math.ceil(
        (log.next_due_date!.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
      );

      const vehicle = log.vehicle;
      const vehicleName = `${vehicle.name} (${vehicle.license_plate || "N/A"})`;

      for (const admin of adminAccounts) {
        try {
          await createNotification({
            account_id: admin.id,
            type: NotificationType.WARNING,
            title: `Fahrzeugwartung fällig: ${vehicleName}`,
            message: `${log.type === "tuv" ? "TÜV" : log.type === "insurance_renewal" ? "Versicherung" : "Wartung"} für ${vehicleName} ist in ${daysUntilDue} Tagen fällig.`,
            priority:
              daysUntilDue <= 7
                ? NotificationPriority.URGENT
                : daysUntilDue <= 14
                  ? NotificationPriority.HIGH
                  : NotificationPriority.NORMAL,
            entity_type: "Vehicle",
            entity_id: vehicle.id,
            action_url: `/fs-manager/vehicles/details/${vehicle.id}`,
            metadata: {
              maintenanceType: log.type,
              dueDate: log.next_due_date?.toISOString(),
              daysUntilDue,
              vehicleName,
              currentMileage: vehicle.current_millage,
              dueMileage: log.next_due_mileage,
            },
          });
          totalNotifications++;
        } catch (notifError) {
          logger.warn("[VehicleExpiryCheck] Failed to create notification", {
            adminId: admin.id,
            error: (notifError as Error).message,
          });
        }
      }
    }

    // Also notify instructors assigned to expiring vehicles
    if (upcomingMaintenance.length > 0) {
      const vehicleIds = [...new Set(upcomingMaintenance.map(m => m.vehicle.id))];

      // Find instructors assigned to these vehicles
      const instructors = await prisma.drivingInstructor.findMany({
        where: {
          deleted_at: null,
          vehicles: { some: { id: { in: vehicleIds } } },
        },
        select: { id: true, vehicles: { select: { id: true } } },
      });

      // Find instructor accounts via entity_type lookup
      const instructorIds = instructors.map(i => i.id);
      const instructorAccounts = await prisma.account.findMany({
        where: {
          entity_type: "INSTRUCTOR",
          entity_id: { in: instructorIds },
          is_active: true,
          deleted_at: null,
        },
        select: { id: true, entity_id: true },
      });

      for (const account of instructorAccounts) {
        const instructor = instructors.find(i => i.id === account.entity_id);
        if (!instructor) {
          continue;
        }

        const relevantLogs = upcomingMaintenance.filter(m =>
          instructor.vehicles.some(v => v.id === m.vehicle.id)
        );

        for (const log of relevantLogs) {
          const daysUntilDue = Math.ceil(
            (log.next_due_date!.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
          );
          const vehicleName = `${log.vehicle.name} (${log.vehicle.license_plate || "N/A"})`;

          try {
            await createNotification({
              account_id: account.id,
              type: NotificationType.WARNING,
              title: `Fahrzeugwartung fällig: ${vehicleName}`,
              message: `${log.type === "tuv" ? "TÜV" : log.type === "insurance_renewal" ? "Versicherung" : "Wartung"} für ${vehicleName} ist in ${daysUntilDue} Tagen fällig.`,
              priority: daysUntilDue <= 7 ? NotificationPriority.HIGH : NotificationPriority.NORMAL,
              entity_type: "Vehicle",
              entity_id: log.vehicle.id,
              metadata: {
                maintenanceType: log.type,
                dueDate: log.next_due_date?.toISOString(),
                daysUntilDue,
              },
            });
            totalNotifications++;
          } catch {
            // Silently skip individual notification failures
          }
        }
      }
    }

    const duration = Date.now() - startTime;
    logger.info(
      `[VehicleExpiryCheck] Completed: ${upcomingMaintenance.length} upcoming items, ${totalNotifications} notifications sent`,
      { duration_ms: duration }
    );

    await createAuditLogService({
      account_id: SYSTEM_ACCOUNT_ID,
      action: "VEHICLE_EXPIRY_CHECK_SUCCESS",
      entity: "Vehicle",
      entity_id: "bulk",
      new_values: {
        upcomingItems: upcomingMaintenance.length,
        notificationsSent: totalNotifications,
        duration_ms: duration,
      },
    });
  } catch (error) {
    const duration = Date.now() - startTime;
    logger.error("[VehicleExpiryCheck] Job failed", error as Error);

    try {
      await createAuditLogService({
        account_id: SYSTEM_ACCOUNT_ID,
        action: "VEHICLE_EXPIRY_CHECK_FAILURE",
        entity: "Vehicle",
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

export function startVehicleExpiryCheckJob(): void {
  scheduledTask = cron.schedule(SCHEDULE, async () => {
    try {
      await executeVehicleExpiryCheck();
    } catch {
      // Error already logged in executeVehicleExpiryCheck
    }
  });
  logger.info("[VehicleExpiryCheck] Cron job started (daily at 7:00 AM)");
}

export function stopVehicleExpiryCheckJob(): void {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
}

// Export for manual triggering from admin endpoints
export { executeVehicleExpiryCheck };
