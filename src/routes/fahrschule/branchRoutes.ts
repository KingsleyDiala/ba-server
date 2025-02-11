import express from "express";
import {
  registerBranch,
  updateBranch,
  deleteBranch,
  getBranches,
  getBranch,
} from "../../controllers/fahrschule/branchController.js";
import { protect } from "../../middleware/authMiddleware.js";
import validateExactFields from "../../middleware/validators/fahrschule/validateExactFields.js";
import {
  createBranchValidatorMiddleware,
  updateBranchValidatorMiddleware,
} from "../../middleware/validators/fahrschule/branchMiddleware.js";

const branchRoutes = express.Router();

const createFields = [
  "name",
  "address",
  "postcode",
  "city",
  "is_active",
  "country",
];

const updateFields = [...createFields, "archived_at", "deleted_at"];

branchRoutes.post(
  "/",
  validateExactFields(createFields),
  createBranchValidatorMiddleware,
  protect,
  registerBranch
);
branchRoutes.get("/", protect, getBranches);
branchRoutes.post(
  "/delete",
  validateExactFields(["id"]),
  protect,
  deleteBranch
);
branchRoutes
  .route("/:id")
  .get(protect, getBranch)
  .patch(
    protect,
    validateExactFields(updateFields),
    updateBranchValidatorMiddleware,
    updateBranch
  );

export default branchRoutes;
