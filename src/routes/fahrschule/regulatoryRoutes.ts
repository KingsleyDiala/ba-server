/**
 * Regulatory Routes
 *
 * Routes for German driving school regulatory data (FahrschAusbO, FeV):
 * - GET /students/:studentId/classes/:classId/grundstoff-status
 * - GET /students/:studentId/classes/:classId/theory-eligibility
 * - GET /students/:studentId/classes/:classId/practical-eligibility
 * - GET /students/:studentId/classes/:classId/regulatory-status
 * - GET /classes/:className/inclusions
 */

import express from "express";
import {
  getGrundstoffStatus,
  getTheoryEligibility,
  getPracticalEligibility,
  getRegulatoryStatus,
  getClassInclusions,
  getB197Status,
  getDClassDynamicRequirements,
  getTrainingCompletion,
} from "@/controllers/fahrschule/regulatoryController.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";

const regulatoryRoutes = express.Router({ mergeParams: true });

// ============================================================================
// Student + Class Regulatory Endpoints
// ============================================================================

// GET /students/:studentId/classes/:classId/grundstoff-status
regulatoryRoutes.get(
  "/students/:studentId/classes/:classId/grundstoff-status",
  authenticateAccount,
  getGrundstoffStatus
);

// GET /students/:studentId/classes/:classId/theory-eligibility
regulatoryRoutes.get(
  "/students/:studentId/classes/:classId/theory-eligibility",
  authenticateAccount,
  getTheoryEligibility
);

// GET /students/:studentId/classes/:classId/practical-eligibility
regulatoryRoutes.get(
  "/students/:studentId/classes/:classId/practical-eligibility",
  authenticateAccount,
  getPracticalEligibility
);

// GET /students/:studentId/classes/:classId/regulatory-status
regulatoryRoutes.get(
  "/students/:studentId/classes/:classId/regulatory-status",
  authenticateAccount,
  getRegulatoryStatus
);

// ============================================================================
// B197 / D-Class / Training Completion
// ============================================================================

// GET /students/:studentId/classes/:classId/b197-status
regulatoryRoutes.get(
  "/students/:studentId/classes/:classId/b197-status",
  authenticateAccount,
  getB197Status
);

// GET /students/:studentId/classes/:className/d-class-requirements
regulatoryRoutes.get(
  "/students/:studentId/classes/:className/d-class-requirements",
  authenticateAccount,
  getDClassDynamicRequirements
);

// GET /students/:studentId/classes/:classId/training-completion
regulatoryRoutes.get(
  "/students/:studentId/classes/:classId/training-completion",
  authenticateAccount,
  getTrainingCompletion
);

// ============================================================================
// Class Inclusions (no student context needed)
// ============================================================================

// GET /classes/:className/inclusions
regulatoryRoutes.get("/classes/:className/inclusions", authenticateAccount, getClassInclusions);

export default regulatoryRoutes;
