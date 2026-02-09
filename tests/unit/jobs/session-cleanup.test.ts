import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock the session service
jest.unstable_mockModule("../../../src/services/db/auth/session-service.js", () => ({
  __esModule: true,
  deleteOldSessionsService: jest.fn(),
  createAuditLogService: jest.fn(),
}));

// Mock node-cron
jest.unstable_mockModule("node-cron", () => ({
  __esModule: true,
  default: {
    schedule: jest.fn(),
    getTasks: jest.fn(() => new Map()),
  },
}));

// Mock logger
jest.unstable_mockModule("../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  },
}));

describe("Session Cleanup Job", () => {
  let sessionCleanupJob: typeof import("../../../src/jobs/session-cleanup.js");
  let deleteOldSessionsService: jest.Mock<any>;
  let createAuditLogService: jest.Mock<any>;
  let cron: any;

  beforeAll(async () => {
    const sessionModule = await import("../../../src/services/db/auth/session-service.js");
    deleteOldSessionsService = sessionModule.deleteOldSessionsService as jest.Mock<any>;
    createAuditLogService = sessionModule.createAuditLogService as jest.Mock<any>;

    cron = (await import("node-cron")).default;

    sessionCleanupJob = await import("../../../src/jobs/session-cleanup.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("executeSessionCleanup", () => {
    it("should clean up old sessions successfully", async () => {
      deleteOldSessionsService.mockResolvedValue(10);
      createAuditLogService.mockResolvedValue({});

      await sessionCleanupJob.executeSessionCleanup();

      expect(deleteOldSessionsService).toHaveBeenCalledWith(90); // CLEANUP_DAYS
      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "SESSION_CLEANUP_SUCCESS",
          entity: "Session",
          new_values: expect.objectContaining({
            deleted_sessions: 10,
            cleanup_days: 90,
          }),
        })
      );
    });

    it("should still create audit log when no sessions deleted", async () => {
      deleteOldSessionsService.mockResolvedValue(0);
      createAuditLogService.mockResolvedValue({});

      await sessionCleanupJob.executeSessionCleanup();

      expect(deleteOldSessionsService).toHaveBeenCalled();
      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          new_values: expect.objectContaining({
            deleted_sessions: 0,
          }),
        })
      );
    });

    it("should handle errors and create failure audit log", async () => {
      const error = new Error("Database connection failed");
      deleteOldSessionsService.mockRejectedValue(error);
      createAuditLogService.mockResolvedValue({});

      await expect(sessionCleanupJob.executeSessionCleanup()).rejects.toThrow(
        "Database connection failed"
      );

      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "SESSION_CLEANUP_FAILED",
          new_values: expect.objectContaining({
            error_message: "Database connection failed",
          }),
        })
      );
    });

    it("should handle audit log creation failure gracefully", async () => {
      deleteOldSessionsService.mockResolvedValue(5);
      createAuditLogService.mockRejectedValue(new Error("Audit log failed"));

      // Should not throw even if audit log fails
      await expect(sessionCleanupJob.executeSessionCleanup()).resolves.not.toThrow();
    });
  });

  describe("startSessionCleanupJob", () => {
    it("should schedule the cron job", () => {
      sessionCleanupJob.startSessionCleanupJob();

      expect(cron.schedule).toHaveBeenCalledWith(
        "0 0 * * *", // Every midnight
        expect.any(Function),
        expect.objectContaining({
          name: "session-cleanup",
          timezone: "UTC",
        })
      );
    });
  });

  describe("stopSessionCleanupJob", () => {
    it("should stop the job if it exists", () => {
      const mockTask = { stop: jest.fn() };
      const mockTasks = new Map([["session-cleanup", mockTask]]);
      cron.getTasks.mockReturnValue(mockTasks);

      sessionCleanupJob.stopSessionCleanupJob();

      expect(mockTask.stop).toHaveBeenCalled();
    });

    it("should handle case when job does not exist", () => {
      cron.getTasks.mockReturnValue(new Map());

      // Should not throw
      expect(() => {
        sessionCleanupJob.stopSessionCleanupJob();
      }).not.toThrow();
    });
  });

  describe("getSessionCleanupJobStatus", () => {
    it("should return job status when task exists", () => {
      const mockTask = {};
      const mockTasks = new Map([["session-cleanup", mockTask]]);
      cron.getTasks.mockReturnValue(mockTasks);

      const status = sessionCleanupJob.getSessionCleanupJobStatus();

      expect(status).toEqual({
        isScheduled: true,
        schedule: "0 0 * * *",
        cleanupDays: 90,
        taskExists: true,
      });
    });

    it("should return not scheduled when job does not exist", () => {
      cron.getTasks.mockReturnValue(new Map());

      const status = sessionCleanupJob.getSessionCleanupJobStatus();

      expect(status.isScheduled).toBe(false);
      expect(status.taskExists).toBe(false);
    });
  });

  describe("triggerSessionCleanupManually", () => {
    it("should return success result on manual trigger", async () => {
      deleteOldSessionsService.mockResolvedValue(15);
      createAuditLogService.mockResolvedValue({});

      const result = await sessionCleanupJob.triggerSessionCleanupManually();

      expect(result.success).toBe(true);
    });

    it("should return error result on failure", async () => {
      deleteOldSessionsService.mockRejectedValue(new Error("Cleanup failed"));
      createAuditLogService.mockResolvedValue({});

      const result = await sessionCleanupJob.triggerSessionCleanupManually();

      expect(result.success).toBe(false);
      expect(result.error).toBe("Cleanup failed");
    });
  });
});
