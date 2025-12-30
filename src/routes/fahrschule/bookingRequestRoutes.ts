import express from "express";
import {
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
  createRescheduleRequestHandler,
  approveRescheduleRequestHandler,
  rejectRescheduleRequestHandler,
  withdrawRescheduleRequestHandler,
  getStudentRescheduleRequestsHandler,
  getStudentRescheduleRequestsCountHandler,
  getInstructorRescheduleRequestsHandler,
  getInstructorRescheduleRequestsCountHandler,
} from "@/controllers/fahrschule/bookingRequestController.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import {
  createBookingRequestValidatorMiddleware,
  approveBookingRequestValidatorMiddleware,
  rejectBookingRequestValidatorMiddleware,
} from "@/middleware/validators/fahrschule/booking-request-validation-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const bookingRequestRoutes = express.Router();

// Pricing and booking info endpoints (must be before /:id route)
// Calculate price for a booking request (Student)
bookingRequestRoutes.post("/calculate-price", authenticateAccount, calculatePriceHandler);

// Calculate price for a student (Instructor)
bookingRequestRoutes.post(
  "/calculate-price-for-student",
  authenticateAccount,
  calculatePriceForStudentHandler
);

// Get student booking info (restrictions, available classes)
bookingRequestRoutes.get("/student-info", authenticateAccount, getStudentBookingInfoHandler);

// Get student eligibility for instructor (Instructor)
bookingRequestRoutes.get(
  "/student-eligibility/:studentId",
  authenticateAccount,
  getStudentEligibilityForInstructorHandler
);

// Get available lesson types for student (Student)
bookingRequestRoutes.get("/lesson-types", authenticateAccount, getAvailableLessonTypesHandler);

// Get available lesson types for a specific student (Instructor)
bookingRequestRoutes.get(
  "/lesson-types-for-student",
  authenticateAccount,
  getAvailableLessonTypesForStudentHandler
);

// Get pending count for instructor (must be before /:id route)
bookingRequestRoutes.get("/pending-count", authenticateAccount, getPendingCountHandler);

// Get all booking requests with filters
bookingRequestRoutes.get("/", authenticateAccount, getBookingRequestsHandler);

// Create a new booking request (Student)
bookingRequestRoutes.post(
  "/",
  authenticateAccount,
  createBookingRequestValidatorMiddleware,
  auditLogMiddleware("BookingRequest"),
  createBookingRequestHandler
);

// Get a single booking request
bookingRequestRoutes.get("/:id", authenticateAccount, getBookingRequestHandler);

// Cancel a booking request (Student)
bookingRequestRoutes.patch(
  "/:id/cancel",
  authenticateAccount,
  auditLogMiddleware("BookingRequest"),
  cancelBookingRequestHandler
);

// Approve a booking request (Instructor)
bookingRequestRoutes.patch(
  "/:id/approve",
  authenticateAccount,
  approveBookingRequestValidatorMiddleware,
  auditLogMiddleware("BookingRequest"),
  approveBookingRequestHandler
);

// Reject a booking request (Instructor)
bookingRequestRoutes.patch(
  "/:id/reject",
  authenticateAccount,
  rejectBookingRequestValidatorMiddleware,
  auditLogMiddleware("BookingRequest"),
  rejectBookingRequestHandler
);

// ============================================================================
// Reschedule Request Routes
// ============================================================================

// Get pending reschedule requests for a student (must be before /:id routes)
bookingRequestRoutes.get(
  "/reschedule-requests",
  authenticateAccount,
  getStudentRescheduleRequestsHandler
);

// Get pending reschedule requests count for a student
bookingRequestRoutes.get(
  "/reschedule-requests/count",
  authenticateAccount,
  getStudentRescheduleRequestsCountHandler
);

// Get reschedule requests created by an instructor (to track status)
bookingRequestRoutes.get(
  "/instructor-reschedule-requests",
  authenticateAccount,
  getInstructorRescheduleRequestsHandler
);

// Get reschedule requests count for an instructor
bookingRequestRoutes.get(
  "/instructor-reschedule-requests/count",
  authenticateAccount,
  getInstructorRescheduleRequestsCountHandler
);

// Create a reschedule request (Instructor)
bookingRequestRoutes.post(
  "/reschedule",
  authenticateAccount,
  auditLogMiddleware("BookingRequest"),
  createRescheduleRequestHandler
);

// Approve a reschedule request (Student)
bookingRequestRoutes.patch(
  "/:id/approve-reschedule",
  authenticateAccount,
  auditLogMiddleware("BookingRequest"),
  approveRescheduleRequestHandler
);

// Reject a reschedule request (Student)
bookingRequestRoutes.patch(
  "/:id/reject-reschedule",
  authenticateAccount,
  auditLogMiddleware("BookingRequest"),
  rejectRescheduleRequestHandler
);

// Withdraw a reschedule request (Instructor)
bookingRequestRoutes.patch(
  "/:id/withdraw-reschedule",
  authenticateAccount,
  auditLogMiddleware("BookingRequest"),
  withdrawRescheduleRequestHandler
);

export default bookingRequestRoutes;
