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
} from "@/controllers/fahrschule/bookingRequestController.js";
import {
  authenticateAccount,
  requirePermissions,
  requireEntityFilterOrPermission,
} from "@/middleware/account-auth-middleware.js";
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

// ============================================================================
// Reschedule Request Routes (must be before /:id route)
// ============================================================================

// Get pending reschedule requests for a student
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

// Get all booking requests with filters
// Allow students to view their own requests (when student_id filter matches their entity_id)
// Or users with MANAGE_BOOKINGS permission can view all
bookingRequestRoutes.get(
  "/",
  authenticateAccount,
  requireEntityFilterOrPermission("student_id", "MANAGE_BOOKINGS"),
  getBookingRequestsHandler
);

// Create a new booking request (Student)
bookingRequestRoutes.post(
  "/",
  authenticateAccount,
  requirePermissions("BOOK_LESSONS"),
  createBookingRequestValidatorMiddleware,
  auditLogMiddleware("BookingRequest"),
  createBookingRequestHandler
);

// Get a single booking request (must be after all named routes)
bookingRequestRoutes.get("/:id", authenticateAccount, getBookingRequestHandler);

// Cancel a booking request (Student)
bookingRequestRoutes.patch(
  "/:id/cancel",
  authenticateAccount,
  requirePermissions("CANCEL_LESSONS"),
  auditLogMiddleware("BookingRequest"),
  cancelBookingRequestHandler
);

// Approve a booking request (Instructor)
bookingRequestRoutes.patch(
  "/:id/approve",
  authenticateAccount,
  requirePermissions("MANAGE_BOOKINGS"),
  approveBookingRequestValidatorMiddleware,
  auditLogMiddleware("BookingRequest"),
  approveBookingRequestHandler
);

// Reject a booking request (Instructor)
bookingRequestRoutes.patch(
  "/:id/reject",
  authenticateAccount,
  requirePermissions("MANAGE_BOOKINGS"),
  rejectBookingRequestValidatorMiddleware,
  auditLogMiddleware("BookingRequest"),
  rejectBookingRequestHandler
);

// Create a reschedule request (Instructor)
bookingRequestRoutes.post(
  "/reschedule",
  authenticateAccount,
  requirePermissions("MANAGE_SCHEDULE"),
  auditLogMiddleware("BookingRequest"),
  createRescheduleRequestHandler
);

// Approve a reschedule request (Student)
bookingRequestRoutes.patch(
  "/:id/approve-reschedule",
  authenticateAccount,
  requirePermissions("BOOK_LESSONS"),
  auditLogMiddleware("BookingRequest"),
  approveRescheduleRequestHandler
);

// Reject a reschedule request (Student)
bookingRequestRoutes.patch(
  "/:id/reject-reschedule",
  authenticateAccount,
  requirePermissions("BOOK_LESSONS"),
  auditLogMiddleware("BookingRequest"),
  rejectRescheduleRequestHandler
);

// Withdraw a reschedule request (Instructor)
bookingRequestRoutes.patch(
  "/:id/withdraw-reschedule",
  authenticateAccount,
  requirePermissions("MANAGE_SCHEDULE"),
  auditLogMiddleware("BookingRequest"),
  withdrawRescheduleRequestHandler
);

// ============================================================================
// Admin Appointment Request Routes
// ============================================================================

// Create an admin-initiated appointment request (Admin/Owner)
bookingRequestRoutes.post(
  "/admin",
  authenticateAccount,
  requirePermissions("MANAGE_BOOKINGS"),
  auditLogMiddleware("BookingRequest"),
  createAdminAppointmentRequestHandler
);

// Get pending admin requests for instructor
bookingRequestRoutes.get(
  "/admin/instructor",
  authenticateAccount,
  getAdminRequestsForInstructorHandler
);

// Get pending admin requests count for instructor
bookingRequestRoutes.get(
  "/admin/instructor/count",
  authenticateAccount,
  getAdminRequestsCountForInstructorHandler
);

// Get pending admin requests for student
bookingRequestRoutes.get("/admin/student", authenticateAccount, getAdminRequestsForStudentHandler);

// Get pending admin requests count for student
bookingRequestRoutes.get(
  "/admin/student/count",
  authenticateAccount,
  getAdminRequestsCountForStudentHandler
);

// Approve an admin request (Instructor)
bookingRequestRoutes.post(
  "/admin/:id/approve-instructor",
  authenticateAccount,
  auditLogMiddleware("BookingRequest"),
  approveAdminRequestAsInstructorHandler
);

// Approve an admin request (Student)
bookingRequestRoutes.post(
  "/admin/:id/approve-student",
  authenticateAccount,
  auditLogMiddleware("BookingRequest"),
  approveAdminRequestAsStudentHandler
);

// Reject an admin request (Instructor)
bookingRequestRoutes.post(
  "/admin/:id/reject-instructor",
  authenticateAccount,
  auditLogMiddleware("BookingRequest"),
  rejectAdminRequestAsInstructorHandler
);

// Reject an admin request (Student)
bookingRequestRoutes.post(
  "/admin/:id/reject-student",
  authenticateAccount,
  auditLogMiddleware("BookingRequest"),
  rejectAdminRequestAsStudentHandler
);

export default bookingRequestRoutes;
