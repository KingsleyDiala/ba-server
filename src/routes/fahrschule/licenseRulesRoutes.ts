/**
 * License Rules Routes
 *
 * Admin routes for managing license prerequisites and credit rules:
 * - GET/POST   /license-rules/prerequisites
 * - GET/PATCH/DELETE /license-rules/prerequisites/:id
 * - GET        /license-rules/classes/:classId/prerequisites
 * - GET/POST   /license-rules/credit-rules
 * - GET/PATCH/DELETE /license-rules/credit-rules/:id
 * - GET        /license-rules/transitions/:sourceClassId/:targetClassId
 * - POST       /license-rules/import-defaults
 */

import express from "express";
import {
  getPrerequisites,
  getPrerequisiteById,
  getPrerequisitesForClass,
  createPrerequisite,
  updatePrerequisite,
  deletePrerequisite,
  getCreditRules,
  getCreditRuleById,
  getCreditRulesForTransition,
  createCreditRule,
  updateCreditRule,
  deleteCreditRule,
  importDefaults,
} from "@/controllers/fahrschule/licenseRulesController.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const licenseRulesRoutes = express.Router();

// ============================================================================
// Prerequisites
// ============================================================================

// GET /license-rules/prerequisites
licenseRulesRoutes.get("/prerequisites", authenticateAccount, getPrerequisites);

// GET /license-rules/prerequisites/:id
licenseRulesRoutes.get("/prerequisites/:id", authenticateAccount, getPrerequisiteById);

// GET /license-rules/classes/:classId/prerequisites
licenseRulesRoutes.get(
  "/classes/:classId/prerequisites",
  authenticateAccount,
  getPrerequisitesForClass
);

// POST /license-rules/prerequisites
licenseRulesRoutes.post(
  "/prerequisites",
  authenticateAccount,
  auditLogMiddleware("LicensePrerequisite"),
  createPrerequisite
);

// PATCH /license-rules/prerequisites/:id
licenseRulesRoutes.patch(
  "/prerequisites/:id",
  authenticateAccount,
  auditLogMiddleware("LicensePrerequisite"),
  updatePrerequisite
);

// DELETE /license-rules/prerequisites/:id
licenseRulesRoutes.delete(
  "/prerequisites/:id",
  authenticateAccount,
  auditLogMiddleware("LicensePrerequisite"),
  deletePrerequisite
);

// ============================================================================
// Credit Rules
// ============================================================================

// GET /license-rules/credit-rules
licenseRulesRoutes.get("/credit-rules", authenticateAccount, getCreditRules);

// GET /license-rules/credit-rules/:id
licenseRulesRoutes.get("/credit-rules/:id", authenticateAccount, getCreditRuleById);

// GET /license-rules/transitions/:sourceClassId/:targetClassId
licenseRulesRoutes.get(
  "/transitions/:sourceClassId/:targetClassId",
  authenticateAccount,
  getCreditRulesForTransition
);

// POST /license-rules/credit-rules
licenseRulesRoutes.post(
  "/credit-rules",
  authenticateAccount,
  auditLogMiddleware("LicenseCreditRule"),
  createCreditRule
);

// PATCH /license-rules/credit-rules/:id
licenseRulesRoutes.patch(
  "/credit-rules/:id",
  authenticateAccount,
  auditLogMiddleware("LicenseCreditRule"),
  updateCreditRule
);

// DELETE /license-rules/credit-rules/:id
licenseRulesRoutes.delete(
  "/credit-rules/:id",
  authenticateAccount,
  auditLogMiddleware("LicenseCreditRule"),
  deleteCreditRule
);

// ============================================================================
// Bulk Operations
// ============================================================================

// POST /license-rules/import-defaults
licenseRulesRoutes.post(
  "/import-defaults",
  authenticateAccount,
  auditLogMiddleware("LicensePrerequisite"),
  importDefaults
);

export default licenseRulesRoutes;
