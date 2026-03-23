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
  createLessonOffer,
  acceptLessonOffer,
  declineLessonOffer,
  getStudentLessonOffers,
  getStudentLessonOffersCount,
  getInstructorLessonOffers,
  createRescheduleRequest,
  approveRescheduleRequest,
  rejectRescheduleRequest,
  withdrawRescheduleRequest,
  getStudentRescheduleRequests,
  getStudentRescheduleRequestsCount,
  getInstructorRescheduleRequests,
  getInstructorRescheduleRequestsCount,
  // Admin appointment request functions
  createAdminAppointmentRequest,
  approveAdminRequest,
  rejectAdminRequest,
  getAdminRequestsForInstructor,
  getAdminRequestsCountForInstructor,
  getAdminRequestsForStudent,
  getAdminRequestsCountForStudent,
} from "@/services/db/fahrschule/bookingRequest.js";
import {
  calculateBookingPrice,
  getStudentBookingInfo,
  getAvailableLessonTypes,
} from "@/services/db/fahrschule/bookingPricing.js";
import {
  getLanguageFromReq,
  createResponseMessages,
  createTranslationHelpers,
} from "@/utils/response-translation-helper.js";
import { logger } from "@/utils/logger.js";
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
    const { student_id, instructor_id, status, start_date, end_date, page, limit, initiated_by } =
      req.query;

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
        initiated_by: initiated_by as "STUDENT" | "INSTRUCTOR" | "ADMIN" | "ALL" | undefined,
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
    // Handle not found errors
    if (error.message?.includes("not found") || error.message?.includes("not in pending")) {
      res.status(404).json({
        success: false,
        message: error.message,
      });
      return;
    }

    // Handle validation errors (vehicle required, vehicle not owned, conflicts)
    if (
      error.message?.includes("Fahrzeug") ||
      error.message?.includes("Terminkonflikt") ||
      error.message?.includes("gehört nicht zu Ihnen")
    ) {
      res.status(400).json({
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
 *
 * @body rejection_reason_enum - Required enum value from RejectionReason
 * @body rejection_reason - Optional custom text (required when enum is OTHER)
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

    const { rejection_reason_enum, rejection_reason } = req.body;

    const rejected = await rejectBookingRequest(id, instructorId, {
      rejection_reason_enum,
      rejection_reason,
    });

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
  } catch (error: any) {
    // Handle validation errors
    if (error.message?.includes("individueller Grund")) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
      return;
    }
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

/**
 * Calculate price for a booking
 * @route POST /api/v1/fahrschule/booking-requests/calculate-price
 * @access Private (Student only)
 */
const calculatePriceHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { tError } = createTranslationHelpers(language);

    // Get student ID from authenticated account
    const studentId = (req as any).account?.entity_id;
    if (!studentId) {
      res.status(401).json({
        success: false,
        message: rm.error.auth.authenticationRequired(),
      });
      return;
    }

    const { product_id, lesson_type, duration_minutes, class_id } = req.body;

    // Require either product_id (preferred) or lesson_type (deprecated fallback)
    if (!product_id && !lesson_type) {
      res.status(400).json({
        success: false,
        message: tError("validation.booking.product_id_or_lesson_type_required"),
      });
      return;
    }

    if (!duration_minutes) {
      res.status(400).json({
        success: false,
        message: tError("validation.id.duration_minutes_required"),
      });
      return;
    }

    const priceBreakdown = await calculateBookingPrice({
      student_id: studentId,
      product_id,
      lesson_type,
      duration_minutes: parseInt(duration_minutes),
      class_id,
      language,
    });

    res.status(200).json({
      success: true,
      data: priceBreakdown,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Calculate price for a booking (Instructor version)
 * Allows instructors to calculate price for a specific student
 * @route POST /api/v1/fahrschule/booking-requests/calculate-price-for-student
 * @access Private (Instructor only)
 */
const calculatePriceForStudentHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { tError } = createTranslationHelpers(language);

    // Verify instructor is authenticated
    const instructorId = (req as any).account?.entity_id;
    if (!instructorId) {
      res.status(401).json({
        success: false,
        message: rm.error.auth.authenticationRequired(),
      });
      return;
    }

    const { student_id, product_id, lesson_type, duration_minutes, class_id } = req.body;

    // Require student_id for instructor endpoint
    if (!student_id) {
      res.status(400).json({
        success: false,
        message: tError("validation.id.student_id_required"),
      });
      return;
    }

    // Require either product_id (preferred) or lesson_type (deprecated fallback)
    if (!product_id && !lesson_type) {
      res.status(400).json({
        success: false,
        message: tError("validation.booking.product_id_or_lesson_type_required"),
      });
      return;
    }

    if (!duration_minutes) {
      res.status(400).json({
        success: false,
        message: tError("validation.id.duration_minutes_required"),
      });
      return;
    }

    const priceBreakdown = await calculateBookingPrice({
      student_id,
      product_id,
      lesson_type,
      duration_minutes: parseInt(duration_minutes),
      class_id,
      language,
    });

    res.status(200).json({
      success: true,
      data: priceBreakdown,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get student booking info (restrictions, classes, price list)
 * @route GET /api/v1/fahrschule/booking-requests/student-info
 * @access Private (Student only)
 */
const getStudentBookingInfoHandler: RequestHandler = asyncHandler(async (req, res, next) => {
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

    const info = await getStudentBookingInfo(studentId, language);

    res.status(200).json({
      success: true,
      data: info,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get student booking eligibility (for instructor to check)
 * @route GET /api/v1/fahrschule/booking-requests/student-eligibility/:studentId
 * @access Private (Instructor only)
 */
const getStudentEligibilityForInstructorHandler: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const { tError } = createTranslationHelpers(language);

      // Verify instructor is authenticated
      const instructorId = (req as any).account?.entity_id;
      if (!instructorId) {
        res.status(401).json({
          success: false,
          message: rm.error.auth.authenticationRequired(),
        });
        return;
      }

      const { studentId } = req.params;

      if (!studentId) {
        res.status(400).json({
          success: false,
          message: tError("validation.id.student_id_required"),
        });
        return;
      }

      const info = await getStudentBookingInfo(studentId, language);

      res.status(200).json({
        success: true,
        data: info,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Get available lesson types for a student
 * @route GET /api/v1/fahrschule/booking-requests/lesson-types
 * @access Private (Student only)
 */
const getAvailableLessonTypesHandler: RequestHandler = asyncHandler(async (req, res, next) => {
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

    const { class_id } = req.query;

    const lessonTypes = await getAvailableLessonTypes(
      studentId,
      class_id as string | undefined,
      language,
      true // student self-booking: apply exclusions
    );

    res.status(200).json({
      success: true,
      data: lessonTypes,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get available lesson types for a specific student (Instructor/Admin/Owner)
 * @route GET /api/v1/fahrschule/booking-requests/lesson-types-for-student
 * @access Private (Any authenticated account with access to student data)
 */
const getAvailableLessonTypesForStudentHandler: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);

      // Verify any authenticated account (instructor, fs-manager, owner, admin)
      const accountId = (req as any).account?.id;
      if (!accountId) {
        res.status(401).json({
          success: false,
          message: rm.error.auth.authenticationRequired(),
        });
        return;
      }

      const { student_id, class_id } = req.query;

      if (!student_id) {
        const { tError } = createTranslationHelpers(language);
        res.status(400).json({
          success: false,
          message: tError("validation.id.student_id_required"),
        });
        return;
      }

      const lessonTypes = await getAvailableLessonTypes(
        student_id as string,
        class_id as string | undefined,
        language
      );

      res.status(200).json({
        success: true,
        data: lessonTypes,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Create a lesson offer (Instructor)
 * @route POST /api/v1/fahrschule/lesson-offers
 * @access Private (Instructor only)
 */
const createLessonOfferHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { tSuccess } = createTranslationHelpers(language);

    // Get instructor ID from authenticated account
    const instructorId = (req as any).account?.entity_id;
    if (!instructorId) {
      res.status(401).json({
        success: false,
        message: rm.error.auth.authenticationRequired(),
      });
      return;
    }

    const {
      student_id,
      class_id,
      product_id,
      lesson_type,
      requested_start,
      requested_end,
      pickup_location,
      notes,
      price,
      vehicle_id,
    } = req.body;

    // DEBUG: Log incoming request data (dev only)
    logger.debug("createLessonOffer - Request received", {
      student_id,
      class_id,
      product_id,
      lesson_type,
      requested_start,
      requested_end,
      pickup_location,
      notes,
      price,
      vehicle_id,
      instructor_id: instructorId,
    });

    const lessonOffer = await createLessonOffer({
      instructor_id: instructorId,
      student_id,
      class_id,
      product_id,
      lesson_type,
      requested_start: new Date(requested_start),
      requested_end: new Date(requested_end),
      pickup_location,
      notes,
      price,
      vehicle_id,
    });

    res.status(201).json({
      success: true,
      message: tSuccess("booking.lesson_offer_created"),
      data: lessonOffer,
    });
  } catch (error: any) {
    // Log the error
    logger.error("createLessonOffer - Error", error);

    // Handle conflict errors
    if (
      error.message?.includes("Terminkonflikt") ||
      error.message?.includes("bereits") ||
      error.message?.includes("Fahrzeug")
    ) {
      res.status(409).json({
        success: false,
        message: error.message,
      });
      return;
    }

    // Handle validation errors
    if (
      error.message?.includes("erforderlich") ||
      error.message?.includes("mindestens") ||
      error.message?.includes("gehört nicht")
    ) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
      return;
    }

    next(error);
  }
});

/**
 * Get lesson offers for a student
 * @route GET /api/v1/fahrschule/lesson-offers
 * @access Private (Student only)
 */
const getStudentLessonOffersHandler: RequestHandler = asyncHandler(async (req, res, next) => {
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

    const result = await getStudentLessonOffers(studentId);

    res.status(200).json({
      success: true,
      data: result.data,
      count: result.count,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get lesson offers count for a student
 * @route GET /api/v1/fahrschule/lesson-offers/count
 * @access Private (Student only)
 */
const getStudentLessonOffersCountHandler: RequestHandler = asyncHandler(async (req, res, next) => {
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

    const count = await getStudentLessonOffersCount(studentId);

    res.status(200).json({
      success: true,
      data: { count },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get lesson offers sent by the instructor
 * @route GET /api/v1/fahrschule/lesson-offers/instructor
 * @access Private (Instructor only)
 */
const getInstructorLessonOffersHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const instructorId = (req as any).account?.entity_id;
    if (!instructorId) {
      res.status(401).json({
        success: false,
        message: rm.error.auth.authenticationRequired(),
      });
      return;
    }

    const status = req.query.status as string | undefined;
    const result = await getInstructorLessonOffers(instructorId, {
      status: status as any,
    });

    res.status(200).json({
      success: true,
      data: result.data,
      total: result.total,
      counts: result.counts,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Accept a lesson offer (Student)
 * @route PATCH /api/v1/fahrschule/lesson-offers/:id/accept
 * @access Private (Student only)
 */
const acceptLessonOfferHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { tSuccess } = createTranslationHelpers(language);

    // Get student ID from authenticated account
    const studentId = (req as any).account?.entity_id;
    if (!studentId) {
      res.status(401).json({
        success: false,
        message: rm.error.auth.authenticationRequired(),
      });
      return;
    }

    const accepted = await acceptLessonOffer(id, studentId);

    res.status(200).json({
      success: true,
      message: tSuccess("booking.lesson_offer_accepted"),
      data: accepted,
    });
  } catch (error: any) {
    // Handle not found / expired errors
    if (
      error.message?.includes("nicht gefunden") ||
      error.message?.includes("abgelaufen") ||
      error.message?.includes("nicht mehr verfügbar")
    ) {
      res.status(404).json({
        success: false,
        message: error.message,
      });
      return;
    }

    // Handle conflict errors
    if (error.message?.includes("Terminkonflikt")) {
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
 * Decline a lesson offer (Student)
 * @route PATCH /api/v1/fahrschule/lesson-offers/:id/decline
 * @access Private (Student only)
 */
const declineLessonOfferHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { tSuccess } = createTranslationHelpers(language);

    // Get student ID from authenticated account
    const studentId = (req as any).account?.entity_id;
    if (!studentId) {
      res.status(401).json({
        success: false,
        message: rm.error.auth.authenticationRequired(),
      });
      return;
    }

    const { reason } = req.body;

    const declined = await declineLessonOffer(id, studentId, reason);

    res.status(200).json({
      success: true,
      message: tSuccess("appointment.lesson_offer_declined"),
      data: declined,
    });
  } catch (error: any) {
    // Handle not found errors
    if (
      error.message?.includes("nicht gefunden") ||
      error.message?.includes("nicht mehr verfügbar")
    ) {
      res.status(404).json({
        success: false,
        message: error.message,
      });
      return;
    }

    next(error);
  }
});

// ============================================================================
// Reschedule Request Controllers
// ============================================================================

/**
 * Create a reschedule request (Instructor)
 * @route POST /api/v1/fahrschule/booking-requests/reschedule
 * @access Private (Instructor only)
 */
const createRescheduleRequestHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { tError, tSuccess } = createTranslationHelpers(language);

    // Get instructor ID from authenticated account
    const instructorId = (req as any).account?.entity_id;
    if (!instructorId) {
      res.status(401).json({
        success: false,
        message: rm.error.auth.authenticationRequired(),
      });
      return;
    }

    const { appointment_id, proposed_start, proposed_end, notes } = req.body;

    if (!appointment_id || !proposed_start || !proposed_end) {
      res.status(400).json({
        success: false,
        message: tError("validation.booking.reschedule_fields"),
      });
      return;
    }

    const rescheduleRequest = await createRescheduleRequest(instructorId, {
      appointment_id,
      proposed_start: new Date(proposed_start),
      proposed_end: new Date(proposed_end),
      notes,
      language,
    });

    res.status(201).json({
      success: true,
      message: tSuccess("booking.reschedule_request_created"),
      data: rescheduleRequest,
    });
  } catch (error: any) {
    // Handle conflict/validation errors
    if (
      error.message?.includes("Terminkonflikt") ||
      error.message?.includes("bereits") ||
      error.message?.includes("Status") ||
      error.message?.includes("Vergangenheit") ||
      error.message?.includes("begonnen")
    ) {
      res.status(409).json({
        success: false,
        message: error.message,
      });
      return;
    }

    // Handle not found errors
    if (error.message?.includes("nicht gefunden") || error.message?.includes("not found")) {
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
 * Approve a reschedule request (Student)
 * @route PATCH /api/v1/fahrschule/booking-requests/:id/approve-reschedule
 * @access Private (Student only)
 */
const approveRescheduleRequestHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { tSuccess } = createTranslationHelpers(language);

    // Get student ID from authenticated account
    const studentId = (req as any).account?.entity_id;
    if (!studentId) {
      res.status(401).json({
        success: false,
        message: rm.error.auth.authenticationRequired(),
      });
      return;
    }

    const result = await approveRescheduleRequest(id, studentId, language);

    res.status(200).json({
      success: true,
      message: tSuccess("appointment.reschedule_approved"),
      data: result,
    });
  } catch (error: any) {
    // Handle not found / expired errors
    if (
      error.message?.includes("nicht gefunden") ||
      error.message?.includes("abgelaufen") ||
      error.message?.includes("nicht mehr verfügbar") ||
      error.message?.includes("existiert nicht")
    ) {
      res.status(404).json({
        success: false,
        message: error.message,
      });
      return;
    }

    // Handle conflict errors
    if (error.message?.includes("Terminkonflikt") || error.message?.includes("Status")) {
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
 * Reject a reschedule request (Student)
 * @route PATCH /api/v1/fahrschule/booking-requests/:id/reject-reschedule
 * @access Private (Student only)
 */
const rejectRescheduleRequestHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { tSuccess } = createTranslationHelpers(language);

    // Get student ID from authenticated account
    const studentId = (req as any).account?.entity_id;
    if (!studentId) {
      res.status(401).json({
        success: false,
        message: rm.error.auth.authenticationRequired(),
      });
      return;
    }

    const { rejection_reason } = req.body;

    const rejected = await rejectRescheduleRequest(id, studentId, { rejection_reason }, language);

    res.status(200).json({
      success: true,
      message: tSuccess("appointment.reschedule_rejected"),
      data: rejected,
    });
  } catch (error: any) {
    // Handle not found errors
    if (
      error.message?.includes("nicht gefunden") ||
      error.message?.includes("nicht mehr verfügbar")
    ) {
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
 * Withdraw a reschedule request (Instructor)
 * @route PATCH /api/v1/fahrschule/booking-requests/:id/withdraw-reschedule
 * @access Private (Instructor only)
 */
const withdrawRescheduleRequestHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { tSuccess } = createTranslationHelpers(language);

    // Get instructor ID from authenticated account
    const instructorId = (req as any).account?.entity_id;
    if (!instructorId) {
      res.status(401).json({
        success: false,
        message: rm.error.auth.authenticationRequired(),
      });
      return;
    }

    const withdrawn = await withdrawRescheduleRequest(id, instructorId);

    res.status(200).json({
      success: true,
      message: tSuccess("booking.reschedule_request_withdrawn"),
      data: withdrawn,
    });
  } catch (error: any) {
    // Handle not found errors
    if (
      error.message?.includes("nicht gefunden") ||
      error.message?.includes("nicht mehr verfügbar")
    ) {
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
 * Get pending reschedule requests for a student
 * @route GET /api/v1/fahrschule/booking-requests/reschedule-requests
 * @access Private (Student only)
 */
const getStudentRescheduleRequestsHandler: RequestHandler = asyncHandler(async (req, res, next) => {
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

    const result = await getStudentRescheduleRequests(studentId);

    res.status(200).json({
      success: true,
      data: result.data,
      count: result.count,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get pending reschedule requests count for a student
 * @route GET /api/v1/fahrschule/booking-requests/reschedule-requests/count
 * @access Private (Student only)
 */
const getStudentRescheduleRequestsCountHandler: RequestHandler = asyncHandler(
  async (req, res, next) => {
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

      const count = await getStudentRescheduleRequestsCount(studentId);

      res.status(200).json({
        success: true,
        data: { count },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Get reschedule requests created by an instructor
 * @route GET /api/v1/fahrschule/booking-requests/instructor-reschedule-requests
 * @access Private (Instructor only)
 */
const getInstructorRescheduleRequestsHandler: RequestHandler = asyncHandler(
  async (req, res, next) => {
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

      // Get optional status filter from query
      const status = req.query.status as "PENDING" | "APPROVED" | "REJECTED" | "all" | undefined;

      const result = await getInstructorRescheduleRequests(instructorId, status);

      res.status(200).json({
        success: true,
        data: result.data,
        count: result.count,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Get reschedule requests count for an instructor
 * @route GET /api/v1/fahrschule/booking-requests/instructor-reschedule-requests/count
 * @access Private (Instructor only)
 */
const getInstructorRescheduleRequestsCountHandler: RequestHandler = asyncHandler(
  async (req, res, next) => {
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

      const count = await getInstructorRescheduleRequestsCount(instructorId);

      res.status(200).json({
        success: true,
        data: { count },
      });
    } catch (error) {
      next(error);
    }
  }
);

// ============================================================================
// Admin Appointment Request Handlers
// ============================================================================

/**
 * Create an admin-initiated appointment request
 * @route POST /api/v1/fahrschule/booking-requests/admin
 * @access Private (Admin/Owner only)
 */
const createAdminAppointmentRequestHandler: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const { tError, tSuccess } = createTranslationHelpers(language);

      // Get admin account ID
      const adminAccountId = (req as any).account?.id;
      if (!adminAccountId) {
        res.status(401).json({
          success: false,
          message: rm.error.auth.authenticationRequired(),
        });
        return;
      }

      const {
        student_id,
        instructor_id,
        class_id,
        product_id,
        lesson_type,
        requested_start,
        requested_end,
        price,
        vehicle_id,
        notes,
        requires_instructor_approval,
        requires_student_approval,
        expires_in_hours,
      } = req.body;

      // Validate at least one approver is required
      if (!requires_instructor_approval && !requires_student_approval) {
        res.status(400).json({
          success: false,
          message: tError("validation.booking.at_least_one_approver_required"),
        });
        return;
      }

      const bookingRequest = await createAdminAppointmentRequest({
        admin_account_id: adminAccountId,
        student_id,
        instructor_id,
        class_id,
        product_id,
        lesson_type,
        requested_start: new Date(requested_start),
        requested_end: new Date(requested_end),
        price,
        vehicle_id,
        notes,
        requires_instructor_approval,
        requires_student_approval,
        expires_in_hours,
        language,
      });

      res.status(201).json({
        success: true,
        message: tSuccess("booking.appointment_request_created"),
        data: bookingRequest,
      });
    } catch (error: any) {
      if (
        error.message?.includes("Terminkonflikt") ||
        error.message?.includes("not found") ||
        error.message?.includes("nicht gefunden")
      ) {
        res.status(409).json({
          success: false,
          message: error.message,
        });
        return;
      }
      next(error);
    }
  }
);

/**
 * Approve an admin request (Instructor)
 * @route POST /api/v1/fahrschule/booking-requests/admin/:id/approve-instructor
 * @access Private (Instructor only)
 */
const approveAdminRequestAsInstructorHandler: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const { tSuccess } = createTranslationHelpers(language);

      const instructorId = (req as any).account?.entity_id;
      if (!instructorId) {
        res.status(401).json({
          success: false,
          message: rm.error.auth.authenticationRequired(),
        });
        return;
      }

      const { id } = req.params;
      const { notes } = req.body;

      const result = await approveAdminRequest(id, instructorId, {
        approver_role: "INSTRUCTOR",
        notes,
      });

      res.status(200).json({
        success: true,
        message:
          result.status === "APPROVED"
            ? tSuccess("booking.appointment_approved_and_created")
            : tSuccess("booking.instructor_approval_granted"),
        data: result,
      });
    } catch (error: any) {
      if (error.message?.includes("not found") || error.message?.includes("nicht gefunden")) {
        res.status(404).json({
          success: false,
          message: error.message,
        });
        return;
      }
      if (
        error.message?.includes("not authorized") ||
        error.message?.includes("nicht berechtigt")
      ) {
        res.status(403).json({
          success: false,
          message: error.message,
        });
        return;
      }
      next(error);
    }
  }
);

/**
 * Approve an admin request (Student)
 * @route POST /api/v1/fahrschule/booking-requests/admin/:id/approve-student
 * @access Private (Student only)
 */
const approveAdminRequestAsStudentHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { tSuccess } = createTranslationHelpers(language);

    const studentId = (req as any).account?.entity_id;
    if (!studentId) {
      res.status(401).json({
        success: false,
        message: rm.error.auth.authenticationRequired(),
      });
      return;
    }

    const { id } = req.params;
    const { notes } = req.body;

    const result = await approveAdminRequest(id, studentId, {
      approver_role: "STUDENT",
      notes,
    });

    res.status(200).json({
      success: true,
      message:
        result.status === "APPROVED"
          ? tSuccess("booking.appointment_approved_and_created")
          : tSuccess("booking.student_approval_granted"),
      data: result,
    });
  } catch (error: any) {
    if (error.message?.includes("not found") || error.message?.includes("nicht gefunden")) {
      res.status(404).json({
        success: false,
        message: error.message,
      });
      return;
    }
    if (error.message?.includes("not authorized") || error.message?.includes("nicht berechtigt")) {
      res.status(403).json({
        success: false,
        message: error.message,
      });
      return;
    }
    next(error);
  }
});

/**
 * Reject an admin request (Instructor)
 * @route POST /api/v1/fahrschule/booking-requests/admin/:id/reject-instructor
 * @access Private (Instructor only)
 */
const rejectAdminRequestAsInstructorHandler: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const { tSuccess } = createTranslationHelpers(language);

      const instructorId = (req as any).account?.entity_id;
      if (!instructorId) {
        res.status(401).json({
          success: false,
          message: rm.error.auth.authenticationRequired(),
        });
        return;
      }

      const { id } = req.params;
      const { rejection_reason } = req.body;

      const result = await rejectAdminRequest(id, instructorId, {
        approver_role: "INSTRUCTOR",
        rejection_reason,
      });

      res.status(200).json({
        success: true,
        message: tSuccess("booking.appointment_request_rejected"),
        data: result,
      });
    } catch (error: any) {
      if (error.message?.includes("not found") || error.message?.includes("nicht gefunden")) {
        res.status(404).json({
          success: false,
          message: error.message,
        });
        return;
      }
      if (
        error.message?.includes("not authorized") ||
        error.message?.includes("nicht berechtigt")
      ) {
        res.status(403).json({
          success: false,
          message: error.message,
        });
        return;
      }
      next(error);
    }
  }
);

/**
 * Reject an admin request (Student)
 * @route POST /api/v1/fahrschule/booking-requests/admin/:id/reject-student
 * @access Private (Student only)
 */
const rejectAdminRequestAsStudentHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { tSuccess } = createTranslationHelpers(language);

    const studentId = (req as any).account?.entity_id;
    if (!studentId) {
      res.status(401).json({
        success: false,
        message: rm.error.auth.authenticationRequired(),
      });
      return;
    }

    const { id } = req.params;
    const { rejection_reason } = req.body;

    const result = await rejectAdminRequest(id, studentId, {
      approver_role: "STUDENT",
      rejection_reason,
    });

    res.status(200).json({
      success: true,
      message: tSuccess("booking.appointment_request_rejected"),
      data: result,
    });
  } catch (error: any) {
    if (error.message?.includes("not found") || error.message?.includes("nicht gefunden")) {
      res.status(404).json({
        success: false,
        message: error.message,
      });
      return;
    }
    if (error.message?.includes("not authorized") || error.message?.includes("nicht berechtigt")) {
      res.status(403).json({
        success: false,
        message: error.message,
      });
      return;
    }
    next(error);
  }
});

/**
 * Get pending admin requests for instructor
 * @route GET /api/v1/fahrschule/booking-requests/admin/instructor
 * @access Private (Instructor only)
 */
const getAdminRequestsForInstructorHandler: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);

      const instructorId = (req as any).account?.entity_id;
      if (!instructorId) {
        res.status(401).json({
          success: false,
          message: rm.error.auth.authenticationRequired(),
        });
        return;
      }

      const result = await getAdminRequestsForInstructor(instructorId);

      res.status(200).json({
        success: true,
        data: result.data,
        count: result.count,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Get pending admin requests count for instructor
 * @route GET /api/v1/fahrschule/booking-requests/admin/instructor/count
 * @access Private (Instructor only)
 */
const getAdminRequestsCountForInstructorHandler: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);

      const instructorId = (req as any).account?.entity_id;
      if (!instructorId) {
        res.status(401).json({
          success: false,
          message: rm.error.auth.authenticationRequired(),
        });
        return;
      }

      const count = await getAdminRequestsCountForInstructor(instructorId);

      res.status(200).json({
        success: true,
        data: { count },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Get pending admin requests for student
 * @route GET /api/v1/fahrschule/booking-requests/admin/student
 * @access Private (Student only)
 */
const getAdminRequestsForStudentHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const studentId = (req as any).account?.entity_id;
    if (!studentId) {
      res.status(401).json({
        success: false,
        message: rm.error.auth.authenticationRequired(),
      });
      return;
    }

    const result = await getAdminRequestsForStudent(studentId);

    res.status(200).json({
      success: true,
      data: result.data,
      count: result.count,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get pending admin requests count for student
 * @route GET /api/v1/fahrschule/booking-requests/admin/student/count
 * @access Private (Student only)
 */
const getAdminRequestsCountForStudentHandler: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);

      const studentId = (req as any).account?.entity_id;
      if (!studentId) {
        res.status(401).json({
          success: false,
          message: rm.error.auth.authenticationRequired(),
        });
        return;
      }

      const count = await getAdminRequestsCountForStudent(studentId);

      res.status(200).json({
        success: true,
        data: { count },
      });
    } catch (error) {
      next(error);
    }
  }
);

export {
  createBookingRequestHandler,
  getBookingRequestsHandler,
  getBookingRequestHandler,
  cancelBookingRequestHandler,
  approveBookingRequestHandler,
  rejectBookingRequestHandler,
  getPendingCountHandler,
  calculatePriceHandler,
  calculatePriceForStudentHandler,
  getStudentBookingInfoHandler,
  getStudentEligibilityForInstructorHandler,
  getAvailableLessonTypesHandler,
  getAvailableLessonTypesForStudentHandler,
  createLessonOfferHandler,
  getStudentLessonOffersHandler,
  getStudentLessonOffersCountHandler,
  getInstructorLessonOffersHandler,
  acceptLessonOfferHandler,
  declineLessonOfferHandler,
  // Reschedule request handlers
  createRescheduleRequestHandler,
  approveRescheduleRequestHandler,
  rejectRescheduleRequestHandler,
  withdrawRescheduleRequestHandler,
  getStudentRescheduleRequestsHandler,
  getStudentRescheduleRequestsCountHandler,
  getInstructorRescheduleRequestsHandler,
  getInstructorRescheduleRequestsCountHandler,
  // Admin appointment request handlers
  createAdminAppointmentRequestHandler,
  approveAdminRequestAsInstructorHandler,
  approveAdminRequestAsStudentHandler,
  rejectAdminRequestAsInstructorHandler,
  rejectAdminRequestAsStudentHandler,
  getAdminRequestsForInstructorHandler,
  getAdminRequestsCountForInstructorHandler,
  getAdminRequestsForStudentHandler,
  getAdminRequestsCountForStudentHandler,
};
