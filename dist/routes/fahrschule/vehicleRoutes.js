import express from "express";
import { registerVehicle, updateVehicle, deleteVehicle, getVehicles, getVehicle, checkVehicleAvailabilityController, getVehicleAppointmentsController, } from "../../controllers/fahrschule/vehicleController.js";
import { protect } from "../../middleware/account-auth-middleware.js";
import auditLogMiddleware from "../../middleware/auditLogMiddleware.js";
const vehicleRoutes = express.Router();
vehicleRoutes.post("/", protect, auditLogMiddleware("Vehicle"), registerVehicle);
vehicleRoutes.get("/", protect, getVehicles);
vehicleRoutes.get("/availability/:id", checkVehicleAvailabilityController);
vehicleRoutes.post("/delete", protect, auditLogMiddleware("Vehicle"), deleteVehicle);
vehicleRoutes.get("/:id/appointments", protect, getVehicleAppointmentsController);
vehicleRoutes
    .route("/:id")
    .get(protect, getVehicle)
    .patch(protect, auditLogMiddleware("Vehicle"), updateVehicle);
export default vehicleRoutes;
//# sourceMappingURL=vehicleRoutes.js.map