import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import type { Request, Response } from "express";

// ============================================================================
// Admin Controller Tests
// Tests for admin operations - cron jobs, session management
// ============================================================================

// Mock session cleanup job
const mockGetSessionCleanupJobStatus = jest.fn();
const mockTriggerSessionCleanupManually = jest.fn();

jest.unstable_mockModule("../../../src/jobs/session-cleanup.js", () => ({
  __esModule: true,
  getSessionCleanupJobStatus: mockGetSessionCleanupJobStatus,
  triggerSessionCleanupManually: mockTriggerSessionCleanupManually,
}));

// Mock course status update job
const mockGetCourseStatusUpdateJobStatus = jest.fn();
const mockTriggerCourseStatusUpdate = jest.fn();

jest.unstable_mockModule("../../../src/jobs/course-status-update.js", () => ({
  __esModule: true,
  getCourseStatusUpdateJobStatus: mockGetCourseStatusUpdateJobStatus,
  triggerCourseStatusUpdate: mockTriggerCourseStatusUpdate,
}));

// Mock login log cleanup job
const mockGetLoginLogCleanupJobStatus = jest.fn();
const mockTriggerLoginLogCleanup = jest.fn();

jest.unstable_mockModule("../../../src/jobs/login-log-cleanup.js", () => ({
  __esModule: true,
  getLoginLogCleanupJobStatus: mockGetLoginLogCleanupJobStatus,
  triggerLoginLogCleanup: mockTriggerLoginLogCleanup,
}));

// Mock jobs index
const mockGetJobsEnvironmentInfo = jest.fn();

jest.unstable_mockModule("../../../src/jobs/index.js", () => ({
  __esModule: true,
  getJobsEnvironmentInfo: mockGetJobsEnvironmentInfo,
}));

// Mock token cleanup job
const mockGetTokenCleanupJobStatus = jest.fn();

jest.unstable_mockModule("../../../src/jobs/token-cleanup.js", () => ({
  __esModule: true,
  getTokenCleanupJobStatus: mockGetTokenCleanupJobStatus,
}));

// Mock session service
const mockGetSessionStatsService = jest.fn();

jest.unstable_mockModule("../../../src/services/db/auth/session-service.js", () => ({
  __esModule: true,
  getSessionStatsService: mockGetSessionStatsService,
  createAuditLogService: jest.fn(),
  deleteOldSessionsService: jest.fn(),
}));

// Mock Prisma client
const mockSessionCount = jest.fn();
const mockRefreshTokenCount = jest.fn();
const mockSessionFindMany = jest.fn();

jest.unstable_mockModule("../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    session: {
      count: mockSessionCount,
      findMany: mockSessionFindMany,
    },
    refreshToken: {
      count: mockRefreshTokenCount,
    },
  },
}));

// Mock translation helper
jest.unstable_mockModule("../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({
    admin: {
      cronJobsStatusRetrieved: () => "Cron job status retrieved",
      sessionStatisticsRetrieved: () => "Session statistics retrieved",
      sessionCleanupCompleted: () => "Session cleanup completed",
      sessionCleanupFailed: () => "Session cleanup failed",
      cleanupTestCompleted: () => "Cleanup test completed",
      detailedSessionInfoRetrieved: () => "Detailed session info retrieved",
      courseStatusUpdateTriggered: () => "Course status update triggered",
      courseStatusUpdateFailed: () => "Course status update failed",
      courseStatusUpdateError: () => "Course status update error",
      loginLogCleanupTriggered: () => "Login log cleanup triggered",
      loginLogCleanupFailed: () => "Login log cleanup failed",
      loginLogCleanupError: () => "Login log cleanup error",
    },
    error: {
      admin: {
        invalidDaysParameter: () => "Invalid days parameter",
      },
    },
  })),
}));

describe("Admin Controller", () => {
  let adminController: typeof import("../../../src/controllers/admin-controller.js");
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;

  beforeAll(async () => {
    adminController = await import("../../../src/controllers/admin-controller.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      query: {},
      headers: {},
    };

    mockRes = {
      status: jest.fn().mockReturnThis() as any,
      json: jest.fn() as any,
    };
  });

  // ==========================================================================
  // getCronJobsStatus Tests
  // ==========================================================================

  describe("getCronJobsStatus", () => {
    it("should return cron job status", async () => {
      mockGetSessionCleanupJobStatus.mockReturnValueOnce({
        isRunning: false,
        lastRun: new Date().toISOString(),
      });
      mockGetCourseStatusUpdateJobStatus.mockReturnValueOnce({
        isRunning: false,
        lastRun: new Date().toISOString(),
      });
      mockGetLoginLogCleanupJobStatus.mockReturnValueOnce({
        isRunning: false,
        lastRun: new Date().toISOString(),
      });
      mockGetTokenCleanupJobStatus.mockReturnValueOnce({
        isScheduled: true,
        schedule: "0 * * * *",
        revokedRetentionHours: 1,
      });
      mockGetJobsEnvironmentInfo.mockReturnValueOnce({
        nodeEnv: "test",
        enableCron: true,
      });

      await adminController.getCronJobsStatus(mockReq as Request, mockRes as Response, jest.fn());

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.any(String),
        data: expect.objectContaining({
          environment: expect.any(Object),
          sessionCleanup: expect.any(Object),
          courseStatusUpdate: expect.any(Object),
          loginLogCleanup: expect.any(Object),
        }),
      });
    });
  });

  // ==========================================================================
  // getSessionStats Tests
  // ==========================================================================

  describe("getSessionStats", () => {
    it("should return session statistics", async () => {
      mockGetSessionStatsService.mockResolvedValueOnce({
        totalSessions: 100,
        activeSessions: 50,
        revokedSessions: 30,
        expiredSessions: 20,
      });

      await adminController.getSessionStats(mockReq as Request, mockRes as Response, jest.fn());

      expect(mockGetSessionStatsService).toHaveBeenCalledWith(undefined);
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.any(String),
        data: expect.objectContaining({
          totalSessions: 100,
        }),
      });
    });

    it("should filter by account_id when provided", async () => {
      mockReq.query = { account_id: "account-123" };
      mockGetSessionStatsService.mockResolvedValueOnce({});

      await adminController.getSessionStats(mockReq as Request, mockRes as Response, jest.fn());

      expect(mockGetSessionStatsService).toHaveBeenCalledWith("account-123");
    });
  });

  // ==========================================================================
  // triggerSessionCleanup Tests
  // ==========================================================================

  describe("triggerSessionCleanup", () => {
    it("should return success on successful cleanup", async () => {
      mockTriggerSessionCleanupManually.mockResolvedValueOnce({
        success: true,
        deletedCount: 15,
      });

      await adminController.triggerSessionCleanup(
        mockReq as Request,
        mockRes as Response,
        jest.fn()
      );

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.any(String),
        data: {
          deletedCount: 15,
        },
      });
    });

    it("should return error on failed cleanup", async () => {
      mockTriggerSessionCleanupManually.mockResolvedValueOnce({
        success: false,
        error: "Database connection failed",
      });

      await adminController.triggerSessionCleanup(
        mockReq as Request,
        mockRes as Response,
        jest.fn()
      );

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: expect.any(String),
        error: "Database connection failed",
      });
    });
  });

  // ==========================================================================
  // testSessionCleanup Tests
  // ==========================================================================

  describe("testSessionCleanup", () => {
    it("should return cleanup preview with default days", async () => {
      mockSessionCount.mockResolvedValueOnce(10);
      mockRefreshTokenCount.mockResolvedValueOnce(5);

      await adminController.testSessionCleanup(mockReq as Request, mockRes as Response, jest.fn());

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.any(String),
        data: expect.objectContaining({
          dryRun: true,
          cleanupDays: 90,
          sessionsToDelete: 10,
          refreshTokensToDelete: 5,
        }),
      });
    });

    it("should accept custom days parameter", async () => {
      mockReq.query = { days: "30" };
      mockSessionCount.mockResolvedValueOnce(5);
      mockRefreshTokenCount.mockResolvedValueOnce(2);

      await adminController.testSessionCleanup(mockReq as Request, mockRes as Response, jest.fn());

      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            cleanupDays: 30,
          }),
        })
      );
    });

    it("should return error for invalid days parameter", async () => {
      mockReq.query = { days: "invalid" };

      await adminController.testSessionCleanup(mockReq as Request, mockRes as Response, jest.fn());

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: expect.any(String),
      });
    });

    it("should return error for days less than 1", async () => {
      mockReq.query = { days: "0" };

      await adminController.testSessionCleanup(mockReq as Request, mockRes as Response, jest.fn());

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  // ==========================================================================
  // getDetailedSessionInfo Tests
  // ==========================================================================

  describe("getDetailedSessionInfo", () => {
    it("should return detailed session info", async () => {
      mockSessionFindMany.mockResolvedValueOnce([
        { id: "session-1", account: { email: "test@example.com" } },
      ]);
      mockSessionCount
        .mockResolvedValueOnce(50) // active
        .mockResolvedValueOnce(30) // revoked
        .mockResolvedValueOnce(20); // expired

      await adminController.getDetailedSessionInfo(
        mockReq as Request,
        mockRes as Response,
        jest.fn()
      );

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.any(String),
        data: expect.objectContaining({
          sessions: expect.any(Array),
          distribution: {
            active: 50,
            revoked: 30,
            expired: 20,
          },
          pagination: expect.any(Object),
        }),
      });
    });

    it("should filter by account_id", async () => {
      mockReq.query = { account_id: "account-123" };
      mockSessionFindMany.mockResolvedValueOnce([]);
      mockSessionCount.mockResolvedValue(0);

      await adminController.getDetailedSessionInfo(
        mockReq as Request,
        mockRes as Response,
        jest.fn()
      );

      expect(mockSessionFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { account_id: "account-123" },
        })
      );
    });

    it("should handle pagination parameters", async () => {
      mockReq.query = { limit: "5", offset: "10" };
      mockSessionFindMany.mockResolvedValueOnce([]);
      mockSessionCount.mockResolvedValue(0);

      await adminController.getDetailedSessionInfo(
        mockReq as Request,
        mockRes as Response,
        jest.fn()
      );

      expect(mockSessionFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 5,
          skip: 10,
        })
      );
    });
  });

  // ==========================================================================
  // triggerCourseStatusUpdateJob Tests
  // ==========================================================================

  describe("triggerCourseStatusUpdateJob", () => {
    it("should return success on successful update", async () => {
      mockTriggerCourseStatusUpdate.mockResolvedValueOnce({
        success: true,
        updatedCount: 10,
      });

      await adminController.triggerCourseStatusUpdateJob(
        mockReq as Request,
        mockRes as Response,
        jest.fn()
      );

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.any(String),
        data: {
          updatedCount: 10,
        },
      });
    });

    it("should return error on failed update", async () => {
      mockTriggerCourseStatusUpdate.mockResolvedValueOnce({
        success: false,
        error: "Update failed",
      });

      await adminController.triggerCourseStatusUpdateJob(
        mockReq as Request,
        mockRes as Response,
        jest.fn()
      );

      expect(mockRes.status).toHaveBeenCalledWith(500);
    });

    it("should handle exceptions", async () => {
      mockTriggerCourseStatusUpdate.mockRejectedValueOnce(new Error("Unexpected error"));

      await adminController.triggerCourseStatusUpdateJob(
        mockReq as Request,
        mockRes as Response,
        jest.fn()
      );

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: expect.any(String),
        error: "Unexpected error",
      });
    });
  });

  // ==========================================================================
  // triggerLoginLogCleanupJob Tests
  // ==========================================================================

  describe("triggerLoginLogCleanupJob", () => {
    it("should return success on successful cleanup", async () => {
      mockTriggerLoginLogCleanup.mockResolvedValueOnce({
        success: true,
        deletedCount: 100,
        retentionDays: 90,
      });

      await adminController.triggerLoginLogCleanupJob(
        mockReq as Request,
        mockRes as Response,
        jest.fn()
      );

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.any(String),
        data: {
          deletedCount: 100,
          retentionDays: 90,
        },
      });
    });

    it("should return error on failed cleanup", async () => {
      mockTriggerLoginLogCleanup.mockResolvedValueOnce({
        success: false,
        error: "Cleanup failed",
      });

      await adminController.triggerLoginLogCleanupJob(
        mockReq as Request,
        mockRes as Response,
        jest.fn()
      );

      expect(mockRes.status).toHaveBeenCalledWith(500);
    });

    it("should handle exceptions", async () => {
      mockTriggerLoginLogCleanup.mockRejectedValueOnce(new Error("Database error"));

      await adminController.triggerLoginLogCleanupJob(
        mockReq as Request,
        mockRes as Response,
        jest.fn()
      );

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: expect.any(String),
        error: "Database error",
      });
    });
  });
});
