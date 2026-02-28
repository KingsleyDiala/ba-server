import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { serviceMessages, createServiceMessages } from "@/utils/service-translation-helper.js";

function getMessages(language?: string) {
  return language ? createServiceMessages(language) : serviceMessages;
}

// ── List exceptions for a vehicle ────────────────────────────────
export async function getVehicleAvailabilityExceptions(vehicleId: string, language?: string) {
  const sm = getMessages(language);

  const vehicle = await prisma.vehicle.findUnique({
    where: { id: vehicleId, deleted_at: null },
    select: { id: true },
  });
  if (!vehicle) {
    throw new NotFoundError(sm.custom("vehicleAvailability.vehicle_not_found"));
  }

  return prisma.vehicleAvailabilityException.findMany({
    where: { vehicle_id: vehicleId, deleted_at: null },
    orderBy: { start: "asc" },
    include: {
      creator: {
        select: { id: true, email: true, entity_type: true, entity_id: true },
      },
    },
  });
}

// ── Create ───────────────────────────────────────────────────────
export async function createVehicleAvailabilityException(
  data: {
    vehicle_id: string;
    start: string;
    end: string;
    reason: string;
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
    throw new NotFoundError(sm.custom("vehicleAvailability.vehicle_not_found"));
  }

  const startDate = new Date(data.start);
  const endDate = new Date(data.end);

  if (endDate <= startDate) {
    throw new BadRequestError(sm.custom("vehicleAvailability.end_before_start"));
  }

  // Check for overlapping exceptions
  const overlapping = await prisma.vehicleAvailabilityException.findFirst({
    where: {
      vehicle_id: data.vehicle_id,
      deleted_at: null,
      start: { lt: endDate },
      end: { gt: startDate },
    },
  });
  if (overlapping) {
    throw new BadRequestError(sm.custom("vehicleAvailability.overlapping"));
  }

  return prisma.vehicleAvailabilityException.create({
    data: {
      vehicle_id: data.vehicle_id,
      start: startDate,
      end: endDate,
      reason: data.reason,
      created_by: accountId,
    },
  });
}

// ── Update ───────────────────────────────────────────────────────
export async function updateVehicleAvailabilityException(
  id: string,
  data: {
    start?: string;
    end?: string;
    reason?: string;
  },
  language?: string
) {
  const sm = getMessages(language);

  const existing = await prisma.vehicleAvailabilityException.findFirst({
    where: { id, deleted_at: null },
  });
  if (!existing) {
    throw new NotFoundError(sm.custom("vehicleAvailability.not_found"));
  }

  const startDate = data.start ? new Date(data.start) : existing.start;
  const endDate = data.end ? new Date(data.end) : existing.end;

  if (endDate <= startDate) {
    throw new BadRequestError(sm.custom("vehicleAvailability.end_before_start"));
  }

  // Check for overlapping exceptions (excluding this one)
  if (data.start || data.end) {
    const overlapping = await prisma.vehicleAvailabilityException.findFirst({
      where: {
        vehicle_id: existing.vehicle_id,
        deleted_at: null,
        id: { not: id },
        start: { lt: endDate },
        end: { gt: startDate },
      },
    });
    if (overlapping) {
      throw new BadRequestError(sm.custom("vehicleAvailability.overlapping"));
    }
  }

  return prisma.vehicleAvailabilityException.update({
    where: { id },
    data: {
      ...(data.start && { start: startDate }),
      ...(data.end && { end: endDate }),
      ...(data.reason && { reason: data.reason }),
    },
  });
}

// ── Soft-delete ──────────────────────────────────────────────────
export async function deleteVehicleAvailabilityException(id: string, language?: string) {
  const sm = getMessages(language);

  const existing = await prisma.vehicleAvailabilityException.findFirst({
    where: { id, deleted_at: null },
  });
  if (!existing) {
    throw new NotFoundError(sm.custom("vehicleAvailability.not_found"));
  }

  return prisma.vehicleAvailabilityException.update({
    where: { id },
    data: { deleted_at: new Date() },
  });
}
