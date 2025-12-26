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
import { getBlockOverrides, getAdditionOverrides } from "./availabilityOverride.js";
import { getOrCreateSettings } from "./instructorBookingSettings.js";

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
  has_additions: boolean;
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

  // Get existing appointments for this date
  const appointments = await client.trainingAppointment.findMany({
    where: {
      instructor_id: instructorId,
      deleted_at: null,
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

  // Generate 15-minute slots
  const slots: TimeSlot[] = [];
  const now = new Date();

  timeRanges.forEach(range => {
    let currentTime = parseISO(`${dateStr}T${range.from}`);
    const endTime = parseISO(`${dateStr}T${range.till}`);

    while (isBefore(currentTime, endTime)) {
      const nextTime = addMinutes(currentTime, 15);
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
 */
async function getAvailableSlotsForRange(
  instructorId: string,
  startDate: Date,
  endDate: Date,
  tx?: Prisma.TransactionClient
): Promise<DaySlots[]> {
  const client = tx || prisma;
  const result: DaySlots[] = [];

  // Get instructor settings for booking window
  const settings = await getOrCreateSettings(instructorId, client);

  // Calculate max booking date based on settings
  const maxBookingDate = addDays(new Date(), settings.booking_window_days);
  const effectiveEndDate = isBefore(endDate, maxBookingDate) ? endDate : maxBookingDate;

  // Get all block overrides in range
  const allDates: Date[] = [];
  let currentDate = startDate;
  while (!isAfter(currentDate, effectiveEndDate)) {
    allDates.push(new Date(currentDate));
    currentDate = addDays(currentDate, 1);
  }

  const blockOverrides = await getBlockOverrides(instructorId, allDates, client);
  const blockedDateStrings = new Set(blockOverrides.map(d => format(d, "yyyy-MM-dd")));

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
    const isBlocked = blockedDateStrings.has(dateStr);
    const hasAdditions = additionDateStrings.has(dateStr);

    if (isBlocked) {
      result.push({
        date: dateStr,
        slots: [],
        is_blocked: true,
        has_additions: false,
      });
    } else {
      const slots = await getAvailableSlotsForDate(instructorId, date, client);
      result.push({
        date: dateStr,
        slots,
        is_blocked: false,
        has_additions: hasAdditions,
      });
    }
  }

  return result;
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

  // Check for existing appointment
  const existingAppointment = await client.trainingAppointment.findFirst({
    where: {
      instructor_id: instructorId,
      deleted_at: null,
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

  return { available: true };
}

export { getAvailableSlotsForDate, getAvailableSlotsForRange, isSlotAvailable };
