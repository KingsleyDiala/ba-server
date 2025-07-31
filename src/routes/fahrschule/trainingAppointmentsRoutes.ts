import express from "express";
import {
  getAppointment,
  getAppointments,
  updateTestAppointmentController,
  createTestAppointmentController,
  createDriveAppointmentController,
  deleteAppointmentController,
  updateDriveAppointmentController,
} from "../../controllers/fahrschule/appointmentController.js";
import { protect } from "../../middleware/authMiddleware.js";
import {
  createTrainingAppointmentValidatorMiddleware as validateCreateBody,
  updateTrainingAppointmentValidatorMiddleware as validateUpdateBody,
} from "../../middleware/validators/fahrschule/trainingAppointmentMiddleware.js";
import validateExactFields from "../../middleware/validators/fahrschule/validateExactFields.js";
import auditLogMiddleware from "../../../src/middleware/auditLogMiddleware.js";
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
    protect,
    validateExactFields(["ids"]),
    auditLogMiddleware("TrainingAppointment"),
    deleteAppointmentController
  )
  .get(protect, getAppointments);

// Create test appointment (Prüfung)
trainingAppointmentsRoutes.post(
  "/tests",
  protect,
  validateExactFields(testFields),
  validateCreateBody,
  auditLogMiddleware("TrainingAppointment"),
  createTestAppointmentController
);

// Create drive appointments (Fahrtermin)
trainingAppointmentsRoutes.post(
  "/practical",
  protect,
  validateCreateBody,
  auditLogMiddleware("TrainingAppointment"),
  createDriveAppointmentController
);

trainingAppointmentsRoutes
  .route("test/:id")
  .get(protect, getAppointment)
  .patch(
    protect,
    validateExactFields(testFields),
    validateUpdateBody,
    auditLogMiddleware("TrainingAppointment"),
    updateTestAppointmentController
  );

trainingAppointmentsRoutes.post(
  "/practical/:id",
  protect,
  validateUpdateBody,
  auditLogMiddleware("TrainingAppointment"),
  updateDriveAppointmentController
);

export default trainingAppointmentsRoutes;
