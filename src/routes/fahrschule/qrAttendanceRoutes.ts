import express from "express";
import { getQrToken, studentSelfSign } from "@/controllers/fahrschule/qrAttendanceController.js";
import {
  authenticateAccount,
  authorizeAccountPermissions,
} from "@/middleware/account-auth-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";
import { studentSelfSignValidatorMiddleware } from "@/middleware/validators/fahrschule/qrAttendanceValidationMiddleware.js";

const qrAttendanceRoutes = express.Router();

// GET /api/v1/fahrschule/lessons/:lessonId/qr-token
// Instructor generates a rotating QR attendance token
qrAttendanceRoutes.get(
  "/lessons/:lessonId/qr-token",
  authenticateAccount,
  authorizeAccountPermissions("TEACH_LESSONS"),
  getQrToken
);

// POST /api/v1/fahrschule/lessons/:lessonId/student-self-sign
// Student scans QR and signs their attendance
qrAttendanceRoutes.post(
  "/lessons/:lessonId/student-self-sign",
  authenticateAccount,
  authorizeAccountPermissions("BOOK_LESSONS"),
  studentSelfSignValidatorMiddleware,
  auditLogMiddleware("LessonAttendance"),
  studentSelfSign
);

export default qrAttendanceRoutes;
