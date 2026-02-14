import express from "express";
import {
  getAppointment,
  getAppointments,
  updateTestAppointmentController,
  createTestAppointmentController,
  createDriveAppointmentController,
  deleteAppointmentController,
  updateDriveAppointmentController,
  startLessonController,
  completeLessonController,
  markNoShowController,
  cancelAppointmentByInstructorController,
} from "@/controllers/fahrschule/appointmentController.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import {
  createTrainingAppointmentValidatorMiddleware as validateCreateBody,
  updateTrainingAppointmentValidatorMiddleware as validateUpdateBody,
} from "@/middleware/validators/fahrschule/trainingAppointmentMiddleware.js";
import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";
import fileUpload from "express-fileupload";

const trainingAppointmentsRoutes = express.Router();

// Enable file upload middleware
trainingAppointmentsRoutes.use(fileUpload());

const testFields = [
  "type",
  "start",
  "end",
  "status",
  "price",
  "test_info",
  "instructor",
  "refund_customer",
  "student",
  "notes",
  "payments",
  "vehicle",
  "class",
  "units",
  "email_invoice",
];

trainingAppointmentsRoutes
  .route("/")
  .delete(
    authenticateAccount,
    validateExactFields(["ids"]),
    auditLogMiddleware("TrainingAppointment"),
    deleteAppointmentController
  )
  .get(authenticateAccount, getAppointments);

// Create test appointment (Prüfung)
trainingAppointmentsRoutes.post(
  "/tests",
  authenticateAccount,
  validateExactFields(testFields),
  validateCreateBody,
  auditLogMiddleware("TrainingAppointment"),
  createTestAppointmentController
);

// Create drive appointments (Fahrtermin)
trainingAppointmentsRoutes.post(
  "/practical",
  authenticateAccount,
  validateCreateBody,
  auditLogMiddleware("TrainingAppointment"),
  createDriveAppointmentController
);

trainingAppointmentsRoutes
  .route("test/:id")
  .get(authenticateAccount, getAppointment)
  .patch(
    authenticateAccount,
    validateExactFields(testFields),
    validateUpdateBody,
    auditLogMiddleware("TrainingAppointment"),
    updateTestAppointmentController
  );

trainingAppointmentsRoutes.post(
  "/practical/:id",
  authenticateAccount,
  validateUpdateBody,
  auditLogMiddleware("TrainingAppointment"),
  updateDriveAppointmentController
);

// =============================================================================
// Appointment Action Routes (Start, Complete, No-Show, Cancel)
// =============================================================================

// Start a driving lesson (Instructor only)
trainingAppointmentsRoutes.patch(
  "/:id/start",
  authenticateAccount,
  auditLogMiddleware("TrainingAppointment"),
  startLessonController
);

// Complete a driving lesson (Instructor only)
trainingAppointmentsRoutes.patch(
  "/:id/complete",
  authenticateAccount,
  auditLogMiddleware("TrainingAppointment"),
  completeLessonController
);

// Mark student as no-show (Instructor only)
trainingAppointmentsRoutes.patch(
  "/:id/no-show",
  authenticateAccount,
  auditLogMiddleware("TrainingAppointment"),
  markNoShowController
);

// Cancel appointment (Instructor)
trainingAppointmentsRoutes.delete(
  "/:id/cancel",
  authenticateAccount,
  auditLogMiddleware("TrainingAppointment"),
  cancelAppointmentByInstructorController
);

export default trainingAppointmentsRoutes;
