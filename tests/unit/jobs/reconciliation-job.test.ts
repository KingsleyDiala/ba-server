import { jest, describe, it, expect, beforeAll, beforeEach, afterEach } from "@jest/globals";
import { ReconciliationTrigger, ReconciliationStatus } from "@prisma/client";

// ============================================================================
// Reconciliation Job Tests
// Tests for periodic financial reconciliation
// ============================================================================

// Mock reconciliation service
const mockRunFullReconciliation = jest.fn();
const mockGetReconciliationRun = jest.fn();

jest.unstable_mockModule("../../../src/services/db/fahrschule/reconciliation/index.js", () => ({
  __esModule: true,
  runFullReconciliation: mockRunFullReconciliation,
  getReconciliationRun: mockGetReconciliationRun,
}));

// Mock logger
const mockLoggerInfo = jest.fn();
const mockLoggerWarn = jest.fn();
const mockLoggerError = jest.fn();

jest.unstable_mockModule("../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: mockLoggerInfo,
    warn: mockLoggerWarn,
    error: mockLoggerError,
    debug: jest.fn(),
  },
}));

// Mock job-utils
const mockExecuteJob = jest.fn();
const mockScheduleJob = jest.fn();
const mockStopJob = jest.fn();
const mockGetJobStatus = jest.fn();

jest.unstable_mockModule("../../../src/jobs/job-utils.js", () => ({
  __esModule: true,
  executeJob: mockExecuteJob,
  scheduleJob: mockScheduleJob,
  stopJob: mockStopJob,
  getJobStatus: mockGetJobStatus,
  DEFAULT_TIMEZONE: "Europe/Berlin",
}));

describe("Reconciliation Job", () => {
  let reconciliationJob: typeof import("../../../src/jobs/reconciliation-job.js");

  const mockReconciliationRun = {
    id: "run-123",
    status: "COMPLETED" as ReconciliationStatus,
    trigger: "SCHEDULED" as ReconciliationTrigger,
    entities_checked: 150,
    discrepancies_found: 0,
    started_at: new Date(),
    completed_at: new Date(),
    duration_ms: 5000,
  };

  beforeAll(async () => {
    reconciliationJob = await import("../../../src/jobs/reconciliation-job.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockRunFullReconciliation.mockResolvedValue(mockReconciliationRun);
    mockGetReconciliationRun.mockResolvedValue(mockReconciliationRun);
    mockGetJobStatus.mockReturnValue({
      name: "financial-reconciliation",
      isRunning: false,
      lastRun: null,
      schedule: "0 */6 * * *",
    });
  });

  // ==========================================================================
  // executeReconciliation Tests
  // ==========================================================================

  describe("executeReconciliation", () => {
    it("should run full reconciliation and return results", async () => {
      const result = await reconciliationJob.executeReconciliation();

      expect(result.runId).toBe("run-123");
      expect(result.entitiesChecked).toBe(150);
      expect(result.discrepanciesFound).toBe(0);
      expect(result.status).toBe("COMPLETED");
      expect(mockRunFullReconciliation).toHaveBeenCalledWith(ReconciliationTrigger.SCHEDULED);
    });

    it("should log warning when discrepancies are found", async () => {
      const runWithDiscrepancies = {
        ...mockReconciliationRun,
        discrepancies_found: 5,
      };
      mockRunFullReconciliation.mockResolvedValueOnce(runWithDiscrepancies);
      mockGetReconciliationRun.mockResolvedValueOnce(runWithDiscrepancies);

      await reconciliationJob.executeReconciliation();

      expect(mockLoggerWarn).toHaveBeenCalledWith(
        expect.stringContaining("Discrepancies found"),
        expect.objectContaining({
          discrepanciesFound: 5,
        })
      );
    });

    it("should throw error if run not found after execution", async () => {
      mockGetReconciliationRun.mockResolvedValueOnce(null);

      await expect(reconciliationJob.executeReconciliation()).rejects.toThrow(
        "Reconciliation run run-123 not found after execution"
      );
    });

    it("should return duration from completed run", async () => {
      const runWithDuration = {
        ...mockReconciliationRun,
        duration_ms: 15000,
      };
      mockRunFullReconciliation.mockResolvedValueOnce(runWithDuration);
      mockGetReconciliationRun.mockResolvedValueOnce(runWithDuration);

      const result = await reconciliationJob.executeReconciliation();

      expect(result.durationMs).toBe(15000);
    });

    it("should handle null duration_ms gracefully", async () => {
      const runWithNullDuration = {
        ...mockReconciliationRun,
        duration_ms: null,
      };
      mockRunFullReconciliation.mockResolvedValueOnce(runWithNullDuration);
      mockGetReconciliationRun.mockResolvedValueOnce(runWithNullDuration);

      const result = await reconciliationJob.executeReconciliation();

      expect(result.durationMs).toBe(0);
    });
  });

  // ==========================================================================
  // startReconciliationJob Tests
  // ==========================================================================

  describe("startReconciliationJob", () => {
    it("should schedule the job", () => {
      reconciliationJob.startReconciliationJob();

      expect(mockScheduleJob).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "financial-reconciliation",
          schedule: "0 */6 * * *",
        }),
        expect.any(Function)
      );
    });
  });

  // ==========================================================================
  // stopReconciliationJob Tests
  // ==========================================================================

  describe("stopReconciliationJob", () => {
    it("should stop the job", () => {
      reconciliationJob.stopReconciliationJob();

      expect(mockStopJob).toHaveBeenCalledWith("financial-reconciliation");
    });
  });

  // ==========================================================================
  // getReconciliationJobStatus Tests
  // ==========================================================================

  describe("getReconciliationJobStatus", () => {
    it("should return job status", () => {
      const status = reconciliationJob.getReconciliationJobStatus();

      expect(mockGetJobStatus).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "financial-reconciliation",
        })
      );
      expect(status).toBeDefined();
    });
  });

  // ==========================================================================
  // triggerReconciliationManually Tests
  // ==========================================================================

  describe("triggerReconciliationManually", () => {
    it("should trigger manual reconciliation", async () => {
      const result = await reconciliationJob.triggerReconciliationManually();

      expect(result.success).toBe(true);
      expect(result.runId).toBe("run-123");
      expect(result.entitiesChecked).toBe(150);
      expect(result.discrepanciesFound).toBe(0);
      expect(mockRunFullReconciliation).toHaveBeenCalledWith(
        ReconciliationTrigger.MANUAL,
        undefined
      );
    });

    it("should pass triggeredById when provided", async () => {
      await reconciliationJob.triggerReconciliationManually("admin-123");

      expect(mockRunFullReconciliation).toHaveBeenCalledWith(
        ReconciliationTrigger.MANUAL,
        "admin-123"
      );
    });

    it("should log info when triggered manually", async () => {
      await reconciliationJob.triggerReconciliationManually("admin-123");

      expect(mockLoggerInfo).toHaveBeenCalledWith(
        expect.stringContaining("Manual reconciliation triggered"),
        expect.objectContaining({
          triggeredById: "admin-123",
        })
      );
    });

    it("should log completion info", async () => {
      await reconciliationJob.triggerReconciliationManually();

      expect(mockLoggerInfo).toHaveBeenCalledWith(
        expect.stringContaining("Manual reconciliation completed"),
        expect.objectContaining({
          runId: "run-123",
          entitiesChecked: 150,
          discrepanciesFound: 0,
        })
      );
    });

    it("should return error on failure", async () => {
      mockRunFullReconciliation.mockRejectedValueOnce(new Error("Database connection failed"));

      const result = await reconciliationJob.triggerReconciliationManually();

      expect(result.success).toBe(false);
      expect(result.error).toBe("Database connection failed");
    });

    it("should log error on failure", async () => {
      mockRunFullReconciliation.mockRejectedValueOnce(new Error("Database connection failed"));

      await reconciliationJob.triggerReconciliationManually("admin-123");

      expect(mockLoggerError).toHaveBeenCalledWith(
        expect.stringContaining("Manual reconciliation failed"),
        expect.objectContaining({
          error: "Database connection failed",
          triggeredById: "admin-123",
        })
      );
    });

    it("should handle non-Error exceptions", async () => {
      mockRunFullReconciliation.mockRejectedValueOnce("String error");

      const result = await reconciliationJob.triggerReconciliationManually();

      expect(result.success).toBe(false);
      expect(result.error).toBe("String error");
    });
  });
});
