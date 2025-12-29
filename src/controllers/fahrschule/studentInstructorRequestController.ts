/**
 * Student Instructor Request Controller
 * Handles HTTP endpoints for instructor-student assignment requests
 */

import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
import {
  getAvailableStudentsForInstructor,
  createStudentRequest,
  approveStudentRequest,
  rejectStudentRequest,
  cancelStudentRequest,
  getIncomingStudentRequests,
  getOutgoingStudentRequests,
  getStudentRequestCounts,
} from "@/services/db/fahrschule/studentInstructorRequest.js";
import {
  StudentRequestReason,
  StudentRequestRejection,
  StudentInstructorRequestStatus,
} from "@prisma/client";

/**
 * Get available students for instructor to request
 * @route GET /fahrschule/instructors/:instructorId/available-students
 */
export const getAvailableStudents: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const { instructorId } = req.params;
  const { search } = req.query;

  // Verify instructor ID matches authenticated user
  const account = (req as any).account;
  if (account?.entity_type !== "INSTRUCTOR" || account?.entity_id !== instructorId) {
    res.status(403).json({
      success: false,
      message: rm.error.auth.accessDenied(),
    });
    return;
  }

  const students = await getAvailableStudentsForInstructor(
    instructorId,
    search as string | undefined
  );

  res.json({
    success: true,
    data: students,
  });
});

/**
 * Create a student request
 * @route POST /fahrschule/instructors/:instructorId/student-requests
 */
export const createRequest: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const { instructorId } = req.params;
  const { student_id, reason, reason_text } = req.body;

  // Verify instructor ID matches authenticated user
  const account = (req as any).account;
  if (account?.entity_type !== "INSTRUCTOR" || account?.entity_id !== instructorId) {
    res.status(403).json({
      success: false,
      message: rm.error.auth.accessDenied(),
    });
    return;
  }

  // Validate required fields
  if (!student_id || !reason) {
    res.status(400).json({
      success: false,
      message: rm.error.studentRequest.missingFields(),
    });
    return;
  }

  // Validate reason is a valid enum value
  if (!Object.values(StudentRequestReason).includes(reason)) {
    res.status(400).json({
      success: false,
      message: rm.error.studentRequest.invalidReason(),
    });
    return;
  }

  const request = await createStudentRequest({
    requesting_instructor_id: instructorId,
    student_id,
    reason,
    reason_text,
  });

  res.status(201).json({
    success: true,
    message:
      request.status === "APPROVED"
        ? rm.studentRequest.autoApproved()
        : rm.studentRequest.created(),
    data: request,
  });
});

/**
 * Get incoming student requests (as current instructor)
 * @route GET /fahrschule/instructors/:instructorId/student-requests/incoming
 */
export const getIncoming: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const { instructorId } = req.params;
  const { status } = req.query;

  // Verify instructor ID matches authenticated user
  const account = (req as any).account;
  if (account?.entity_type !== "INSTRUCTOR" || account?.entity_id !== instructorId) {
    res.status(403).json({
      success: false,
      message: rm.error.auth.accessDenied(),
    });
    return;
  }

  const statusFilter = status
    ? ((Array.isArray(status) ? status : [status]).filter(
        Boolean
      ) as StudentInstructorRequestStatus[])
    : undefined;

  const result = await getIncomingStudentRequests(instructorId, statusFilter);

  res.json({
    success: true,
    data: result.data,
    total: result.total,
    counts: result.counts,
  });
});

/**
 * Get outgoing student requests (made by instructor)
 * @route GET /fahrschule/instructors/:instructorId/student-requests/outgoing
 */
export const getOutgoing: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const { instructorId } = req.params;
  const { status } = req.query;

  // Verify instructor ID matches authenticated user
  const account = (req as any).account;
  if (account?.entity_type !== "INSTRUCTOR" || account?.entity_id !== instructorId) {
    res.status(403).json({
      success: false,
      message: rm.error.auth.accessDenied(),
    });
    return;
  }

  const statusFilter = status
    ? ((Array.isArray(status) ? status : [status]).filter(
        Boolean
      ) as StudentInstructorRequestStatus[])
    : undefined;

  const result = await getOutgoingStudentRequests(instructorId, statusFilter);

  res.json({
    success: true,
    data: result.data,
    total: result.total,
    counts: result.counts,
  });
});

/**
 * Get student request counts (for badges)
 * @route GET /fahrschule/instructors/:instructorId/student-requests/counts
 */
export const getCounts: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const { instructorId } = req.params;

  // Verify instructor ID matches authenticated user
  const account = (req as any).account;
  if (account?.entity_type !== "INSTRUCTOR" || account?.entity_id !== instructorId) {
    res.status(403).json({
      success: false,
      message: rm.error.auth.accessDenied(),
    });
    return;
  }

  const counts = await getStudentRequestCounts(instructorId);

  res.json({
    success: true,
    data: counts,
  });
});

/**
 * Approve a student request (as current instructor)
 * @route POST /fahrschule/instructors/:instructorId/student-requests/:requestId/approve
 */
export const approve: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const { instructorId, requestId } = req.params;

  // Verify instructor ID matches authenticated user
  const account = (req as any).account;
  if (account?.entity_type !== "INSTRUCTOR" || account?.entity_id !== instructorId) {
    res.status(403).json({
      success: false,
      message: rm.error.auth.accessDenied(),
    });
    return;
  }

  const request = await approveStudentRequest(requestId, instructorId, account.id);

  res.json({
    success: true,
    message: rm.studentRequest.approved(),
    data: request,
  });
});

/**
 * Reject a student request (as current instructor)
 * @route POST /fahrschule/instructors/:instructorId/student-requests/:requestId/reject
 */
export const reject: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const { instructorId, requestId } = req.params;
  const { rejection_reason, rejection_text } = req.body;

  // Verify instructor ID matches authenticated user
  const account = (req as any).account;
  if (account?.entity_type !== "INSTRUCTOR" || account?.entity_id !== instructorId) {
    res.status(403).json({
      success: false,
      message: rm.error.auth.accessDenied(),
    });
    return;
  }

  // Validate required fields
  if (!rejection_reason) {
    res.status(400).json({
      success: false,
      message: rm.error.studentRequest.missingFields(),
    });
    return;
  }

  // Validate rejection reason is a valid enum value
  if (!Object.values(StudentRequestRejection).includes(rejection_reason)) {
    res.status(400).json({
      success: false,
      message: rm.error.studentRequest.invalidRejectionReason(),
    });
    return;
  }

  const request = await rejectStudentRequest(requestId, instructorId, account.id, {
    rejection_reason,
    rejection_text,
  });

  res.json({
    success: true,
    message: rm.studentRequest.rejected(),
    data: request,
  });
});

/**
 * Cancel a student request (as requesting instructor)
 * @route POST /fahrschule/instructors/:instructorId/student-requests/:requestId/cancel
 */
export const cancel: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const { instructorId, requestId } = req.params;

  // Verify instructor ID matches authenticated user
  const account = (req as any).account;
  if (account?.entity_type !== "INSTRUCTOR" || account?.entity_id !== instructorId) {
    res.status(403).json({
      success: false,
      message: rm.error.auth.accessDenied(),
    });
    return;
  }

  const request = await cancelStudentRequest(requestId, instructorId);

  res.json({
    success: true,
    message: rm.studentRequest.cancelled(),
    data: request,
  });
});
