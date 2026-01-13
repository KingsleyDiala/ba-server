/**
 * Financial Reconciliation Routes
 *
 * API routes for the reconciliation system.
 */

import express from "express";
import { authenticateAccount, requireRoles } from "@/middleware/account-auth-middleware.js";
import {
  listDiscrepanciesController,
  getDiscrepancyController,
  updateDiscrepancyController,
  triggerReconciliationController,
  listReconciliationRunsController,
  getReconciliationRunController,
  getReconciliationDashboardController,
  getPendingDiscrepancyCountController,
  getRunProgressController,
  getLedgerEntriesController,
} from "@/controllers/fahrschule/reconciliationController.js";

const router = express.Router();

// All routes require authentication and admin/manager access
router.use(authenticateAccount);
router.use(requireRoles("ADMIN", "MANAGER", "OWNER"));

/**
 * Dashboard route - get overview stats
 * GET /api/v1/fahrschule/reconciliation/dashboard
 */
router.get("/dashboard", getReconciliationDashboardController);

/**
 * Discrepancy routes
 */
// GET /api/v1/fahrschule/reconciliation/discrepancies
router.get("/discrepancies", listDiscrepanciesController);

// GET /api/v1/fahrschule/reconciliation/discrepancies/pending-count (must be before :id)
router.get("/discrepancies/pending-count", getPendingDiscrepancyCountController);

// GET /api/v1/fahrschule/reconciliation/discrepancies/:id
router.get("/discrepancies/:id", getDiscrepancyController);

// PATCH /api/v1/fahrschule/reconciliation/discrepancies/:id
router.patch("/discrepancies/:id", updateDiscrepancyController);

/**
 * Reconciliation run routes
 */
// POST /api/v1/fahrschule/reconciliation/run - Trigger manual reconciliation
router.post("/run", triggerReconciliationController);

// GET /api/v1/fahrschule/reconciliation/runs - List runs
router.get("/runs", listReconciliationRunsController);

// GET /api/v1/fahrschule/reconciliation/runs/:id/progress - Get run progress (must be before :id)
router.get("/runs/:id/progress", getRunProgressController);

// GET /api/v1/fahrschule/reconciliation/runs/:id - Get run details
router.get("/runs/:id", getReconciliationRunController);

/**
 * Ledger routes - Financial transaction history
 */
// GET /api/v1/fahrschule/reconciliation/ledger/:entityType/:entityId
router.get("/ledger/:entityType/:entityId", getLedgerEntriesController);

export default router;
