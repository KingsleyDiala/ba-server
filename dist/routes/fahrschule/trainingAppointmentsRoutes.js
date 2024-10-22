import express from "express";
import { getAppointment, getAppointments, updateAppointment, registerAppointment, deleteAppointment, } from "../../controllers/fahrschule/appointmentController.js";
import { protect } from "../../middleware/authMiddleware.js";
const trainingAppointmentsRoutes = express.Router();
trainingAppointmentsRoutes
    .route("/")
    .delete(protect, deleteAppointment)
    .get(protect, getAppointments)
    .post(protect, registerAppointment);
trainingAppointmentsRoutes
    .route("/training_appointment")
    .get(protect, getAppointment)
    .patch(protect, updateAppointment);
export default trainingAppointmentsRoutes;
//# sourceMappingURL=trainingAppointmentsRoutes.js.map