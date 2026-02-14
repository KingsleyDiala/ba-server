/**
 * Admin Routes Integration Tests
 *
 * Tests the admin API endpoints for:
 * - Cron job status and management
 * - Session cleanup and statistics
 * - Course status update triggers
 * - Login log cleanup
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import request from "supertest";
import express from "express";

// Mock express-rate-limit
jest.unstable_mockModule("express-rate-limit", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn: any) => fn),
}));

// ============================================================
// Mock Admin Controller
// ============================================================

// Cron job status
const mockGetCronJobsStatus = jest.fn((req: any, res: any) =>
  res.json({
    success: true,
    message: "Cron jobs status retrieved",
    data: {
      environment: {
        isProduction: false,
        cronJobsEnabled: true,
        timezone: "Europe/Berlin",
      },
      sessionCleanup: {
        isRunning: false,
        lastRun: "2024-01-15T10:00:00Z",
        nextRun: "2024-01-16T02:00:00Z",
        lastResult: { deletedCount: 15 },
      },
      courseStatusUpdate: {
        isRunning: false,
        lastRun: "2024-01-15T00:00:00Z",
        nextRun: "2024-01-16T00:00:00Z",
        lastResult: { updatedCount: 5 },
      },
      loginLogCleanup: {
        isRunning: false,
        lastRun: "2024-01-15T03:00:00Z",
        nextRun: "2024-01-16T03:00:00Z",
        lastResult: { deletedCount: 100 },
      },
    },
  })
);

// Session statistics
const mockGetSessionStats = jest.fn((req: any, res: any) =>
  res.json({
    success: true,
    message: "Session statistics retrieved",
    data: {
      totalSessions: 150,
      activeSessions: 45,
      revokedSessions: 30,
      expiredSessions: 75,
      averageSessionDuration: "4h 32m",
    },
  })
);

// Session cleanup trigger
const mockTriggerSessionCleanup = jest.fn((req: any, res: any) =>
  res.json({
    success: true,
    message: "Session cleanup completed",
    data: {
      deletedCount: 25,
    },
  })
);

// Session cleanup test (dry run)
const mockTestSessionCleanup = jest.fn((req: any, res: any) => {
  const { days = 90 } = req.query;
  const cleanupDays = Number(days);

  if (isNaN(cleanupDays) || cleanupDays < 1) {
    return res.status(400).json({
      success: false,
      message: "Invalid days parameter",
    });
  }

  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - cleanupDays);

  return res.json({
    success: true,
    message: "Cleanup test completed",
    data: {
      dryRun: true,
      cleanupDays,
      cutoffDate: cutoffDate.toISOString(),
      sessionsToDelete: 15,
      refreshTokensToDelete: 30,
      warning: "This is a dry run. No data was actually deleted.",
    },
  });
});

// Detailed session info
const mockGetDetailedSessionInfo = jest.fn((req: any, res: any) =>
  res.json({
    success: true,
    message: "Detailed session info retrieved",
    data: {
      sessions: [
        {
          id: "session-1",
          created_at: "2024-01-15T10:00:00Z",
          expires_at: "2024-01-22T10:00:00Z",
          is_revoked: false,
          account: {
            email: "user@example.com",
            entity_type: "STUDENT",
            entity_id: "student-123",
          },
        },
      ],
      distribution: {
        active: 45,
        revoked: 30,
        expired: 75,
      },
      pagination: {
        limit: 10,
        offset: 0,
      },
    },
  })
);

// Course status update trigger
const mockTriggerCourseStatusUpdateJob = jest.fn((req: any, res: any) =>
  res.json({
    success: true,
    message: "Course status update triggered",
    data: {
      updatedCount: 8,
    },
  })
);

// Login log cleanup trigger
const mockTriggerLoginLogCleanupJob = jest.fn((req: any, res: any) =>
  res.json({
    success: true,
    message: "Login log cleanup triggered",
    data: {
      deletedCount: 500,
      retentionDays: 90,
    },
  })
);

jest.unstable_mockModule("../../../src/controllers/admin-controller.js", () => ({
  __esModule: true,
  getCronJobsStatus: mockGetCronJobsStatus,
  getSessionStats: mockGetSessionStats,
  triggerSessionCleanup: mockTriggerSessionCleanup,
  testSessionCleanup: mockTestSessionCleanup,
  getDetailedSessionInfo: mockGetDetailedSessionInfo,
  triggerCourseStatusUpdateJob: mockTriggerCourseStatusUpdateJob,
  triggerLoginLogCleanupJob: mockTriggerLoginLogCleanupJob,
}));

// ============================================================
// Mock Authentication Middleware
// ============================================================

// Control flags
let shouldAuthenticate = true;
let shouldBeAdmin = true;

const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "admin-account-123",
    email: "admin@example.com",
    entity_type: "ADMIN",
    entity_id: "admin-123",
  };
  req.user = req.account;
  next();
});

const mockRequireAdmin = jest.fn((req: any, res: any, next: any) => {
  if (!shouldBeAdmin) {
    return res.status(403).json({ success: false, message: "Admin access required" });
  }
  next();
});

jest.unstable_mockModule("../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
  requireAdmin: mockRequireAdmin,
}));

describe("Admin Routes Integration Tests", () => {
  let app: express.Express;
  let adminRoutes: any;

  beforeAll(async () => {
    const routeModule = await import("../../../src/routes/admin-routes.js");
    adminRoutes = routeModule.default;

    app = express();
    app.use(express.json());
    app.use("/api/admin", adminRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
    shouldBeAdmin = true;
  });

  // ============================================================
  // Authentication and Authorization Tests
  // ============================================================

  describe("Authentication and Authorization", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/admin/cron-jobs/status").expect(401);
    });

    it("should return 403 for non-admin users", async () => {
      shouldBeAdmin = false;
      const response = await request(app).get("/api/admin/cron-jobs/status").expect(403);
      expect(response.body.message).toBe("Admin access required");
    });

    it("should allow authenticated admin users", async () => {
      const response = await request(app).get("/api/admin/cron-jobs/status").expect(200);
      expect(response.body.success).toBe(true);
    });

    it("should apply authentication middleware to all routes", async () => {
      shouldAuthenticate = false;

      // Test multiple routes
      await request(app).get("/api/admin/cron-jobs/status").expect(401);
      await request(app).get("/api/admin/sessions/stats").expect(401);
      await request(app).post("/api/admin/sessions/cleanup/trigger").expect(401);
    });

    it("should apply admin middleware to all routes", async () => {
      shouldBeAdmin = false;

      // Test multiple routes
      await request(app).get("/api/admin/cron-jobs/status").expect(403);
      await request(app).get("/api/admin/sessions/stats").expect(403);
      await request(app).post("/api/admin/sessions/cleanup/trigger").expect(403);
    });
  });

  // ============================================================
  // Cron Job Status Tests
  // ============================================================

  describe("Cron Job Status Routes", () => {
    describe("GET /api/admin/cron-jobs/status", () => {
      it("should get cron jobs status", async () => {
        const response = await request(app).get("/api/admin/cron-jobs/status").expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe("Cron jobs status retrieved");
        expect(response.body.data).toHaveProperty("environment");
        expect(response.body.data).toHaveProperty("sessionCleanup");
        expect(response.body.data).toHaveProperty("courseStatusUpdate");
        expect(response.body.data).toHaveProperty("loginLogCleanup");
        expect(mockGetCronJobsStatus).toHaveBeenCalled();
      });

      it("should include environment info in cron status", async () => {
        const response = await request(app).get("/api/admin/cron-jobs/status").expect(200);

        const { environment } = response.body.data;
        expect(environment).toHaveProperty("isProduction");
        expect(environment).toHaveProperty("cronJobsEnabled");
        expect(environment).toHaveProperty("timezone");
      });

      it("should include job details for each cron job", async () => {
        const response = await request(app).get("/api/admin/cron-jobs/status").expect(200);

        const { sessionCleanup } = response.body.data;
        expect(sessionCleanup).toHaveProperty("isRunning");
        expect(sessionCleanup).toHaveProperty("lastRun");
        expect(sessionCleanup).toHaveProperty("nextRun");
        expect(sessionCleanup).toHaveProperty("lastResult");
      });
    });
  });

  // ============================================================
  // Session Management Tests
  // ============================================================

  describe("Session Management Routes", () => {
    describe("GET /api/admin/sessions/stats", () => {
      it("should get session statistics", async () => {
        const response = await request(app).get("/api/admin/sessions/stats").expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe("Session statistics retrieved");
        expect(response.body.data).toHaveProperty("totalSessions");
        expect(response.body.data).toHaveProperty("activeSessions");
        expect(response.body.data).toHaveProperty("revokedSessions");
        expect(response.body.data).toHaveProperty("expiredSessions");
        expect(mockGetSessionStats).toHaveBeenCalled();
      });

      it("should support filtering by account_id", async () => {
        await request(app)
          .get("/api/admin/sessions/stats")
          .query({ account_id: "account-123" })
          .expect(200);

        expect(mockGetSessionStats).toHaveBeenCalled();
      });
    });

    describe("POST /api/admin/sessions/cleanup/trigger", () => {
      it("should trigger session cleanup", async () => {
        const response = await request(app)
          .post("/api/admin/sessions/cleanup/trigger")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe("Session cleanup completed");
        expect(response.body.data).toHaveProperty("deletedCount");
        expect(mockTriggerSessionCleanup).toHaveBeenCalled();
      });

      it("should return deleted count after cleanup", async () => {
        const response = await request(app)
          .post("/api/admin/sessions/cleanup/trigger")
          .expect(200);

        expect(response.body.data.deletedCount).toBe(25);
      });
    });

    describe("GET /api/admin/sessions/cleanup/test", () => {
      it("should perform dry run cleanup test", async () => {
        const response = await request(app)
          .get("/api/admin/sessions/cleanup/test")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe("Cleanup test completed");
        expect(response.body.data).toHaveProperty("dryRun", true);
        expect(response.body.data).toHaveProperty("sessionsToDelete");
        expect(response.body.data).toHaveProperty("refreshTokensToDelete");
        expect(response.body.data).toHaveProperty("warning");
        expect(mockTestSessionCleanup).toHaveBeenCalled();
      });

      it("should support custom days parameter", async () => {
        const response = await request(app)
          .get("/api/admin/sessions/cleanup/test")
          .query({ days: 30 })
          .expect(200);

        expect(response.body.data.cleanupDays).toBe(30);
      });

      it("should use default 90 days when not specified", async () => {
        const response = await request(app)
          .get("/api/admin/sessions/cleanup/test")
          .expect(200);

        expect(response.body.data.cleanupDays).toBe(90);
      });

      it("should return 400 for invalid days parameter", async () => {
        const response = await request(app)
          .get("/api/admin/sessions/cleanup/test")
          .query({ days: "invalid" })
          .expect(400);

        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe("Invalid days parameter");
      });

      it("should return 400 for days less than 1", async () => {
        const response = await request(app)
          .get("/api/admin/sessions/cleanup/test")
          .query({ days: 0 })
          .expect(400);

        expect(response.body.success).toBe(false);
      });
    });

    describe("GET /api/admin/sessions/detailed", () => {
      it("should get detailed session information", async () => {
        const response = await request(app).get("/api/admin/sessions/detailed").expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe("Detailed session info retrieved");
        expect(response.body.data).toHaveProperty("sessions");
        expect(response.body.data).toHaveProperty("distribution");
        expect(response.body.data).toHaveProperty("pagination");
        expect(mockGetDetailedSessionInfo).toHaveBeenCalled();
      });

      it("should include session details with account info", async () => {
        const response = await request(app).get("/api/admin/sessions/detailed").expect(200);

        const sessions = response.body.data.sessions;
        expect(sessions.length).toBeGreaterThan(0);
        expect(sessions[0]).toHaveProperty("id");
        expect(sessions[0]).toHaveProperty("created_at");
        expect(sessions[0]).toHaveProperty("expires_at");
        expect(sessions[0]).toHaveProperty("is_revoked");
        expect(sessions[0]).toHaveProperty("account");
        expect(sessions[0].account).toHaveProperty("email");
      });

      it("should include session distribution", async () => {
        const response = await request(app).get("/api/admin/sessions/detailed").expect(200);

        const { distribution } = response.body.data;
        expect(distribution).toHaveProperty("active");
        expect(distribution).toHaveProperty("revoked");
        expect(distribution).toHaveProperty("expired");
      });

      it("should support pagination parameters", async () => {
        await request(app)
          .get("/api/admin/sessions/detailed")
          .query({ limit: 20, offset: 10 })
          .expect(200);

        expect(mockGetDetailedSessionInfo).toHaveBeenCalled();
      });

      it("should support filtering by account_id", async () => {
        await request(app)
          .get("/api/admin/sessions/detailed")
          .query({ account_id: "account-123" })
          .expect(200);

        expect(mockGetDetailedSessionInfo).toHaveBeenCalled();
      });
    });
  });

  // ============================================================
  // Course Status Update Tests
  // ============================================================

  describe("Course Status Update Routes", () => {
    describe("POST /api/admin/courses/status-update/trigger", () => {
      it("should trigger course status update job", async () => {
        const response = await request(app)
          .post("/api/admin/courses/status-update/trigger")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe("Course status update triggered");
        expect(response.body.data).toHaveProperty("updatedCount");
        expect(mockTriggerCourseStatusUpdateJob).toHaveBeenCalled();
      });

      it("should return updated count after status update", async () => {
        const response = await request(app)
          .post("/api/admin/courses/status-update/trigger")
          .expect(200);

        expect(response.body.data.updatedCount).toBe(8);
      });
    });
  });

  // ============================================================
  // Login Log Cleanup Tests
  // ============================================================

  describe("Login Log Cleanup Routes", () => {
    describe("POST /api/admin/login-logs/cleanup/trigger", () => {
      it("should trigger login log cleanup job", async () => {
        const response = await request(app)
          .post("/api/admin/login-logs/cleanup/trigger")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe("Login log cleanup triggered");
        expect(response.body.data).toHaveProperty("deletedCount");
        expect(response.body.data).toHaveProperty("retentionDays");
        expect(mockTriggerLoginLogCleanupJob).toHaveBeenCalled();
      });

      it("should return cleanup results", async () => {
        const response = await request(app)
          .post("/api/admin/login-logs/cleanup/trigger")
          .expect(200);

        expect(response.body.data.deletedCount).toBe(500);
        expect(response.body.data.retentionDays).toBe(90);
      });
    });
  });

  // ============================================================
  // Error Handling Tests
  // ============================================================

  describe("Error Handling", () => {
    it("should handle cleanup job failures gracefully", async () => {
      mockTriggerSessionCleanup.mockImplementationOnce((req: any, res: any) =>
        res.status(500).json({
          success: false,
          message: "Session cleanup failed",
          error: "Database connection error",
        })
      );

      const response = await request(app)
        .post("/api/admin/sessions/cleanup/trigger")
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe("Session cleanup failed");
      expect(response.body).toHaveProperty("error");
    });

    it("should handle course status update failures", async () => {
      mockTriggerCourseStatusUpdateJob.mockImplementationOnce((req: any, res: any) =>
        res.status(500).json({
          success: false,
          message: "Course status update failed",
          error: "Timeout error",
        })
      );

      const response = await request(app)
        .post("/api/admin/courses/status-update/trigger")
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe("Course status update failed");
    });

    it("should handle login log cleanup failures", async () => {
      mockTriggerLoginLogCleanupJob.mockImplementationOnce((req: any, res: any) =>
        res.status(500).json({
          success: false,
          message: "Login log cleanup failed",
          error: "Unknown error",
        })
      );

      const response = await request(app)
        .post("/api/admin/login-logs/cleanup/trigger")
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe("Login log cleanup failed");
    });
  });

  // ============================================================
  // Response Format Tests
  // ============================================================

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      const response = await request(app).get("/api/admin/cron-jobs/status").expect(200);

      expect(response.body).toHaveProperty("success", true);
      expect(response.body).toHaveProperty("message");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format for auth errors", async () => {
      shouldAuthenticate = false;

      const response = await request(app).get("/api/admin/cron-jobs/status").expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });

    it("should return consistent error response format for admin errors", async () => {
      shouldBeAdmin = false;

      const response = await request(app).get("/api/admin/cron-jobs/status").expect(403);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });

  // ============================================================
  // Route Configuration Tests
  // ============================================================

  describe("Route Configuration", () => {
    it("should return 404 for undefined admin routes", async () => {
      await request(app).get("/api/admin/undefined-route").expect(404);
    });

    it("should only accept GET for status routes", async () => {
      // POST should return 404 for GET-only routes
      await request(app).post("/api/admin/cron-jobs/status").expect(404);
      await request(app).post("/api/admin/sessions/stats").expect(404);
    });

    it("should only accept POST for trigger routes", async () => {
      // GET should return 404 for POST-only routes
      await request(app).get("/api/admin/sessions/cleanup/trigger").expect(404);
      await request(app).get("/api/admin/courses/status-update/trigger").expect(404);
      await request(app).get("/api/admin/login-logs/cleanup/trigger").expect(404);
    });

    it("should have test cleanup as GET (dry run)", async () => {
      // Test cleanup should be GET (it's a dry run, no side effects)
      const response = await request(app)
        .get("/api/admin/sessions/cleanup/test")
        .expect(200);

      expect(response.body.data.dryRun).toBe(true);
    });
  });

  // ============================================================
  // Request Parameter Handling Tests
  // ============================================================

  describe("Request Parameter Handling", () => {
    it("should pass query parameters to controllers", async () => {
      await request(app)
        .get("/api/admin/sessions/stats")
        .query({ account_id: "test-account" });

      const call = mockGetSessionStats.mock.calls[0];
      const req = call[0];
      expect(req.query.account_id).toBe("test-account");
    });

    it("should handle pagination parameters", async () => {
      await request(app)
        .get("/api/admin/sessions/detailed")
        .query({ limit: "15", offset: "5" });

      const call = mockGetDetailedSessionInfo.mock.calls[0];
      const req = call[0];
      expect(req.query.limit).toBe("15");
      expect(req.query.offset).toBe("5");
    });

    it("should handle missing optional parameters gracefully", async () => {
      const response = await request(app)
        .get("/api/admin/sessions/detailed")
        .expect(200);

      // Should use defaults
      expect(response.body.data.pagination.limit).toBe(10);
      expect(response.body.data.pagination.offset).toBe(0);
    });
  });
});
