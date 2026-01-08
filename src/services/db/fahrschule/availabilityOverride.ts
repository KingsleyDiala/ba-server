import prisma from "../../../prismaClient.js";
import {
  Prisma,
  AvailabilityOverride,
  AvailabilityOverrideType,
  BlockReason,
} from "@prisma/client";
import { format, startOfDay, endOfDay, addWeeks } from "date-fns";
import {
  sendPushNotification,
  notificationTemplates,
} from "@/services/push-notification-service.js";
import { createBookingRejectedNotification } from "@/services/booking-notification-helper.js";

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
    block_reason?: BlockReason;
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

  // For BLOCK type with OTHER reason, custom text is required
  if (data.type === "BLOCK" && data.block_reason === "OTHER" && !data.reason?.trim()) {
    throw new Error("Custom reason text is required when block_reason is OTHER");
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

  // If creating a BLOCK, delete any existing additions for the same date
  if (data.type === "BLOCK") {
    await deleteAdditionsForDate(data.instructor_id, data.date, client);
  }

  const override = await client.availabilityOverride.create({
    data: {
      instructor_id: data.instructor_id,
      date: data.date,
      type: data.type,
      block_reason: data.block_reason,
      from_time: data.from_time,
      till_time: data.till_time,
      reason: data.reason,
    },
  });

  // If creating a BLOCK, auto-reject pending booking requests for this date
  if (data.type === "BLOCK") {
    await rejectPendingRequestsForDates(data.instructor_id, [data.date], client);
  }

  return override;
}

/**
 * Update an existing availability override
 */
async function updateOverride(
  overrideId: string,
  data: Partial<{
    date: Date;
    type: AvailabilityOverrideType;
    block_reason: BlockReason;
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
 * Bulk create availability overrides for multiple dates
 * Returns created overrides, failed dates, and rejection stats for BLOCK types
 */
async function createBulkOverrides(
  data: {
    instructor_id: string;
    dates: Date[];
    type: AvailabilityOverrideType;
    block_reason?: BlockReason;
    from_time?: string;
    till_time?: string;
    reason?: string;
    recurrence?: {
      repeatWeekly: number; // 1-12 weeks
    };
  },
  tx?: Prisma.TransactionClient
): Promise<{
  created: AvailabilityOverride[];
  failed: { date: Date; error: string }[];
  rejectedRequestsCount: number;
  deletedAdditionsCount: number;
}> {
  const client = tx || prisma;
  const created: AvailabilityOverride[] = [];
  const failed: { date: Date; error: string }[] = [];
  let rejectedRequestsCount = 0;
  let deletedAdditionsCount = 0;

  // For ADDITION type, from_time and till_time are required
  if (data.type === "ADDITION" && (!data.from_time || !data.till_time)) {
    throw new Error("from_time and till_time are required for ADDITION type overrides");
  }

  // For BLOCK type with OTHER reason, custom text is required
  if (data.type === "BLOCK" && data.block_reason === "OTHER" && !data.reason?.trim()) {
    throw new Error("Custom reason text is required when block_reason is OTHER");
  }

  // Expand dates with weekly recurrence if specified
  let datesToProcess = [...data.dates];
  if (data.recurrence?.repeatWeekly && data.recurrence.repeatWeekly > 1) {
    const expandedDates: Date[] = [];
    for (const baseDate of data.dates) {
      for (let week = 0; week < data.recurrence.repeatWeekly; week++) {
        expandedDates.push(addWeeks(baseDate, week));
      }
    }
    datesToProcess = expandedDates;
  }

  // Collect successfully blocked dates for batch rejection
  const successfullyBlockedDates: Date[] = [];

  // Process each date
  for (const date of datesToProcess) {
    try {
      // Check for existing override
      const existing = await client.availabilityOverride.findFirst({
        where: {
          instructor_id: data.instructor_id,
          date: date,
          deleted_at: null,
          ...(data.type === "BLOCK" && { type: "BLOCK" }),
          ...(data.type === "ADDITION" && {
            type: "ADDITION",
            OR: [
              {
                from_time: { lte: data.from_time },
                till_time: { gt: data.from_time },
              },
              {
                from_time: { lt: data.till_time },
                till_time: { gte: data.till_time },
              },
              {
                from_time: { gte: data.from_time },
                till_time: { lte: data.till_time },
              },
            ],
          }),
        },
      });

      if (existing) {
        failed.push({
          date,
          error:
            data.type === "BLOCK"
              ? "A block override already exists for this date"
              : "An overlapping addition override exists for this time slot",
        });
        continue;
      }

      // If creating a BLOCK, delete any existing additions for the same date
      if (data.type === "BLOCK") {
        const deletedCount = await deleteAdditionsForDate(data.instructor_id, date, client);
        deletedAdditionsCount += deletedCount;
      }

      // Create the override
      const override = await client.availabilityOverride.create({
        data: {
          instructor_id: data.instructor_id,
          date: date,
          type: data.type,
          block_reason: data.block_reason,
          from_time: data.from_time,
          till_time: data.till_time,
          reason: data.reason,
        },
      });

      created.push(override);

      // Track successfully blocked dates for batch rejection
      if (data.type === "BLOCK") {
        successfullyBlockedDates.push(date);
      }
    } catch (error) {
      failed.push({
        date,
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  // After all blocks are created, reject pending requests for blocked dates
  if (data.type === "BLOCK" && successfullyBlockedDates.length > 0) {
    const rejectionResult = await rejectPendingRequestsForDates(
      data.instructor_id,
      successfullyBlockedDates,
      client
    );
    rejectedRequestsCount = rejectionResult.rejectedCount;
  }

  return { created, failed, rejectedRequestsCount, deletedAdditionsCount };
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
 * Block override with reason info
 */
interface BlockOverrideInfo {
  date: Date;
  block_reason: BlockReason | null;
  reason: string | null; // Custom text for OTHER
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
 * Get block overrides with reasons for specific dates
 * Enhanced version that includes block_reason for display purposes
 */
async function getBlockOverridesWithReasons(
  instructorId: string,
  dates: Date[],
  tx?: Prisma.TransactionClient
): Promise<BlockOverrideInfo[]> {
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
    select: {
      date: true,
      block_reason: true,
      reason: true,
    },
  });

  return overrides.map(o => ({
    date: o.date,
    block_reason: o.block_reason,
    reason: o.reason,
  }));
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

/**
 * Time slot block info for partial-day blocking
 */
interface TimeSlotBlockInfo {
  date: Date;
  from_time: string;
  till_time: string;
  block_reason: BlockReason | null;
  reason: string | null;
}

// Block reasons that indicate a time slot block (partial day) vs full day block
const TIME_SLOT_BLOCK_REASONS: BlockReason[] = ["LUNCH_BREAK", "APPOINTMENT", "BREAK"];

// Block reasons that indicate schedule adjustments (require time range)
const SCHEDULE_ADJUSTMENT_REASONS: BlockReason[] = ["LATE_START", "EARLY_FINISH"];

// Block reasons that restrict lesson types (full day, but allows some lesson types)
const LESSON_TYPE_RESTRICTION_REASONS: BlockReason[] = ["VEHICLE_UNAVAILABLE", "THEORY_ONLY"];

// Full day blocking reasons (no lessons at all)
const FULL_DAY_BLOCK_REASONS: BlockReason[] = [
  "VACATION",
  "SICK_LEAVE",
  "PERSONAL_DAY",
  "TRAINING",
  "PUBLIC_HOLIDAY",
  "OTHER",
];

/**
 * Check if a block reason indicates a time slot (partial day) block
 */
function isTimeSlotBlockReason(reason: BlockReason | null): boolean {
  return reason !== null && TIME_SLOT_BLOCK_REASONS.includes(reason);
}

/**
 * Check if a block reason indicates a schedule adjustment
 */
function isScheduleAdjustmentReason(reason: BlockReason | null): boolean {
  return reason !== null && SCHEDULE_ADJUSTMENT_REASONS.includes(reason);
}

/**
 * Check if a block reason restricts lesson types instead of fully blocking
 */
function isLessonTypeRestrictionReason(reason: BlockReason | null): boolean {
  return reason !== null && LESSON_TYPE_RESTRICTION_REASONS.includes(reason);
}

/**
 * Check if a block reason is a full day block (no lessons allowed)
 */
function isFullDayBlockReason(reason: BlockReason | null): boolean {
  return reason !== null && FULL_DAY_BLOCK_REASONS.includes(reason);
}

/**
 * Get the category of a block reason
 */
type BlockReasonCategory = "full_day" | "time_slot" | "schedule_adjustment" | "lesson_restriction";

function getBlockReasonCategory(reason: BlockReason | null): BlockReasonCategory | null {
  if (reason === null) {
    return null;
  }
  if (isFullDayBlockReason(reason)) {
    return "full_day";
  }
  if (isTimeSlotBlockReason(reason)) {
    return "time_slot";
  }
  if (isScheduleAdjustmentReason(reason)) {
    return "schedule_adjustment";
  }
  if (isLessonTypeRestrictionReason(reason)) {
    return "lesson_restriction";
  }
  return null;
}

/**
 * Get time slot blocks (partial day blocks) for specific dates
 * These are BLOCK type overrides that have from_time and till_time set
 * Used for slot generation to exclude specific time windows
 */
async function getTimeSlotBlocks(
  instructorId: string,
  startDate: Date,
  endDate: Date,
  tx?: Prisma.TransactionClient
): Promise<TimeSlotBlockInfo[]> {
  const client = tx || prisma;

  const overrides = await client.availabilityOverride.findMany({
    where: {
      instructor_id: instructorId,
      type: "BLOCK",
      deleted_at: null,
      date: {
        gte: startDate,
        lte: endDate,
      },
      // Time slot blocks have from_time and till_time set
      from_time: { not: null },
      till_time: { not: null },
      // Only include time slot block reasons
      block_reason: { in: TIME_SLOT_BLOCK_REASONS },
    },
    orderBy: [{ date: "asc" }, { from_time: "asc" }],
    select: {
      date: true,
      from_time: true,
      till_time: true,
      block_reason: true,
      reason: true,
    },
  });

  return overrides
    .filter(
      (o): o is typeof o & { from_time: string; till_time: string } =>
        o.from_time !== null && o.till_time !== null
    )
    .map(o => ({
      date: o.date,
      from_time: o.from_time,
      till_time: o.till_time,
      block_reason: o.block_reason,
      reason: o.reason,
    }));
}

/**
 * Lesson type restriction info for a date
 */
interface LessonTypeRestrictionInfo {
  date: Date;
  block_reason: BlockReason;
  allowed_lesson_types: string[];
  blocked_lesson_types: string[];
  reason: string | null;
}

/**
 * Get lesson type restrictions for specific dates
 * Returns information about which lesson types are allowed/blocked on each date
 * Used for slot generation and booking validation
 */
async function getLessonTypeRestrictions(
  instructorId: string,
  dates: Date[],
  tx?: Prisma.TransactionClient
): Promise<LessonTypeRestrictionInfo[]> {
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
      // Only include lesson type restriction reasons
      block_reason: { in: LESSON_TYPE_RESTRICTION_REASONS },
    },
    select: {
      date: true,
      block_reason: true,
      reason: true,
    },
  });

  return overrides
    .filter((o): o is typeof o & { block_reason: BlockReason } => o.block_reason !== null)
    .map(o => {
      // Determine allowed/blocked lesson types based on the restriction
      let allowedTypes: string[];
      let blockedTypes: string[];

      switch (o.block_reason) {
        case "VEHICLE_UNAVAILABLE":
          // Only lessons that don't require a vehicle are allowed
          allowedTypes = ["THEORY", "SIMULATOR"];
          blockedTypes = ["NORMAL", "HIGHWAY", "OVERLAND", "NIGHT", "SPECIAL", "EXAM"];
          break;
        case "THEORY_ONLY":
          // Only theory lessons are allowed
          allowedTypes = ["THEORY"];
          blockedTypes = ["NORMAL", "HIGHWAY", "OVERLAND", "NIGHT", "SPECIAL", "EXAM", "SIMULATOR"];
          break;
        default:
          allowedTypes = [];
          blockedTypes = [];
      }

      return {
        date: o.date,
        block_reason: o.block_reason,
        allowed_lesson_types: allowedTypes,
        blocked_lesson_types: blockedTypes,
        reason: o.reason,
      };
    });
}

/**
 * Get schedule adjustments (LATE_START, EARLY_FINISH) for specific dates
 * Returns time ranges that are blocked due to schedule changes
 */
interface ScheduleAdjustmentInfo {
  date: Date;
  block_reason: BlockReason;
  from_time: string;
  till_time: string;
  reason: string | null;
}

async function getScheduleAdjustments(
  instructorId: string,
  startDate: Date,
  endDate: Date,
  tx?: Prisma.TransactionClient
): Promise<ScheduleAdjustmentInfo[]> {
  const client = tx || prisma;

  const overrides = await client.availabilityOverride.findMany({
    where: {
      instructor_id: instructorId,
      type: "BLOCK",
      deleted_at: null,
      date: {
        gte: startDate,
        lte: endDate,
      },
      // Only include schedule adjustment reasons
      block_reason: { in: SCHEDULE_ADJUSTMENT_REASONS },
      // Must have time range
      from_time: { not: null },
      till_time: { not: null },
    },
    orderBy: [{ date: "asc" }, { from_time: "asc" }],
    select: {
      date: true,
      block_reason: true,
      from_time: true,
      till_time: true,
      reason: true,
    },
  });

  return overrides
    .filter(
      (o): o is typeof o & { block_reason: BlockReason; from_time: string; till_time: string } =>
        o.block_reason !== null && o.from_time !== null && o.till_time !== null
    )
    .map(o => ({
      date: o.date,
      block_reason: o.block_reason,
      from_time: o.from_time,
      till_time: o.till_time,
      reason: o.reason,
    }));
}

/**
 * Appointment summary for conflict check response
 */
interface AppointmentSummary {
  id: string;
  studentName: string;
  startTime: string;
  endTime: string;
  type: string;
}

/**
 * Conflict check result for dates
 */
interface ConflictCheckResult {
  hasConflicts: boolean;
  appointments: {
    date: string;
    count: number;
    details: AppointmentSummary[];
  }[];
  pendingRequests: {
    date: string;
    count: number;
    studentNames: string[];
  }[];
  totalAppointments: number;
  totalPendingRequests: number;
}

/**
 * Time slot conflict check result
 */
interface TimeSlotConflictResult {
  hasConflicts: boolean;
  appointments: AppointmentSummary[];
  pendingRequests: {
    id: string;
    studentName: string;
    startTime: string;
    endTime: string;
  }[];
  totalAppointments: number;
  totalPendingRequests: number;
}

/**
 * Check for existing appointments and pending booking requests within a specific time slot
 * Used before blocking a time slot to warn the instructor about overlapping items
 */
async function checkConflictsForTimeSlot(
  instructorId: string,
  date: Date,
  fromTime: string,
  tillTime: string,
  tx?: Prisma.TransactionClient
): Promise<TimeSlotConflictResult> {
  const client = tx || prisma;

  // Parse time strings to create date ranges for the specific time slot
  const dateStr = format(date, "yyyy-MM-dd");
  const slotStart = new Date(`${dateStr}T${fromTime}:00`);
  const slotEnd = new Date(`${dateStr}T${tillTime}:00`);

  // Find appointments that overlap with the time slot (exclude cancelled appointments)
  // An appointment overlaps if: appointment.start < slotEnd AND appointment.end > slotStart
  const appointments = await client.trainingAppointment.findMany({
    where: {
      instructor_id: instructorId,
      deleted_at: null,
      status: { not: "CANCELLED" },
      AND: [{ start: { lt: slotEnd } }, { end: { gt: slotStart } }],
    },
    include: {
      student: {
        select: {
          first_name: true,
          last_name: true,
        },
      },
    },
  });

  const appointmentDetails: AppointmentSummary[] = appointments.map(apt => ({
    id: apt.id,
    studentName: `${apt.student.first_name} ${apt.student.last_name}`,
    startTime: format(apt.start, "HH:mm"),
    endTime: format(apt.end, "HH:mm"),
    type: apt.type,
  }));

  // Find pending booking requests that overlap with the time slot
  const pendingRequests = await client.bookingRequest.findMany({
    where: {
      instructor_id: instructorId,
      status: "PENDING",
      deleted_at: null,
      AND: [{ requested_start: { lt: slotEnd } }, { requested_end: { gt: slotStart } }],
    },
    include: {
      student: {
        select: {
          first_name: true,
          last_name: true,
        },
      },
    },
  });

  const requestDetails = pendingRequests.map(req => ({
    id: req.id,
    studentName: `${req.student.first_name} ${req.student.last_name}`,
    startTime: format(req.requested_start, "HH:mm"),
    endTime: format(req.requested_end, "HH:mm"),
  }));

  return {
    hasConflicts: appointments.length > 0 || pendingRequests.length > 0,
    appointments: appointmentDetails,
    pendingRequests: requestDetails,
    totalAppointments: appointments.length,
    totalPendingRequests: pendingRequests.length,
  };
}

/**
 * Check for existing appointments and pending booking requests on specified dates
 * Used before blocking days to warn the instructor
 */
async function checkConflictsForDates(
  instructorId: string,
  dates: Date[],
  tx?: Prisma.TransactionClient
): Promise<ConflictCheckResult> {
  const client = tx || prisma;

  if (dates.length === 0) {
    return {
      hasConflicts: false,
      appointments: [],
      pendingRequests: [],
      totalAppointments: 0,
      totalPendingRequests: 0,
    };
  }

  const appointmentsByDate: ConflictCheckResult["appointments"] = [];
  const pendingRequestsByDate: ConflictCheckResult["pendingRequests"] = [];
  let totalAppointments = 0;
  let totalPendingRequests = 0;

  for (const date of dates) {
    const dateStr = format(date, "yyyy-MM-dd");
    const dayStart = startOfDay(date);
    const dayEnd = endOfDay(date);

    // Check for training appointments on this date (exclude cancelled appointments)
    const appointments = await client.trainingAppointment.findMany({
      where: {
        instructor_id: instructorId,
        deleted_at: null,
        status: { not: "CANCELLED" },
        start: { gte: dayStart },
        end: { lte: dayEnd },
      },
      include: {
        student: {
          select: {
            first_name: true,
            last_name: true,
          },
        },
      },
    });

    if (appointments.length > 0) {
      const details: AppointmentSummary[] = appointments.map(apt => ({
        id: apt.id,
        studentName: `${apt.student.first_name} ${apt.student.last_name}`,
        startTime: format(apt.start, "HH:mm"),
        endTime: format(apt.end, "HH:mm"),
        type: apt.type,
      }));

      appointmentsByDate.push({
        date: dateStr,
        count: appointments.length,
        details,
      });
      totalAppointments += appointments.length;
    }

    // Check for pending booking requests on this date
    const pendingRequests = await client.bookingRequest.findMany({
      where: {
        instructor_id: instructorId,
        status: "PENDING",
        deleted_at: null,
        requested_start: { gte: dayStart },
        requested_end: { lte: dayEnd },
      },
      include: {
        student: {
          select: {
            first_name: true,
            last_name: true,
          },
        },
      },
    });

    if (pendingRequests.length > 0) {
      const studentNames = pendingRequests.map(
        req => `${req.student.first_name} ${req.student.last_name.charAt(0)}.`
      );

      pendingRequestsByDate.push({
        date: dateStr,
        count: pendingRequests.length,
        studentNames,
      });
      totalPendingRequests += pendingRequests.length;
    }
  }

  return {
    hasConflicts: totalAppointments > 0 || totalPendingRequests > 0,
    appointments: appointmentsByDate,
    pendingRequests: pendingRequestsByDate,
    totalAppointments,
    totalPendingRequests,
  };
}

/**
 * Get account ID for an entity (student or instructor)
 */
async function getAccountId(
  entityType: "STUDENT" | "INSTRUCTOR",
  entityId: string,
  tx?: Prisma.TransactionClient
): Promise<string | null> {
  const client = tx || prisma;
  const account = await client.account.findFirst({
    where: {
      entity_type: entityType,
      entity_id: entityId,
      deleted_at: null,
      is_active: true,
    },
    select: { id: true },
  });
  return account?.id || null;
}

/**
 * Reject pending booking requests for specified dates and notify students
 * Called automatically when an instructor blocks days with pending requests
 */
async function rejectPendingRequestsForDates(
  instructorId: string,
  dates: Date[],
  tx?: Prisma.TransactionClient
): Promise<{ rejectedCount: number; notifiedStudentIds: string[] }> {
  const client = tx || prisma;

  if (dates.length === 0) {
    return { rejectedCount: 0, notifiedStudentIds: [] };
  }

  const notifiedStudentIds: string[] = [];
  let rejectedCount = 0;

  // Get instructor info for notification
  const instructor = await client.drivingInstructor.findUnique({
    where: { id: instructorId },
    select: {
      first_name: true,
      last_name: true,
    },
  });

  if (!instructor) {
    return { rejectedCount: 0, notifiedStudentIds: [] };
  }

  const instructorName = `${instructor.first_name} ${instructor.last_name}`;
  const rejectionReason = "Der Fahrlehrer hat diesen Tag blockiert.";

  for (const date of dates) {
    const dayStart = startOfDay(date);
    const dayEnd = endOfDay(date);
    const lessonDate = format(date, "dd.MM.yyyy");

    // Find all pending requests for this date
    const pendingRequests = await client.bookingRequest.findMany({
      where: {
        instructor_id: instructorId,
        status: "PENDING",
        deleted_at: null,
        requested_start: { gte: dayStart },
        requested_end: { lte: dayEnd },
      },
      select: {
        id: true,
        student_id: true,
        requested_start: true,
      },
    });

    for (const request of pendingRequests) {
      // Update request status to REJECTED
      await client.bookingRequest.update({
        where: { id: request.id },
        data: {
          status: "REJECTED",
          rejection_reason: rejectionReason,
          responded_at: new Date(),
        },
      });

      rejectedCount++;

      // Get student account ID for notifications
      const studentAccountId = await getAccountId("STUDENT", request.student_id, client);

      // Send push notification to student
      if (studentAccountId) {
        try {
          await sendPushNotification(studentAccountId, {
            ...notificationTemplates.bookingRejected(instructorName, lessonDate),
            data: {
              type: "booking_rejected",
              entityType: "BookingRequest",
              entityId: request.id,
              screen: "/(student)/requests-offers?tab=requests",
            },
          });

          // Send in-app notification
          await createBookingRejectedNotification({
            accountId: studentAccountId,
            bookingRequestId: request.id,
            instructorName,
            lessonDate,
            lessonTime: format(request.requested_start, "HH:mm"),
            rejectionReason,
          });

          if (!notifiedStudentIds.includes(studentAccountId)) {
            notifiedStudentIds.push(studentAccountId);
          }
        } catch (error) {
          // Log error but continue processing other requests
          console.error(`Failed to send notification for booking request ${request.id}:`, error);
        }
      }
    }
  }

  return { rejectedCount, notifiedStudentIds };
}

/**
 * Delete any existing ADDITION overrides for a date when creating a BLOCK
 * This prevents conflicting states where a day is both blocked and has additions
 */
async function deleteAdditionsForDate(
  instructorId: string,
  date: Date,
  tx?: Prisma.TransactionClient
): Promise<number> {
  const client = tx || prisma;

  const result = await client.availabilityOverride.updateMany({
    where: {
      instructor_id: instructorId,
      date: date,
      type: "ADDITION",
      deleted_at: null,
    },
    data: { deleted_at: new Date() },
  });

  return result.count;
}

export {
  getOverrides,
  getOverrideById,
  createOverride,
  createBulkOverrides,
  updateOverride,
  deleteOverride,
  deleteOverridesForDateRange,
  getBlockOverrides,
  getBlockOverridesWithReasons,
  getAdditionOverrides,
  getTimeSlotBlocks,
  getLessonTypeRestrictions,
  getScheduleAdjustments,
  // Categorization helpers
  isTimeSlotBlockReason,
  isScheduleAdjustmentReason,
  isLessonTypeRestrictionReason,
  isFullDayBlockReason,
  getBlockReasonCategory,
  // Constants
  TIME_SLOT_BLOCK_REASONS,
  SCHEDULE_ADJUSTMENT_REASONS,
  LESSON_TYPE_RESTRICTION_REASONS,
  FULL_DAY_BLOCK_REASONS,
  // Conflict checking
  checkConflictsForDates,
  checkConflictsForTimeSlot,
  rejectPendingRequestsForDates,
  deleteAdditionsForDate,
};
export type {
  TimeSlotBlockInfo,
  TimeSlotConflictResult,
  LessonTypeRestrictionInfo,
  ScheduleAdjustmentInfo,
  BlockReasonCategory,
};
