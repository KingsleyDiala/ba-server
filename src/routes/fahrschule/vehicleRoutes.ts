import express, { Request, Response, NextFunction } from "express";
import expressAsyncHandler from "express-async-handler";
import {
  registerVehicle,
  updateVehicle,
  deleteVehicle,
  getVehicles,
  getVehicle,
  checkVehicleAvailabilityController,
  checkLicensePlateController,
  bulkUpdateVehiclesController,
  bulkAssignClassesController,
  bulkAssignInstructorsController,
  getVehicleAppointmentsController,
  getVehicleFormDependenciesController,
} from "@/controllers/fahrschule/vehicleController.js";
import {
  getAvailabilityExceptions,
  createAvailabilityException,
  updateAvailabilityException,
  deleteAvailabilityException,
  getMaintenanceLogs,
  createMaintenanceLog,
  updateMaintenanceLog,
  deleteMaintenanceLog,
  getIssueReports,
  createIssueReport,
  resolveIssueReport,
  updateIssueReport,
  deleteIssueReport,
} from "@/controllers/fahrschule/vehicleSubController.js";
import { authenticateAccount, requirePermissions } from "@/middleware/account-auth-middleware.js";
import { hasAccountPermissions } from "@/services/db/auth/role-service.js";
import { ForbiddenError, UnauthorizedError } from "@/middleware/appError.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";
import {
  createVehicleValidatorMiddleware,
  updateVehicleValidatorMiddleware,
  deleteVehicleValidatorMiddleware,
  bulkAssignClassesValidatorMiddleware,
  bulkAssignInstructorsValidatorMiddleware,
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
 * This is used for calendar view where we want graceful degradation instead of 403 errors.
 * Note: SUPER_ADMIN/ADMIN bypass is handled by hasAccountPermissions() which grants all permissions to SUPER_ADMIN.
 */
const requireVehicleViewPermissionSilent = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    const account = req.account as any;

    if (!account) {
      res.json([]);
      return;
    }

    const canRead = await hasAccountPermissions(account.id, ["READ_VEHICLES"]);
    if (!canRead) {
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
  requirePermissions("CREATE_VEHICLES"),
  createVehicleValidatorMiddleware,
  auditLogMiddleware("Vehicle"),
  registerVehicle
);
vehicleRoutes.get("/", authenticateAccount, requirePermissions("READ_VEHICLES"), getVehicles);
// Form dependencies endpoint - must be before /:id to avoid conflicts
vehicleRoutes.get(
  "/form-dependencies",
  authenticateAccount,
  requireAnyVehiclePermission,
  getVehicleFormDependenciesController
);
// License plate duplicate check - must be before /:id to avoid param conflict
vehicleRoutes.get(
  "/check-plate",
  authenticateAccount,
  requireAnyVehiclePermission,
  checkLicensePlateController
);
vehicleRoutes.get(
  "/availability/:id",
  authenticateAccount,
  requirePermissions("READ_VEHICLES"),
  checkVehicleAvailabilityController
);
vehicleRoutes.post(
  "/delete",
  authenticateAccount,
  requirePermissions("DELETE_VEHICLES"),
  deleteVehicleValidatorMiddleware,
  auditLogMiddleware("Vehicle"),
  deleteVehicle
);
// Bulk update endpoint - must be before /:id to avoid param conflict
vehicleRoutes.patch(
  "/bulk",
  authenticateAccount,
  requirePermissions("UPDATE_VEHICLES"),
  auditLogMiddleware("Vehicle"),
  bulkUpdateVehiclesController
);
vehicleRoutes.patch(
  "/bulk/classes",
  authenticateAccount,
  requirePermissions("UPDATE_VEHICLES"),
  bulkAssignClassesValidatorMiddleware,
  auditLogMiddleware("Vehicle"),
  bulkAssignClassesController
);
vehicleRoutes.patch(
  "/bulk/instructors",
  authenticateAccount,
  requirePermissions("UPDATE_VEHICLES"),
  bulkAssignInstructorsValidatorMiddleware,
  auditLogMiddleware("Vehicle"),
  bulkAssignInstructorsController
);

// ── Vehicle Availability Exceptions ──────────────────────────────
vehicleRoutes.get(
  "/:vehicleId/availability-exceptions",
  authenticateAccount,
  requirePermissions("READ_VEHICLES"),
  getAvailabilityExceptions
);
vehicleRoutes.post(
  "/:vehicleId/availability-exceptions",
  authenticateAccount,
  requirePermissions("UPDATE_VEHICLES", "MANAGE_VEHICLE_ISSUES"),
  createAvailabilityException
);
vehicleRoutes.patch(
  "/:vehicleId/availability-exceptions/:exceptionId",
  authenticateAccount,
  requirePermissions("UPDATE_VEHICLES", "MANAGE_VEHICLE_ISSUES"),
  updateAvailabilityException
);
vehicleRoutes.delete(
  "/:vehicleId/availability-exceptions/:exceptionId",
  authenticateAccount,
  requirePermissions("UPDATE_VEHICLES", "MANAGE_VEHICLE_ISSUES"),
  deleteAvailabilityException
);

// ── Vehicle Maintenance Logs ─────────────────────────────────────
vehicleRoutes.get(
  "/:vehicleId/maintenance",
  authenticateAccount,
  requirePermissions("READ_VEHICLES"),
  getMaintenanceLogs
);
vehicleRoutes.post(
  "/:vehicleId/maintenance",
  authenticateAccount,
  requirePermissions("UPDATE_VEHICLES", "MANAGE_VEHICLE_ISSUES"),
  createMaintenanceLog
);
vehicleRoutes.patch(
  "/:vehicleId/maintenance/:logId",
  authenticateAccount,
  requirePermissions("UPDATE_VEHICLES", "MANAGE_VEHICLE_ISSUES"),
  updateMaintenanceLog
);
vehicleRoutes.delete(
  "/:vehicleId/maintenance/:logId",
  authenticateAccount,
  requirePermissions("UPDATE_VEHICLES", "MANAGE_VEHICLE_ISSUES"),
  deleteMaintenanceLog
);

// ── Vehicle Issue Reports ────────────────────────────────────────
vehicleRoutes.get(
  "/:vehicleId/issues",
  authenticateAccount,
  requirePermissions("READ_VEHICLES"),
  getIssueReports
);
vehicleRoutes.post(
  "/:vehicleId/issues",
  authenticateAccount,
  requirePermissions("UPDATE_VEHICLES", "MANAGE_VEHICLE_ISSUES"),
  createIssueReport
);
vehicleRoutes.patch(
  "/:vehicleId/issues/:issueId",
  authenticateAccount,
  requirePermissions("UPDATE_VEHICLES", "MANAGE_VEHICLE_ISSUES"),
  updateIssueReport
);
vehicleRoutes.post(
  "/:vehicleId/issues/:issueId/resolve",
  authenticateAccount,
  requirePermissions("UPDATE_VEHICLES", "MANAGE_VEHICLE_ISSUES"),
  resolveIssueReport
);
vehicleRoutes.delete(
  "/:vehicleId/issues/:issueId",
  authenticateAccount,
  requirePermissions("UPDATE_VEHICLES", "MANAGE_VEHICLE_ISSUES"),
  deleteIssueReport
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
  .get(authenticateAccount, requirePermissions("READ_VEHICLES"), getVehicle)
  .patch(
    authenticateAccount,
    requirePermissions("UPDATE_VEHICLES"),
    updateVehicleValidatorMiddleware,
    auditLogMiddleware("Vehicle"),
    updateVehicle
  );

export default vehicleRoutes;
