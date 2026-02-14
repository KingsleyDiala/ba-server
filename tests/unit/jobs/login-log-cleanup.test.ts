import { jest, describe, it, expect, beforeAll, beforeEach, afterEach } from "@jest/globals";

// Mock prisma
const mockLoginLog = {
  findMany: jest.fn(),
  deleteMany: jest.fn(),
};

jest.unstable_mockModule("../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    loginLog: mockLoginLog,
  },
}));

// Mock session service
jest.unstable_mockModule("../../../src/services/db/auth/session-service.js", () => ({
  __esModule: true,
  createAuditLogService: jest.fn(),
}));

// Mock node-cron
jest.unstable_mockModule("node-cron", () => ({
  __esModule: true,
  default: {
    schedule: jest.fn(() => ({
      stop: jest.fn(),
    })),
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

describe("Login Log Cleanup Job", () => {
  let loginLogCleanupJob: typeof import("../../../src/jobs/login-log-cleanup.js");
  let createAuditLogService: jest.Mock<any>;
  let cron: any;
  const originalEnv = process.env;

  beforeAll(async () => {
    const sessionModule = await import("../../../src/services/db/auth/session-service.js");
    createAuditLogService = sessionModule.createAuditLogService as jest.Mock<any>;

    cron = (await import("node-cron")).default;

    loginLogCleanupJob = await import("../../../src/jobs/login-log-cleanup.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe("executeLoginLogCleanup", () => {
    it("should clean up old login logs successfully", async () => {
      const mockLogs = [
        { id: "log-1", account_id: "acc-1", login_at: new Date(), ip_address: "192.168.1.1" },
        { id: "log-2", account_id: "acc-2", login_at: new Date(), ip_address: "192.168.1.2" },
      ];

      mockLoginLog.findMany.mockResolvedValue(mockLogs);
      mockLoginLog.deleteMany.mockResolvedValue({ count: 2 });
      createAuditLogService.mockResolvedValue({});

      const result = await loginLogCleanupJob.executeLoginLogCleanup();

      expect(result.success).toBe(true);
      expect(result.deletedCount).toBe(2);
      expect(result.retentionDays).toBe(365); // Default retention
      expect(mockLoginLog.findMany).toHaveBeenCalled();
      expect(mockLoginLog.deleteMany).toHaveBeenCalled();
      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "BULK_DELETE",
          entity: "LoginLog",
        })
      );
    });

    it("should return success when no logs to delete", async () => {
      mockLoginLog.findMany.mockResolvedValue([]);
      mockLoginLog.deleteMany.mockResolvedValue({ count: 0 });

      const result = await loginLogCleanupJob.executeLoginLogCleanup();

      expect(result.success).toBe(true);
      expect(result.deletedCount).toBe(0);
      expect(mockLoginLog.deleteMany).not.toHaveBeenCalled();
      expect(createAuditLogService).not.toHaveBeenCalled();
    });

    it("should use custom retention days from environment", async () => {
      process.env.LOGIN_LOG_RETENTION_DAYS = "180";

      mockLoginLog.findMany.mockResolvedValue([]);

      const result = await loginLogCleanupJob.executeLoginLogCleanup();

      expect(result.retentionDays).toBe(180);
    });

    it("should use default retention days for invalid env value", async () => {
      process.env.LOGIN_LOG_RETENTION_DAYS = "invalid";

      mockLoginLog.findMany.mockResolvedValue([]);

      const result = await loginLogCleanupJob.executeLoginLogCleanup();

      expect(result.retentionDays).toBe(365);
    });

    it("should handle database errors", async () => {
      const error = new Error("Database connection failed");
      mockLoginLog.findMany.mockRejectedValue(error);
      createAuditLogService.mockResolvedValue({});

      const result = await loginLogCleanupJob.executeLoginLogCleanup();

      expect(result.success).toBe(false);
      expect(result.deletedCount).toBe(0);
      expect(result.error).toBe("Database connection failed");
      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "ERROR",
          entity: "LoginLog",
        })
      );
    });

    it("should handle audit log creation failure gracefully", async () => {
      const mockLogs = [
        { id: "log-1", account_id: "acc-1", login_at: new Date(), ip_address: "192.168.1.1" },
      ];

      mockLoginLog.findMany.mockResolvedValue(mockLogs);
      mockLoginLog.deleteMany.mockResolvedValue({ count: 1 });
      createAuditLogService.mockRejectedValue(new Error("Audit log failed"));

      const result = await loginLogCleanupJob.executeLoginLogCleanup();

      // Should still succeed even if audit log fails
      expect(result.success).toBe(true);
      expect(result.deletedCount).toBe(1);
    });
  });

  describe("startLoginLogCleanupJob", () => {
    it("should schedule the cron job", () => {
      loginLogCleanupJob.startLoginLogCleanupJob();

      expect(cron.schedule).toHaveBeenCalledWith(
        "0 1 * * *", // Every day at 1:00 AM UTC
        expect.any(Function),
        expect.objectContaining({
          scheduled: true,
          timezone: "UTC",
          name: "login-log-cleanup",
        })
      );
    });
  });

  describe("stopLoginLogCleanupJob", () => {
    it("should stop the job if it exists", () => {
      const mockTask = { stop: jest.fn() };
      const mockTasks = new Map([["login-log-cleanup", mockTask]]);
      cron.getTasks.mockReturnValue(mockTasks);

      loginLogCleanupJob.stopLoginLogCleanupJob();

      expect(mockTask.stop).toHaveBeenCalled();
    });

    it("should handle case when job does not exist", () => {
      cron.getTasks.mockReturnValue(new Map());

      // Should not throw
      expect(() => {
        loginLogCleanupJob.stopLoginLogCleanupJob();
      }).not.toThrow();
    });
  });

  describe("getLoginLogCleanupJobStatus", () => {
    it("should return job status", () => {
      const status = loginLogCleanupJob.getLoginLogCleanupJobStatus();

      expect(status).toHaveProperty("isRunning");
      expect(status).toHaveProperty("retentionDays");
    });
  });

  describe("triggerLoginLogCleanup", () => {
    it("should return success result on manual trigger", async () => {
      mockLoginLog.findMany.mockResolvedValue([]);

      const result = await loginLogCleanupJob.triggerLoginLogCleanup();

      expect(result.success).toBe(true);
    });

    it("should return error result on failure", async () => {
      mockLoginLog.findMany.mockRejectedValue(new Error("Cleanup failed"));
      createAuditLogService.mockResolvedValue({});

      const result = await loginLogCleanupJob.triggerLoginLogCleanup();

      expect(result.success).toBe(false);
      expect(result.error).toBe("Cleanup failed");
    });
  });
});
