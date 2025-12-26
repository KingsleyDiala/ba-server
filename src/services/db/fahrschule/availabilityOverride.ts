import prisma from "../../../prismaClient.js";
import { Prisma, AvailabilityOverride, AvailabilityOverrideType } from "@prisma/client";

/**
 * Get all availability overrides for an instructor within a date range
 */
async function getOverrides(
  instructorId: string,
  startDate: Date,
  endDate: Date,
  tx?: Prisma.TransactionClient
): Promise<AvailabilityOverride[]> {
  const client = tx || prisma;

  return client.availabilityOverride.findMany({
    where: {
      instructor_id: instructorId,
      deleted_at: null,
      date: {
        gte: startDate,
        lte: endDate,
      },
    },
    orderBy: [{ date: "asc" }, { from_time: "asc" }],
  });
}

/**
 * Get a single availability override by ID
 */
async function getOverrideById(
  overrideId: string,
  tx?: Prisma.TransactionClient
): Promise<AvailabilityOverride | null> {
  const client = tx || prisma;

  return client.availabilityOverride.findFirst({
    where: {
      id: overrideId,
      deleted_at: null,
    },
  });
}

/**
 * Create a new availability override
 */
async function createOverride(
  data: {
    instructor_id: string;
    date: Date;
    type: AvailabilityOverrideType;
    from_time?: string;
    till_time?: string;
    reason?: string;
  },
  tx?: Prisma.TransactionClient
): Promise<AvailabilityOverride> {
  const client = tx || prisma;

  // For ADDITION type, from_time and till_time are required
  if (data.type === "ADDITION" && (!data.from_time || !data.till_time)) {
    throw new Error("from_time and till_time are required for ADDITION type overrides");
  }

  // Check for overlapping overrides on the same date
  const existing = await client.availabilityOverride.findFirst({
    where: {
      instructor_id: data.instructor_id,
      date: data.date,
      deleted_at: null,
      // For BLOCK type, only one block per day is allowed
      ...(data.type === "BLOCK" && { type: "BLOCK" }),
      // For ADDITION type, check for time overlap
      ...(data.type === "ADDITION" && {
        type: "ADDITION",
        OR: [
          // New start time falls within existing range
          {
            from_time: { lte: data.from_time },
            till_time: { gt: data.from_time },
          },
          // New end time falls within existing range
          {
            from_time: { lt: data.till_time },
            till_time: { gte: data.till_time },
          },
          // New range encompasses existing range
          {
            from_time: { gte: data.from_time },
            till_time: { lte: data.till_time },
          },
        ],
      }),
    },
  });

  if (existing) {
    if (data.type === "BLOCK") {
      throw new Error("A block override already exists for this date");
    } else {
      throw new Error("An overlapping addition override exists for this time slot");
    }
  }

  return client.availabilityOverride.create({
    data: {
      instructor_id: data.instructor_id,
      date: data.date,
      type: data.type,
      from_time: data.from_time,
      till_time: data.till_time,
      reason: data.reason,
    },
  });
}

/**
 * Update an existing availability override
 */
async function updateOverride(
  overrideId: string,
  data: Partial<{
    date: Date;
    type: AvailabilityOverrideType;
    from_time: string;
    till_time: string;
    reason: string;
  }>,
  tx?: Prisma.TransactionClient
): Promise<AvailabilityOverride | null> {
  const client = tx || prisma;

  const existing = await client.availabilityOverride.findFirst({
    where: { id: overrideId, deleted_at: null },
  });

  if (!existing) {
    return null;
  }

  return client.availabilityOverride.update({
    where: { id: overrideId },
    data: {
      ...data,
      updated_at: new Date(),
    },
  });
}

/**
 * Soft delete an availability override
 */
async function deleteOverride(
  overrideId: string,
  tx?: Prisma.TransactionClient
): Promise<AvailabilityOverride | null> {
  const client = tx || prisma;

  const existing = await client.availabilityOverride.findFirst({
    where: { id: overrideId, deleted_at: null },
  });

  if (!existing) {
    return null;
  }

  return client.availabilityOverride.update({
    where: { id: overrideId },
    data: { deleted_at: new Date() },
  });
}

/**
 * Bulk delete overrides for a specific date range
 */
async function deleteOverridesForDateRange(
  instructorId: string,
  startDate: Date,
  endDate: Date,
  tx?: Prisma.TransactionClient
): Promise<number> {
  const client = tx || prisma;

  const result = await client.availabilityOverride.updateMany({
    where: {
      instructor_id: instructorId,
      date: {
        gte: startDate,
        lte: endDate,
      },
      deleted_at: null,
    },
    data: { deleted_at: new Date() },
  });

  return result.count;
}

/**
 * Get block overrides for specific dates (for slot generation)
 */
async function getBlockOverrides(
  instructorId: string,
  dates: Date[],
  tx?: Prisma.TransactionClient
): Promise<Date[]> {
  const client = tx || prisma;

  if (dates.length === 0) {
    return [];
  }

  const minDate = dates.reduce((min, d) => (d < min ? d : min), dates[0]);
  const maxDate = dates.reduce((max, d) => (d > max ? d : max), dates[0]);

  const overrides = await client.availabilityOverride.findMany({
    where: {
      instructor_id: instructorId,
      type: "BLOCK",
      deleted_at: null,
      date: {
        gte: minDate,
        lte: maxDate,
      },
    },
    select: { date: true },
  });

  return overrides.map(o => o.date);
}

/**
 * Get addition overrides for specific dates (for slot generation)
 */
async function getAdditionOverrides(
  instructorId: string,
  startDate: Date,
  endDate: Date,
  tx?: Prisma.TransactionClient
): Promise<AvailabilityOverride[]> {
  const client = tx || prisma;

  return client.availabilityOverride.findMany({
    where: {
      instructor_id: instructorId,
      type: "ADDITION",
      deleted_at: null,
      date: {
        gte: startDate,
        lte: endDate,
      },
    },
    orderBy: [{ date: "asc" }, { from_time: "asc" }],
  });
}

export {
  getOverrides,
  getOverrideById,
  createOverride,
  updateOverride,
  deleteOverride,
  deleteOverridesForDateRange,
  getBlockOverrides,
  getAdditionOverrides,
};
