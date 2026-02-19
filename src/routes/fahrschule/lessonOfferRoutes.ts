import express from "express";
import {
  createLessonOfferHandler,
  getStudentLessonOffersHandler,
  getStudentLessonOffersCountHandler,
  getInstructorLessonOffersHandler,
  acceptLessonOfferHandler,
  declineLessonOfferHandler,
} from "@/controllers/fahrschule/bookingRequestController.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import {
  createLessonOfferValidatorMiddleware,
  declineLessonOfferValidatorMiddleware,
} from "@/middleware/validators/fahrschule/booking-request-validation-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const lessonOfferRoutes = express.Router();

// Get lesson offers count for student (must be before /:id route)
lessonOfferRoutes.get("/count", authenticateAccount, getStudentLessonOffersCountHandler);

// Get lesson offers sent by instructor (must be before /:id route)
lessonOfferRoutes.get("/instructor", authenticateAccount, getInstructorLessonOffersHandler);

// Get lesson offers for a student
lessonOfferRoutes.get("/", authenticateAccount, getStudentLessonOffersHandler);

// Create a lesson offer (Instructor)
lessonOfferRoutes.post(
  "/",
  authenticateAccount,
  createLessonOfferValidatorMiddleware,
  auditLogMiddleware("BookingRequest"),
  createLessonOfferHandler
);

// Accept a lesson offer (Student)
lessonOfferRoutes.patch(
  "/:id/accept",
  authenticateAccount,
  auditLogMiddleware("BookingRequest"),
  acceptLessonOfferHandler
);

// Decline a lesson offer (Student)
lessonOfferRoutes.patch(
  "/:id/decline",
  authenticateAccount,
  declineLessonOfferValidatorMiddleware,
  auditLogMiddleware("BookingRequest"),
  declineLessonOfferHandler
);

export default lessonOfferRoutes;
