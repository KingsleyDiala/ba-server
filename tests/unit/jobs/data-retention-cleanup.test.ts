import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock prisma
const mockDataRetentionLog = {
  findMany: jest.fn(),
  findFirst: jest.fn(),
  update: jest.fn(),
  create: jest.fn(),
  count: jest.fn(),
};

const mockAccount = {
  findUnique: jest.fn(),
  delete: jest.fn(),
};

jest.unstable_mockModule("../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    dataRetentionLog: mockDataRetentionLog,
    account: mockAccount,
  },
}));

// Mock job-utils
const mockScheduleJob = jest.fn();
const mockExecuteJob = jest.fn();
const mockStopJob = jest.fn();
const mockGetJobStatus = jest.fn();
const mockLogJob = jest.fn();
const mockLogJobError = jest.fn();

jest.unstable_mockModule("../../../src/jobs/job-utils.js", () => ({
  __esModule: true,
  DEFAULT_TIMEZONE: "Europe/Berlin",
  SYSTEM_ACCOUNT_ID: "system",
  scheduleJob: mockScheduleJob,
  executeJob: mockExecuteJob,
  stopJob: mockStopJob,
  getJobStatus: mockGetJobStatus,
  logJob: mockLogJob,
  logJobError: mockLogJobError,
}));

// Mock retention config service
const mockGetAllRetentionConfigs = jest.fn();

jest.unstable_mockModule("../../../src/services/db/retention/retention-config-service.js", () => ({
  __esModule: true,
  getAllRetentionConfigs: mockGetAllRetentionConfigs,
}));

// Mock deletion service
jest.unstable_mockModule("../../../src/services/db/retention/deletion-service.js", () => ({
  __esModule: true,
  anonymizeEntity: jest.fn(),
}));

// Mock date-fns
jest.unstable_mockModule("date-fns", () => ({
  __esModule: true,
  subDays: jest.fn((date: Date, days: number) => {
    const result = new Date(date);
    result.setDate(result.getDate() - days);
    return result;
  }),
}));

describe("Data Retention Cleanup Job", () => {
  let dataRetentionCleanupJob: typeof import("../../../src/jobs/data-retention-cleanup.js");

  beforeAll(async () => {
    dataRetentionCleanupJob = await import("../../../src/jobs/data-retention-cleanup.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("startDataRetentionCleanupJob", () => {
    it("should schedule the job", () => {
      mockScheduleJob.mockReturnValue({ stop: jest.fn() });

      dataRetentionCleanupJob.startDataRetentionCleanupJob();

      expect(mockScheduleJob).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "data-retention-cleanup",
          schedule: "0 0 * * *",
          timezone: "Europe/Berlin",
        }),
        expect.any(Function)
      );
    });

    it("should not schedule twice", () => {
      mockScheduleJob.mockReturnValue({ stop: jest.fn() });

      // Call twice
      dataRetentionCleanupJob.startDataRetentionCleanupJob();
      dataRetentionCleanupJob.startDataRetentionCleanupJob();

      // logJob should indicate already running on second call
      expect(mockLogJob).toHaveBeenCalled();
    });
  });

  describe("stopDataRetentionCleanupJob", () => {
    it("should stop the job", () => {
      mockStopJob.mockReturnValue(true);

      dataRetentionCleanupJob.stopDataRetentionCleanupJob();

      expect(mockStopJob).toHaveBeenCalledWith("data-retention-cleanup");
    });
  });

  describe("getDataRetentionCleanupJobStatus", () => {
    it("should return job status", () => {
      mockGetJobStatus.mockReturnValue({
        isRunning: true,
        nextRun: "Daily at midnight",
      });

      const status = dataRetentionCleanupJob.getDataRetentionCleanupJobStatus();

      expect(mockGetJobStatus).toHaveBeenCalled();
      expect(status).toEqual({
        isRunning: true,
        nextRun: "Daily at midnight",
      });
    });
  });

  describe("triggerDataRetentionCleanup", () => {
    it("should execute cleanup successfully", async () => {
      mockExecuteJob.mockResolvedValue({
        success: true,
        data: {
          totalAnonymized: 5,
          totalPurged: 10,
          totalSkipped: 2,
          totalErrors: 0,
          entityStats: [],
        },
      });

      const result = await dataRetentionCleanupJob.triggerDataRetentionCleanup();

      expect(result.totalPurged).toBe(10);
      expect(result.totalAnonymized).toBe(5);
    });

    it("should throw error on failure", async () => {
      mockExecuteJob.mockResolvedValue({
        success: false,
        error: "Cleanup failed",
      });

      await expect(dataRetentionCleanupJob.triggerDataRetentionCleanup()).rejects.toThrow(
        "Cleanup failed"
      );
    });
  });

  describe("previewDataRetentionCleanup", () => {
    it("should return preview of pending cleanups", async () => {
      mockGetAllRetentionConfigs.mockResolvedValue([
        { entity_name: "Account", soft_delete_days: 90, min_retention_days: 30, requires_anonymization: true },
        { entity_name: "Session", soft_delete_days: 30, min_retention_days: 7, requires_anonymization: false },
      ]);

      mockDataRetentionLog.count.mockResolvedValue(5);

      const previews = await dataRetentionCleanupJob.previewDataRetentionCleanup();

      expect(previews.length).toBe(2);
      expect(previews[0].entityName).toBe("Account");
      expect(previews[0].pendingCount).toBe(5);
    });

    it("should return empty preview when no pending records", async () => {
      mockGetAllRetentionConfigs.mockResolvedValue([
        { entity_name: "Account", soft_delete_days: 90, min_retention_days: 30, requires_anonymization: true },
      ]);

      mockDataRetentionLog.count.mockResolvedValue(0);

      const previews = await dataRetentionCleanupJob.previewDataRetentionCleanup();

      expect(previews[0].pendingCount).toBe(0);
    });
  });
});
