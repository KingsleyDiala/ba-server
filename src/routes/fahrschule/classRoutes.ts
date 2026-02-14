import express from "express";
import {
  registerClass,
  updateClass,
  deleteClass,
  getClasses,
  getClass,
} from "@/controllers/fahrschule/classController.js";
import { authenticateAccount, requirePermissions } from "@/middleware/account-auth-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";
import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import {
  createClassValidatorMiddleware,
  updateClassValidatorMiddleware,
  deleteClassValidatorMiddleware,
} from "@/middleware/validators/fahrschule/classMiddleware.js";

const classRoutes = express.Router();

const createFields = ["name", "description", "category", "is_active"];
const updateFields = [...createFields, "deleted_at", "archived_at"];

classRoutes.post(
  "/",
  validateExactFields(createFields),
  createClassValidatorMiddleware,
  authenticateAccount,
  requirePermissions("MANAGE_FAHRSCHULE"),
  auditLogMiddleware("Class"),
  registerClass
);
classRoutes.get("/", authenticateAccount, requirePermissions("READ_FAHRSCHULE"), getClasses);
classRoutes.delete(
  "/",
  validateExactFields(["ids"]),
  deleteClassValidatorMiddleware,
  authenticateAccount,
  requirePermissions("MANAGE_FAHRSCHULE"),
  auditLogMiddleware("Class"),
  deleteClass
);
classRoutes
  .route("/:id")
  .get(authenticateAccount, requirePermissions("READ_FAHRSCHULE"), getClass)
  .patch(
    authenticateAccount,
    requirePermissions("MANAGE_FAHRSCHULE"),
    validateExactFields(updateFields),
    updateClassValidatorMiddleware,
    auditLogMiddleware("Class"),
    updateClass
  );

export default classRoutes;
