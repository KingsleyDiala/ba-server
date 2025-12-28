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

    // Check for training appointments on this date
    const appointments = await client.trainingAppointment.findMany({
      where: {
        instructor_id: instructorId,
        deleted_at: null,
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
              screen: "/(student)/requests",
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
  checkConflictsForDates,
  rejectPendingRequestsForDates,
  deleteAdditionsForDate,
};
