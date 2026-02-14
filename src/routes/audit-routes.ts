import express from "express";
import {
  getEntityAuditLogsController,
  getAccountAuditLogsController,
  getLessonHistoryController,
  getMyAuditLogsController,
} from "../controllers/audit-controller.js";
import {
  authenticateAccount,
  authorizeAccountPermissions,
} from "../middleware/account-auth-middleware.js";
import {
  validateEntityAuditLogsRequest,
  validateAccountAuditLogsRequest,
  validateMyAuditLogsRequest,
} from "../middleware/validators/audit-validators.js";

const auditRoutes = express.Router();

/**
 * Self-service activity log (no admin permission required)
 */
auditRoutes.get(
  "/my-logs",
  authenticateAccount,
  validateMyAuditLogsRequest,
  getMyAuditLogsController
);

/**
 * Entity Audit Logs Routes
 */

// Get audit logs for a specific entity/record
auditRoutes.get(
  "/entity/:entity/:entity_id",
  authenticateAccount,
  authorizeAccountPermissions(["READ_AUDIT_LOGS"]),
  validateEntityAuditLogsRequest,
  getEntityAuditLogsController
);

// Get audit logs for a specific account
auditRoutes.get(
  "/account/:account_id",
  authenticateAccount,
  authorizeAccountPermissions(["READ_AUDIT_LOGS"]),
  validateAccountAuditLogsRequest,
  getAccountAuditLogsController
);

// Get complete lesson history (lesson changes + attendance changes)
auditRoutes.get(
  "/lesson/:lesson_id/history",
  authenticateAccount,
  authorizeAccountPermissions(["READ_AUDIT_LOGS"]),
  getLessonHistoryController
);

export default auditRoutes;
