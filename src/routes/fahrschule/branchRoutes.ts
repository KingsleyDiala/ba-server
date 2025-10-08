import express from "express";
import {
  registerBranch,
  updateBranch,
  deleteBranch,
  getBranches,
  getBranch,
} from "@/controllers/fahrschule/branchController.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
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
];

const updateFields = [...createFields, "archived_at", "deleted_at"];

branchRoutes.post(
  "/",
  validateExactFields(createFields),
  createBranchValidatorMiddleware,
  authenticateAccount,
  auditLogMiddleware("Branch"),
  registerBranch
);
branchRoutes.get("/", authenticateAccount, getBranches);
branchRoutes.delete(
  "/",
  validateExactFields(["id"]),
  authenticateAccount,
  auditLogMiddleware("Branch"),
  deleteBranch
);
branchRoutes
  .route("/:id")
  .get(authenticateAccount, getBranch)
  .patch(
    authenticateAccount,
    validateExactFields(updateFields),
    updateBranchValidatorMiddleware,
    auditLogMiddleware("Branch"),
    updateBranch
  );

export default branchRoutes;
