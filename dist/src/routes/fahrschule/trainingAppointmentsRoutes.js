import express from "express";
import { getAppointment, getAppointments, updateTestAppointmentController, createTestAppointmentController, createDriveAppointmentController, deleteAppointmentController, updateDriveAppointmentController, } from "../../controllers/fahrschule/appointmentController.js";
import { protect } from "../../middleware/authMiddleware.js";
import { createTrainingAppointmentValidatorMiddleware as validateCreateBody, updateTrainingAppointmentValidatorMiddleware as validateUpdateBody, } from "../../middleware/validators/fahrschule/trainingAppointmentMiddleware.js";
import validateExactFields from "../../middleware/validators/fahrschule/validateExactFields.js";
const trainingAppointmentsRoutes = express.Router();
const testFields = [
    "type",
    "start",
    "end",
    "status",
    "price",
    "test_info",
    "instructor",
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
    .delete(protect, validateExactFields(["ids"]), deleteAppointmentController)
    .get(protect, getAppointments);
// Create test appointment (Prüfung)
trainingAppointmentsRoutes.post("/tests", protect, validateExactFields(testFields), validateCreateBody, createTestAppointmentController);
const driveFields = [
    "type",
    "start",
    "end",
    "price",
    "instructor",
    "vehicle",
    "student",
    "notes",
    "payments",
    "class",
    "units",
    "email_invoice",
];
// Create drive appointments (Fahrtermin)
trainingAppointmentsRoutes.post("/practical", protect, validateExactFields(driveFields), validateCreateBody, createDriveAppointmentController);
trainingAppointmentsRoutes
    .route("test/:id")
    .get(protect, getAppointment)
    .patch(protect, validateExactFields(testFields), validateUpdateBody, updateTestAppointmentController);
trainingAppointmentsRoutes.post("/practical/:id", protect, validateExactFields(driveFields), validateUpdateBody, updateDriveAppointmentController);
export default trainingAppointmentsRoutes;
//# sourceMappingURL=trainingAppointmentsRoutes.js.map