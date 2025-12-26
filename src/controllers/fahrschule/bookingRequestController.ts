import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  createBookingRequest,
  getBookingRequests,
  getBookingRequestById,
  cancelBookingRequest,
  approveBookingRequest,
  rejectBookingRequest,
  getPendingRequestsCount,
} from "@/services/db/fahrschule/bookingRequest.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
import { BookingRequestStatus } from "@prisma/client";

/**
 * Create a new booking request (Student)
 * @route POST /api/v1/fahrschule/booking-requests
 * @access Private (Student only)
 */
const createBookingRequestHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    // Get student ID from authenticated account
    const studentId = (req as any).account?.entity_id;
    if (!studentId) {
      res.status(401).json({
        success: false,
        message: rm.error.auth.authenticationRequired(),
      });
      return;
    }

    const {
      instructor_id,
      class_id,
      product_id,
      lesson_type,
      requested_start,
      requested_end,
      pickup_location,
      notes,
      price,
    } = req.body;

    const bookingRequest = await createBookingRequest({
      student_id: studentId,
      instructor_id,
      class_id,
      product_id,
      lesson_type,
      requested_start: new Date(requested_start),
      requested_end: new Date(requested_end),
      pickup_location,
      notes,
      price,
    });

    res.status(201).json({
      success: true,
      message: rm.general.dataSaved(),
      data: bookingRequest,
    });
  } catch (error: any) {
    if (
      error.message?.includes("booking window") ||
      error.message?.includes("minimum notice") ||
      error.message?.includes("already exists") ||
      error.message?.includes("appointment already exists")
    ) {
      res.status(409).json({
        success: false,
        message: error.message,
      });
      return;
    }
    next(error);
  }
});

/**
 * Get booking requests with filters
 * @route GET /api/v1/fahrschule/booking-requests
 * @access Private
 */
const getBookingRequestsHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { student_id, instructor_id, status, start_date, end_date, page, limit } = req.query;

    // Parse status filter
    let statusFilter: BookingRequestStatus | BookingRequestStatus[] | undefined;
    if (status) {
      if (typeof status === "string" && status.includes(",")) {
        statusFilter = status.split(",") as BookingRequestStatus[];
      } else {
        statusFilter = status as BookingRequestStatus;
      }
    }

    const result = await getBookingRequests(
      {
        student_id: student_id as string,
        instructor_id: instructor_id as string,
        status: statusFilter,
        start_date: start_date ? new Date(start_date as string) : undefined,
        end_date: end_date ? new Date(end_date as string) : undefined,
      },
      {
        page: page ? parseInt(page as string) : undefined,
        limit: limit ? parseInt(limit as string) : undefined,
      }
    );

    res.status(200).json({
      success: true,
      data: result.data,
      pagination: {
        total: result.total,
        page: page ? parseInt(page as string) : 1,
        limit: limit ? parseInt(limit as string) : 20,
        pages: Math.ceil(result.total / (limit ? parseInt(limit as string) : 20)),
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get a single booking request by ID
 * @route GET /api/v1/fahrschule/booking-requests/:id
 * @access Private
 */
const getBookingRequestHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const bookingRequest = await getBookingRequestById(id);

    if (!bookingRequest) {
      res.status(404).json({
        success: false,
        message: rm.error.general("booking_request_not_found"),
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: bookingRequest,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Cancel a pending booking request (Student)
 * @route PATCH /api/v1/fahrschule/booking-requests/:id/cancel
 * @access Private (Student only)
 */
const cancelBookingRequestHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    // Get student ID from authenticated account
    const studentId = (req as any).account?.entity_id;
    if (!studentId) {
      res.status(401).json({
        success: false,
        message: rm.error.auth.authenticationRequired(),
      });
      return;
    }

    const cancelled = await cancelBookingRequest(id, studentId);

    if (!cancelled) {
      res.status(404).json({
        success: false,
        message: rm.error.general("booking_request_not_found"),
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: rm.general.dataDeleted(),
      data: cancelled,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Approve a booking request (Instructor)
 * @route PATCH /api/v1/fahrschule/booking-requests/:id/approve
 * @access Private (Instructor only)
 */
const approveBookingRequestHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    // Get instructor ID from authenticated account
    const instructorId = (req as any).account?.entity_id;
    if (!instructorId) {
      res.status(401).json({
        success: false,
        message: rm.error.auth.authenticationRequired(),
      });
      return;
    }

    const { approved_start, approved_end, approved_lesson_type, vehicle_id, instructor_notes } =
      req.body;

    const approved = await approveBookingRequest(id, instructorId, {
      approved_start: approved_start ? new Date(approved_start) : undefined,
      approved_end: approved_end ? new Date(approved_end) : undefined,
      approved_lesson_type,
      vehicle_id,
      instructor_notes,
    });

    res.status(200).json({
      success: true,
      message: rm.general.dataSaved(),
      data: approved,
    });
  } catch (error: any) {
    if (error.message?.includes("not found") || error.message?.includes("not in pending")) {
      res.status(404).json({
        success: false,
        message: error.message,
      });
      return;
    }
    next(error);
  }
});

/**
 * Reject a booking request (Instructor)
 * @route PATCH /api/v1/fahrschule/booking-requests/:id/reject
 * @access Private (Instructor only)
 */
const rejectBookingRequestHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    // Get instructor ID from authenticated account
    const instructorId = (req as any).account?.entity_id;
    if (!instructorId) {
      res.status(401).json({
        success: false,
        message: rm.error.auth.authenticationRequired(),
      });
      return;
    }

    const { reason } = req.body;

    const rejected = await rejectBookingRequest(id, instructorId, reason);

    if (!rejected) {
      res.status(404).json({
        success: false,
        message: rm.error.general("booking_request_not_found"),
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: rm.general.dataSaved(),
      data: rejected,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get pending requests count for an instructor
 * @route GET /api/v1/fahrschule/booking-requests/pending-count
 * @access Private (Instructor only)
 */
const getPendingCountHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    // Get instructor ID from authenticated account
    const instructorId = (req as any).account?.entity_id;
    if (!instructorId) {
      res.status(401).json({
        success: false,
        message: rm.error.auth.authenticationRequired(),
      });
      return;
    }

    const count = await getPendingRequestsCount(instructorId);

    res.status(200).json({
      success: true,
      data: { count },
    });
  } catch (error) {
    next(error);
  }
});

export {
  createBookingRequestHandler,
  getBookingRequestsHandler,
  getBookingRequestHandler,
  cancelBookingRequestHandler,
  approveBookingRequestHandler,
  rejectBookingRequestHandler,
  getPendingCountHandler,
};
