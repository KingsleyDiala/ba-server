import express from "express";
import fileUpload from "express-fileupload";
import {
  getAttendancesByLesson,
  getAttendance,
  updateAttendance,
  signAttendance,
  bulkUpdateAttendances,
  bulkSignAttendances,
} from "@/controllers/fahrschule/lessonAttendanceController.js";
import {
  authenticateAccount,
  authorizeAccountPermissions,
} from "@/middleware/account-auth-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";
import {
  updateAttendanceValidatorMiddleware,
  signAttendanceValidatorMiddleware,
  bulkUpdateAttendancesValidatorMiddleware,
  bulkSignAttendancesValidatorMiddleware,
} from "@/middleware/validators/fahrschule/lessonAttendanceValidationMiddleware.js";

const lessonAttendanceRoutes = express.Router();

// GET /api/v1/lessons/:lessonId/attendances - Get all attendances for a lesson
lessonAttendanceRoutes.get(
  "/lessons/:lessonId/attendances",
  authenticateAccount,
  authorizeAccountPermissions("READ_USERS", "TEACH_LESSONS", "BOOK_LESSONS"),
  getAttendancesByLesson
);

// PATCH /api/v1/lessons/:lessonId/attendances/bulk - Bulk update attendance statuses
lessonAttendanceRoutes.patch(
  "/lessons/:lessonId/attendances/bulk",
  authenticateAccount,
  authorizeAccountPermissions("TEACH_LESSONS", "UPDATE_STUDENTS"),
  bulkUpdateAttendancesValidatorMiddleware,
  auditLogMiddleware("LessonAttendance"),
  bulkUpdateAttendances
);

// GET /api/v1/attendances/:attendanceId - Get a single attendance record
lessonAttendanceRoutes.get(
  "/attendances/:attendanceId",
  authenticateAccount,
  authorizeAccountPermissions("READ_USERS", "TEACH_LESSONS", "BOOK_LESSONS"),
  getAttendance
);

// PATCH /api/v1/attendances/:attendanceId - Update attendance status (with optional signature)
lessonAttendanceRoutes.patch(
  "/attendances/:attendanceId",
  authenticateAccount,
  authorizeAccountPermissions("TEACH_LESSONS", "UPDATE_STUDENTS"),
  fileUpload({ limits: { fileSize: 5 * 1024 * 1024 } }), // 5MB limit for signature
  updateAttendanceValidatorMiddleware,
  auditLogMiddleware("LessonAttendance"),
  updateAttendance
);

// POST /api/v1/lessons/:lessonId/attendances/bulk-sign - Bulk sign attendances
lessonAttendanceRoutes.post(
  "/lessons/:lessonId/attendances/bulk-sign",
  authenticateAccount,
  authorizeAccountPermissions("TEACH_LESSONS", "UPDATE_STUDENTS"),
  fileUpload({ limits: { fileSize: 5 * 1024 * 1024 } }), // 5MB limit for signature
  bulkSignAttendancesValidatorMiddleware,
  auditLogMiddleware("LessonAttendance"),
  bulkSignAttendances
);

// POST /api/v1/attendances/:attendanceId/sign - Sign attendance with signature file
lessonAttendanceRoutes.post(
  "/attendances/:attendanceId/sign",
  authenticateAccount,
  authorizeAccountPermissions("TEACH_LESSONS", "UPDATE_STUDENTS"),
  fileUpload({ limits: { fileSize: 5 * 1024 * 1024 } }), // 5MB limit for signature
  signAttendanceValidatorMiddleware,
  auditLogMiddleware("LessonAttendance"),
  signAttendance
);

export default lessonAttendanceRoutes;
