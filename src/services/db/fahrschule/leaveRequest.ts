/**
 * Leave Request Service
 *
 * Handles the full leave request lifecycle:
 * - Instructors create/cancel requests (mobile)
 * - Admins list/approve/reject requests (web)
 * - Auto-approve for leave types that don't require approval
 * - Auto-create AvailabilityOverride records on approval
 * - Annual vacation quota tracking
 */

import prisma from "../../../prismaClient.js";
import {
  Prisma,
  LeaveRequest,
  LeaveRequestStatus,
  BlockReason,
  AvailabilityOverrideType,
} from "@prisma/client";
import {
  startOfDay,
  endOfDay,
  eachDayOfInterval,
  isWeekend,
  format,
  isBefore,
  startOfYear,
  endOfYear,
} from "date-fns";
import { createServiceMessages } from "@/utils/service-translation-helper.js";
import { logger } from "@/utils/logger.js";
import {
  createNewLeaveRequestNotifications,
  createLeaveApprovedNotification,
  createLeaveRejectedNotification,
  createLeaveCancelledNotifications,
} from "../../leave-notification-helper.js";
import { getCompanySettings } from "./companySettings.js";

// ============================================================================
// Types
// ============================================================================

export interface CreateLeaveRequestData {
  instructor_id: string;
  leave_type: BlockReason;
  start_date: Date;
  end_date: Date;
  notes?: string;
  language?: string;
}

export interface LeaveBalance {
  annual_vacation_days: number;
  used_days: number;
  pending_days: number;
  remaining_days: number;
  year: number;
}

/** Transformed reviewer shape — frontend-safe, no full Account exposed */
export interface LeaveRequestReviewer {
  id: string;
  name: string;
}

/** Leave request with transformed reviewer (id+name only) for frontend consumption */
export type LeaveRequestWithReviewer = Omit<LeaveRequest, "reviewer"> & {
  reviewer: LeaveRequestReviewer | null;
  instructor: {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    annual_vacation_days: number | null;
    image: { url: string } | null;
  };
};

export interface LeaveRequestFilters {
  status?: LeaveRequestStatus;
  instructor_id?: string;
  leave_type?: BlockReason;
  start_date?: Date;
  end_date?: Date;
  page?: number;
  limit?: number;
}

// Leave types that can count against vacation quota
const VACATION_QUOTA_TYPES: BlockReason[] = ["VACATION"];

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Calculate business days (excluding weekends) in a date range
 */
export function calculateBusinessDays(startDate: Date, endDate: Date): number {
  const days = eachDayOfInterval({
    start: startOfDay(startDate),
    end: startOfDay(endDate),
  });
  return days.filter(day => !isWeekend(day)).length;
}

/**
 * Get leave types that require approval from company settings
 */
async function getLeaveTypesRequiringApproval(
  tx?: Prisma.TransactionClient
): Promise<BlockReason[]> {
  const settings = await getCompanySettings(tx);
  try {
    const parsed = JSON.parse(settings.leave_types_requiring_approval);
    if (Array.isArray(parsed)) {
      return parsed as BlockReason[];
    }
    return ["VACATION", "PERSONAL_DAY"];
  } catch {
    return ["VACATION", "PERSONAL_DAY"];
  }
}

/**
 * Check if a leave type requires approval
 */
async function requiresApproval(
  leaveType: BlockReason,
  tx?: Prisma.TransactionClient
): Promise<boolean> {
  const types = await getLeaveTypesRequiringApproval(tx);
  return types.includes(leaveType);
}

/**
 * Get all account IDs with APPROVE_LEAVE_REQUESTS permission
 */
async function getApproverAccountIds(tx?: Prisma.TransactionClient): Promise<string[]> {
  const client = tx || prisma;

  const accounts = await client.account.findMany({
    where: {
      is_active: true,
      deleted_at: null,
      account_roles: {
        some: {
          role: {
            permissions: {
              some: {
                permission: {
                  name: "APPROVE_LEAVE_REQUESTS",
                },
              },
            },
          },
        },
      },
    },
    select: { id: true },
  });

  return accounts.map(a => a.id);
}

/**
 * Get account ID for an instructor (via entity_type + entity_id)
 */
async function getInstructorAccountId(
  instructorId: string,
  tx?: Prisma.TransactionClient
): Promise<string | null> {
  const client = tx || prisma;
  const account = await client.account.findFirst({
    where: {
      entity_type: "INSTRUCTOR",
      entity_id: instructorId,
      deleted_at: null,
      is_active: true,
    },
    select: { id: true },
  });
  return account?.id ?? null;
}

/**
 * Get reviewer display name from account (via User relation)
 */
async function getAccountDisplayName(
  accountId: string,
  tx?: Prisma.TransactionClient
): Promise<string> {
  const client = tx || prisma;
  const account = await client.account.findUnique({
    where: { id: accountId },
    select: {
      email: true,
      User: { select: { first_name: true, last_name: true } },
    },
  });
  if (account?.User) {
    return `${account.User.first_name} ${account.User.last_name}`;
  }
  return account?.email ?? "Admin";
}

/**
 * Check for appointment conflicts in a date range
 */
async function checkAppointmentConflicts(
  instructorId: string,
  startDate: Date,
  endDate: Date,
  tx?: Prisma.TransactionClient
): Promise<{ id: string; start: Date; end: Date; student_name: string }[]> {
  const client = tx || prisma;

  const appointments = await client.trainingAppointment.findMany({
    where: {
      instructor_id: instructorId,
      deleted_at: null,
      status: { in: ["PLANNED", "IN_PROGRESS"] },
      start: { gte: startOfDay(startDate) },
      end: { lte: endOfDay(endDate) },
    },
    select: {
      id: true,
      start: true,
      end: true,
      student: {
        select: {
          first_name: true,
          last_name: true,
        },
      },
    },
    orderBy: { start: "asc" },
  });

  return appointments.map(a => ({
    id: a.id,
    start: a.start,
    end: a.end,
    student_name: `${a.student.first_name} ${a.student.last_name}`,
  }));
}

/**
 * Create AvailabilityOverride records for each business day in the leave range
 */
async function createOverridesForLeave(
  instructorId: string,
  startDate: Date,
  endDate: Date,
  blockReason: BlockReason,
  reason: string,
  tx: Prisma.TransactionClient
): Promise<void> {
  const days = eachDayOfInterval({
    start: startOfDay(startDate),
    end: startOfDay(endDate),
  });

  const businessDays = days.filter(day => !isWeekend(day));

  for (const day of businessDays) {
    const existing = await tx.availabilityOverride.findFirst({
      where: {
        instructor_id: instructorId,
        date: day,
        type: "BLOCK",
        deleted_at: null,
      },
    });

    if (!existing) {
      await tx.availabilityOverride.create({
        data: {
          instructor_id: instructorId,
          date: day,
          type: AvailabilityOverrideType.BLOCK,
          block_reason: blockReason,
          reason,
        },
      });
    }
  }
}

// ============================================================================
// Instructor Actions (Mobile)
// ============================================================================

/**
 * Create a new leave request
 */
export async function createLeaveRequest(data: CreateLeaveRequestData): Promise<LeaveRequest> {
  const sm = createServiceMessages(data.language || "de");

  // Validate date range
  if (isBefore(startOfDay(data.end_date), startOfDay(data.start_date))) {
    throw new Error(sm.custom("leaveRequest.end_before_start"));
  }

  const today = startOfDay(new Date());
  if (isBefore(startOfDay(data.start_date), today)) {
    throw new Error(sm.custom("leaveRequest.start_in_past"));
  }

  const totalDays = calculateBusinessDays(data.start_date, data.end_date);
  if (totalDays === 0) {
    throw new Error(sm.custom("leaveRequest.no_business_days"));
  }

  return prisma.$transaction(async tx => {
    // Check for any overlapping leave request (PENDING or APPROVED), regardless of type
    const overlapping = await tx.leaveRequest.findFirst({
      where: {
        instructor_id: data.instructor_id,
        status: { in: ["PENDING", "APPROVED"] },
        deleted_at: null,
        start_date: { lte: data.end_date },
        end_date: { gte: data.start_date },
      },
    });

    if (overlapping) {
      throw new Error(sm.custom("leaveRequest.overlapping_request"));
    }

    // Check vacation quota for VACATION type
    if (VACATION_QUOTA_TYPES.includes(data.leave_type)) {
      const instructor = await tx.drivingInstructor.findUnique({
        where: { id: data.instructor_id },
        select: { annual_vacation_days: true },
      });

      if (!instructor) {
        throw new Error(sm.validation.notFound("Instructor"));
      }

      const year = data.start_date.getFullYear();
      const balance = await calculateLeaveBalance(data.instructor_id, year, tx);

      if (totalDays > balance.remaining_days) {
        throw new Error(sm.custom("leaveRequest.quota_exceeded"));
      }
    }

    // Check if approval is required for this leave type
    const needsApproval = await requiresApproval(data.leave_type, tx);

    const leaveRequest = await tx.leaveRequest.create({
      data: {
        instructor_id: data.instructor_id,
        leave_type: data.leave_type,
        start_date: data.start_date,
        end_date: data.end_date,
        total_days: totalDays,
        notes: data.notes,
        status: needsApproval ? "PENDING" : "APPROVED",
        responded_at: needsApproval ? undefined : new Date(),
      },
    });

    // If auto-approved, create availability overrides immediately
    if (!needsApproval) {
      const reasonText = `${data.leave_type} (automatisch genehmigt)`;
      await createOverridesForLeave(
        data.instructor_id,
        data.start_date,
        data.end_date,
        data.leave_type,
        reasonText,
        tx
      );
    }

    // Send notifications to approvers (if pending)
    if (needsApproval) {
      const approverIds = await getApproverAccountIds(tx);

      // Get instructor name
      const instructor = await tx.drivingInstructor.findUnique({
        where: { id: data.instructor_id },
        select: { first_name: true, last_name: true },
      });
      const instructorName = instructor
        ? `${instructor.first_name} ${instructor.last_name}`
        : "Fahrlehrer";
      const dateRange = `${format(data.start_date, "dd.MM.yyyy")} - ${format(data.end_date, "dd.MM.yyyy")}`;

      createNewLeaveRequestNotifications(
        approverIds,
        leaveRequest.id,
        instructorName,
        data.leave_type,
        dateRange,
        totalDays
      ).catch(err => logger.error("Failed to send leave request notifications", { error: err }));
    }

    return leaveRequest;
  });
}

/**
 * Update a pending leave request (instructor only)
 * Allows changing dates, leave_type, and notes while still PENDING
 */
export async function updateLeaveRequest(
  requestId: string,
  instructorId: string,
  updates: {
    start_date?: Date;
    end_date?: Date;
    leave_type?: BlockReason;
    notes?: string;
  },
  language?: string
): Promise<LeaveRequest> {
  const sm = createServiceMessages(language || "de");

  return prisma.$transaction(async tx => {
    const request = await tx.leaveRequest.findFirst({
      where: {
        id: requestId,
        instructor_id: instructorId,
        deleted_at: null,
      },
    });

    if (!request) {
      throw new Error(sm.validation.notFound("LeaveRequest"));
    }

    if (request.status !== "PENDING") {
      throw new Error(sm.custom("leaveRequest.only_pending_edit"));
    }

    // Determine effective dates (use update values or fall back to existing)
    const effectiveStart = updates.start_date ?? request.start_date;
    const effectiveEnd = updates.end_date ?? request.end_date;

    // Validate date range if dates are being changed
    if (updates.start_date || updates.end_date) {
      if (isBefore(startOfDay(effectiveEnd), startOfDay(effectiveStart))) {
        throw new Error(sm.custom("leaveRequest.end_before_start"));
      }
    }

    // Check for overlapping APPROVED or PENDING requests (excluding current)
    const overlapping = await tx.leaveRequest.findFirst({
      where: {
        instructor_id: instructorId,
        id: { not: requestId },
        status: { in: ["PENDING", "APPROVED"] },
        deleted_at: null,
        start_date: { lte: effectiveEnd },
        end_date: { gte: effectiveStart },
      },
    });

    if (overlapping) {
      throw new Error(sm.custom("leaveRequest.overlapping_request"));
    }

    // Recalculate business days if dates changed
    const totalDays =
      updates.start_date || updates.end_date
        ? calculateBusinessDays(effectiveStart, effectiveEnd)
        : request.total_days;

    // Check vacation quota if leave type is vacation-related
    const effectiveType = updates.leave_type ?? request.leave_type;
    if (VACATION_QUOTA_TYPES.includes(effectiveType) && (updates.start_date || updates.end_date)) {
      const year = effectiveStart.getFullYear();
      const balance = await calculateLeaveBalance(instructorId, year, tx);
      // Add back the current request's pending days since we're replacing them
      const availableDays = balance.remaining_days + request.total_days;
      if (totalDays > availableDays) {
        throw new Error(sm.custom("leaveRequest.quota_exceeded"));
      }
    }

    // Build update data
    const data: Prisma.LeaveRequestUpdateInput = {};
    if (updates.start_date) {
      data.start_date = updates.start_date;
    }
    if (updates.end_date) {
      data.end_date = updates.end_date;
    }
    if (updates.leave_type) {
      data.leave_type = updates.leave_type;
    }
    if (updates.notes !== undefined) {
      data.notes = updates.notes;
    }
    if (updates.start_date || updates.end_date) {
      data.total_days = totalDays;
    }

    return tx.leaveRequest.update({
      where: { id: requestId },
      data,
    });
  });
}

/**
 * Soft-delete a cancelled leave request (instructor only)
 * Only CANCELLED requests can be deleted
 */
export async function deleteLeaveRequest(
  requestId: string,
  instructorId: string,
  language?: string
): Promise<void> {
  const sm = createServiceMessages(language || "de");

  return prisma.$transaction(async tx => {
    const request = await tx.leaveRequest.findFirst({
      where: {
        id: requestId,
        instructor_id: instructorId,
        deleted_at: null,
      },
    });

    if (!request) {
      throw new Error(sm.validation.notFound("LeaveRequest"));
    }

    if (request.status !== "CANCELLED") {
      throw new Error(sm.custom("leaveRequest.only_cancelled_delete"));
    }

    await tx.leaveRequest.update({
      where: { id: requestId },
      data: { deleted_at: new Date() },
    });
  });
}

/**
 * Cancel a pending leave request (instructor only)
 */
export async function cancelLeaveRequest(
  requestId: string,
  instructorId: string,
  language?: string
): Promise<LeaveRequest> {
  const sm = createServiceMessages(language || "de");

  return prisma.$transaction(async tx => {
    const request = await tx.leaveRequest.findFirst({
      where: {
        id: requestId,
        instructor_id: instructorId,
        deleted_at: null,
      },
    });

    if (!request) {
      throw new Error(sm.validation.notFound("LeaveRequest"));
    }

    if (request.status !== "PENDING") {
      throw new Error(sm.custom("leaveRequest.only_pending_cancel"));
    }

    const updated = await tx.leaveRequest.update({
      where: { id: requestId },
      data: { status: "CANCELLED" },
    });

    // Get instructor name for notification
    const instructor = await tx.drivingInstructor.findUnique({
      where: { id: instructorId },
      select: { first_name: true, last_name: true },
    });
    const instructorName = instructor
      ? `${instructor.first_name} ${instructor.last_name}`
      : "Fahrlehrer";

    // Notify approvers
    const approverIds = await getApproverAccountIds(tx);
    const dateRange = `${format(request.start_date, "dd.MM.yyyy")} - ${format(request.end_date, "dd.MM.yyyy")}`;

    createLeaveCancelledNotifications(
      approverIds,
      requestId,
      instructorName,
      request.leave_type,
      dateRange
    ).catch(err => logger.error("Failed to send leave cancellation notifications", { error: err }));

    return updated;
  });
}

/**
 * Get leave requests for the current instructor
 */
export async function getMyLeaveRequests(
  instructorId: string,
  filters?: { status?: LeaveRequestStatus; page?: number; limit?: number }
): Promise<{ data: LeaveRequest[]; total: number }> {
  const page = filters?.page || 1;
  const limit = filters?.limit || 20;
  const skip = (page - 1) * limit;

  const where: Prisma.LeaveRequestWhereInput = {
    instructor_id: instructorId,
    deleted_at: null,
    ...(filters?.status && { status: filters.status }),
  };

  const [data, total] = await Promise.all([
    prisma.leaveRequest.findMany({
      where,
      orderBy: { created_at: "desc" },
      skip,
      take: limit,
    }),
    prisma.leaveRequest.count({ where }),
  ]);

  return { data, total };
}

/**
 * Calculate leave balance for an instructor in a given year
 */
export async function calculateLeaveBalance(
  instructorId: string,
  year: number,
  tx?: Prisma.TransactionClient
): Promise<LeaveBalance> {
  const client = tx || prisma;
  const yearStart = startOfYear(new Date(year, 0, 1));
  const yearEnd = endOfYear(new Date(year, 0, 1));

  const instructor = await client.drivingInstructor.findUnique({
    where: { id: instructorId },
    select: { annual_vacation_days: true },
  });

  const annualDays = instructor?.annual_vacation_days ?? 30;

  const approvedRequests = await client.leaveRequest.findMany({
    where: {
      instructor_id: instructorId,
      leave_type: { in: VACATION_QUOTA_TYPES },
      status: "APPROVED",
      deleted_at: null,
      start_date: { gte: yearStart },
      end_date: { lte: yearEnd },
    },
    select: { total_days: true },
  });

  const usedDays = approvedRequests.reduce((sum, r) => sum + r.total_days, 0);

  const pendingRequests = await client.leaveRequest.findMany({
    where: {
      instructor_id: instructorId,
      leave_type: { in: VACATION_QUOTA_TYPES },
      status: "PENDING",
      deleted_at: null,
      start_date: { gte: yearStart },
      end_date: { lte: yearEnd },
    },
    select: { total_days: true },
  });

  const pendingDays = pendingRequests.reduce((sum, r) => sum + r.total_days, 0);

  return {
    annual_vacation_days: annualDays,
    used_days: usedDays,
    pending_days: pendingDays,
    remaining_days: Math.max(0, annualDays - usedDays - pendingDays),
    year,
  };
}

// ============================================================================
// Admin Actions (Web)
// ============================================================================

/**
 * Get all leave requests with filters (admin view)
 */
export async function getLeaveRequests(
  filters?: LeaveRequestFilters
): Promise<{ data: LeaveRequestWithReviewer[]; total: number }> {
  const page = filters?.page || 1;
  const limit = filters?.limit || 20;
  const skip = (page - 1) * limit;

  const where: Prisma.LeaveRequestWhereInput = {
    deleted_at: null,
    ...(filters?.status && { status: filters.status }),
    ...(filters?.instructor_id && { instructor_id: filters.instructor_id }),
    ...(filters?.leave_type && { leave_type: filters.leave_type }),
    ...(filters?.start_date && { start_date: { gte: filters.start_date } }),
    ...(filters?.end_date && { end_date: { lte: filters.end_date } }),
  };

  const [rawData, total] = await Promise.all([
    prisma.leaveRequest.findMany({
      where,
      orderBy: { created_at: "desc" },
      skip,
      take: limit,
      include: {
        instructor: {
          select: {
            id: true,
            first_name: true,
            last_name: true,
            email: true,
            annual_vacation_days: true,
            image: { select: { url: true } },
          },
        },
        reviewer: {
          select: {
            id: true,
            email: true,
            User: { select: { first_name: true, last_name: true } },
          },
        },
      },
    }),
    prisma.leaveRequest.count({ where }),
  ]);

  // Transform reviewer Account into { id, name } for frontend
  const data = rawData.map(r => {
    const { reviewer, ...rest } = r;
    return {
      ...rest,
      reviewer: reviewer
        ? {
            id: reviewer.id,
            name: reviewer.User
              ? `${reviewer.User.first_name} ${reviewer.User.last_name}`
              : reviewer.email,
          }
        : null,
    };
  });

  return { data, total };
}

/**
 * Get a single leave request by ID (admin view)
 */
export async function getLeaveRequestById(requestId: string) {
  const r = await prisma.leaveRequest.findFirst({
    where: { id: requestId, deleted_at: null },
    include: {
      instructor: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
          email: true,
          annual_vacation_days: true,
          image: { select: { url: true } },
        },
      },
      reviewer: {
        select: {
          id: true,
          email: true,
          User: { select: { first_name: true, last_name: true } },
        },
      },
    },
  });

  if (!r) {
    return null;
  }

  const { reviewer, ...rest } = r;
  return {
    ...rest,
    reviewer: reviewer
      ? {
          id: reviewer.id,
          name: reviewer.User
            ? `${reviewer.User.first_name} ${reviewer.User.last_name}`
            : reviewer.email,
        }
      : null,
  };
}

/**
 * Approve a leave request
 */
export async function approveLeaveRequest(
  requestId: string,
  reviewerId: string,
  notes?: string,
  language?: string
): Promise<LeaveRequest> {
  const sm = createServiceMessages(language || "de");

  return prisma.$transaction(async tx => {
    const request = await tx.leaveRequest.findFirst({
      where: { id: requestId, deleted_at: null },
      include: {
        instructor: {
          select: {
            id: true,
            first_name: true,
            last_name: true,
            annual_vacation_days: true,
          },
        },
      },
    });

    if (!request) {
      throw new Error(sm.validation.notFound("LeaveRequest"));
    }

    if (request.status !== "PENDING") {
      throw new Error(sm.custom("leaveRequest.not_pending"));
    }

    // Check for overlapping APPROVED requests
    const overlapping = await tx.leaveRequest.findFirst({
      where: {
        instructor_id: request.instructor_id,
        id: { not: requestId },
        status: "APPROVED",
        deleted_at: null,
        start_date: { lte: request.end_date },
        end_date: { gte: request.start_date },
      },
    });

    if (overlapping) {
      throw new Error(sm.custom("leaveRequest.overlapping_approved"));
    }

    // Check for appointment conflicts
    const conflicts = await checkAppointmentConflicts(
      request.instructor_id,
      request.start_date,
      request.end_date,
      tx
    );

    if (conflicts.length > 0) {
      const conflictDetails = conflicts
        .map(c => `${format(c.start, "dd.MM.yyyy HH:mm")} - ${c.student_name}`)
        .join(", ");
      throw new Error(sm.custom("leaveRequest.has_conflicts") + `: ${conflictDetails}`);
    }

    // Re-check vacation quota for VACATION type
    if (VACATION_QUOTA_TYPES.includes(request.leave_type)) {
      const year = request.start_date.getFullYear();
      const balance = await calculateLeaveBalance(request.instructor_id, year, tx);

      // remaining_days already accounts for pending, so add this request back
      const availableDays = balance.remaining_days + request.total_days;
      if (request.total_days > availableDays) {
        throw new Error(sm.custom("leaveRequest.quota_exceeded"));
      }
    }

    // Approve the request
    const updated = await tx.leaveRequest.update({
      where: { id: requestId },
      data: {
        status: "APPROVED",
        reviewer_id: reviewerId,
        reviewer_notes: notes,
        responded_at: new Date(),
      },
    });

    // Create availability overrides for each business day
    const reasonText = notes ? `${request.leave_type}: ${notes}` : request.leave_type;
    await createOverridesForLeave(
      request.instructor_id,
      request.start_date,
      request.end_date,
      request.leave_type,
      reasonText,
      tx
    );

    // Notify instructor
    const reviewerName = await getAccountDisplayName(reviewerId, tx);
    const instructorAccountId = await getInstructorAccountId(request.instructor_id, tx);

    if (instructorAccountId) {
      const dateRange = `${format(request.start_date, "dd.MM.yyyy")} - ${format(request.end_date, "dd.MM.yyyy")}`;
      createLeaveApprovedNotification(
        instructorAccountId,
        requestId,
        request.leave_type,
        dateRange,
        reviewerName
      ).catch(err => logger.error("Failed to send leave approval notification", { error: err }));
    }

    return updated;
  });
}

/**
 * Reject a leave request
 */
export async function rejectLeaveRequest(
  requestId: string,
  reviewerId: string,
  notes?: string,
  language?: string
): Promise<LeaveRequest> {
  const sm = createServiceMessages(language || "de");

  return prisma.$transaction(async tx => {
    const request = await tx.leaveRequest.findFirst({
      where: { id: requestId, deleted_at: null },
    });

    if (!request) {
      throw new Error(sm.validation.notFound("LeaveRequest"));
    }

    if (request.status !== "PENDING") {
      throw new Error(sm.custom("leaveRequest.not_pending"));
    }

    const updated = await tx.leaveRequest.update({
      where: { id: requestId },
      data: {
        status: "REJECTED",
        reviewer_id: reviewerId,
        reviewer_notes: notes,
        responded_at: new Date(),
      },
    });

    // Notify instructor
    const reviewerName = await getAccountDisplayName(reviewerId, tx);
    const instructorAccountId = await getInstructorAccountId(request.instructor_id, tx);

    if (instructorAccountId) {
      const dateRange = `${format(request.start_date, "dd.MM.yyyy")} - ${format(request.end_date, "dd.MM.yyyy")}`;
      createLeaveRejectedNotification(
        instructorAccountId,
        requestId,
        request.leave_type,
        dateRange,
        reviewerName,
        notes
      ).catch(err => logger.error("Failed to send leave rejection notification", { error: err }));
    }

    return updated;
  });
}

/**
 * Get appointment conflicts for a leave request (preview before approval)
 */
export async function getLeaveRequestConflicts(
  requestId: string
): Promise<{ id: string; start: Date; end: Date; student_name: string }[]> {
  const request = await prisma.leaveRequest.findFirst({
    where: { id: requestId, deleted_at: null },
  });

  if (!request) {
    return [];
  }

  return checkAppointmentConflicts(request.instructor_id, request.start_date, request.end_date);
}
