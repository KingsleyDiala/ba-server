import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { serviceMessages, createServiceMessages } from "@/utils/service-translation-helper.js";

function getMessages(language?: string) {
  return language ? createServiceMessages(language) : serviceMessages;
}

const VALID_MAINTENANCE_TYPES = [
  "oil_change",
  "tire_change",
  "brake_service",
  "inspection",
  "tuv",
  "insurance_renewal",
  "repair",
  "other",
] as const;

// ── List logs for a vehicle ──────────────────────────────────────
export async function getVehicleMaintenanceLogs(vehicleId: string, language?: string) {
  const sm = getMessages(language);

  const vehicle = await prisma.vehicle.findUnique({
    where: { id: vehicleId, deleted_at: null },
    select: { id: true },
  });
  if (!vehicle) {
    throw new NotFoundError(sm.custom("vehicleMaintenance.vehicle_not_found"));
  }

  return prisma.vehicleMaintenanceLog.findMany({
    where: { vehicle_id: vehicleId, deleted_at: null },
    orderBy: { date: "desc" },
    include: {
      creator: {
        select: { id: true, email: true, entity_type: true, entity_id: true },
      },
    },
  });
}

// ── Create ───────────────────────────────────────────────────────
export async function createVehicleMaintenanceLog(
  data: {
    vehicle_id: string;
    type: string;
    description: string;
    date: string;
    cost?: number;
    mileage_at_service?: string;
    next_due_date?: string;
    next_due_mileage?: string;
    performed_by?: string;
    notes?: string;
  },
  accountId: string,
  language?: string
) {
  const sm = getMessages(language);

  const vehicle = await prisma.vehicle.findUnique({
    where: { id: data.vehicle_id, deleted_at: null },
    select: { id: true },
  });
  if (!vehicle) {
    throw new NotFoundError(sm.custom("vehicleMaintenance.vehicle_not_found"));
  }

  if (!VALID_MAINTENANCE_TYPES.includes(data.type as any)) {
    throw new BadRequestError(sm.custom("vehicleMaintenance.invalid_type"));
  }

  return prisma.vehicleMaintenanceLog.create({
    data: {
      vehicle_id: data.vehicle_id,
      type: data.type,
      description: data.description,
      date: new Date(data.date),
      cost: data.cost !== undefined ? data.cost : null,
      mileage_at_service: data.mileage_at_service || null,
      next_due_date: data.next_due_date ? new Date(data.next_due_date) : null,
      next_due_mileage: data.next_due_mileage || null,
      performed_by: data.performed_by || null,
      notes: data.notes || null,
      created_by: accountId,
    },
  });
}

// ── Update ───────────────────────────────────────────────────────
export async function updateVehicleMaintenanceLog(
  id: string,
  data: {
    type?: string;
    description?: string;
    date?: string;
    cost?: number | null;
    mileage_at_service?: string | null;
    next_due_date?: string | null;
    next_due_mileage?: string | null;
    performed_by?: string | null;
    notes?: string | null;
  },
  language?: string
) {
  const sm = getMessages(language);

  const existing = await prisma.vehicleMaintenanceLog.findFirst({
    where: { id, deleted_at: null },
  });
  if (!existing) {
    throw new NotFoundError(sm.custom("vehicleMaintenance.not_found"));
  }

  if (data.type && !VALID_MAINTENANCE_TYPES.includes(data.type as any)) {
    throw new BadRequestError(sm.custom("vehicleMaintenance.invalid_type"));
  }

  return prisma.vehicleMaintenanceLog.update({
    where: { id },
    data: {
      ...(data.type !== undefined && { type: data.type }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.date !== undefined && { date: new Date(data.date) }),
      ...(data.cost !== undefined && { cost: data.cost }),
      ...(data.mileage_at_service !== undefined && { mileage_at_service: data.mileage_at_service }),
      ...(data.next_due_date !== undefined && {
        next_due_date: data.next_due_date ? new Date(data.next_due_date) : null,
      }),
      ...(data.next_due_mileage !== undefined && { next_due_mileage: data.next_due_mileage }),
      ...(data.performed_by !== undefined && { performed_by: data.performed_by }),
      ...(data.notes !== undefined && { notes: data.notes }),
    },
  });
}

// ── Soft-delete ──────────────────────────────────────────────────
export async function deleteVehicleMaintenanceLog(id: string, language?: string) {
  const sm = getMessages(language);

  const existing = await prisma.vehicleMaintenanceLog.findFirst({
    where: { id, deleted_at: null },
  });
  if (!existing) {
    throw new NotFoundError(sm.custom("vehicleMaintenance.not_found"));
  }

  return prisma.vehicleMaintenanceLog.update({
    where: { id },
    data: { deleted_at: new Date() },
  });
}

// ── Get upcoming maintenance (for alerts) ────────────────────────
export async function getUpcomingMaintenance(daysAhead: number = 30) {
  const futureDate = new Date();
  futureDate.setDate(futureDate.getDate() + daysAhead);

  return prisma.vehicleMaintenanceLog.findMany({
    where: {
      deleted_at: null,
      next_due_date: {
        lte: futureDate,
        gte: new Date(),
      },
    },
    include: {
      vehicle: {
        select: { id: true, name: true, license_plate: true, current_millage: true },
      },
    },
    orderBy: { next_due_date: "asc" },
  });
}
