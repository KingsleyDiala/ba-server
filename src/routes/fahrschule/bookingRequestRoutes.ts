import express from "express";
import {
  createBookingRequestHandler,
  getBookingRequestsHandler,
  getBookingRequestHandler,
  cancelBookingRequestHandler,
  approveBookingRequestHandler,
  rejectBookingRequestHandler,
  getPendingCountHandler,
} from "@/controllers/fahrschule/bookingRequestController.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import {
  createBookingRequestValidatorMiddleware,
  approveBookingRequestValidatorMiddleware,
  rejectBookingRequestValidatorMiddleware,
} from "@/middleware/validators/fahrschule/booking-request-validation-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const bookingRequestRoutes = express.Router();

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

export default bookingRequestRoutes;
