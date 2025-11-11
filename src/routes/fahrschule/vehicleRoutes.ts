import express from "express";
import {
  registerVehicle,
  updateVehicle,
  deleteVehicle,
  getVehicles,
  getVehicle,
  checkVehicleAvailabilityController,
  getVehicleAppointmentsController,
} from "@/controllers/fahrschule/vehicleController.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const vehicleRoutes = express.Router();

vehicleRoutes.post("/", authenticateAccount, auditLogMiddleware("Vehicle"), registerVehicle);
vehicleRoutes.get("/", authenticateAccount, getVehicles);
vehicleRoutes.get("/availability/:id", checkVehicleAvailabilityController);
vehicleRoutes.post("/delete", authenticateAccount, auditLogMiddleware("Vehicle"), deleteVehicle);
vehicleRoutes.get("/:id/appointments", authenticateAccount, getVehicleAppointmentsController);
vehicleRoutes
  .route("/:id")
  .get(authenticateAccount, getVehicle)
  .patch(authenticateAccount, auditLogMiddleware("Vehicle"), updateVehicle);

export default vehicleRoutes;
