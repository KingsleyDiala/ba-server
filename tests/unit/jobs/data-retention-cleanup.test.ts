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
  findMany: jest.fn(),
  delete: jest.fn(),
  update: jest.fn(),
};

const mockStudent = {
  findUnique: jest.fn(),
  findMany: jest.fn(),
  delete: jest.fn(),
  update: jest.fn(),
};

const mockUser = {
  findUnique: jest.fn(),
  findMany: jest.fn(),
  delete: jest.fn(),
  update: jest.fn(),
};

jest.unstable_mockModule("../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    dataRetentionLog: mockDataRetentionLog,
    dataRetentionConfig: { findMany: jest.fn() },
    account: mockAccount,
    student: mockStudent,
    user: mockUser,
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
const mockIsEntityOnHold = jest.fn();

jest.unstable_mockModule("../../../src/services/db/retention/retention-config-service.js", () => ({
  __esModule: true,
  getAllRetentionConfigs: mockGetAllRetentionConfigs,
  isEntityOnHold: mockIsEntityOnHold,
}));

// Mock deletion service
const mockAnonymizeEntity = jest.fn();
jest.unstable_mockModule("../../../src/services/db/retention/deletion-service.js", () => ({
  __esModule: true,
  anonymizeEntity: mockAnonymizeEntity,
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

  // ===========================================================================
  // F6: Archive Feature in Cleanup
  // ===========================================================================
  describe("Archive Feature (F6)", () => {
    it("should archive records past archive_days but not soft_delete_days", async () => {
      const now = new Date();
      const fiftyDaysAgo = new Date(now.getTime() - 50 * 24 * 60 * 60 * 1000);

      mockGetAllRetentionConfigs.mockResolvedValue([
        {
          entity_name: "Student",
          soft_delete_days: 90,
          min_retention_days: 30,
          requires_anonymization: false,
          archive_days: 30,
        },
      ]);

      // Archive step finds records
      mockDataRetentionLog.findMany
        .mockResolvedValueOnce([
          {
            id: "log-1",
            entity_name: "Student",
            entity_id: "student-1",
            action: "SOFT_DELETED",
            deleted_at: fiftyDaysAgo,
            purged_at: null,
            metadata: {},
          },
        ])
        .mockResolvedValueOnce([]); // Purge step: none ready

      mockStudent.findUnique.mockResolvedValue({
        id: "student-1",
        deleted_at: fiftyDaysAgo,
      });
      mockStudent.findMany.mockResolvedValue([]);
      mockDataRetentionLog.update.mockResolvedValue({});
      mockIsEntityOnHold.mockResolvedValue(false);

      mockExecuteJob.mockImplementation(async (_config: any, fn: any) => {
        const result = await fn();
        return { success: true, data: result };
      });

      const result = await dataRetentionCleanupJob.triggerDataRetentionCleanup();

      expect(result.totalArchived).toBe(1);
      expect(mockDataRetentionLog.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "log-1" },
          data: expect.objectContaining({
            action: "ARCHIVED",
            metadata: expect.objectContaining({
              archived_by_job: true,
              archived_after_days: 30,
            }),
          }),
        })
      );
    });

    it("should skip archiving when archive_days is null", async () => {
      mockGetAllRetentionConfigs.mockResolvedValue([
        {
          entity_name: "User",
          soft_delete_days: 90,
          min_retention_days: 30,
          requires_anonymization: false,
          archive_days: null,
        },
      ]);

      mockDataRetentionLog.findMany.mockResolvedValue([]);
      mockUser.findMany.mockResolvedValue([]);
      mockIsEntityOnHold.mockResolvedValue(false);

      mockExecuteJob.mockImplementation(async (_config: any, fn: any) => {
        const result = await fn();
        return { success: true, data: result };
      });

      const result = await dataRetentionCleanupJob.triggerDataRetentionCleanup();

      expect(result.totalArchived).toBe(0);
    });
  });

  // ===========================================================================
  // F7: Legal Hold Integration in Cleanup
  // ===========================================================================
  describe("Legal Hold in Cleanup (F7)", () => {
    it("should skip held entities during cleanup", async () => {
      const now = new Date();
      const hundredDaysAgo = new Date(now.getTime() - 100 * 24 * 60 * 60 * 1000);

      mockGetAllRetentionConfigs.mockResolvedValue([
        {
          entity_name: "Student",
          soft_delete_days: 90,
          min_retention_days: 30,
          requires_anonymization: false,
          archive_days: null,
        },
      ]);

      mockDataRetentionLog.findMany.mockResolvedValue([
        {
          id: "log-1",
          entity_name: "Student",
          entity_id: "student-held",
          action: "SOFT_DELETED",
          deleted_at: hundredDaysAgo,
          purged_at: null,
          metadata: {},
        },
      ]);

      mockIsEntityOnHold.mockResolvedValue(true);
      mockStudent.findMany.mockResolvedValue([]);

      mockExecuteJob.mockImplementation(async (_config: any, fn: any) => {
        const result = await fn();
        return { success: true, data: result };
      });

      const result = await dataRetentionCleanupJob.triggerDataRetentionCleanup();

      expect(result.totalSkipped).toBe(1);
      expect(result.totalPurged).toBe(0);
      expect(mockStudent.delete).not.toHaveBeenCalled();
    });

    it("should process non-held entities normally", async () => {
      const now = new Date();
      const hundredDaysAgo = new Date(now.getTime() - 100 * 24 * 60 * 60 * 1000);

      mockGetAllRetentionConfigs.mockResolvedValue([
        {
          entity_name: "Student",
          soft_delete_days: 90,
          min_retention_days: 30,
          requires_anonymization: false,
          archive_days: null,
        },
      ]);

      mockDataRetentionLog.findMany.mockResolvedValue([
        {
          id: "log-1",
          entity_name: "Student",
          entity_id: "student-free",
          action: "SOFT_DELETED",
          deleted_at: hundredDaysAgo,
          purged_at: null,
          metadata: {},
        },
      ]);

      mockIsEntityOnHold.mockResolvedValue(false);
      mockStudent.findUnique.mockResolvedValue({
        id: "student-free",
        deleted_at: hundredDaysAgo,
      });
      mockStudent.delete.mockResolvedValue({});
      mockDataRetentionLog.update.mockResolvedValue({});
      mockStudent.findMany.mockResolvedValue([]);

      mockExecuteJob.mockImplementation(async (_config: any, fn: any) => {
        const result = await fn();
        return { success: true, data: result };
      });

      const result = await dataRetentionCleanupJob.triggerDataRetentionCleanup();

      expect(result.totalPurged).toBe(1);
      expect(mockStudent.delete).toHaveBeenCalledWith({
        where: { id: "student-free" },
      });
    });

    it("should anonymize before deleting when required and not already anonymized", async () => {
      const now = new Date();
      const hundredDaysAgo = new Date(now.getTime() - 100 * 24 * 60 * 60 * 1000);

      mockGetAllRetentionConfigs.mockResolvedValue([
        {
          entity_name: "Student",
          soft_delete_days: 90,
          min_retention_days: 30,
          requires_anonymization: true,
          archive_days: null,
        },
      ]);

      mockDataRetentionLog.findMany.mockResolvedValue([
        {
          id: "log-1",
          entity_name: "Student",
          entity_id: "student-1",
          action: "SOFT_DELETED",
          deleted_at: hundredDaysAgo,
          purged_at: null,
          metadata: {},
        },
      ]);

      mockIsEntityOnHold.mockResolvedValue(false);
      mockStudent.findUnique.mockResolvedValue({
        id: "student-1",
        deleted_at: hundredDaysAgo,
      });
      mockStudent.delete.mockResolvedValue({});
      mockDataRetentionLog.update.mockResolvedValue({});
      mockAnonymizeEntity.mockResolvedValue(undefined);
      mockStudent.findMany.mockResolvedValue([]);

      mockExecuteJob.mockImplementation(async (_config: any, fn: any) => {
        const result = await fn();
        return { success: true, data: result };
      });

      const result = await dataRetentionCleanupJob.triggerDataRetentionCleanup();

      expect(result.totalAnonymized).toBe(1);
      expect(mockAnonymizeEntity).toHaveBeenCalledWith("Student", "student-1", "system");
    });
  });
});
