/**
 * Retention Routes Integration Tests
 *
 * Tests the data retention management API endpoints for:
 * - Retention configuration management
 * - Entity deletion (soft/hard delete)
 * - Entity restoration
 * - Cleanup job management
 * - Retention logs and statistics
 * - Role-based access control (SUPER_ADMIN, OWNER, ADMIN)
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

// Mock retention controllers
const mockGetRetentionConfigs = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetRetentionConfigByEntity = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockUpdateRetentionConfigHandler = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockPreviewEntityDeletion = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDeleteEntity = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDeleteEntities = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockRestoreEntityHandler = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetCleanupStatus = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockPreviewCleanup = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockTriggerCleanup = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetRetentionLogs = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetRetentionLogStats = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetRetentionConfigHistoryHandler = jest.fn((req: any, res: any) => res.json({ success: true, data: { logs: [], total: 0 } }));
const mockGetHoldsHandler = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockPlaceHoldHandler = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockReleaseHoldHandler = jest.fn((req: any, res: any) => res.json({ success: true }));

jest.unstable_mockModule("../../../src/controllers/retention-controller.js", () => ({
  __esModule: true,
  getRetentionConfigs: mockGetRetentionConfigs,
  getRetentionConfigByEntity: mockGetRetentionConfigByEntity,
  updateRetentionConfigHandler: mockUpdateRetentionConfigHandler,
  getRetentionConfigHistoryHandler: mockGetRetentionConfigHistoryHandler,
  previewEntityDeletion: mockPreviewEntityDeletion,
  deleteEntity: mockDeleteEntity,
  deleteEntities: mockDeleteEntities,
  restoreEntityHandler: mockRestoreEntityHandler,
  getCleanupStatus: mockGetCleanupStatus,
  previewCleanup: mockPreviewCleanup,
  triggerCleanup: mockTriggerCleanup,
  getRetentionLogs: mockGetRetentionLogs,
  getRetentionLogStats: mockGetRetentionLogStats,
  getHoldsHandler: mockGetHoldsHandler,
  placeHoldHandler: mockPlaceHoldHandler,
  releaseHoldHandler: mockReleaseHoldHandler,
}));

// Control flags for middleware behavior
let shouldAuthenticate = true;
let hasRequiredRole = true;

// Mock account auth middleware
const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "account-123",
    entity_type: "USER",
    entity_id: "user-123",
    roles: ["SUPER_ADMIN"],
  };
  next();
});

const mockRequireRoles = jest.fn((roles: string[]) => (req: any, res: any, next: any) => {
  if (!hasRequiredRole) {
    return res.status(403).json({ success: false, message: "Forbidden - Insufficient role" });
  }
  next();
});

jest.unstable_mockModule("../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
  requireRoles: mockRequireRoles,
}));

describe("Retention Routes Integration Tests", () => {
  let app: express.Express;
  let retentionRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import("../../../src/routes/retention-routes.js");
    retentionRoutes = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/admin/retention", retentionRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
    hasRequiredRole = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated configs request", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/admin/retention/configs").expect(401);
    });

    it("should return 401 for unauthenticated logs request", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/admin/retention/logs").expect(401);
    });

    it("should return 401 for unauthenticated cleanup request", async () => {
      shouldAuthenticate = false;

      await request(app).post("/api/v1/admin/retention/cleanup/run").expect(401);
    });

    it("should return 401 for unauthenticated delete request", async () => {
      shouldAuthenticate = false;

      await request(app).delete("/api/v1/admin/retention/User/user-123").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetRetentionConfigs.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app).get("/api/v1/admin/retention/configs").expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("Role-Based Access Control", () => {
    it("should return 403 without SUPER_ADMIN, OWNER, or ADMIN role", async () => {
      hasRequiredRole = false;

      await request(app).get("/api/v1/admin/retention/configs").expect(403);
    });

    it("should allow access for SUPER_ADMIN role", async () => {
      mockGetRetentionConfigs.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app).get("/api/v1/admin/retention/configs").expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /retention/configs", () => {
    it("should get all retention configurations", async () => {
      const mockData = [
        { entity_name: "User", soft_delete_days: 30, archive_days: 365, allow_hard_delete: false },
        { entity_name: "Student", soft_delete_days: 90, archive_days: 730, allow_hard_delete: true },
        { entity_name: "Invoice", soft_delete_days: 60, archive_days: 3650, allow_hard_delete: false },
      ];
      mockGetRetentionConfigs.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app).get("/api/v1/admin/retention/configs").expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(3);
      expect(mockGetRetentionConfigs).toHaveBeenCalled();
    });

    it("should include pending counts when withStats=true", async () => {
      mockGetRetentionConfigs.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [
            { entity_name: "User", pending_soft_delete: 5, pending_hard_delete: 2 },
            { entity_name: "Student", pending_soft_delete: 10, pending_hard_delete: 0 },
          ],
        });
      });

      const response = await request(app)
        .get("/api/v1/admin/retention/configs?withStats=true")
        .expect(200);

      expect(response.body.data[0].pending_soft_delete).toBe(5);
    });
  });

  describe("GET /retention/configs/:entityName", () => {
    it("should get retention configuration for a specific entity", async () => {
      mockGetRetentionConfigByEntity.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            entity_name: "User",
            soft_delete_days: 30,
            archive_days: 365,
            allow_hard_delete: false,
            requires_anonymization: true,
            delete_permission: "DELETE_USERS",
          },
        });
      });

      const response = await request(app)
        .get("/api/v1/admin/retention/configs/User")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.entity_name).toBe("User");
      expect(mockGetRetentionConfigByEntity).toHaveBeenCalled();
    });

    it("should return 404 for non-existent entity config", async () => {
      mockGetRetentionConfigByEntity.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Entity configuration not found" });
      });

      const response = await request(app)
        .get("/api/v1/admin/retention/configs/NonExistent")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("PUT /retention/configs/:entityName", () => {
    it("should update retention configuration for an entity", async () => {
      const updateData = {
        soft_delete_days: 45,
        archive_days: 400,
        allow_hard_delete: true,
      };

      mockUpdateRetentionConfigHandler.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { entity_name: "User", ...updateData },
          message: "Retention configuration updated",
        });
      });

      const response = await request(app)
        .put("/api/v1/admin/retention/configs/User")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.soft_delete_days).toBe(45);
      expect(mockUpdateRetentionConfigHandler).toHaveBeenCalled();
    });

    it("should validate minimum retention days", async () => {
      mockUpdateRetentionConfigHandler.mockImplementation((req: any, res: any) => {
        res.status(400).json({
          success: false,
          message: "Soft delete days must be at least 7 days",
        });
      });

      const response = await request(app)
        .put("/api/v1/admin/retention/configs/User")
        .send({ soft_delete_days: 3 })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("GET /retention/preview/:entityName/:entityId", () => {
    it("should preview deletion impact", async () => {
      mockPreviewEntityDeletion.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            entity: { id: "user-123", type: "User", name: "Max Mustermann" },
            will_be_soft_deleted: true,
            related_records: {
              students: 2,
              invoices: 5,
              appointments: 10,
            },
            warnings: ["User has 2 active student relationships"],
          },
        });
      });

      const response = await request(app)
        .get("/api/v1/admin/retention/preview/User/user-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.related_records).toBeDefined();
      expect(mockPreviewEntityDeletion).toHaveBeenCalled();
    });

    it("should return 404 for non-existent entity", async () => {
      mockPreviewEntityDeletion.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Entity not found" });
      });

      const response = await request(app)
        .get("/api/v1/admin/retention/preview/User/non-existent")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("DELETE /retention/:entityName/:entityId", () => {
    it("should soft delete a single entity", async () => {
      mockDeleteEntity.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            id: "user-123",
            deleted_at: new Date().toISOString(),
            deletion_type: "SOFT_DELETE",
          },
          message: "Entity soft deleted",
        });
      });

      const response = await request(app)
        .delete("/api/v1/admin/retention/User/user-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.deletion_type).toBe("SOFT_DELETE");
      expect(mockDeleteEntity).toHaveBeenCalled();
    });

    it("should force soft delete when forceSoftDelete is true", async () => {
      mockDeleteEntity.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "user-123", deletion_type: "SOFT_DELETE" },
        });
      });

      const response = await request(app)
        .delete("/api/v1/admin/retention/User/user-123")
        .send({ forceSoftDelete: true })
        .expect(200);

      expect(response.body.success).toBe(true);
    });

    it("should include reason in deletion", async () => {
      mockDeleteEntity.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "user-123", reason: "GDPR request" },
        });
      });

      const response = await request(app)
        .delete("/api/v1/admin/retention/User/user-123")
        .send({ reason: "GDPR request" })
        .expect(200);

      expect(response.body.data.reason).toBe("GDPR request");
    });
  });

  describe("DELETE /retention/:entityName", () => {
    it("should delete multiple entities", async () => {
      mockDeleteEntities.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            deleted: ["user-1", "user-2", "user-3"],
            count: 3,
          },
          message: "3 entities deleted",
        });
      });

      const response = await request(app)
        .delete("/api/v1/admin/retention/User")
        .send({ ids: ["user-1", "user-2", "user-3"] })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.count).toBe(3);
      expect(mockDeleteEntities).toHaveBeenCalled();
    });

    it("should handle partial delete failure", async () => {
      mockDeleteEntities.mockImplementation((req: any, res: any) => {
        res.status(207).json({
          success: true,
          data: {
            deleted: ["user-1"],
            failed: [{ id: "user-2", reason: "Has active relationships" }],
          },
        });
      });

      const response = await request(app)
        .delete("/api/v1/admin/retention/User")
        .send({ ids: ["user-1", "user-2"] })
        .expect(207);

      expect(response.body.data.failed).toHaveLength(1);
    });
  });

  describe("POST /retention/:entityName/:entityId/restore", () => {
    it("should restore a soft-deleted entity", async () => {
      mockRestoreEntityHandler.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "user-123", deleted_at: null },
          message: "Entity restored successfully",
        });
      });

      const response = await request(app)
        .post("/api/v1/admin/retention/User/user-123/restore")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.deleted_at).toBeNull();
      expect(mockRestoreEntityHandler).toHaveBeenCalled();
    });

    it("should return 404 for non-existent entity", async () => {
      mockRestoreEntityHandler.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Entity not found" });
      });

      const response = await request(app)
        .post("/api/v1/admin/retention/User/non-existent/restore")
        .expect(404);

      expect(response.body.success).toBe(false);
    });

    it("should return error for hard-deleted entity", async () => {
      mockRestoreEntityHandler.mockImplementation((req: any, res: any) => {
        res.status(400).json({
          success: false,
          message: "Cannot restore hard-deleted entity",
        });
      });

      const response = await request(app)
        .post("/api/v1/admin/retention/User/user-123/restore")
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("GET /retention/cleanup/status", () => {
    it("should get cleanup job status", async () => {
      mockGetCleanupStatus.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            is_running: false,
            last_run: "2024-01-30T03:00:00Z",
            next_scheduled: "2024-01-31T03:00:00Z",
            last_result: {
              soft_deleted: 5,
              hard_deleted: 2,
              anonymized: 1,
            },
          },
        });
      });

      const response = await request(app)
        .get("/api/v1/admin/retention/cleanup/status")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.is_running).toBe(false);
      expect(mockGetCleanupStatus).toHaveBeenCalled();
    });

    it("should show running status when job is active", async () => {
      mockGetCleanupStatus.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            is_running: true,
            started_at: "2024-01-31T03:00:00Z",
            progress: { processed: 50, total: 100 },
          },
        });
      });

      const response = await request(app)
        .get("/api/v1/admin/retention/cleanup/status")
        .expect(200);

      expect(response.body.data.is_running).toBe(true);
    });
  });

  describe("GET /retention/cleanup/preview", () => {
    it("should preview what would be cleaned up", async () => {
      mockPreviewCleanup.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            entities_to_soft_delete: [
              { type: "User", count: 3, ids: ["u1", "u2", "u3"] },
              { type: "Student", count: 5, ids: ["s1", "s2", "s3", "s4", "s5"] },
            ],
            entities_to_hard_delete: [{ type: "Session", count: 100 }],
            entities_to_anonymize: [{ type: "User", count: 1, ids: ["u10"] }],
          },
        });
      });

      const response = await request(app)
        .get("/api/v1/admin/retention/cleanup/preview")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.entities_to_soft_delete).toHaveLength(2);
      expect(mockPreviewCleanup).toHaveBeenCalled();
    });

    it("should return empty preview when nothing to clean", async () => {
      mockPreviewCleanup.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            entities_to_soft_delete: [],
            entities_to_hard_delete: [],
            entities_to_anonymize: [],
          },
          message: "No entities pending cleanup",
        });
      });

      const response = await request(app)
        .get("/api/v1/admin/retention/cleanup/preview")
        .expect(200);

      expect(response.body.data.entities_to_soft_delete).toEqual([]);
    });
  });

  describe("POST /retention/cleanup/run", () => {
    it("should manually trigger cleanup job", async () => {
      mockTriggerCleanup.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            job_id: "cleanup-123",
            started_at: new Date().toISOString(),
          },
          message: "Cleanup job started",
        });
      });

      const response = await request(app)
        .post("/api/v1/admin/retention/cleanup/run")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.job_id).toBeDefined();
      expect(mockTriggerCleanup).toHaveBeenCalled();
    });

    it("should return error if cleanup is already running", async () => {
      mockTriggerCleanup.mockImplementation((req: any, res: any) => {
        res.status(409).json({
          success: false,
          message: "Cleanup job is already running",
        });
      });

      const response = await request(app)
        .post("/api/v1/admin/retention/cleanup/run")
        .expect(409);

      expect(response.body.success).toBe(false);
    });
  });

  describe("GET /retention/logs", () => {
    it("should get retention logs", async () => {
      const mockData = [
        {
          id: "log-1",
          entity_name: "User",
          entity_id: "user-1",
          action: "SOFT_DELETED",
          performed_at: "2024-01-30T10:00:00Z",
          performed_by: "admin-1",
        },
        {
          id: "log-2",
          entity_name: "Student",
          entity_id: "student-1",
          action: "HARD_DELETED",
          performed_at: "2024-01-30T11:00:00Z",
          performed_by: "system",
        },
      ];
      mockGetRetentionLogs.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app).get("/api/v1/admin/retention/logs").expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(mockGetRetentionLogs).toHaveBeenCalled();
    });

    it("should filter logs by entity name", async () => {
      mockGetRetentionLogs.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/admin/retention/logs?entityName=User")
        .expect(200);

      expect(response.body.query.entityName).toBe("User");
    });

    it("should filter logs by action", async () => {
      mockGetRetentionLogs.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/admin/retention/logs?action=SOFT_DELETED")
        .expect(200);

      expect(response.body.query.action).toBe("SOFT_DELETED");
    });

    it("should filter logs by date range", async () => {
      mockGetRetentionLogs.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/admin/retention/logs?startDate=2024-01-01&endDate=2024-01-31")
        .expect(200);

      expect(response.body.query.startDate).toBe("2024-01-01");
      expect(response.body.query.endDate).toBe("2024-01-31");
    });
  });

  describe("GET /retention/logs/stats", () => {
    it("should get retention log statistics", async () => {
      mockGetRetentionLogStats.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            total_operations: 150,
            by_action: {
              SOFT_DELETED: 100,
              HARD_DELETED: 40,
              RESTORED: 8,
              ANONYMIZED: 2,
            },
            by_entity: {
              User: 50,
              Student: 60,
              Invoice: 40,
            },
          },
        });
      });

      const response = await request(app)
        .get("/api/v1/admin/retention/logs/stats")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.total_operations).toBe(150);
      expect(mockGetRetentionLogStats).toHaveBeenCalled();
    });

    it("should filter stats by days", async () => {
      mockGetRetentionLogStats.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: {}, query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/admin/retention/logs/stats?days=7")
        .expect(200);

      expect(response.body.query.days).toBe("7");
    });
  });

  describe("Route Parameter Validation", () => {
    it("should pass entity name and ID correctly to preview controller", async () => {
      mockPreviewEntityDeletion.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/admin/retention/preview/Student/student-abc")
        .expect(200);

      expect(response.body.params.entityName).toBe("Student");
      expect(response.body.params.entityId).toBe("student-abc");
    });

    it("should pass entity name and ID correctly to delete controller", async () => {
      mockDeleteEntity.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .delete("/api/v1/admin/retention/Invoice/inv-123")
        .expect(200);

      expect(response.body.params.entityName).toBe("Invoice");
      expect(response.body.params.entityId).toBe("inv-123");
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetRetentionConfigs.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app).get("/api/v1/admin/retention/configs").expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app).get("/api/v1/admin/retention/configs").expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });

  // ===========================================================================
  // F8: Config History Routes
  // ===========================================================================
  describe("GET /retention/configs/:entityName/history (F8)", () => {
    it("should get config change history", async () => {
      mockGetRetentionConfigHistoryHandler.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            logs: [
              {
                id: "log-1",
                action: "RETENTION_CONFIG_UPDATED",
                created_at: "2024-06-01T10:00:00Z",
                account_id: "admin-1",
                old_values: { soft_delete_days: 90 },
                new_values: { soft_delete_days: 180 },
              },
            ],
            total: 1,
          },
        });
      });

      const response = await request(app)
        .get("/api/v1/admin/retention/configs/User/history")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.logs).toHaveLength(1);
      expect(response.body.data.total).toBe(1);
      expect(mockGetRetentionConfigHistoryHandler).toHaveBeenCalled();
    });

    it("should return 401 for unauthenticated history request", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/admin/retention/configs/User/history").expect(401);
    });

    it("should return 403 without required role", async () => {
      hasRequiredRole = false;

      await request(app).get("/api/v1/admin/retention/configs/User/history").expect(403);
    });
  });

  // ===========================================================================
  // F7: Legal Hold Routes
  // ===========================================================================
  describe("GET /retention/holds (F7)", () => {
    it("should get active holds", async () => {
      const mockHolds = [
        {
          id: "hold-1",
          entity_name: "Student",
          entity_id: "student-123",
          reason: "Pending litigation",
          placed_at: "2024-06-01T10:00:00Z",
          released_at: null,
        },
      ];
      mockGetHoldsHandler.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockHolds });
      });

      const response = await request(app)
        .get("/api/v1/admin/retention/holds")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(1);
      expect(mockGetHoldsHandler).toHaveBeenCalled();
    });

    it("should pass includeReleased query parameter", async () => {
      mockGetHoldsHandler.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/admin/retention/holds?includeReleased=true")
        .expect(200);

      expect(response.body.query.includeReleased).toBe("true");
    });

    it("should pass entityName filter", async () => {
      mockGetHoldsHandler.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/admin/retention/holds?entityName=Student")
        .expect(200);

      expect(response.body.query.entityName).toBe("Student");
    });

    it("should return 401 for unauthenticated holds request", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/admin/retention/holds").expect(401);
    });
  });

  describe("POST /retention/holds (F7)", () => {
    it("should place a legal hold", async () => {
      const holdData = {
        entity_name: "Student",
        entity_id: "student-123",
        reason: "Pending litigation",
        notes: "Court case #2024-456",
      };

      mockPlaceHoldHandler.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "hold-1", ...holdData },
          message: "Legal hold placed successfully",
        });
      });

      const response = await request(app)
        .post("/api/v1/admin/retention/holds")
        .send(holdData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.entity_name).toBe("Student");
      expect(mockPlaceHoldHandler).toHaveBeenCalled();
    });

    it("should place a wildcard hold (no entity_id)", async () => {
      const holdData = {
        entity_name: "Student",
        reason: "Regulatory investigation",
      };

      mockPlaceHoldHandler.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "hold-2", ...holdData, entity_id: null },
        });
      });

      const response = await request(app)
        .post("/api/v1/admin/retention/holds")
        .send(holdData)
        .expect(201);

      expect(response.body.data.entity_id).toBeNull();
    });

    it("should return 400 for missing required fields", async () => {
      mockPlaceHoldHandler.mockImplementation((req: any, res: any) => {
        res.status(400).json({
          success: false,
          message: "entity_name and reason are required",
        });
      });

      const response = await request(app)
        .post("/api/v1/admin/retention/holds")
        .send({ entity_name: "Student" }) // Missing reason
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it("should return 401 for unauthenticated hold placement", async () => {
      shouldAuthenticate = false;

      await request(app)
        .post("/api/v1/admin/retention/holds")
        .send({ entity_name: "Student", reason: "Test" })
        .expect(401);
    });
  });

  describe("POST /retention/holds/:holdId/release (F7)", () => {
    it("should release a legal hold", async () => {
      mockReleaseHoldHandler.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            id: "hold-1",
            released_at: new Date().toISOString(),
            released_by: "account-123",
          },
          message: "Legal hold released successfully",
        });
      });

      const response = await request(app)
        .post("/api/v1/admin/retention/holds/hold-1/release")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.released_at).toBeDefined();
      expect(mockReleaseHoldHandler).toHaveBeenCalled();
    });

    it("should return 404 for non-existent hold", async () => {
      mockReleaseHoldHandler.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Legal hold not found" });
      });

      const response = await request(app)
        .post("/api/v1/admin/retention/holds/non-existent/release")
        .expect(404);

      expect(response.body.success).toBe(false);
    });

    it("should return 400 for already released hold", async () => {
      mockReleaseHoldHandler.mockImplementation((req: any, res: any) => {
        res.status(400).json({
          success: false,
          message: "This hold has already been released",
        });
      });

      const response = await request(app)
        .post("/api/v1/admin/retention/holds/hold-1/release")
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it("should pass holdId parameter correctly", async () => {
      mockReleaseHoldHandler.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .post("/api/v1/admin/retention/holds/hold-xyz-123/release")
        .expect(200);

      expect(response.body.params.holdId).toBe("hold-xyz-123");
    });
  });
});
