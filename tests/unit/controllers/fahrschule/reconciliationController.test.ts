/**
 * Reconciliation Controller Unit Tests
 *
 * Tests for financial reconciliation HTTP handlers:
 * - List and get discrepancies
 * - Update discrepancy status
 * - Trigger reconciliation runs
 * - View reconciliation history
 * - Dashboard stats
 * - Ledger entries
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock reconciliation service
const mockListDiscrepancies = jest.fn();
const mockGetDiscrepancy = jest.fn();
const mockUpdateDiscrepancy = jest.fn();
const mockRunFullReconciliation = jest.fn();
const mockGetReconciliationRun = jest.fn();
const mockListReconciliationRuns = jest.fn();
const mockGetLatestReconciliationRun = jest.fn();
const mockGetRunProgress = jest.fn();
const mockIsReconciliationRunning = jest.fn();
const mockGetDiscrepancyStats = jest.fn();
const mockGetLedgerEntries = jest.fn();

jest.unstable_mockModule("@/services/db/fahrschule/reconciliation/index.js", () => ({
  __esModule: true,
  listDiscrepancies: mockListDiscrepancies,
  getDiscrepancy: mockGetDiscrepancy,
  updateDiscrepancy: mockUpdateDiscrepancy,
  runFullReconciliation: mockRunFullReconciliation,
  getReconciliationRun: mockGetReconciliationRun,
  listReconciliationRuns: mockListReconciliationRuns,
  getLatestReconciliationRun: mockGetLatestReconciliationRun,
  getRunProgress: mockGetRunProgress,
  isReconciliationRunning: mockIsReconciliationRunning,
  getDiscrepancyStats: mockGetDiscrepancyStats,
  getLedgerEntries: mockGetLedgerEntries,
  DiscrepancyEntityType: {
    STUDENT: "STUDENT",
    BENEFACTOR: "BENEFACTOR",
  },
  DiscrepancyStatus: {
    PENDING: "PENDING",
    ACKNOWLEDGED: "ACKNOWLEDGED",
    RESOLVED: "RESOLVED",
    IGNORED: "IGNORED",
  },
  ReconciliationTrigger: {
    MANUAL: "MANUAL",
    SCHEDULED: "SCHEDULED",
  },
  ReconciliationRunStatus: {
    RUNNING: "RUNNING",
    COMPLETED: "COMPLETED",
    FAILED: "FAILED",
  },
}));

// Mock app errors
jest.unstable_mockModule("@/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
  NotFoundError: class NotFoundError extends Error {
    statusCode = 404;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
  ConflictError: class ConflictError extends Error {
    statusCode = 409;
    details?: Record<string, any>;
    constructor(message: string, details?: Record<string, any>) {
      super(message);
      this.name = "ConflictError";
      this.details = details;
    }
  },
}));

// Mock translation helpers
jest.unstable_mockModule("@/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
}));

jest.unstable_mockModule("@/utils/translate.js", () => ({
  __esModule: true,
  translateSuccess: jest.fn((key, _lang) => {
    const messages: Record<string, string> = {
      "reconciliation.discrepancyUpdated": "Discrepancy updated successfully",
      "reconciliation.runStarted": "Reconciliation run started",
    };
    return messages[key] || key;
  }),
}));

describe("Reconciliation Controller Tests", () => {
  let listDiscrepanciesController: any;
  let getDiscrepancyController: any;
  let updateDiscrepancyController: any;
  let triggerReconciliationController: any;
  let listReconciliationRunsController: any;
  let getReconciliationRunController: any;
  let getReconciliationDashboardController: any;
  let getPendingDiscrepancyCountController: any;
  let getRunProgressController: any;
  let getLedgerEntriesController: any;

  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeAll(async () => {
    const controller = await import("../../../../src/controllers/fahrschule/reconciliationController.js");
    listDiscrepanciesController = controller.listDiscrepanciesController;
    getDiscrepancyController = controller.getDiscrepancyController;
    updateDiscrepancyController = controller.updateDiscrepancyController;
    triggerReconciliationController = controller.triggerReconciliationController;
    listReconciliationRunsController = controller.listReconciliationRunsController;
    getReconciliationRunController = controller.getReconciliationRunController;
    getReconciliationDashboardController = controller.getReconciliationDashboardController;
    getPendingDiscrepancyCountController = controller.getPendingDiscrepancyCountController;
    getRunProgressController = controller.getRunProgressController;
    getLedgerEntriesController = controller.getLedgerEntriesController;
  });

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      account: { id: "account-123" },
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("listDiscrepanciesController", () => {
    const mockDiscrepanciesData = {
      data: [
        {
          id: "disc-1",
          entity_type: "STUDENT",
          entity_id: "student-1",
          discrepancy_type: "BALANCE_MISMATCH",
          expected_value: "100.00",
          actual_value: "90.00",
          difference: "10.00",
          status: "PENDING",
          created_at: new Date(),
        },
      ],
      pagination: { page: 1, pageSize: 20, total: 1 },
    };

    it("should list discrepancies with default pagination", async () => {
      mockListDiscrepancies.mockResolvedValue(mockDiscrepanciesData);

      await listDiscrepanciesController(mockReq, mockRes, mockNext);

      expect(mockListDiscrepancies).toHaveBeenCalledWith({
        entityType: undefined,
        status: undefined,
        startDate: undefined,
        endDate: undefined,
        reconciliationRunId: undefined,
        page: 1,
        pageSize: 20,
      });
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockDiscrepanciesData.data,
        pagination: mockDiscrepanciesData.pagination,
      });
    });

    it("should filter discrepancies by entity type", async () => {
      mockReq.query = { entityType: "STUDENT" };
      mockListDiscrepancies.mockResolvedValue(mockDiscrepanciesData);

      await listDiscrepanciesController(mockReq, mockRes, mockNext);

      expect(mockListDiscrepancies).toHaveBeenCalledWith(
        expect.objectContaining({
          entityType: "STUDENT",
        })
      );
    });

    it("should filter discrepancies by status", async () => {
      mockReq.query = { status: "PENDING" };
      mockListDiscrepancies.mockResolvedValue(mockDiscrepanciesData);

      await listDiscrepanciesController(mockReq, mockRes, mockNext);

      expect(mockListDiscrepancies).toHaveBeenCalledWith(
        expect.objectContaining({
          status: "PENDING",
        })
      );
    });

    it("should filter discrepancies by date range", async () => {
      mockReq.query = {
        startDate: "2024-01-01",
        endDate: "2024-12-31",
      };
      mockListDiscrepancies.mockResolvedValue(mockDiscrepanciesData);

      await listDiscrepanciesController(mockReq, mockRes, mockNext);

      expect(mockListDiscrepancies).toHaveBeenCalledWith(
        expect.objectContaining({
          startDate: expect.any(Date),
          endDate: expect.any(Date),
        })
      );
    });

    it("should support custom pagination", async () => {
      mockReq.query = { page: "2", pageSize: "50" };
      mockListDiscrepancies.mockResolvedValue(mockDiscrepanciesData);

      await listDiscrepanciesController(mockReq, mockRes, mockNext);

      expect(mockListDiscrepancies).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 2,
          pageSize: 50,
        })
      );
    });
  });

  describe("getDiscrepancyController", () => {
    const mockDiscrepancy = {
      id: "disc-123",
      entity_type: "STUDENT",
      entity_id: "student-1",
      discrepancy_type: "BALANCE_MISMATCH",
      status: "PENDING",
    };

    it("should get a single discrepancy by ID", async () => {
      mockReq.params = { id: "disc-123" };
      mockGetDiscrepancy.mockResolvedValue(mockDiscrepancy);

      await getDiscrepancyController(mockReq, mockRes, mockNext);

      expect(mockGetDiscrepancy).toHaveBeenCalledWith("disc-123");
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockDiscrepancy,
      });
    });

    it("should throw NotFoundError when discrepancy not found", async () => {
      mockReq.params = { id: "non-existent" };
      mockGetDiscrepancy.mockResolvedValue(null);

      await expect(getDiscrepancyController(mockReq, mockRes, mockNext)).rejects.toThrow(
        "reconciliation.discrepancyNotFound"
      );
    });
  });

  describe("updateDiscrepancyController", () => {
    const mockUpdatedDiscrepancy = {
      id: "disc-123",
      status: "RESOLVED",
      resolution_notes: "Corrected manually",
      resolved_at: new Date(),
    };

    it("should update discrepancy status", async () => {
      mockReq.params = { id: "disc-123" };
      mockReq.body = { status: "RESOLVED", resolutionNotes: "Corrected manually" };
      mockUpdateDiscrepancy.mockResolvedValue(mockUpdatedDiscrepancy);

      await updateDiscrepancyController(mockReq, mockRes, mockNext);

      expect(mockUpdateDiscrepancy).toHaveBeenCalledWith("disc-123", {
        status: "RESOLVED",
        resolutionNotes: "Corrected manually",
        resolvedById: "account-123",
      });
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Discrepancy updated successfully",
        data: mockUpdatedDiscrepancy,
      });
    });

    it("should throw BadRequestError for invalid status", async () => {
      mockReq.params = { id: "disc-123" };
      mockReq.body = { status: "INVALID_STATUS" };

      await expect(updateDiscrepancyController(mockReq, mockRes, mockNext)).rejects.toThrow(
        "reconciliation.invalidStatus"
      );
    });

    it("should throw NotFoundError when discrepancy not found", async () => {
      mockReq.params = { id: "non-existent" };
      mockReq.body = { status: "RESOLVED" };
      mockUpdateDiscrepancy.mockResolvedValue(null);

      await expect(updateDiscrepancyController(mockReq, mockRes, mockNext)).rejects.toThrow(
        "reconciliation.discrepancyNotFound"
      );
    });
  });

  describe("triggerReconciliationController", () => {
    const mockRun = {
      id: "run-123",
      status: "RUNNING",
      started_at: new Date(),
    };

    it("should start a new reconciliation run", async () => {
      mockIsReconciliationRunning.mockResolvedValue({ running: false });
      mockRunFullReconciliation.mockResolvedValue(mockRun);

      await triggerReconciliationController(mockReq, mockRes, mockNext);

      expect(mockIsReconciliationRunning).toHaveBeenCalled();
      expect(mockRunFullReconciliation).toHaveBeenCalledWith("MANUAL", "account-123");
      expect(mockRes.status).toHaveBeenCalledWith(202);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Reconciliation run started",
        data: {
          runId: mockRun.id,
          status: mockRun.status,
          startedAt: mockRun.started_at,
        },
      });
    });

    it("should throw ConflictError when reconciliation is already running", async () => {
      mockIsReconciliationRunning.mockResolvedValue({ running: true, runId: "existing-run" });

      await expect(triggerReconciliationController(mockReq, mockRes, mockNext)).rejects.toThrow(
        "reconciliation.alreadyRunning"
      );
    });
  });

  describe("listReconciliationRunsController", () => {
    const mockRunsData = {
      data: [
        {
          id: "run-1",
          status: "COMPLETED",
          started_at: new Date(),
          completed_at: new Date(),
          entities_checked: 100,
          discrepancies_found: 5,
        },
      ],
      pagination: { page: 1, pageSize: 20, total: 1 },
    };

    it("should list reconciliation runs", async () => {
      mockListReconciliationRuns.mockResolvedValue(mockRunsData);

      await listReconciliationRunsController(mockReq, mockRes, mockNext);

      expect(mockListReconciliationRuns).toHaveBeenCalledWith({
        page: 1,
        pageSize: 20,
        status: undefined,
      });
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockRunsData.data,
        pagination: mockRunsData.pagination,
      });
    });

    it("should filter runs by status", async () => {
      mockReq.query = { status: "COMPLETED" };
      mockListReconciliationRuns.mockResolvedValue(mockRunsData);

      await listReconciliationRunsController(mockReq, mockRes, mockNext);

      expect(mockListReconciliationRuns).toHaveBeenCalledWith(
        expect.objectContaining({
          status: "COMPLETED",
        })
      );
    });
  });

  describe("getReconciliationRunController", () => {
    const mockRun = {
      id: "run-123",
      status: "COMPLETED",
      started_at: new Date(),
      completed_at: new Date(),
      entities_checked: 50,
      discrepancies_found: 3,
    };

    it("should get a single reconciliation run", async () => {
      mockReq.params = { id: "run-123" };
      mockGetReconciliationRun.mockResolvedValue(mockRun);

      await getReconciliationRunController(mockReq, mockRes, mockNext);

      expect(mockGetReconciliationRun).toHaveBeenCalledWith("run-123");
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockRun,
      });
    });

    it("should throw NotFoundError when run not found", async () => {
      mockReq.params = { id: "non-existent" };
      mockGetReconciliationRun.mockResolvedValue(null);

      await expect(getReconciliationRunController(mockReq, mockRes, mockNext)).rejects.toThrow(
        "reconciliation.runNotFound"
      );
    });
  });

  describe("getReconciliationDashboardController", () => {
    const mockStats = {
      pending: 5,
      acknowledged: 2,
      resolved: 10,
      ignored: 1,
      total: 18,
    };

    const mockLatestRun = {
      id: "run-123",
      status: "COMPLETED",
      started_at: new Date(),
      completed_at: new Date(),
      entities_checked: 100,
      discrepancies_found: 5,
      triggered_by: "MANUAL",
    };

    it("should get dashboard stats and latest run", async () => {
      mockGetDiscrepancyStats.mockResolvedValue(mockStats);
      mockGetLatestReconciliationRun.mockResolvedValue(mockLatestRun);

      await getReconciliationDashboardController(mockReq, mockRes, mockNext);

      expect(mockGetDiscrepancyStats).toHaveBeenCalled();
      expect(mockGetLatestReconciliationRun).toHaveBeenCalled();
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: {
          discrepancies: mockStats,
          lastRun: {
            id: mockLatestRun.id,
            status: mockLatestRun.status,
            startedAt: mockLatestRun.started_at,
            completedAt: mockLatestRun.completed_at,
            entitiesChecked: mockLatestRun.entities_checked,
            discrepanciesFound: mockLatestRun.discrepancies_found,
            triggeredBy: mockLatestRun.triggered_by,
          },
        },
      });
    });

    it("should handle no latest run", async () => {
      mockGetDiscrepancyStats.mockResolvedValue(mockStats);
      mockGetLatestReconciliationRun.mockResolvedValue(null);

      await getReconciliationDashboardController(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: {
          discrepancies: mockStats,
          lastRun: null,
        },
      });
    });
  });

  describe("getPendingDiscrepancyCountController", () => {
    it("should get pending discrepancy count", async () => {
      mockGetDiscrepancyStats.mockResolvedValue({ pending: 7 });

      await getPendingDiscrepancyCountController(mockReq, mockRes, mockNext);

      expect(mockGetDiscrepancyStats).toHaveBeenCalled();
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: { count: 7 },
      });
    });
  });

  describe("getRunProgressController", () => {
    const mockProgress = {
      status: "RUNNING",
      progress_percent: 45,
      current_step: "Checking benefactors",
      entities_processed: 45,
      total_entities: 100,
    };

    it("should get run progress", async () => {
      mockReq.params = { id: "run-123" };
      mockGetRunProgress.mockResolvedValue(mockProgress);

      await getRunProgressController(mockReq, mockRes, mockNext);

      expect(mockGetRunProgress).toHaveBeenCalledWith("run-123");
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockProgress,
      });
    });

    it("should throw NotFoundError when run not found", async () => {
      mockReq.params = { id: "non-existent" };
      mockGetRunProgress.mockResolvedValue(null);

      await expect(getRunProgressController(mockReq, mockRes, mockNext)).rejects.toThrow(
        "reconciliation.runNotFound"
      );
    });
  });

  describe("getLedgerEntriesController", () => {
    const mockEntries = [
      {
        id: "entry-1",
        type: "INVOICE",
        amount: "100.00",
        description: "Invoice #001",
        created_at: new Date(),
      },
      {
        id: "entry-2",
        type: "PAYMENT",
        amount: "-50.00",
        description: "Payment received",
        created_at: new Date(),
      },
    ];

    it("should get ledger entries for a student", async () => {
      mockReq.params = { entityType: "student", entityId: "student-123" };
      mockGetLedgerEntries.mockResolvedValue(mockEntries);

      await getLedgerEntriesController(mockReq, mockRes, mockNext);

      expect(mockGetLedgerEntries).toHaveBeenCalledWith("student", "student-123", {
        limit: 50,
        offset: 0,
        startDate: undefined,
        endDate: undefined,
      });
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockEntries,
      });
    });

    it("should get ledger entries for a benefactor", async () => {
      mockReq.params = { entityType: "benefactor", entityId: "benefactor-123" };
      mockGetLedgerEntries.mockResolvedValue(mockEntries);

      await getLedgerEntriesController(mockReq, mockRes, mockNext);

      expect(mockGetLedgerEntries).toHaveBeenCalledWith("benefactor", "benefactor-123", {
        limit: 50,
        offset: 0,
        startDate: undefined,
        endDate: undefined,
      });
    });

    it("should support pagination parameters", async () => {
      mockReq.params = { entityType: "student", entityId: "student-123" };
      mockReq.query = { limit: "100", offset: "50" };
      mockGetLedgerEntries.mockResolvedValue(mockEntries);

      await getLedgerEntriesController(mockReq, mockRes, mockNext);

      expect(mockGetLedgerEntries).toHaveBeenCalledWith("student", "student-123", {
        limit: 100,
        offset: 50,
        startDate: undefined,
        endDate: undefined,
      });
    });

    it("should support date range filters", async () => {
      mockReq.params = { entityType: "student", entityId: "student-123" };
      mockReq.query = { startDate: "2024-01-01", endDate: "2024-12-31" };
      mockGetLedgerEntries.mockResolvedValue(mockEntries);

      await getLedgerEntriesController(mockReq, mockRes, mockNext);

      expect(mockGetLedgerEntries).toHaveBeenCalledWith("student", "student-123", {
        limit: 50,
        offset: 0,
        startDate: expect.any(Date),
        endDate: expect.any(Date),
      });
    });

    it("should throw BadRequestError for invalid entity type", async () => {
      mockReq.params = { entityType: "invalid", entityId: "id-123" };

      await expect(getLedgerEntriesController(mockReq, mockRes, mockNext)).rejects.toThrow(
        "reconciliation.invalidEntityType"
      );
    });
  });
});
