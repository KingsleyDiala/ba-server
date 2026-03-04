import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  createLeaveRequest,
  cancelLeaveRequest,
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
import { BlockReason, LeaveRequestStatus } from "@prisma/client";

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
    data: result.data,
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
    data: result.data,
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
    data: request,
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
      req.body.notes,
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
      req.body.notes,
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

export {
  createLeaveRequestHandler,
  cancelLeaveRequestHandler,
  getMyLeaveRequestsHandler,
  getMyLeaveBalanceHandler,
  getLeaveRequestsHandler,
  getLeaveRequestHandler,
  getLeaveRequestConflictsHandler,
  approveLeaveRequestHandler,
  rejectLeaveRequestHandler,
};
