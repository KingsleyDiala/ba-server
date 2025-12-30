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
import {
  createVehicleValidatorMiddleware,
  updateVehicleValidatorMiddleware,
  deleteVehicleValidatorMiddleware,
} from "@/middleware/validators/fahrschule/vehicleValidationMiddleware.js";

const vehicleRoutes = express.Router();

vehicleRoutes.post(
  "/",
  authenticateAccount,
  createVehicleValidatorMiddleware,
  auditLogMiddleware("Vehicle"),
  registerVehicle
);
vehicleRoutes.get("/", authenticateAccount, getVehicles);
vehicleRoutes.get("/availability/:id", authenticateAccount, checkVehicleAvailabilityController);
vehicleRoutes.post(
  "/delete",
  authenticateAccount,
  deleteVehicleValidatorMiddleware,
  auditLogMiddleware("Vehicle"),
  deleteVehicle
);
vehicleRoutes.get("/:id/appointments", authenticateAccount, getVehicleAppointmentsController);
vehicleRoutes
  .route("/:id")
  .get(authenticateAccount, getVehicle)
  .patch(
    authenticateAccount,
    updateVehicleValidatorMiddleware,
    auditLogMiddleware("Vehicle"),
    updateVehicle
  );

export default vehicleRoutes;
