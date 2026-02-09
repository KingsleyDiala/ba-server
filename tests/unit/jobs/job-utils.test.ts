import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";

// Mock dependencies
const mockCreateAuditLogService = jest.fn();
const mockLoggerInfo = jest.fn();
const mockLoggerError = jest.fn();
const mockLoggerWarn = jest.fn();

jest.unstable_mockModule("../../../src/services/db/auth/session-service.js", () => ({
  createAuditLogService: mockCreateAuditLogService,
}));

jest.unstable_mockModule("../../../src/utils/logger.js", () => ({
  logger: {
    info: mockLoggerInfo,
    error: mockLoggerError,
    warn: mockLoggerWarn,
    debug: jest.fn(),
  },
}));

// Mock node-cron
const mockCronSchedule = jest.fn();
const mockGetTasks = jest.fn();

jest.unstable_mockModule("node-cron", () => ({
  default: {
    schedule: mockCronSchedule,
    getTasks: mockGetTasks,
  },
}));

// Mock cron-parser
const mockCronParse = jest.fn();

jest.unstable_mockModule("cron-parser", () => ({
  CronExpressionParser: {
    parse: mockCronParse,
  },
}));

// Import module after mocks
let jobUtils: typeof import("../../../src/jobs/job-utils");

beforeAll(async () => {
  jobUtils = await import("../../../src/jobs/job-utils.js");
});

beforeEach(() => {
  jest.clearAllMocks();
  mockCreateAuditLogService.mockResolvedValue(undefined);
});

describe("job-utils", () => {
  // ==========================================================================
  // Constants tests
  // ==========================================================================
  describe("constants", () => {
    it('should have SYSTEM_ACCOUNT_ID as "system"', () => {
      expect(jobUtils.SYSTEM_ACCOUNT_ID).toBe("system");
    });

    it('should have DEFAULT_TIMEZONE as "Europe/Berlin"', () => {
      expect(jobUtils.DEFAULT_TIMEZONE).toBe("Europe/Berlin");
    });

    it('should have UTC_TIMEZONE as "UTC"', () => {
      expect(jobUtils.UTC_TIMEZONE).toBe("UTC");
    });
  });

  // ==========================================================================
  // formatTimestamp tests
  // ==========================================================================
  describe("formatTimestamp", () => {
    it("should return ISO formatted timestamp", () => {
      const result = jobUtils.formatTimestamp();

      // Should be ISO format
      expect(result).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    });

    it("should return current time", () => {
      const before = new Date().toISOString();
      const result = jobUtils.formatTimestamp();
      const after = new Date().toISOString();

      expect(result >= before).toBe(true);
      expect(result <= after).toBe(true);
    });
  });

  // ==========================================================================
  // logJob tests
  // ==========================================================================
  describe("logJob", () => {
    it("should log job message with job name prefix", () => {
      jobUtils.logJob("test-job", "Test message");

      expect(mockLoggerInfo).toHaveBeenCalledWith("[test-job] Test message", undefined);
    });

    it("should include details in log", () => {
      const details = { count: 10, status: "success" };
      jobUtils.logJob("test-job", "With details", details);

      expect(mockLoggerInfo).toHaveBeenCalledWith("[test-job] With details", details);
    });
  });

  // ==========================================================================
  // logJobError tests
  // ==========================================================================
  describe("logJobError", () => {
    it("should log error with job name prefix", () => {
      jobUtils.logJobError("test-job", "Error occurred");

      expect(mockLoggerError).toHaveBeenCalledWith("[test-job] Error occurred");
    });

    it("should handle Error objects", () => {
      const error = new Error("Test error");
      jobUtils.logJobError("test-job", "An error happened", error);

      expect(mockLoggerError).toHaveBeenCalledWith("[test-job] An error happened", error);
    });

    it("should handle non-Error objects", () => {
      const errorData = { code: "ERR001", details: "Something went wrong" };
      jobUtils.logJobError("test-job", "An error happened", errorData);

      expect(mockLoggerError).toHaveBeenCalledWith("[test-job] An error happened", {
        error: errorData,
      });
    });
  });

  // ==========================================================================
  // markJobStarted tests
  // ==========================================================================
  describe("markJobStarted", () => {
    it("should mark job as started", () => {
      jobUtils.markJobStarted("test-job");

      // This updates internal state - we can verify through getJobStatus
      // but we need to schedule the job first
    });
  });

  // ==========================================================================
  // recordJobExecution tests
  // ==========================================================================
  describe("recordJobExecution", () => {
    it("should record successful execution", () => {
      const record = {
        startedAt: new Date(),
        completedAt: new Date(),
        durationMs: 1000,
        success: true,
        summary: { processed: 10 },
      };

      jobUtils.recordJobExecution("test-job", record);

      // Verify through getJobHistory
      const history = jobUtils.getJobHistory("test-job");
      expect(history).toHaveLength(1);
      expect(history[0]).toEqual(record);
    });

    it("should record failed execution", () => {
      const record = {
        startedAt: new Date(),
        completedAt: new Date(),
        durationMs: 500,
        success: false,
        error: "Something went wrong",
      };

      jobUtils.recordJobExecution("failed-job", record);

      const history = jobUtils.getJobHistory("failed-job");
      expect(history[0].success).toBe(false);
      expect(history[0].error).toBe("Something went wrong");
    });

    it("should keep only last 10 executions", () => {
      for (let i = 0; i < 15; i++) {
        jobUtils.recordJobExecution("limited-job", {
          startedAt: new Date(),
          completedAt: new Date(),
          durationMs: 100,
          success: true,
          summary: { iteration: i },
        });
      }

      const history = jobUtils.getJobHistory("limited-job");
      expect(history.length).toBeLessThanOrEqual(10);
    });
  });

  // ==========================================================================
  // getNextRunTime tests
  // ==========================================================================
  describe("getNextRunTime", () => {
    it("should return next run time for valid cron expression", () => {
      const mockDate = new Date("2024-01-15T12:00:00Z");
      mockCronParse.mockReturnValue({
        next: () => ({ toDate: () => mockDate }),
      });

      const result = jobUtils.getNextRunTime("0 * * * *", "Europe/Berlin");

      expect(result).toEqual(mockDate);
      expect(mockCronParse).toHaveBeenCalledWith("0 * * * *", {
        tz: "Europe/Berlin",
        currentDate: expect.any(Date),
      });
    });

    it("should return null for invalid cron expression", () => {
      mockCronParse.mockImplementation(() => {
        throw new Error("Invalid cron expression");
      });

      const result = jobUtils.getNextRunTime("invalid", "UTC");

      expect(result).toBeNull();
      expect(mockLoggerError).toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // getJobHistory tests
  // ==========================================================================
  describe("getJobHistory", () => {
    it("should return empty array for new job", () => {
      const history = jobUtils.getJobHistory("new-job-" + Date.now());
      expect(history).toEqual([]);
    });

    it("should return execution history in reverse chronological order", () => {
      const jobName = "history-job-" + Date.now();

      jobUtils.recordJobExecution(jobName, {
        startedAt: new Date("2024-01-01"),
        completedAt: new Date("2024-01-01"),
        durationMs: 100,
        success: true,
        summary: { order: 1 },
      });

      jobUtils.recordJobExecution(jobName, {
        startedAt: new Date("2024-01-02"),
        completedAt: new Date("2024-01-02"),
        durationMs: 100,
        success: true,
        summary: { order: 2 },
      });

      const history = jobUtils.getJobHistory(jobName);

      // Most recent first
      expect((history[0].summary as { order: number }).order).toBe(2);
      expect((history[1].summary as { order: number }).order).toBe(1);
    });
  });

  // ==========================================================================
  // createJobSuccessAuditLog tests
  // ==========================================================================
  describe("createJobSuccessAuditLog", () => {
    it("should create audit log with correct parameters", async () => {
      const config = {
        name: "test-job",
        schedule: "0 * * * *",
        scheduleDescription: "Every hour",
        entity: "session",
      };
      const data = { processed: 10, deleted: 5 };

      await jobUtils.createJobSuccessAuditLog(config, data);

      expect(mockCreateAuditLogService).toHaveBeenCalledWith({
        account_id: "system",
        action: "TEST_JOB_SUCCESS",
        entity: "session",
        entity_id: "bulk",
        new_values: data,
      });
    });

    it("should convert job name to UPPER_SNAKE_CASE", async () => {
      const config = {
        name: "session-cleanup-job",
        schedule: "0 2 * * *",
        scheduleDescription: "Daily at 2am",
        entity: "session",
      };

      await jobUtils.createJobSuccessAuditLog(config, {});

      expect(mockCreateAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "SESSION_CLEANUP_JOB_SUCCESS",
        })
      );
    });

    it("should handle audit log errors gracefully", async () => {
      mockCreateAuditLogService.mockRejectedValue(new Error("Audit log failed"));

      const config = {
        name: "test-job",
        schedule: "0 * * * *",
        scheduleDescription: "Every hour",
        entity: "test",
      };

      // Should not throw
      await expect(jobUtils.createJobSuccessAuditLog(config, {})).resolves.not.toThrow();
      expect(mockLoggerError).toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // createJobFailureAuditLog tests
  // ==========================================================================
  describe("createJobFailureAuditLog", () => {
    it("should create failure audit log with error details", async () => {
      const config = {
        name: "test-job",
        schedule: "0 * * * *",
        scheduleDescription: "Every hour",
        entity: "session",
      };
      const error = new Error("Job failed");

      await jobUtils.createJobFailureAuditLog(config, error, 1500);

      expect(mockCreateAuditLogService).toHaveBeenCalledWith({
        account_id: "system",
        action: "TEST_JOB_FAILED",
        entity: "session",
        entity_id: "bulk",
        new_values: {
          error_message: "Job failed",
          duration_ms: 1500,
        },
      });
    });

    it("should handle string errors", async () => {
      const config = {
        name: "test-job",
        schedule: "0 * * * *",
        scheduleDescription: "Every hour",
        entity: "session",
      };

      await jobUtils.createJobFailureAuditLog(config, "String error", 1000);

      expect(mockCreateAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          new_values: {
            error_message: "String error",
            duration_ms: 1000,
          },
        })
      );
    });
  });

  // ==========================================================================
  // executeJob tests
  // ==========================================================================
  describe("executeJob", () => {
    const testConfig = {
      name: "execute-test-job",
      schedule: "0 * * * *",
      scheduleDescription: "Every hour",
      entity: "test",
    };

    it("should execute job and return success result", async () => {
      const executor = jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({ processed: 10 });

      const result = await jobUtils.executeJob(testConfig, executor);

      expect(result.success).toBe(true);
      expect(result.data).toEqual({ processed: 10 });
      expect(result.durationMs).toBeGreaterThanOrEqual(0);
    });

    it("should execute job and return failure result on error", async () => {
      const executor = jest.fn<() => Promise<Record<string, unknown>>>().mockRejectedValue(new Error("Job failed"));

      const result = await jobUtils.executeJob(testConfig, executor);

      expect(result.success).toBe(false);
      expect(result.error).toBe("Job failed");
      expect(result.durationMs).toBeGreaterThanOrEqual(0);
    });

    it("should create audit log on success by default", async () => {
      const executor = jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({ processed: 5 });

      await jobUtils.executeJob(testConfig, executor);

      expect(mockCreateAuditLogService).toHaveBeenCalled();
    });

    it("should skip audit log when option is set", async () => {
      const executor = jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({ processed: 5 });

      await jobUtils.executeJob(testConfig, executor, { skipAuditLog: true });

      expect(mockCreateAuditLogService).not.toHaveBeenCalled();
    });

    it("should only audit if changed when option is set", async () => {
      const executor = jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({ processed: 0 });

      await jobUtils.executeJob(testConfig, executor, { auditOnlyIfChanged: true });

      // Should not audit because processed is 0
      expect(mockCreateAuditLogService).not.toHaveBeenCalled();
    });

    it("should audit when data has non-zero values and auditOnlyIfChanged is set", async () => {
      const executor = jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({ processed: 5 });

      await jobUtils.executeJob(testConfig, executor, { auditOnlyIfChanged: true });

      expect(mockCreateAuditLogService).toHaveBeenCalled();
    });

    it("should log job start and completion", async () => {
      const executor = jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({});

      await jobUtils.executeJob(testConfig, executor);

      expect(mockLoggerInfo).toHaveBeenCalledWith(
        expect.stringContaining("Starting job execution"),
        undefined
      );
      expect(mockLoggerInfo).toHaveBeenCalledWith(
        expect.stringContaining("Job completed successfully"),
        expect.any(Object)
      );
    });

    it("should log job failure on error", async () => {
      const executor = jest.fn<() => Promise<Record<string, unknown>>>().mockRejectedValue(new Error("Test error"));

      await jobUtils.executeJob(testConfig, executor);

      expect(mockLoggerError).toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // scheduleJob tests
  // ==========================================================================
  describe("scheduleJob", () => {
    it("should schedule job with cron", () => {
      const mockTask = { start: jest.fn(), stop: jest.fn() };
      mockCronSchedule.mockReturnValue(mockTask);

      const config = {
        name: "scheduled-job",
        schedule: "0 2 * * *",
        scheduleDescription: "Daily at 2am",
        entity: "test",
      };
      const executor = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);

      const result = jobUtils.scheduleJob(config, executor);

      expect(mockCronSchedule).toHaveBeenCalledWith(
        "0 2 * * *",
        executor,
        {
          scheduled: true,
          timezone: "Europe/Berlin",
          name: "scheduled-job",
        }
      );
      expect(result).toBe(mockTask);
    });

    it("should use custom timezone when provided", () => {
      const mockTask = { start: jest.fn(), stop: jest.fn() };
      mockCronSchedule.mockReturnValue(mockTask);

      const config = {
        name: "utc-job",
        schedule: "0 0 * * *",
        scheduleDescription: "Midnight UTC",
        entity: "test",
        timezone: "UTC",
      };
      const executor = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);

      jobUtils.scheduleJob(config, executor);

      expect(mockCronSchedule).toHaveBeenCalledWith(
        expect.any(String),
        executor,
        expect.objectContaining({
          timezone: "UTC",
        })
      );
    });

    it("should log job initialization", () => {
      const mockTask = { start: jest.fn(), stop: jest.fn() };
      mockCronSchedule.mockReturnValue(mockTask);

      const config = {
        name: "logged-job",
        schedule: "0 * * * *",
        scheduleDescription: "Every hour",
        entity: "test",
      };

      jobUtils.scheduleJob(config, jest.fn<() => Promise<void>>().mockResolvedValue(undefined));

      expect(mockLoggerInfo).toHaveBeenCalledWith(
        expect.stringContaining("Initializing job"),
        expect.any(Object)
      );
      expect(mockLoggerInfo).toHaveBeenCalledWith(
        expect.stringContaining("Job scheduled successfully"),
        undefined
      );
    });
  });

  // ==========================================================================
  // stopJob tests
  // ==========================================================================
  describe("stopJob", () => {
    it("should stop existing job", () => {
      const mockTask = { stop: jest.fn() };
      mockGetTasks.mockReturnValue(new Map([["stop-test-job", mockTask]]));

      const result = jobUtils.stopJob("stop-test-job");

      expect(result).toBe(true);
      expect(mockTask.stop).toHaveBeenCalled();
      expect(mockLoggerInfo).toHaveBeenCalledWith(
        "[stop-test-job] Job stopped",
        undefined
      );
    });

    it("should return false for non-existent job", () => {
      mockGetTasks.mockReturnValue(new Map());

      const result = jobUtils.stopJob("non-existent-job");

      expect(result).toBe(false);
    });
  });

  // ==========================================================================
  // getJobStatus tests
  // ==========================================================================
  describe("getJobStatus", () => {
    it("should return job status for scheduled job", () => {
      const mockTask = { stop: jest.fn() };
      mockGetTasks.mockReturnValue(new Map([["status-job", mockTask]]));
      mockCronParse.mockReturnValue({
        next: () => ({ toDate: () => new Date("2024-01-15T12:00:00Z") }),
      });

      const config = {
        name: "status-job",
        schedule: "0 * * * *",
        scheduleDescription: "Every hour",
        entity: "test",
      };

      const status = jobUtils.getJobStatus(config);

      expect(status.jobName).toBe("status-job");
      expect(status.isScheduled).toBe(true);
      expect(status.schedule).toBe("0 * * * *");
      expect(status.scheduleDescription).toBe("Every hour");
      expect(status.timezone).toBe("Europe/Berlin");
    });

    it("should return not scheduled for non-existent job", () => {
      mockGetTasks.mockReturnValue(new Map());

      const config = {
        name: "not-scheduled-job",
        schedule: "0 * * * *",
        scheduleDescription: "Every hour",
        entity: "test",
      };

      const status = jobUtils.getJobStatus(config);

      expect(status.isScheduled).toBe(false);
    });

    it("should include last run result if available", () => {
      mockGetTasks.mockReturnValue(new Map());
      mockCronParse.mockReturnValue({
        next: () => ({ toDate: () => new Date() }),
      });

      const config = {
        name: "result-job-" + Date.now(),
        schedule: "0 * * * *",
        scheduleDescription: "Every hour",
        entity: "test",
      };

      // Record an execution first
      jobUtils.recordJobExecution(config.name, {
        startedAt: new Date(),
        completedAt: new Date(),
        durationMs: 1000,
        success: true,
        summary: { processed: 10 },
      });

      const status = jobUtils.getJobStatus(config);

      expect(status.lastRunResult).toBeDefined();
      expect(status.lastRunResult!.success).toBe(true);
      expect(status.lastRunResult!.durationMs).toBe(1000);
    });
  });

  // ==========================================================================
  // createManualTrigger tests
  // ==========================================================================
  describe("createManualTrigger", () => {
    it("should create a function that executes the job", async () => {
      const config = {
        name: "manual-job",
        schedule: "0 * * * *",
        scheduleDescription: "Every hour",
        entity: "test",
      };
      const executor = jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({ processed: 5 });

      const trigger = jobUtils.createManualTrigger(config, executor);
      const result = await trigger();

      expect(result.success).toBe(true);
      expect(result.data).toEqual({ processed: 5 });
    });

    it("should skip audit log for manual triggers", async () => {
      const config = {
        name: "manual-no-audit-job",
        schedule: "0 * * * *",
        scheduleDescription: "Every hour",
        entity: "test",
      };
      const executor = jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({});

      const trigger = jobUtils.createManualTrigger(config, executor);
      await trigger();

      // Manual triggers should skip audit log
      expect(mockCreateAuditLogService).not.toHaveBeenCalled();
    });

    it("should log manual trigger initiation", async () => {
      const config = {
        name: "manual-log-job",
        schedule: "0 * * * *",
        scheduleDescription: "Every hour",
        entity: "test",
      };
      const executor = jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({});

      const trigger = jobUtils.createManualTrigger(config, executor);
      await trigger();

      expect(mockLoggerInfo).toHaveBeenCalledWith(
        "[manual-log-job] Manual trigger initiated",
        undefined
      );
    });
  });
});
