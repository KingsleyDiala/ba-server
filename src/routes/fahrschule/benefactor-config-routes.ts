import { Router } from "express";
import {
  getStudentBenefactorConfigsController,
  getStudentBenefactorConfigController,
  createStudentBenefactorConfigController,
  updateStudentBenefactorConfigController,
  deleteStudentBenefactorConfigController,
  calculateBenefactorCoverageController,
} from "@/controllers/fahrschule/benefactor-config-controller.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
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
  getStudentBenefactorConfigsController
);

// Create a benefactor config for a student
studentBenefactorConfigRoutes.post(
  "/benefactor-configs",
  authenticateAccount,
  createBenefactorConfigValidatorMiddleware,
  auditLogMiddleware("student_benefactor_configs"),
  createStudentBenefactorConfigController
);

// Calculate benefactor coverage for a student
studentBenefactorConfigRoutes.post(
  "/calculate-coverage",
  authenticateAccount,
  calculateCoverageValidatorMiddleware,
  calculateBenefactorCoverageController
);

// Routes for direct access to benefactor configs
const benefactorConfigRoutes = Router();

// Get single benefactor config
benefactorConfigRoutes.get("/:id", authenticateAccount, getStudentBenefactorConfigController);

// Update benefactor config
benefactorConfigRoutes.put(
  "/:id",
  authenticateAccount,
  updateBenefactorConfigValidatorMiddleware,
  auditLogMiddleware("student_benefactor_configs"),
  updateStudentBenefactorConfigController
);

// Delete benefactor config
benefactorConfigRoutes.delete(
  "/:id",
  authenticateAccount,
  auditLogMiddleware("student_benefactor_configs"),
  deleteStudentBenefactorConfigController
);

export { studentBenefactorConfigRoutes, benefactorConfigRoutes };
