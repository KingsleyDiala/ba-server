import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// ============================================================================
// Cost Estimate Cleanup Job Tests
// Tests for automatic cleanup of expired cost estimates
// ============================================================================

// Store the scheduled callback for later execution in tests
let scheduledCallback: (() => Promise<void>) | null = null;

// Mock the cost estimate service
const mockDeleteExpiredCostEstimates = jest.fn();

jest.unstable_mockModule("@/services/db/fahrschule/cost-estimate-service.js", () => ({
  __esModule: true,
  deleteExpiredCostEstimates: mockDeleteExpiredCostEstimates,
}));

// Mock session service for audit logs
const mockCreateAuditLogService = jest.fn();

jest.unstable_mockModule("@/services/db/auth/session-service.js", () => ({
  __esModule: true,
  createAuditLogService: mockCreateAuditLogService,
}));

// Mock notification service
const mockCreateNotification = jest.fn();

jest.unstable_mockModule("@/services/notification-service.js", () => ({
  __esModule: true,
  createNotification: mockCreateNotification,
  fireWebPushIfEnabled: jest.fn().mockResolvedValue(undefined),
}));

// Mock notification templates
const mockCreateJobFailureNotification = jest.fn();

jest.unstable_mockModule("@/utils/notification-templates.js", () => ({
  __esModule: true,
  createJobFailureNotification: mockCreateJobFailureNotification,
}));

// Mock prisma
const mockAccountFindMany = jest.fn();

jest.unstable_mockModule("@/prismaClient.js", () => ({
  __esModule: true,
  default: {
    account: {
      findMany: mockAccountFindMany,
    },
  },
}));

// Mock node-cron - capture the callback when schedule is called
const mockCronStart = jest.fn();
const mockCronStop = jest.fn();

jest.unstable_mockModule("node-cron", () => ({
  __esModule: true,
  default: {
    schedule: jest.fn((schedule: string, callback: () => Promise<void>, options: unknown) => {
      // Capture the callback for later execution in tests
      scheduledCallback = callback;
      return {
        start: mockCronStart,
        stop: mockCronStop,
      };
    }),
  },
}));

// Mock logger
const mockLoggerInfo = jest.fn();
const mockLoggerError = jest.fn();
const mockLoggerWarn = jest.fn();

jest.unstable_mockModule("@/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: mockLoggerInfo,
    error: mockLoggerError,
    warn: mockLoggerWarn,
    debug: jest.fn(),
  },
}));

describe("Cost Estimate Cleanup Job", () => {
  let costEstimateCleanupJob: typeof import("../../../src/jobs/cost-estimate-cleanup.js");

  beforeAll(async () => {
    costEstimateCleanupJob = await import("../../../src/jobs/cost-estimate-cleanup.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Default mock implementations
    mockDeleteExpiredCostEstimates.mockResolvedValue({ count: 0 });
    mockCreateAuditLogService.mockResolvedValue(undefined);
    mockAccountFindMany.mockResolvedValue([]);
  });

  // ==========================================================================
  // costEstimateCleanupJob Export Tests
  // ==========================================================================

  describe("costEstimateCleanupJob", () => {
    it("should export the cron scheduled task", () => {
      expect(costEstimateCleanupJob.costEstimateCleanupJob).toBeDefined();
    });

    it("should have captured the scheduled callback during module load", () => {
      // The callback is captured when cron.schedule is called during module import
      // This proves the job was scheduled correctly
      expect(scheduledCallback).toBeDefined();
      expect(typeof scheduledCallback).toBe("function");
    });
  });

  // ==========================================================================
  // startCostEstimateCleanupJob Tests
  // ==========================================================================

  describe("startCostEstimateCleanupJob", () => {
    it("should start the cron job", () => {
      costEstimateCleanupJob.startCostEstimateCleanupJob();

      expect(mockCronStart).toHaveBeenCalled();
    });

    it("should log when job is started", () => {
      costEstimateCleanupJob.startCostEstimateCleanupJob();

      expect(mockLoggerInfo).toHaveBeenCalledWith(
        "Cost estimate cleanup job scheduled",
        expect.objectContaining({
          schedule: "runs at 02:00 UTC daily",
        })
      );
    });
  });

  // ==========================================================================
  // stopCostEstimateCleanupJob Tests
  // ==========================================================================

  describe("stopCostEstimateCleanupJob", () => {
    it("should stop the cron job", () => {
      costEstimateCleanupJob.stopCostEstimateCleanupJob();

      expect(mockCronStop).toHaveBeenCalled();
    });

    it("should log when job is stopped", () => {
      costEstimateCleanupJob.stopCostEstimateCleanupJob();

      expect(mockLoggerInfo).toHaveBeenCalledWith("Cost estimate cleanup job stopped");
    });
  });

  // ==========================================================================
  // triggerCostEstimateCleanup Tests
  // ==========================================================================

  describe("triggerCostEstimateCleanup", () => {
    it("should delete expired cost estimates successfully", async () => {
      mockDeleteExpiredCostEstimates.mockResolvedValue({ count: 5 });

      const result = await costEstimateCleanupJob.triggerCostEstimateCleanup();

      expect(result.success).toBe(true);
      expect(result.deletedCount).toBe(5);
      expect(result.error).toBeUndefined();
      expect(mockDeleteExpiredCostEstimates).toHaveBeenCalled();
    });

    it("should return success when no estimates to delete", async () => {
      mockDeleteExpiredCostEstimates.mockResolvedValue({ count: 0 });

      const result = await costEstimateCleanupJob.triggerCostEstimateCleanup();

      expect(result.success).toBe(true);
      expect(result.deletedCount).toBe(0);
    });

    it("should handle errors gracefully", async () => {
      mockDeleteExpiredCostEstimates.mockRejectedValue(new Error("Database connection failed"));

      const result = await costEstimateCleanupJob.triggerCostEstimateCleanup();

      expect(result.success).toBe(false);
      expect(result.error).toBe("Database connection failed");
      expect(result.deletedCount).toBeUndefined();
    });

    it("should handle non-Error objects in catch", async () => {
      mockDeleteExpiredCostEstimates.mockRejectedValue("String error");

      const result = await costEstimateCleanupJob.triggerCostEstimateCleanup();

      expect(result.success).toBe(false);
      expect(result.error).toBe("String error");
    });
  });

  // ==========================================================================
  // Scheduled Execution Tests
  // ==========================================================================

  describe("scheduled execution", () => {
    it("should call deleteExpiredCostEstimates when executed", async () => {
      mockDeleteExpiredCostEstimates.mockResolvedValue({ count: 10 });

      expect(scheduledCallback).toBeDefined();
      await scheduledCallback!();

      expect(mockDeleteExpiredCostEstimates).toHaveBeenCalled();
    });

    it("should log job start and completion", async () => {
      mockDeleteExpiredCostEstimates.mockResolvedValue({ count: 3 });

      await scheduledCallback!();

      expect(mockLoggerInfo).toHaveBeenCalledWith("Starting cost estimate cleanup job");
      expect(mockLoggerInfo).toHaveBeenCalledWith(
        "Cost estimate cleanup completed",
        expect.objectContaining({
          estimatesDeleted: 3,
          durationMs: expect.any(Number),
        })
      );
    });

    it("should create audit log on successful cleanup", async () => {
      mockDeleteExpiredCostEstimates.mockResolvedValue({ count: 7 });

      await scheduledCallback!();

      expect(mockCreateAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: "system",
          action: "COST_ESTIMATE_CLEANUP_SUCCESS",
          entity: "CostEstimate",
          entity_id: "bulk",
          new_values: expect.objectContaining({
            deleted_estimates: 7,
            duration_ms: expect.any(Number),
          }),
        })
      );
    });

    it("should continue execution if audit log creation fails", async () => {
      mockDeleteExpiredCostEstimates.mockResolvedValue({ count: 2 });
      mockCreateAuditLogService.mockRejectedValue(new Error("Audit log failed"));

      // Should not throw
      await expect(scheduledCallback!()).resolves.not.toThrow();

      expect(mockLoggerError).toHaveBeenCalledWith(
        "Failed to create audit log for cost estimate cleanup",
        expect.any(Error)
      );
    });

    it("should log error and create failure audit log on cleanup failure", async () => {
      const cleanupError = new Error("Cleanup failed");
      mockDeleteExpiredCostEstimates.mockRejectedValue(cleanupError);

      await expect(scheduledCallback!()).rejects.toThrow("Cleanup failed");

      expect(mockLoggerError).toHaveBeenCalledWith(
        "Cost estimate cleanup failed",
        cleanupError
      );

      expect(mockCreateAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: "system",
          action: "COST_ESTIMATE_CLEANUP_FAILED",
          entity: "CostEstimate",
          entity_id: "bulk",
          new_values: expect.objectContaining({
            error: "Cleanup failed",
          }),
        })
      );
    });

    it("should notify admins on job failure", async () => {
      const cleanupError = new Error("Critical failure");
      mockDeleteExpiredCostEstimates.mockRejectedValue(cleanupError);
      mockAccountFindMany.mockResolvedValue([
        { id: "admin-1" },
        { id: "admin-2" },
      ]);
      mockCreateJobFailureNotification.mockReturnValue({ type: "JOB_FAILURE" });

      await expect(scheduledCallback!()).rejects.toThrow("Critical failure");

      // Should query for admin accounts
      expect(mockAccountFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
            account_roles: expect.objectContaining({
              some: expect.objectContaining({
                role: expect.objectContaining({
                  name: expect.objectContaining({
                    in: ["ADMIN", "SUPER_ADMIN", "SYSTEM_ADMIN"],
                  }),
                }),
              }),
            }),
          }),
          select: { id: true },
        })
      );

      // Should create notification for each admin
      expect(mockCreateJobFailureNotification).toHaveBeenCalledTimes(2);
      expect(mockCreateNotification).toHaveBeenCalledTimes(2);

      expect(mockCreateJobFailureNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: "admin-1",
          jobName: "Cost Estimate Cleanup",
          errorMessage: "Critical failure",
          entity_id: "cost-estimate-cleanup-job",
          nextRunTime: "Tomorrow at 02:00 UTC",
        })
      );
    });

    it("should handle notification failure gracefully", async () => {
      const cleanupError = new Error("Cleanup error");
      mockDeleteExpiredCostEstimates.mockRejectedValue(cleanupError);
      mockAccountFindMany.mockResolvedValue([{ id: "admin-1" }]);
      mockCreateNotification.mockRejectedValue(new Error("Notification failed"));
      mockCreateJobFailureNotification.mockReturnValue({ type: "JOB_FAILURE" });

      // Should still throw the original error
      await expect(scheduledCallback!()).rejects.toThrow("Cleanup error");

      expect(mockLoggerError).toHaveBeenCalledWith(
        "Failed to send job failure notification",
        expect.any(Error)
      );
    });

    it("should handle failure audit log creation error gracefully", async () => {
      const cleanupError = new Error("Cleanup error");
      mockDeleteExpiredCostEstimates.mockRejectedValue(cleanupError);

      // First call for failure audit log should fail
      mockCreateAuditLogService.mockRejectedValue(new Error("Audit failed"));

      // Should still throw the original error
      await expect(scheduledCallback!()).rejects.toThrow("Cleanup error");

      expect(mockLoggerError).toHaveBeenCalledWith(
        "Failed to create audit log for cost estimate cleanup failure",
        expect.any(Error)
      );
    });

    it("should handle non-Error objects in cleanup error", async () => {
      mockDeleteExpiredCostEstimates.mockRejectedValue("String error message");
      mockAccountFindMany.mockResolvedValue([{ id: "admin-1" }]);
      mockCreateJobFailureNotification.mockReturnValue({ type: "JOB_FAILURE" });

      await expect(scheduledCallback!()).rejects.toBe("String error message");

      expect(mockCreateAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          new_values: expect.objectContaining({
            error: "String error message",
          }),
        })
      );

      expect(mockCreateJobFailureNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          errorMessage: "String error message",
        })
      );
    });

    it("should calculate duration correctly", async () => {
      mockDeleteExpiredCostEstimates.mockImplementation(async () => {
        // Simulate some delay
        await new Promise((resolve) => setTimeout(resolve, 10));
        return { count: 1 };
      });

      await scheduledCallback!();

      expect(mockLoggerInfo).toHaveBeenCalledWith(
        "Cost estimate cleanup completed",
        expect.objectContaining({
          durationMs: expect.any(Number),
        })
      );

      // Verify duration is at least 10ms
      const logCall = mockLoggerInfo.mock.calls.find(
        (call) => call[0] === "Cost estimate cleanup completed"
      );
      expect(logCall).toBeDefined();
      const durationMs = (logCall?.[1] as { durationMs: number })?.durationMs;
      expect(durationMs).toBeGreaterThanOrEqual(10);
    });
  });
});
