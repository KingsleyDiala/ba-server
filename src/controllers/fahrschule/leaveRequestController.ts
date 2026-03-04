import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  createLeaveRequest,
  updateLeaveRequest,
  cancelLeaveRequest,
  deleteLeaveRequest,
  getMyLeaveRequests,
  calculateLeaveBalance,
  getLeaveRequests,
  getLeaveRequestById,
  approveLeaveRequest,
  rejectLeaveRequest,
  getLeaveRequestConflicts,
} from "@/services/db/fahrschule/leaveRequest.js";
import {
  getLanguageFromReq,
  createTranslationHelpers,
} from "@/utils/response-translation-helper.js";
import { BlockReason, LeaveRequestStatus, LeaveRequest } from "@prisma/client";

// ============================================================================
// Serialization Helper
// ============================================================================

interface LeaveRequestReviewer {
  id: string;
  User?: { first_name: string; last_name: string } | null;
}

type LeaveRequestWithReviewer = LeaveRequest & {
  reviewer?: LeaveRequestReviewer | null;
};

/**
 * Flatten the Prisma reviewer shape ({ id, User: { first_name, last_name } })
 * into the API shape ({ id, name }).
 */
function serializeReviewer(
  reviewer: LeaveRequestReviewer | null | undefined
): { id: string; name: string } | undefined {
  if (!reviewer) return undefined;
  const name = reviewer.User
    ? `${reviewer.User.first_name} ${reviewer.User.last_name}`
    : "Unbekannt";
  return { id: reviewer.id, name };
}

function serializeLeaveRequest(request: LeaveRequestWithReviewer) {
  if (!request) return request;
  const { reviewer, ...rest } = request;
  return { ...rest, reviewer: serializeReviewer(reviewer) };
}

// ============================================================================
// Instructor Endpoints (Mobile)
// ============================================================================

/**
 * Create a new leave request
 * @route POST /api/v1/fahrschule/leave-requests
 * @access Private (Instructor)
 */
const createLeaveRequestHandler: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createTranslationHelpers(language);

  const instructorId = (req as any).account?.entity_id;
  if (!instructorId) {
    res.status(401).json({
      success: false,
      message: tError("auth.authentication_required"),
    });
    return;
  }

  const { leave_type, start_date, end_date, notes } = req.body;

  if (!leave_type || !start_date || !end_date) {
    res.status(400).json({
      success: false,
      message: tError("leaveRequest.fields_required"),
    });
    return;
  }

  try {
    const leaveRequest = await createLeaveRequest({
      instructor_id: instructorId,
      leave_type: leave_type as BlockReason,
      start_date: new Date(start_date),
      end_date: new Date(end_date),
      notes,
      language,
    });

    res.status(201).json({
      success: true,
      message: tSuccess("leaveRequest.created"),
      data: leaveRequest,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : tError("general.operation_failed");
    res.status(400).json({ success: false, message });
  }
});

/**
 * Cancel a pending leave request
 * @route PATCH /api/v1/fahrschule/leave-requests/:id/cancel
 * @access Private (Instructor - own requests only)
 */
const cancelLeaveRequestHandler: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createTranslationHelpers(language);

  const instructorId = (req as any).account?.entity_id;
  if (!instructorId) {
    res.status(401).json({
      success: false,
      message: tError("auth.authentication_required"),
    });
    return;
  }

  try {
    const leaveRequest = await cancelLeaveRequest(req.params.id, instructorId, language);

    res.status(200).json({
      success: true,
      message: tSuccess("leaveRequest.cancelled"),
      data: leaveRequest,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : tError("general.operation_failed");
    res.status(400).json({ success: false, message });
  }
});

/**
 * Update a pending leave request
 * @route PATCH /api/v1/fahrschule/leave-requests/:id
 * @access Private (Instructor - own PENDING requests only)
 */
const updateLeaveRequestHandler: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createTranslationHelpers(language);

  const instructorId = (req as any).account?.entity_id;
  if (!instructorId) {
    res.status(401).json({
      success: false,
      message: tError("auth.authentication_required"),
    });
    return;
  }

  const { leave_type, start_date, end_date, notes } = req.body;

  // Validate leave_type if provided
  if (leave_type && !Object.values(BlockReason).includes(leave_type)) {
    res.status(400).json({
      success: false,
      message: tError("validation.invalid_field", { field: "leave_type" }),
    });
    return;
  }

  // Validate dates if provided
  if (start_date && isNaN(new Date(start_date).getTime())) {
    res.status(400).json({
      success: false,
      message: tError("validation.invalid_field", { field: "start_date" }),
    });
    return;
  }
  if (end_date && isNaN(new Date(end_date).getTime())) {
    res.status(400).json({
      success: false,
      message: tError("validation.invalid_field", { field: "end_date" }),
    });
    return;
  }

  try {
    const leaveRequest = await updateLeaveRequest(
      req.params.id,
      instructorId,
      {
        leave_type,
        start_date: start_date ? new Date(start_date) : undefined,
        end_date: end_date ? new Date(end_date) : undefined,
        notes,
      },
      language
    );

    res.status(200).json({
      success: true,
      message: tSuccess("leaveRequest.updated"),
      data: leaveRequest,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : tError("general.operation_failed");
    res.status(400).json({ success: false, message });
  }
});

/**
 * Get my leave requests
 * @route GET /api/v1/fahrschule/leave-requests/my
 * @access Private (Instructor)
 */
const getMyLeaveRequestsHandler: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const { tError } = createTranslationHelpers(language);

  const instructorId = (req as any).account?.entity_id;
  if (!instructorId) {
    res.status(401).json({
      success: false,
      message: tError("auth.authentication_required"),
    });
    return;
  }

  const status = req.query.status as LeaveRequestStatus | undefined;
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 20;

  const result = await getMyLeaveRequests(instructorId, { status, page, limit });

  res.status(200).json({
    success: true,
    data: result.data.map(serializeLeaveRequest),
    total: result.total,
    page,
    limit,
  });
});

/**
 * Get my leave balance for a year
 * @route GET /api/v1/fahrschule/leave-requests/my/balance
 * @access Private (Instructor)
 */
const getMyLeaveBalanceHandler: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const { tError } = createTranslationHelpers(language);

  const instructorId = (req as any).account?.entity_id;
  if (!instructorId) {
    res.status(401).json({
      success: false,
      message: tError("auth.authentication_required"),
    });
    return;
  }

  const year = parseInt(req.query.year as string) || new Date().getFullYear();

  const balance = await calculateLeaveBalance(instructorId, year);

  res.status(200).json({
    success: true,
    data: balance,
  });
});

// ============================================================================
// Admin Endpoints (Web)
// ============================================================================

/**
 * Get all leave requests (admin view)
 * @route GET /api/v1/fahrschule/leave-requests
 * @access Private (APPROVE_LEAVE_REQUESTS permission)
 */
const getLeaveRequestsHandler: RequestHandler = asyncHandler(async (req, res) => {
  const status = req.query.status as LeaveRequestStatus | undefined;
  const instructor_id = req.query.instructor_id as string | undefined;
  const leave_type = req.query.leave_type as BlockReason | undefined;
  const start_date = req.query.start_date ? new Date(req.query.start_date as string) : undefined;
  const end_date = req.query.end_date ? new Date(req.query.end_date as string) : undefined;
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 20;

  const result = await getLeaveRequests({
    status,
    instructor_id,
    leave_type,
    start_date,
    end_date,
    page,
    limit,
  });

  res.status(200).json({
    success: true,
    data: result.data.map(serializeLeaveRequest),
    total: result.total,
    page,
    limit,
  });
});

/**
 * Get a single leave request
 * @route GET /api/v1/fahrschule/leave-requests/:id
 * @access Private (APPROVE_LEAVE_REQUESTS permission)
 */
const getLeaveRequestHandler: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const { tError } = createTranslationHelpers(language);

  const request = await getLeaveRequestById(req.params.id);

  if (!request) {
    res.status(404).json({
      success: false,
      message: tError("validation.not_found", { entity: "LeaveRequest" }),
    });
    return;
  }

  res.status(200).json({
    success: true,
    data: serializeLeaveRequest(request),
  });
});

/**
 * Get conflicts for a leave request (preview)
 * @route GET /api/v1/fahrschule/leave-requests/:id/conflicts
 * @access Private (APPROVE_LEAVE_REQUESTS permission)
 */
const getLeaveRequestConflictsHandler: RequestHandler = asyncHandler(async (req, res) => {
  const conflicts = await getLeaveRequestConflicts(req.params.id);

  res.status(200).json({
    success: true,
    data: conflicts,
  });
});

/**
 * Approve a leave request
 * @route PATCH /api/v1/fahrschule/leave-requests/:id/approve
 * @access Private (APPROVE_LEAVE_REQUESTS permission)
 */
const approveLeaveRequestHandler: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createTranslationHelpers(language);

  const reviewerId = (req as any).account?.id;
  if (!reviewerId) {
    res.status(401).json({
      success: false,
      message: tError("auth.authentication_required"),
    });
    return;
  }

  try {
    const leaveRequest = await approveLeaveRequest(
      req.params.id,
      reviewerId,
      req.body.reviewer_notes,
      language
    );

    res.status(200).json({
      success: true,
      message: tSuccess("leaveRequest.approved"),
      data: leaveRequest,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : tError("general.operation_failed");
    res.status(400).json({ success: false, message });
  }
});

/**
 * Reject a leave request
 * @route PATCH /api/v1/fahrschule/leave-requests/:id/reject
 * @access Private (APPROVE_LEAVE_REQUESTS permission)
 */
const rejectLeaveRequestHandler: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createTranslationHelpers(language);

  const reviewerId = (req as any).account?.id;
  if (!reviewerId) {
    res.status(401).json({
      success: false,
      message: tError("auth.authentication_required"),
    });
    return;
  }

  try {
    const leaveRequest = await rejectLeaveRequest(
      req.params.id,
      reviewerId,
      req.body.reviewer_notes,
      language
    );

    res.status(200).json({
      success: true,
      message: tSuccess("leaveRequest.rejected"),
      data: leaveRequest,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : tError("general.operation_failed");
    res.status(400).json({ success: false, message });
  }
});

/**
 * Delete a cancelled leave request (soft delete)
 * @route DELETE /api/v1/fahrschule/leave-requests/:id
 * @access Private (Instructor - own CANCELLED requests only)
 */
const deleteLeaveRequestHandler: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createTranslationHelpers(language);

  const instructorId = (req as any).account?.entity_id;
  if (!instructorId) {
    res.status(401).json({
      success: false,
      message: tError("auth.authentication_required"),
    });
    return;
  }

  try {
    await deleteLeaveRequest(req.params.id, instructorId, language);

    res.status(200).json({
      success: true,
      message: tSuccess("leaveRequest.deleted"),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : tError("general.operation_failed");
    res.status(400).json({ success: false, message });
  }
});

export {
  createLeaveRequestHandler,
  updateLeaveRequestHandler,
  cancelLeaveRequestHandler,
  deleteLeaveRequestHandler,
  getMyLeaveRequestsHandler,
  getMyLeaveBalanceHandler,
  getLeaveRequestsHandler,
  getLeaveRequestHandler,
  getLeaveRequestConflictsHandler,
  approveLeaveRequestHandler,
  rejectLeaveRequestHandler,
};
