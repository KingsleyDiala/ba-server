import express from "express";
import {
  getStudentLessonsHandler,
  getStudentLessonHandler,
  requestCancellationHandler,
} from "@/controllers/fahrschule/studentLessonsController.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const studentLessonsRoutes = express.Router({ mergeParams: true });

// Get all lessons for a student
studentLessonsRoutes.get("/", authenticateAccount, getStudentLessonsHandler);

// Get a single lesson
studentLessonsRoutes.get("/:lessonId", authenticateAccount, getStudentLessonHandler);

// Request cancellation for a lesson
studentLessonsRoutes.post(
  "/:lessonId/cancel",
  authenticateAccount,
  auditLogMiddleware("TrainingAppointment"),
  requestCancellationHandler
);

export default studentLessonsRoutes;
