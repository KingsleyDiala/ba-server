import express from "express";
import { getAppointment, getAppointments, updateAppointment, registerAppointment, deleteAppointment, } from "../../controllers/fahrschule/appointmentController.js";
import { protect } from "../../middleware/authMiddleware.js";
import { createTrainingAppointmentValidatorMiddleware as validateCreateBody, updateTrainingAppointmentValidatorMiddleware as validateUpdateBody, } from "../../middleware/validators/fahrschule/trainingAppointmentMiddleware.js";
import validateExactFields from "../../middleware/validators/fahrschule/validateExactFields.js";
const trainingAppointmentsRoutes = express.Router();
const allowedFields = [
    "start_time",
    "end_time",
    "type",
    "date",
    "minutes",
    "status",
    "price",
    "test_info",
    "instructor",
    "vehicle",
    "student",
    "notes",
    "payments",
    "deleted_at",
    "archived_at",
];
trainingAppointmentsRoutes
    .route("/")
    .delete(protect, deleteAppointment)
    .get(protect, getAppointments)
    .post(protect, validateExactFields(allowedFields), validateCreateBody, registerAppointment);
trainingAppointmentsRoutes
    .route("/:id")
    .get(protect, getAppointment)
    .patch(protect, validateExactFields(allowedFields), validateUpdateBody, updateAppointment);
export default trainingAppointmentsRoutes;
//# sourceMappingURL=trainingAppointmentsRoutes.js.map