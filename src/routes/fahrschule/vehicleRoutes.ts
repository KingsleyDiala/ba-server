import express, { Request, Response, NextFunction } from "express";
import expressAsyncHandler from "express-async-handler";
import {
  registerVehicle,
  updateVehicle,
  deleteVehicle,
  getVehicles,
  getVehicle,
  checkVehicleAvailabilityController,
  getVehicleAppointmentsController,
  getVehicleFormDependenciesController,
} from "@/controllers/fahrschule/vehicleController.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import { hasAccountPermissions } from "@/services/db/auth/role-service.js";
import { ForbiddenError, UnauthorizedError } from "@/middleware/appError.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";
import {
  createVehicleValidatorMiddleware,
  updateVehicleValidatorMiddleware,
  deleteVehicleValidatorMiddleware,
} from "@/middleware/validators/fahrschule/vehicleValidationMiddleware.js";

/**
 * Middleware that allows access if user has ANY vehicle-related permission.
 * Used for the form-dependencies endpoint which serves both:
 * - Vehicle create/edit forms (needs CREATE_VEHICLES or UPDATE_VEHICLES)
 * - Vehicle list filters (needs READ_VEHICLES)
 */
const requireAnyVehiclePermission = expressAsyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const account = req.account;

    if (!account) {
      throw new UnauthorizedError("Account not found in request");
    }

    // Check if user has any vehicle permission (read, create, or update)
    const canRead = await hasAccountPermissions(account.id, ["READ_VEHICLES"]);
    const canCreate = await hasAccountPermissions(account.id, ["CREATE_VEHICLES"]);
    const canUpdate = await hasAccountPermissions(account.id, ["UPDATE_VEHICLES"]);

    if (!canRead && !canCreate && !canUpdate) {
      throw new ForbiddenError(rm.error.auth.accessDenied());
    }

    next();
  }
);

/**
 * Middleware for calendar appointments - returns empty array (silent failure) if no READ_VEHICLES permission.
 * SUPER_ADMIN and ADMIN roles always have access.
 * This is used for calendar view where we want graceful degradation instead of 403 errors.
 */
const requireVehicleViewPermissionSilent = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    const account = req.account as any;

    if (!account) {
      // Return empty array to match controller response format
      res.json([]);
      return;
    }

    // SUPER_ADMIN and ADMIN always have access
    const isSuperAdminOrAdmin = account.roles?.some(
      (r: any) => r.role?.name === "SUPER_ADMIN" || r.role?.name === "ADMIN"
    );

    if (isSuperAdminOrAdmin) {
      next();
      return;
    }

    // Check if user has READ_VEHICLES permission
    const canRead = await hasAccountPermissions(account.id, ["READ_VEHICLES"]);
    if (!canRead) {
      // Silent failure - return empty array to match controller response format
      res.json([]);
      return;
    }

    next();
  }
);

const vehicleRoutes = express.Router();

vehicleRoutes.post(
  "/",
  authenticateAccount,
  createVehicleValidatorMiddleware,
  auditLogMiddleware("Vehicle"),
  registerVehicle
);
vehicleRoutes.get("/", authenticateAccount, getVehicles);
// Form dependencies endpoint - must be before /:id to avoid conflicts
vehicleRoutes.get(
  "/form-dependencies",
  authenticateAccount,
  requireAnyVehiclePermission,
  getVehicleFormDependenciesController
);
vehicleRoutes.get("/availability/:id", authenticateAccount, checkVehicleAvailabilityController);
vehicleRoutes.post(
  "/delete",
  authenticateAccount,
  deleteVehicleValidatorMiddleware,
  auditLogMiddleware("Vehicle"),
  deleteVehicle
);
// Calendar appointments - uses silent failure middleware for graceful degradation
vehicleRoutes.get(
  "/:id/appointments",
  authenticateAccount,
  requireVehicleViewPermissionSilent,
  getVehicleAppointmentsController
);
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
