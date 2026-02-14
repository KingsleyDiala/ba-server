/**
 * Financial Reconciliation Controller
 *
 * HTTP handlers for reconciliation endpoints.
 */

import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  runFullReconciliation,
  getReconciliationRun,
  listReconciliationRuns,
  getLatestReconciliationRun,
  getRunProgress,
  isReconciliationRunning,
  listDiscrepancies,
  getDiscrepancy,
  updateDiscrepancy,
  getDiscrepancyStats,
  getLedgerEntries,
  DiscrepancyEntityType,
  DiscrepancyStatus,
  ReconciliationTrigger,
  ReconciliationRunStatus,
} from "@/services/db/fahrschule/reconciliation/index.js";
import { BadRequestError, NotFoundError, ConflictError } from "@/middleware/appError.js";
import { getLanguageFromReq } from "@/utils/response-translation-helper.js";
import { translateSuccess } from "@/utils/translate.js";

/**
 * @desc    List discrepancies with filters
 * @route   GET /api/v1/fahrschule/reconciliation/discrepancies
 * @access  Private (Admin)
 */
export const listDiscrepanciesController: RequestHandler = asyncHandler(async (req, res, _next) => {
  const {
    entityType,
    status,
    startDate,
    endDate,
    reconciliationRunId,
    page = "1",
    pageSize = "20",
  } = req.query;

  const result = await listDiscrepancies({
    entityType: entityType as DiscrepancyEntityType | undefined,
    status: status as DiscrepancyStatus | undefined,
    startDate: startDate ? new Date(startDate as string) : undefined,
    endDate: endDate ? new Date(endDate as string) : undefined,
    reconciliationRunId: reconciliationRunId as string | undefined,
    page: parseInt(page as string, 10),
    pageSize: parseInt(pageSize as string, 10),
  });

  res.json({
    success: true,
    data: result.data,
    pagination: result.pagination,
  });
});

/**
 * @desc    Get single discrepancy details
 * @route   GET /api/v1/fahrschule/reconciliation/discrepancies/:id
 * @access  Private (Admin)
 */
export const getDiscrepancyController: RequestHandler = asyncHandler(async (req, res, _next) => {
  const { id } = req.params;

  const discrepancy = await getDiscrepancy(id);

  if (!discrepancy) {
    throw new NotFoundError("reconciliation.discrepancyNotFound");
  }

  res.json({
    success: true,
    data: discrepancy,
  });
});

/**
 * @desc    Update discrepancy status (resolve, acknowledge, etc.)
 * @route   PATCH /api/v1/fahrschule/reconciliation/discrepancies/:id
 * @access  Private (Admin)
 */
export const updateDiscrepancyController: RequestHandler = asyncHandler(async (req, res, _next) => {
  const language = getLanguageFromReq(req);
  const { id } = req.params;
  const { status, resolutionNotes } = req.body;
  const accountId = (req as any).account?.id;

  // Validate status if provided
  if (status && !Object.values(DiscrepancyStatus).includes(status)) {
    throw new BadRequestError("reconciliation.invalidStatus");
  }

  const discrepancy = await updateDiscrepancy(id, {
    status,
    resolutionNotes,
    resolvedById: accountId,
  });

  if (!discrepancy) {
    throw new NotFoundError("reconciliation.discrepancyNotFound");
  }

  res.json({
    success: true,
    message: translateSuccess("reconciliation.discrepancyUpdated", language),
    data: discrepancy,
  });
});

/**
 * @desc    Manually trigger full reconciliation
 * @route   POST /api/v1/fahrschule/reconciliation/run
 * @access  Private (Admin)
 */
export const triggerReconciliationController: RequestHandler = asyncHandler(
  async (req, res, _next) => {
    const language = getLanguageFromReq(req);
    const accountId = (req as any).account?.id;

    // Check if a reconciliation is already running
    const { running, runId: existingRunId } = await isReconciliationRunning();
    if (running) {
      throw new ConflictError("reconciliation.alreadyRunning", {
        existingRunId,
      });
    }

    // Start reconciliation (async operation)
    const run = await runFullReconciliation(ReconciliationTrigger.MANUAL, accountId);

    res.status(202).json({
      success: true,
      message: translateSuccess("reconciliation.runStarted", language),
      data: {
        runId: run.id,
        status: run.status,
        startedAt: run.started_at,
      },
    });
  }
);

/**
 * @desc    List reconciliation runs history
 * @route   GET /api/v1/fahrschule/reconciliation/runs
 * @access  Private (Admin)
 */
export const listReconciliationRunsController: RequestHandler = asyncHandler(
  async (req, res, _next) => {
    const { page = "1", pageSize = "20", status } = req.query;

    const result = await listReconciliationRuns({
      page: parseInt(page as string, 10),
      pageSize: parseInt(pageSize as string, 10),
      status: status as ReconciliationRunStatus | undefined,
    });

    res.json({
      success: true,
      data: result.data,
      pagination: result.pagination,
    });
  }
);

/**
 * @desc    Get reconciliation run details
 * @route   GET /api/v1/fahrschule/reconciliation/runs/:id
 * @access  Private (Admin)
 */
export const getReconciliationRunController: RequestHandler = asyncHandler(
  async (req, res, _next) => {
    const { id } = req.params;

    const run = await getReconciliationRun(id);

    if (!run) {
      throw new NotFoundError("reconciliation.runNotFound");
    }

    res.json({
      success: true,
      data: run,
    });
  }
);

/**
 * @desc    Get reconciliation dashboard stats
 * @route   GET /api/v1/fahrschule/reconciliation/dashboard
 * @access  Private (Admin)
 */
export const getReconciliationDashboardController: RequestHandler = asyncHandler(
  async (_req, res, _next) => {
    const [stats, latestRun] = await Promise.all([
      getDiscrepancyStats(),
      getLatestReconciliationRun(),
    ]);

    res.json({
      success: true,
      data: {
        discrepancies: stats,
        lastRun: latestRun
          ? {
              id: latestRun.id,
              status: latestRun.status,
              startedAt: latestRun.started_at,
              completedAt: latestRun.completed_at,
              entitiesChecked: latestRun.entities_checked,
              discrepanciesFound: latestRun.discrepancies_found,
              triggeredBy: latestRun.triggered_by,
            }
          : null,
      },
    });
  }
);

/**
 * @desc    Get pending discrepancy count (for navigation badge)
 * @route   GET /api/v1/fahrschule/reconciliation/discrepancies/pending-count
 * @access  Private (Admin)
 */
export const getPendingDiscrepancyCountController: RequestHandler = asyncHandler(
  async (_req, res, _next) => {
    const stats = await getDiscrepancyStats();

    res.json({
      success: true,
      data: {
        count: stats.pending,
      },
    });
  }
);

/**
 * @desc    Get reconciliation run progress (for polling)
 * @route   GET /api/v1/fahrschule/reconciliation/runs/:id/progress
 * @access  Private (Admin)
 */
export const getRunProgressController: RequestHandler = asyncHandler(async (req, res, _next) => {
  const { id } = req.params;

  const progress = await getRunProgress(id);

  if (!progress) {
    throw new NotFoundError("reconciliation.runNotFound");
  }

  res.json({
    success: true,
    data: progress,
  });
});

/**
 * @desc    Get financial ledger entries for a student or benefactor
 * @route   GET /api/v1/fahrschule/reconciliation/ledger/:entityType/:entityId
 * @access  Private (Admin, relevant entity access)
 */
export const getLedgerEntriesController: RequestHandler = asyncHandler(async (req, res, _next) => {
  const { entityType, entityId } = req.params;
  const { limit = "50", offset = "0", startDate, endDate } = req.query;

  // Validate entity type
  if (entityType !== "student" && entityType !== "benefactor") {
    throw new BadRequestError("reconciliation.invalidEntityType");
  }

  const entries = await getLedgerEntries(entityType as "student" | "benefactor", entityId, {
    limit: parseInt(limit as string, 10),
    offset: parseInt(offset as string, 10),
    startDate: startDate ? new Date(startDate as string) : undefined,
    endDate: endDate ? new Date(endDate as string) : undefined,
  });

  res.json({
    success: true,
    data: entries,
  });
});
