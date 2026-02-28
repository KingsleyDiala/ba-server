import { Router } from "express";
import {
  getStudentBenefactorConfigsController,
  getStudentBenefactorConfigController,
  createStudentBenefactorConfigController,
  updateStudentBenefactorConfigController,
  deleteStudentBenefactorConfigController,
  calculateBenefactorCoverageController,
} from "@/controllers/fahrschule/benefactor-config-controller.js";
import { authenticateAccount, requirePermissions } from "@/middleware/account-auth-middleware.js";
import {
  createBenefactorConfigValidatorMiddleware,
  updateBenefactorConfigValidatorMiddleware,
  calculateCoverageValidatorMiddleware,
} from "@/middleware/validators/fahrschule/benefactor-config-validation-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

// Routes for student-based access (nested under /students/:studentId)
const studentBenefactorConfigRoutes = Router({ mergeParams: true });

// Get all benefactor configs for a student
studentBenefactorConfigRoutes.get(
  "/benefactor-configs",
  authenticateAccount,
  requirePermissions("READ_STUDENTS"),
  getStudentBenefactorConfigsController
);

// Create a benefactor config for a student
studentBenefactorConfigRoutes.post(
  "/benefactor-configs",
  authenticateAccount,
  requirePermissions("UPDATE_STUDENTS"),
  createBenefactorConfigValidatorMiddleware,
  auditLogMiddleware("student_benefactor_configs"),
  createStudentBenefactorConfigController
);

// Calculate benefactor coverage for a student
studentBenefactorConfigRoutes.post(
  "/calculate-coverage",
  authenticateAccount,
  requirePermissions("READ_STUDENTS"),
  calculateCoverageValidatorMiddleware,
  calculateBenefactorCoverageController
);

// Routes for direct access to benefactor configs
const benefactorConfigRoutes = Router();

// Get single benefactor config
benefactorConfigRoutes.get(
  "/:id",
  authenticateAccount,
  requirePermissions("READ_STUDENTS"),
  getStudentBenefactorConfigController
);

// Update benefactor config
benefactorConfigRoutes.put(
  "/:id",
  authenticateAccount,
  requirePermissions("UPDATE_STUDENTS"),
  updateBenefactorConfigValidatorMiddleware,
  auditLogMiddleware("student_benefactor_configs"),
  updateStudentBenefactorConfigController
);

// Delete benefactor config
benefactorConfigRoutes.delete(
  "/:id",
  authenticateAccount,
  requirePermissions("DELETE_STUDENTS"),
  auditLogMiddleware("student_benefactor_configs"),
  deleteStudentBenefactorConfigController
);

export { studentBenefactorConfigRoutes, benefactorConfigRoutes };
