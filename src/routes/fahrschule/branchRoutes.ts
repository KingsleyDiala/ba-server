import express from "express";
import {
  registerBranch,
  updateBranch,
  deleteBranch,
  getBranches,
  getBranch,
  getBranchDependencies,
} from "@/controllers/fahrschule/branchController.js";
import { authenticateAccount, requirePermissions } from "@/middleware/account-auth-middleware.js";
import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import {
  createBranchValidatorMiddleware,
  updateBranchValidatorMiddleware,
} from "@/middleware/validators/fahrschule/branchMiddleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const branchRoutes = express.Router();

const createFields = [
  "name",
  "address",
  "postcode",
  "city",
  "phone",
  "email",
  "is_active",
  "country",
  "owner_name",
  "opening_hours_weekday",
  "opening_hours_saturday",
  "opening_hours_sunday",
  "opening_hours",
  "latitude",
  "longitude",
];

const updateFields = [...createFields, "archived_at", "deleted_at"];

branchRoutes.post(
  "/",
  validateExactFields(createFields),
  createBranchValidatorMiddleware,
  authenticateAccount,
  requirePermissions("MANAGE_BRANCHES"),
  auditLogMiddleware("Branch"),
  registerBranch
);
branchRoutes.get("/", authenticateAccount, requirePermissions("READ_BRANCHES"), getBranches);

branchRoutes.get(
  "/:id/dependencies",
  authenticateAccount,
  requirePermissions("READ_BRANCHES"),
  getBranchDependencies
);

branchRoutes
  .route("/:id")
  .get(authenticateAccount, requirePermissions("READ_BRANCHES"), getBranch)
  .patch(
    authenticateAccount,
    requirePermissions("MANAGE_BRANCHES"),
    validateExactFields(updateFields),
    updateBranchValidatorMiddleware,
    auditLogMiddleware("Branch"),
    updateBranch
  )
  .delete(
    authenticateAccount,
    requirePermissions("MANAGE_BRANCHES"),
    auditLogMiddleware("Branch"),
    deleteBranch
  );

export default branchRoutes;
