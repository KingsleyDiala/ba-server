import prisma from "../../../prismaClient.js";
import { Prisma } from "@prisma/client";
import {
  format,
  parseISO,
  addMinutes,
  isBefore,
  isAfter,
  addDays,
  startOfDay,
  endOfDay,
} from "date-fns";
import { de } from "date-fns/locale";
import {
  getBlockOverrides,
  getBlockOverridesWithReasons,
  getAdditionOverrides,
  getTimeSlotBlocks,
  getScheduleAdjustments,
  getLessonTypeRestrictions,
  isLessonTypeRestrictionReason,
} from "./availabilityOverride.js";
import { getOrCreateSettings } from "./instructorBookingSettings.js";
import { getSchedulingDefaults } from "./companySettings.js";

// Type for a time slot
export interface TimeSlot {
  time: string; // HH:mm format
  available: boolean;
  reason?: "booked" | "blocked" | "pending_request" | "past";
}

// Type for a day with available slots
export interface DaySlots {
  date: string; // YYYY-MM-DD format
  slots: TimeSlot[];
  is_blocked: boolean;
  block_reason?: string; // BlockReason enum value when is_blocked is true
  block_reason_text?: string; // Custom text for OTHER reason
  has_additions: boolean;
  available_count: number; // Count of available (not blocked/booked) slots
  // Lesson type restriction info (for VEHICLE_UNAVAILABLE, THEORY_ONLY)
  lesson_type_restriction?: {
    type: string; // VEHICLE_UNAVAILABLE or THEORY_ONLY
    allowed_lesson_types: string[];
    blocked_lesson_types: string[];
  };
}

// Type for instructor booking settings (subset exposed to students)
export interface InstructorBookingSettingsPublic {
  slot_duration_mins: number;
  booking_window_days: number;
  min_notice_hours: number;
  auto_approve: boolean;
  request_expiry_hours: number;
}

// Type for the available slots response with settings
export interface AvailableSlotsResult {
  days: DaySlots[];
  settings: InstructorBookingSettingsPublic;
}

/**
 * Get available time slots for an instructor on a specific date
 * This enhanced version takes into account:
 * 1. Weekly recurring availability
 * 2. Availability overrides (BLOCK and ADDITION)
 * 3. Existing appointments
 * 4. Pending booking requests (soft-block)
 */
async function getAvailableSlotsForDate(
  instructorId: string,
  date: Date,
  tx?: Prisma.TransactionClient
): Promise<TimeSlot[]> {
  const client = tx || prisma;
  const dateStr = format(date, "yyyy-MM-dd");
  const dayOfWeek = format(date, "EEEE", { locale: de }).toUpperCase();

  // Map German day names to enum values
  const dayMapping: Record<string, string> = {
    MONTAG: "MONDAY",
    DIENSTAG: "TUESDAY",
    MITTWOCH: "WEDNESDAY",
    DONNERSTAG: "THURSDAY",
    FREITAG: "FRIDAY",
    SAMSTAG: "SATURDAY",
    SONNTAG: "SUNDAY",
  };
  const dayEnum = dayMapping[dayOfWeek] || dayOfWeek;

  // Check for BLOCK override on this date
  const blockOverrides = await getBlockOverrides(instructorId, [date], client);
  const isBlocked = blockOverrides.some(d => format(d, "yyyy-MM-dd") === dateStr);

  if (isBlocked) {
    return []; // Entire day is blocked
  }

  // Get instructor's weekly availability for this day
  const instructor = await client.drivingInstructor.findUnique({
    where: { id: instructorId },
    select: {
      availability: {
        where: {
          day: dayEnum as any,
          is_available: true,
          deleted_at: null,
        },
      },
    },
  });

  // Get addition overrides for this date
  const additionOverrides = await getAdditionOverrides(
    instructorId,
    startOfDay(date),
    endOfDay(date),
    client
  );

  // Build time ranges from weekly availability + additions
  const timeRanges: { from: string; till: string }[] = [];

  // Add weekly availability times
  if (instructor?.availability) {
    instructor.availability.forEach(slot => {
      timeRanges.push({
        from: slot.from_time,
        till: slot.till_time,
      });
    });
  }

  // Add override additions
  additionOverrides.forEach(override => {
    if (override.from_time && override.till_time) {
      timeRanges.push({
        from: override.from_time,
        till: override.till_time,
      });
    }
  });

  if (timeRanges.length === 0) {
    return []; // No availability for this day
  }

  // Get existing appointments for this date (exclude cancelled appointments)
  const appointments = await client.trainingAppointment.findMany({
    where: {
      instructor_id: instructorId,
      deleted_at: null,
      status: { not: "CANCELLED" },
      start: { gte: startOfDay(date) },
      end: { lte: endOfDay(date) },
    },
    select: {
      start: true,
      end: true,
    },
  });

  // Get pending booking requests for this date (soft-block)
  const pendingRequests = await client.bookingRequest.findMany({
    where: {
      instructor_id: instructorId,
      status: "PENDING",
      deleted_at: null,
      requested_start: { gte: startOfDay(date) },
      requested_end: { lte: endOfDay(date) },
    },
    select: {
      requested_start: true,
      requested_end: true,
    },
  });

  // Get time slot blocks for this date (LUNCH_BREAK, APPOINTMENT, BREAK)
  const timeSlotBlocks = await getTimeSlotBlocks(
    instructorId,
    startOfDay(date),
    endOfDay(date),
    client
  );

  // Get schedule adjustments for this date (LATE_START, EARLY_FINISH)
  const scheduleAdjustments = await getScheduleAdjustments(
    instructorId,
    startOfDay(date),
    endOfDay(date),
    client
  );

  // Fetch scheduling defaults for slot increment
  const schedulingDefaults = await getSchedulingDefaults(client);
  const slotIncrement = schedulingDefaults.slotIncrementMinutes;

  // Generate time slots based on configured increment
  const slots: TimeSlot[] = [];
  const now = new Date();

  timeRanges.forEach(range => {
    let currentTime = parseISO(`${dateStr}T${range.from}`);
    const endTime = parseISO(`${dateStr}T${range.till}`);

    while (isBefore(currentTime, endTime)) {
      const nextTime = addMinutes(currentTime, slotIncrement);
      const timeStr = format(currentTime, "HH:mm");

      // Check if slot is in the past
      if (isBefore(currentTime, now)) {
        slots.push({
          time: timeStr,
          available: false,
          reason: "past",
        });
        currentTime = nextTime;
        continue;
      }

      // Check if slot overlaps with an existing appointment
      const isBooked = appointments.some(apt => {
        const aptStart = new Date(apt.start);
        const aptEnd = new Date(apt.end);
        return currentTime < aptEnd && nextTime > aptStart;
      });

      if (isBooked) {
        slots.push({
          time: timeStr,
          available: false,
          reason: "booked",
        });
        currentTime = nextTime;
        continue;
      }

      // Check if slot overlaps with a pending request
      const hasPendingRequest = pendingRequests.some(req => {
        const reqStart = new Date(req.requested_start);
        const reqEnd = new Date(req.requested_end);
        return currentTime < reqEnd && nextTime > reqStart;
      });

      if (hasPendingRequest) {
        slots.push({
          time: timeStr,
          available: false,
          reason: "pending_request",
        });
        currentTime = nextTime;
        continue;
      }

      // Check if slot overlaps with a time slot block (LUNCH_BREAK, APPOINTMENT, BREAK)
      const isTimeSlotBlocked = timeSlotBlocks.some(block => {
        const blockStart = parseISO(`${dateStr}T${block.from_time}`);
        const blockEnd = parseISO(`${dateStr}T${block.till_time}`);
        return currentTime < blockEnd && nextTime > blockStart;
      });

      if (isTimeSlotBlocked) {
        slots.push({
          time: timeStr,
          available: false,
          reason: "blocked",
        });
        currentTime = nextTime;
        continue;
      }

      // Check if slot overlaps with a schedule adjustment (LATE_START, EARLY_FINISH)
      const isScheduleAdjusted = scheduleAdjustments.some(adj => {
        const adjStart = parseISO(`${dateStr}T${adj.from_time}`);
        const adjEnd = parseISO(`${dateStr}T${adj.till_time}`);
        return currentTime < adjEnd && nextTime > adjStart;
      });

      if (isScheduleAdjusted) {
        slots.push({
          time: timeStr,
          available: false,
          reason: "blocked",
        });
        currentTime = nextTime;
        continue;
      }

      // Slot is available
      slots.push({
        time: timeStr,
        available: true,
      });

      currentTime = nextTime;
    }
  });

  // Sort slots by time and remove duplicates
  const uniqueSlots = new Map<string, TimeSlot>();
  slots.forEach(slot => {
    if (!uniqueSlots.has(slot.time)) {
      uniqueSlots.set(slot.time, slot);
    }
  });

  return Array.from(uniqueSlots.values()).sort((a, b) => a.time.localeCompare(b.time));
}

/**
 * Get available slots for an instructor over a date range
 * Returns both the day slots and instructor booking settings
 */
async function getAvailableSlotsForRange(
  instructorId: string,
  startDate: Date,
  endDate: Date,
  tx?: Prisma.TransactionClient
): Promise<AvailableSlotsResult> {
  const client = tx || prisma;
  const result: DaySlots[] = [];

  // Get instructor settings for booking window
  const settings = await getOrCreateSettings(instructorId, client);

  // Calculate max booking date based on settings
  const maxBookingDate = addDays(new Date(), settings.booking_window_days);
  const effectiveEndDate = isBefore(endDate, maxBookingDate) ? endDate : maxBookingDate;

  // Get all block overrides in range with reasons
  const allDates: Date[] = [];
  let currentDate = startDate;
  while (!isAfter(currentDate, effectiveEndDate)) {
    allDates.push(new Date(currentDate));
    currentDate = addDays(currentDate, 1);
  }

  const blockOverrides = await getBlockOverridesWithReasons(instructorId, allDates, client);
  // Create a map of date string -> block info for easy lookup
  // Separate full blocks from lesson type restrictions
  const blockInfoMap = new Map<string, { block_reason: string | null; reason: string | null }>();
  blockOverrides.forEach(o => {
    // Only add to block map if it's NOT a lesson type restriction
    // Lesson type restrictions should still show slots (with restrictions)
    if (!isLessonTypeRestrictionReason(o.block_reason)) {
      blockInfoMap.set(format(o.date, "yyyy-MM-dd"), {
        block_reason: o.block_reason,
        reason: o.reason,
      });
    }
  });

  // Get lesson type restrictions for all dates
  const lessonTypeRestrictions = await getLessonTypeRestrictions(instructorId, allDates, client);
  const restrictionMap = new Map<
    string,
    { type: string; allowed_lesson_types: string[]; blocked_lesson_types: string[] }
  >();
  lessonTypeRestrictions.forEach(r => {
    restrictionMap.set(format(r.date, "yyyy-MM-dd"), {
      type: r.block_reason,
      allowed_lesson_types: r.allowed_lesson_types,
      blocked_lesson_types: r.blocked_lesson_types,
    });
  });

  // Get all addition overrides in range
  const additionOverrides = await getAdditionOverrides(
    instructorId,
    startDate,
    effectiveEndDate,
    client
  );
  const additionDateStrings = new Set(additionOverrides.map(o => format(o.date, "yyyy-MM-dd")));

  // Generate slots for each day
  for (const date of allDates) {
    const dateStr = format(date, "yyyy-MM-dd");
    const blockInfo = blockInfoMap.get(dateStr);
    const isBlocked = !!blockInfo;
    const hasAdditions = additionDateStrings.has(dateStr);
    const lessonRestriction = restrictionMap.get(dateStr);

    if (isBlocked) {
      result.push({
        date: dateStr,
        slots: [],
        is_blocked: true,
        block_reason: blockInfo?.block_reason ?? undefined,
        block_reason_text: blockInfo?.reason ?? undefined,
        has_additions: false,
        available_count: 0,
      });
    } else {
      const slots = await getAvailableSlotsForDate(instructorId, date, client);
      const available_count = slots.filter(s => s.available).length;
      result.push({
        date: dateStr,
        slots,
        is_blocked: false,
        has_additions: hasAdditions,
        available_count,
        // Include lesson type restriction if present
        lesson_type_restriction: lessonRestriction,
      });
    }
  }

  // Fetch scheduling defaults for lesson duration
  const schedulingDefaults = await getSchedulingDefaults(client);

  // Return both days and settings
  return {
    days: result,
    settings: {
      slot_duration_mins: schedulingDefaults.lessonDurationMinutes,
      booking_window_days: settings.booking_window_days,
      min_notice_hours: settings.min_notice_hours,
      auto_approve: settings.auto_approve,
      request_expiry_hours: settings.request_expiry_hours,
    },
  };
}

/**
 * Check if a specific time slot is available
 */
async function isSlotAvailable(
  instructorId: string,
  start: Date,
  end: Date,
  tx?: Prisma.TransactionClient
): Promise<{ available: boolean; reason?: string }> {
  const client = tx || prisma;

  // Check for block override
  const blockOverrides = await getBlockOverrides(instructorId, [start], client);
  if (blockOverrides.length > 0) {
    return { available: false, reason: "Day is blocked" };
  }

  // Check for existing appointment (exclude cancelled appointments)
  const existingAppointment = await client.trainingAppointment.findFirst({
    where: {
      instructor_id: instructorId,
      deleted_at: null,
      status: { not: "CANCELLED" },
      OR: [
        {
          start: { lte: start },
          end: { gt: start },
        },
        {
          start: { lt: end },
          end: { gte: end },
        },
        {
          start: { gte: start },
          end: { lte: end },
        },
      ],
    },
  });

  if (existingAppointment) {
    return { available: false, reason: "Time slot is already booked" };
  }

  // Check for pending booking request
  const pendingRequest = await client.bookingRequest.findFirst({
    where: {
      instructor_id: instructorId,
      status: "PENDING",
      deleted_at: null,
      OR: [
        {
          requested_start: { lte: start },
          requested_end: { gt: start },
        },
        {
          requested_start: { lt: end },
          requested_end: { gte: end },
        },
        {
          requested_start: { gte: start },
          requested_end: { lte: end },
        },
      ],
    },
  });

  if (pendingRequest) {
    return { available: false, reason: "A booking request is pending for this time" };
  }

  // Check for time slot blocks (LUNCH_BREAK, APPOINTMENT, BREAK)
  const timeSlotBlocks = await getTimeSlotBlocks(
    instructorId,
    startOfDay(start),
    endOfDay(start),
    client
  );

  const dateStr = format(start, "yyyy-MM-dd");
  const hasTimeSlotBlock = timeSlotBlocks.some(block => {
    const blockStart = parseISO(`${dateStr}T${block.from_time}`);
    const blockEnd = parseISO(`${dateStr}T${block.till_time}`);
    // Check for overlap: start < blockEnd AND end > blockStart
    return start < blockEnd && end > blockStart;
  });

  if (hasTimeSlotBlock) {
    return { available: false, reason: "Time slot is blocked" };
  }

  // Check for schedule adjustments (LATE_START, EARLY_FINISH)
  const scheduleAdjustments = await getScheduleAdjustments(
    instructorId,
    startOfDay(start),
    endOfDay(start),
    client
  );

  const hasScheduleAdjustment = scheduleAdjustments.some(adj => {
    const adjStart = parseISO(`${dateStr}T${adj.from_time}`);
    const adjEnd = parseISO(`${dateStr}T${adj.till_time}`);
    return start < adjEnd && end > adjStart;
  });

  if (hasScheduleAdjustment) {
    return { available: false, reason: "Time slot is blocked due to schedule adjustment" };
  }

  return { available: true };
}

/**
 * Check if a specific time slot is available for a given lesson type
 * Enhanced version that also validates against lesson type restrictions
 */
async function isSlotAvailableForLessonType(
  instructorId: string,
  start: Date,
  end: Date,
  lessonType: string,
  tx?: Prisma.TransactionClient
): Promise<{ available: boolean; reason?: string }> {
  // First check basic availability
  const basicAvailability = await isSlotAvailable(instructorId, start, end, tx);
  if (!basicAvailability.available) {
    return basicAvailability;
  }

  // Check for lesson type restrictions on this date
  const client = tx || prisma;
  const restrictions = await getLessonTypeRestrictions(instructorId, [start], client);

  if (restrictions.length > 0) {
    const restriction = restrictions[0];

    // Check if the requested lesson type is blocked
    if (restriction.blocked_lesson_types.includes(lessonType)) {
      const restrictionType =
        restriction.block_reason === "VEHICLE_UNAVAILABLE"
          ? "Kein Fahrzeug verfügbar"
          : "Nur Theorieunterricht";

      return {
        available: false,
        reason: `${restrictionType} - ${lessonType} nicht möglich an diesem Tag`,
      };
    }
  }

  return { available: true };
}

export {
  getAvailableSlotsForDate,
  getAvailableSlotsForRange,
  isSlotAvailable,
  isSlotAvailableForLessonType,
};
