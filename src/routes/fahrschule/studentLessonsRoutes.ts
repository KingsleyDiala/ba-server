import express from "express";
import {
  getStudentLessonsHandler,
  getStudentLessonHandler,
  requestCancellationHandler,
} from "@/controllers/fahrschule/studentLessonsController.js";
import { getUnratedLessonHandler } from "@/controllers/fahrschule/lessonRatingController.js";
import {
  getStudentTheoryLessonsController,
  getStudentTheoryLessonDetailController,
} from "@/controllers/fahrschule/lessonController.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

// Router configured with mergeParams to access parent route parameters
const studentLessonsRoutes = express.Router({ mergeParams: true });

// =============================================================================
// DRIVING LESSONS ENDPOINTS
// Get driving lessons from TrainingAppointment table
// =============================================================================

// Get all driving lessons for a student
studentLessonsRoutes.get("/", authenticateAccount, getStudentLessonsHandler);

// Get most recent unrated completed lesson
studentLessonsRoutes.get("/unrated", authenticateAccount, getUnratedLessonHandler);

// =============================================================================
// THEORY LESSONS ENDPOINTS
// Get theory lessons from Lesson table via LessonAttendance
// IMPORTANT: These static routes must be defined BEFORE the /:lessonId param
// route, otherwise Express matches "theory" as a lessonId and returns 404.
// =============================================================================

// Get all theory lessons for a student
studentLessonsRoutes.get("/theory", authenticateAccount, getStudentTheoryLessonsController);

// Get a single theory lesson detail
studentLessonsRoutes.get(
  "/theory/:lessonId",
  authenticateAccount,
  getStudentTheoryLessonDetailController
);

// =============================================================================
// PARAMETERIZED DRIVING LESSON ENDPOINTS
// Must come AFTER static routes like /theory and /unrated
// =============================================================================

// Get a single driving lesson by ID
studentLessonsRoutes.get("/:lessonId", authenticateAccount, getStudentLessonHandler);

// =============================================================================
// CANCELLATION ENDPOINTS
// Request lesson cancellations
// =============================================================================

// Request cancellation for a lesson
studentLessonsRoutes.post(
  "/:lessonId/cancel",
  authenticateAccount,
  auditLogMiddleware("TrainingAppointment"),
  requestCancellationHandler
);

export default studentLessonsRoutes;
