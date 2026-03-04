import prisma from "../../../prismaClient.js";
import { NotificationType, NotificationPriority, VehicleIssueReport } from "@prisma/client";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { serviceMessages, createServiceMessages } from "@/utils/service-translation-helper.js";
import { createNotification } from "@/services/notification-service.js";
import { sendPushNotification } from "../../push-notification-service.js";
import { getAdminAccountIds } from "@/utils/admin-notification-helper.js";
import { logger } from "@/utils/logger.js";

function getMessages(language?: string) {
  return language ? createServiceMessages(language) : serviceMessages;
}

/**
 * Severity levels that trigger automatic vehicle status change to IN_MAINTENANCE
 */
const AUTO_MAINTENANCE_SEVERITIES = ["critical", "high"] as const;

const VALID_CATEGORIES = [
  "mechanical",
  "electrical",
  "body_damage",
  "interior",
  "safety",
  "cleanliness",
  "other",
] as const;

const VALID_SEVERITIES = ["low", "medium", "high", "critical"] as const;

// ── List reports for a vehicle ───────────────────────────────────
export async function getVehicleIssueReports(vehicleId: string, language?: string) {
  const sm = getMessages(language);

  const vehicle = await prisma.vehicle.findUnique({
    where: { id: vehicleId, deleted_at: null },
    select: { id: true },
  });
  if (!vehicle) {
    throw new NotFoundError(sm.custom("vehicleIssue.vehicle_not_found"));
  }

  return prisma.vehicleIssueReport.findMany({
    where: { vehicle_id: vehicleId, deleted_at: null },
    orderBy: { created_at: "desc" },
    include: {
      reporter: {
        select: { id: true, email: true, entity_type: true, entity_id: true },
      },
      resolver: {
        select: { id: true, email: true, entity_type: true, entity_id: true },
      },
    },
  });
}

// ── Create ───────────────────────────────────────────────────────
export async function createVehicleIssueReport(
  data: {
    vehicle_id: string;
    category: string;
    description: string;
    severity: string;
  },
  reporterId: string,
  language?: string
) {
  const sm = getMessages(language);

  const vehicle = await prisma.vehicle.findUnique({
    where: { id: data.vehicle_id, deleted_at: null },
    select: { id: true, name: true, license_plate: true, status: true },
  });
  if (!vehicle) {
    throw new NotFoundError(sm.custom("vehicleIssue.vehicle_not_found"));
  }

  if (!VALID_CATEGORIES.includes(data.category as any)) {
    throw new BadRequestError(sm.custom("vehicleIssue.invalid_category"));
  }

  if (!VALID_SEVERITIES.includes(data.severity as any)) {
    throw new BadRequestError(sm.custom("vehicleIssue.invalid_severity"));
  }

  const report = await prisma.vehicleIssueReport.create({
    data: {
      vehicle_id: data.vehicle_id,
      reporter_id: reporterId,
      category: data.category,
      description: data.description,
      severity: data.severity,
      status: "open",
    },
  });

  // ── Side effects (non-blocking) ──────────────────────────────
  const vehicleName = vehicle.name || vehicle.license_plate;
  const isSevere = AUTO_MAINTENANCE_SEVERITIES.includes(
    data.severity as (typeof AUTO_MAINTENANCE_SEVERITIES)[number]
  );

  // 1. Auto-change vehicle status to IN_MAINTENANCE for critical/high severity
  if (isSevere && vehicle.status === "ACTIVE") {
    try {
      await prisma.vehicle.update({
        where: { id: data.vehicle_id },
        data: { status: "IN_MAINTENANCE" },
      });
      logger.info(
        `[VehicleIssue] Auto-set vehicle ${vehicleName} to IN_MAINTENANCE (severity: ${data.severity})`
      );
    } catch (err) {
      logger.error("[VehicleIssue] Failed to auto-update vehicle status", err);
    }
  }

  // 2. Auto-create availability exception for critical safety issues
  if (data.severity === "critical" && data.category === "safety") {
    try {
      const now = new Date();
      const blockEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); // 7 days
      await prisma.vehicleAvailabilityException.create({
        data: {
          vehicle_id: data.vehicle_id,
          start: now,
          end: blockEnd,
          reason: `Kritisches Sicherheitsproblem gemeldet: ${data.description.substring(0, 200)}`,
          created_by: reporterId,
        },
      });
      logger.info(
        `[VehicleIssue] Auto-blocked vehicle ${vehicleName} for 7 days (critical safety issue)`
      );
    } catch (err) {
      logger.error("[VehicleIssue] Failed to auto-create availability exception", err);
    }
  }

  // 3. Send in-app notifications to admins and assigned instructors
  _notifyAboutIssueReport({
    vehicleId: data.vehicle_id,
    vehicleName,
    category: data.category,
    severity: data.severity,
    description: data.description,
    reporterId,
    isSevere,
  }).catch(err => {
    logger.error("[VehicleIssue] Failed to send notifications", err);
  });

  return report;
}

/**
 * Get account IDs of instructors assigned to a vehicle.
 * Shared helper used by notification functions.
 */
async function _getVehicleInstructorAccountIds(vehicleId: string): Promise<string[]> {
  const vehicleWithInstructors = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
    select: {
      driving_instructors: {
        select: { id: true },
        where: { deleted_at: null },
      },
    },
  });

  const instructorIds = vehicleWithInstructors?.driving_instructors.map(i => i.id) || [];
  if (instructorIds.length === 0) {
    return [];
  }

  const instructorAccounts = await prisma.account.findMany({
    where: {
      entity_type: "INSTRUCTOR",
      entity_id: { in: instructorIds },
      is_active: true,
      deleted_at: null,
    },
    select: { id: true },
  });

  return instructorAccounts.map(a => a.id);
}

/**
 * Send in-app notifications to admins and assigned instructors about a new issue report.
 * Runs asynchronously — errors are logged but do not fail the main request.
 */
async function _notifyAboutIssueReport(params: {
  vehicleId: string;
  vehicleName: string;
  category: string;
  severity: string;
  description: string;
  reporterId: string;
  isSevere: boolean;
}) {
  const { vehicleId, vehicleName, category, severity, description, reporterId, isSevere } = params;

  const severityLabel =
    severity === "critical"
      ? "Kritisch"
      : severity === "high"
        ? "Hoch"
        : severity === "medium"
          ? "Mittel"
          : "Niedrig";
  const title = isSevere
    ? `⚠️ ${severityLabel}: Fahrzeugproblem bei ${vehicleName}`
    : `Fahrzeugproblem gemeldet: ${vehicleName}`;
  const message = `Kategorie: ${category} | Schweregrad: ${severityLabel}\n${description.substring(0, 300)}`;
  const priority =
    severity === "critical"
      ? NotificationPriority.URGENT
      : severity === "high"
        ? NotificationPriority.HIGH
        : NotificationPriority.NORMAL;

  // Get admin accounts and instructor accounts assigned to this vehicle
  const [adminIds, instructorAccountIds] = await Promise.all([
    getAdminAccountIds(),
    _getVehicleInstructorAccountIds(vehicleId),
  ]);

  // Combine all recipient IDs, excluding the reporter (they already know)
  const allRecipientIds = new Set([...adminIds, ...instructorAccountIds]);
  allRecipientIds.delete(reporterId);

  for (const accountId of allRecipientIds) {
    try {
      await createNotification({
        account_id: accountId,
        type: NotificationType.WARNING,
        title,
        message,
        priority,
        entity_type: "Vehicle",
        entity_id: vehicleId,
        action_url: `/fs-manager/vehicles/details/${vehicleId}`,
        metadata: {
          category,
          severity,
          vehicleName,
          autoStatusChange: isSevere,
        },
      });
    } catch (err) {
      logger.warn(`[VehicleIssue] Failed to notify account ${accountId}`, err);
    }
  }
}

/**
 * Send push + in-app notifications when all vehicle issues have been resolved
 * and the vehicle status was auto-changed back to ACTIVE.
 * Notifies assigned instructors (excluding the resolver).
 */
async function _notifyAllIssuesResolved(params: {
  vehicleId: string;
  vehicleName: string;
  resolverId: string;
  language?: string;
}) {
  const { vehicleId, vehicleName, resolverId, language } = params;
  const sm = language ? createServiceMessages(language) : serviceMessages;

  const title = sm.customSuccess("vehicleIssue.all_resolved_title", { vehicleName });
  const message = sm.customSuccess("vehicleIssue.all_resolved_message", { vehicleName });

  // Get instructor accounts assigned to this vehicle, excluding the resolver (they already know)
  const instructorAccountIds = await _getVehicleInstructorAccountIds(vehicleId);
  const recipientIds = instructorAccountIds.filter(id => id !== resolverId);

  for (const accountId of recipientIds) {
    // In-app notification
    try {
      await createNotification({
        account_id: accountId,
        type: NotificationType.SUCCESS,
        title,
        message,
        priority: NotificationPriority.NORMAL,
        entity_type: "Vehicle",
        entity_id: vehicleId,
        action_url: `/fs-manager/vehicles/details/${vehicleId}`,
        metadata: {
          vehicleName,
          autoStatusChange: true,
        },
      });
    } catch (err) {
      logger.warn(`[VehicleIssue] Failed to send in-app notification to ${accountId}`, err);
    }

    // Push notification with deep link to vehicle detail
    try {
      await sendPushNotification(accountId, {
        title: sm.customSuccess("vehicleIssue.all_resolved_push_title", { vehicleName }),
        body: sm.customSuccess("vehicleIssue.all_resolved_push_body", { vehicleName }),
        data: {
          type: "vehicle_all_issues_resolved",
          entityType: "Vehicle",
          entityId: vehicleId,
          screen: `/(instructor)/vehicles/${vehicleId}`,
        },
        sound: "default",
        priority: "default",
      });
    } catch (err) {
      logger.warn(`[VehicleIssue] Failed to send push notification to ${accountId}`, err);
    }
  }
}

// ── Resolve ──────────────────────────────────────────────────────
export async function resolveVehicleIssueReport(
  id: string,
  data: {
    resolution_notes: string;
  },
  resolverId: string,
  language?: string
): Promise<{ report: VehicleIssueReport; allResolved: boolean }> {
  const sm = getMessages(language);

  const existing = await prisma.vehicleIssueReport.findFirst({
    where: { id, deleted_at: null },
  });
  if (!existing) {
    throw new NotFoundError(sm.custom("vehicleIssue.not_found"));
  }

  if (existing.status === "resolved") {
    throw new BadRequestError(sm.custom("vehicleIssue.already_resolved"));
  }

  // Wrap in a transaction to prevent concurrent resolve race conditions
  const result = await prisma.$transaction(async tx => {
    const report = await tx.vehicleIssueReport.update({
      where: { id },
      data: {
        status: "resolved",
        resolved_at: new Date(),
        resolved_by: resolverId,
        resolution_notes: data.resolution_notes,
      },
    });

    // Check if ALL open issues for this vehicle are now resolved
    const remainingOpenCount = await tx.vehicleIssueReport.count({
      where: {
        vehicle_id: existing.vehicle_id,
        status: "open",
        deleted_at: null,
      },
    });

    let allResolved = false;
    let vehicleName: string | null = null;

    if (remainingOpenCount === 0) {
      // Auto-reactivate vehicle if it's currently IN_MAINTENANCE
      const vehicle = await tx.vehicle.findUnique({
        where: { id: existing.vehicle_id, deleted_at: null },
        select: { id: true, name: true, license_plate: true, status: true },
      });

      if (vehicle && vehicle.status === "IN_MAINTENANCE") {
        await tx.vehicle.update({
          where: { id: existing.vehicle_id },
          data: { status: "ACTIVE" },
        });
        allResolved = true;
        vehicleName = vehicle.name || vehicle.license_plate;
        logger.info(
          `[VehicleIssue] Auto-set vehicle ${vehicleName} to ACTIVE (all issues resolved)`
        );
      }
    }

    return { report, allResolved, vehicleName };
  });

  // Send push notifications outside the transaction (non-blocking)
  if (result.allResolved && result.vehicleName) {
    _notifyAllIssuesResolved({
      vehicleId: existing.vehicle_id,
      vehicleName: result.vehicleName,
      resolverId,
      language,
    }).catch(err => {
      logger.error("[VehicleIssue] Failed to send all-resolved notifications", err);
    });
  }

  return { report: result.report, allResolved: result.allResolved };
}

// ── Update status ────────────────────────────────────────────────
export async function updateVehicleIssueReport(
  id: string,
  data: {
    status?: string;
    category?: string;
    severity?: string;
    description?: string;
  },
  language?: string
) {
  const sm = getMessages(language);

  const existing = await prisma.vehicleIssueReport.findFirst({
    where: { id, deleted_at: null },
  });
  if (!existing) {
    throw new NotFoundError(sm.custom("vehicleIssue.not_found"));
  }

  if (data.category && !VALID_CATEGORIES.includes(data.category as any)) {
    throw new BadRequestError(sm.custom("vehicleIssue.invalid_category"));
  }

  if (data.severity && !VALID_SEVERITIES.includes(data.severity as any)) {
    throw new BadRequestError(sm.custom("vehicleIssue.invalid_severity"));
  }

  return prisma.vehicleIssueReport.update({
    where: { id },
    data: {
      ...(data.status !== undefined && { status: data.status }),
      ...(data.category !== undefined && { category: data.category }),
      ...(data.severity !== undefined && { severity: data.severity }),
      ...(data.description !== undefined && { description: data.description }),
    },
  });
}

// ── Soft-delete ──────────────────────────────────────────────────
export async function deleteVehicleIssueReport(id: string, language?: string) {
  const sm = getMessages(language);

  const existing = await prisma.vehicleIssueReport.findFirst({
    where: { id, deleted_at: null },
  });
  if (!existing) {
    throw new NotFoundError(sm.custom("vehicleIssue.not_found"));
  }

  return prisma.vehicleIssueReport.update({
    where: { id },
    data: { deleted_at: new Date() },
  });
}
