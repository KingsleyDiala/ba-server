import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock retention config service
jest.unstable_mockModule("../../../src/services/db/retention/retention-config-service.js", () => ({
  __esModule: true,
  getAllRetentionConfigs: jest.fn(),
  getAllRetentionConfigsWithStats: jest.fn(),
  getRetentionConfig: jest.fn(),
  getRetentionConfigWithStats: jest.fn(),
  updateRetentionConfig: jest.fn(),
  getRetentionConfigHistory: jest.fn(),
  placeHold: jest.fn(),
  releaseHold: jest.fn(),
  getAllHolds: jest.fn(),
  getActiveHolds: jest.fn(),
  isEntityOnHold: jest.fn(),
}));

// Mock deletion service
jest.unstable_mockModule("../../../src/services/db/retention/deletion-service.js", () => ({
  __esModule: true,
  smartDelete: jest.fn(),
  smartDeleteMany: jest.fn(),
  restoreEntity: jest.fn(),
  previewDeletion: jest.fn(),
}));

// Mock data retention cleanup job
jest.unstable_mockModule("../../../src/jobs/data-retention-cleanup.js", () => ({
  __esModule: true,
  triggerDataRetentionCleanup: jest.fn(),
  previewDataRetentionCleanup: jest.fn(),
  getDataRetentionCleanupJobStatus: jest.fn(),
}));

// Mock prisma client
jest.unstable_mockModule("../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    dataRetentionLog: {
      findMany: jest.fn(),
      count: jest.fn(),
      groupBy: jest.fn(),
    },
  },
}));

// Mock translation helper
jest.unstable_mockModule("../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({
    retention: {
      configsRetrieved: () => "Retention configs retrieved successfully",
      configRetrieved: () => "Retention config retrieved successfully",
      configNotFound: () => "Retention config not found",
      configUpdated: () => "Retention config updated successfully",
      deletionPreviewRetrieved: () => "Deletion preview retrieved successfully",
      entitySoftDeleted: () => "Entity soft deleted successfully",
      entityHardDeleted: () => "Entity hard deleted successfully",
      entitiesDeleted: (p: any) =>
        `Deleted ${p.hardDeleted} hard, ${p.softDeleted} soft, ${p.blocked} blocked`,
      entityRestored: () => "Entity restored successfully",
      cleanupStatusRetrieved: () => "Cleanup status retrieved successfully",
      cleanupPreviewRetrieved: () => "Cleanup preview retrieved successfully",
      cleanupCompleted: () => "Cleanup completed successfully",
      logsRetrieved: () => "Logs retrieved successfully",
      logStatsRetrieved: () => "Log stats retrieved successfully",
      configHistoryRetrieved: () => "Config history retrieved successfully",
      holdsRetrieved: () => "Holds retrieved successfully",
      holdPlaced: () => "Hold placed successfully",
      holdReleased: () => "Hold released successfully",
      holdMissingFields: () => "entity_name and reason are required",
    },
    error: {
      unauthorized: () => "Unauthorized",
      validation: {
        idsRequired: () => "IDs are required",
      },
    },
  })),
}));

// Import mocked services
const retentionConfigService = (await import(
  "../../../src/services/db/retention/retention-config-service.js"
)) as any;
const deletionService = (await import(
  "../../../src/services/db/retention/deletion-service.js"
)) as any;
const cleanupJob = (await import("../../../src/jobs/data-retention-cleanup.js")) as any;
const prisma = (await import("../../../src/prismaClient.js")) as any;

// Import controller functions
const {
  getRetentionConfigs,
  getRetentionConfigByEntity,
  updateRetentionConfigHandler,
  previewEntityDeletion,
  deleteEntity,
  deleteEntities,
  restoreEntityHandler,
  getCleanupStatus,
  previewCleanup,
  triggerCleanup,
  getRetentionLogs,
  getRetentionLogStats,
} = await import("../../../src/controllers/retention-controller.js");

describe("Retention Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      headers: {
        "accept-language": "en",
      },
      account: { id: "account-1", email: "admin@example.com" },
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("getRetentionConfigs", () => {
    const mockConfigs = [
      {
        id: "config-1",
        entity_name: "Student",
        soft_delete_days: 30,
        archive_days: 365,
        allow_hard_delete: false,
      },
      {
        id: "config-2",
        entity_name: "Lesson",
        soft_delete_days: 7,
        archive_days: 180,
        allow_hard_delete: true,
      },
    ];

    it("should get all retention configs without stats", async () => {
      mockReq.query = {};
      retentionConfigService.getAllRetentionConfigs.mockResolvedValue(mockConfigs);

      await getRetentionConfigs(mockReq, mockRes, mockNext);

      expect(retentionConfigService.getAllRetentionConfigs).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Retention configs retrieved successfully",
        data: mockConfigs,
      });
    });

    it("should get all retention configs with stats when requested", async () => {
      const configsWithStats = mockConfigs.map(c => ({ ...c, pending_count: 5 }));
      mockReq.query = { withStats: "true" };
      retentionConfigService.getAllRetentionConfigsWithStats.mockResolvedValue(configsWithStats);

      await getRetentionConfigs(mockReq, mockRes, mockNext);

      expect(retentionConfigService.getAllRetentionConfigsWithStats).toHaveBeenCalled();
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Retention configs retrieved successfully",
        data: configsWithStats,
      });
    });
  });

  describe("getRetentionConfigByEntity", () => {
    const mockConfig = {
      id: "config-1",
      entity_name: "Student",
      soft_delete_days: 30,
      archive_days: 365,
    };

    it("should get retention config for entity successfully", async () => {
      mockReq.params = { entityName: "Student" };
      mockReq.query = {};
      retentionConfigService.getRetentionConfig.mockResolvedValue(mockConfig);

      await getRetentionConfigByEntity(mockReq, mockRes, mockNext);

      expect(retentionConfigService.getRetentionConfig).toHaveBeenCalledWith("Student");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Retention config retrieved successfully",
        data: mockConfig,
      });
    });

    it("should get retention config with stats when requested", async () => {
      const configWithStats = { ...mockConfig, pending_count: 5 };
      mockReq.params = { entityName: "Student" };
      mockReq.query = { withStats: "true" };
      retentionConfigService.getRetentionConfigWithStats.mockResolvedValue(configWithStats);

      await getRetentionConfigByEntity(mockReq, mockRes, mockNext);

      expect(retentionConfigService.getRetentionConfigWithStats).toHaveBeenCalledWith("Student");
    });

    it("should return 404 when config not found", async () => {
      mockReq.params = { entityName: "Unknown" };
      mockReq.query = {};
      retentionConfigService.getRetentionConfig.mockResolvedValue(null);

      await getRetentionConfigByEntity(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "Retention config not found",
      });
    });
  });

  describe("updateRetentionConfigHandler", () => {
    const mockUpdatedConfig = {
      id: "config-1",
      entity_name: "Student",
      soft_delete_days: 60,
      archive_days: 730,
    };

    it("should update retention config successfully", async () => {
      mockReq.params = { entityName: "Student" };
      mockReq.body = { soft_delete_days: 60, archive_days: 730 };
      retentionConfigService.updateRetentionConfig.mockResolvedValue(mockUpdatedConfig);

      await updateRetentionConfigHandler(mockReq, mockRes, mockNext);

      expect(retentionConfigService.updateRetentionConfig).toHaveBeenCalledWith(
        "Student",
        { soft_delete_days: 60, archive_days: 730 },
        "account-1"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Retention config updated successfully",
        data: mockUpdatedConfig,
      });
    });

    it("should return 401 when account is missing", async () => {
      mockReq.account = undefined;
      mockReq.params = { entityName: "Student" };
      mockReq.body = { soft_delete_days: 60 };

      await updateRetentionConfigHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "Unauthorized",
      });
    });
  });

  describe("previewEntityDeletion", () => {
    const mockPreview = {
      entity: "Student",
      entity_id: "student-1",
      action: "SOFT_DELETE",
      affected_entities: [
        { entity: "LessonAttendance", count: 5 },
        { entity: "Invoice", count: 2 },
      ],
    };

    it("should preview entity deletion successfully", async () => {
      mockReq.params = { entityName: "Student", entityId: "student-1" };
      deletionService.previewDeletion.mockResolvedValue(mockPreview);

      await previewEntityDeletion(mockReq, mockRes, mockNext);

      expect(deletionService.previewDeletion).toHaveBeenCalledWith(
        "Student",
        "student-1",
        "account-1"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Deletion preview retrieved successfully",
        data: mockPreview,
      });
    });

    it("should return 401 when account is missing", async () => {
      mockReq.account = undefined;
      mockReq.params = { entityName: "Student", entityId: "student-1" };

      await previewEntityDeletion(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
    });
  });

  describe("deleteEntity", () => {
    it("should soft delete entity successfully", async () => {
      mockReq.params = { entityName: "Student", entityId: "student-1" };
      mockReq.body = { reason: "Test deletion", forceSoftDelete: true };
      deletionService.smartDelete.mockResolvedValue({
        entity: "Student",
        entity_id: "student-1",
        action: "SOFT_DELETED",
      });

      await deleteEntity(mockReq, mockRes, mockNext);

      expect(deletionService.smartDelete).toHaveBeenCalledWith(
        "Student",
        "student-1",
        "account-1",
        { reason: "Test deletion", forceSoftDelete: true }
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Entity soft deleted successfully",
        data: expect.objectContaining({ action: "SOFT_DELETED" }),
      });
    });

    it("should hard delete entity when allowed", async () => {
      mockReq.params = { entityName: "TempRecord", entityId: "temp-1" };
      mockReq.body = {};
      deletionService.smartDelete.mockResolvedValue({
        entity: "TempRecord",
        entity_id: "temp-1",
        action: "HARD_DELETED",
      });

      await deleteEntity(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Entity hard deleted successfully",
        data: expect.objectContaining({ action: "HARD_DELETED" }),
      });
    });

    it("should return 401 when account is missing", async () => {
      mockReq.account = undefined;
      mockReq.params = { entityName: "Student", entityId: "student-1" };

      await deleteEntity(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
    });
  });

  describe("deleteEntities", () => {
    it("should delete multiple entities successfully", async () => {
      mockReq.params = { entityName: "Student" };
      mockReq.body = { ids: ["student-1", "student-2"], reason: "Bulk delete" };
      deletionService.smartDeleteMany.mockResolvedValue([
        { entity_id: "student-1", action: "SOFT_DELETED" },
        { entity_id: "student-2", action: "HARD_DELETED" },
      ]);

      await deleteEntities(mockReq, mockRes, mockNext);

      expect(deletionService.smartDeleteMany).toHaveBeenCalledWith(
        "Student",
        ["student-1", "student-2"],
        "account-1",
        { reason: "Bulk delete", forceSoftDelete: false }
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Deleted 1 hard, 1 soft, 0 blocked",
        data: {
          summary: { hardDeleted: 1, softDeleted: 1, blocked: 0 },
          results: expect.any(Array),
        },
      });
    });

    it("should return 400 when ids array is empty", async () => {
      mockReq.params = { entityName: "Student" };
      mockReq.body = { ids: [] };

      await deleteEntities(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "IDs are required",
      });
    });

    it("should return 400 when ids is not an array", async () => {
      mockReq.params = { entityName: "Student" };
      mockReq.body = { ids: "student-1" };

      await deleteEntities(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should return 401 when account is missing", async () => {
      mockReq.account = undefined;
      mockReq.params = { entityName: "Student" };
      mockReq.body = { ids: ["student-1"] };

      await deleteEntities(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
    });
  });

  describe("restoreEntityHandler", () => {
    it("should restore entity successfully", async () => {
      mockReq.params = { entityName: "Student", entityId: "student-1" };
      deletionService.restoreEntity.mockResolvedValue(undefined);

      await restoreEntityHandler(mockReq, mockRes, mockNext);

      expect(deletionService.restoreEntity).toHaveBeenCalledWith(
        "Student",
        "student-1",
        "account-1"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Entity restored successfully",
      });
    });

    it("should return 401 when account is missing", async () => {
      mockReq.account = undefined;
      mockReq.params = { entityName: "Student", entityId: "student-1" };

      await restoreEntityHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
    });
  });

  describe("getCleanupStatus", () => {
    const mockStatus = {
      isRunning: false,
      lastRun: new Date().toISOString(),
      nextScheduledRun: new Date().toISOString(),
    };

    it("should get cleanup status successfully", async () => {
      cleanupJob.getDataRetentionCleanupJobStatus.mockReturnValue(mockStatus);

      await getCleanupStatus(mockReq, mockRes, mockNext);

      expect(cleanupJob.getDataRetentionCleanupJobStatus).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Cleanup status retrieved successfully",
        data: mockStatus,
      });
    });
  });

  describe("previewCleanup", () => {
    const mockPreviewData = [
      { entity_name: "Student", pendingCount: 5, oldestRecord: new Date() },
      { entity_name: "Lesson", pendingCount: 10, oldestRecord: new Date() },
    ];

    it("should preview cleanup successfully", async () => {
      cleanupJob.previewDataRetentionCleanup.mockResolvedValue(mockPreviewData);

      await previewCleanup(mockReq, mockRes, mockNext);

      expect(cleanupJob.previewDataRetentionCleanup).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Cleanup preview retrieved successfully",
        data: {
          totalPending: 15,
          entities: mockPreviewData,
        },
      });
    });
  });

  describe("triggerCleanup", () => {
    const mockResult = {
      processed: 10,
      deleted: 8,
      errors: 2,
    };

    it("should trigger cleanup successfully", async () => {
      cleanupJob.triggerDataRetentionCleanup.mockResolvedValue(mockResult);

      await triggerCleanup(mockReq, mockRes, mockNext);

      expect(cleanupJob.triggerDataRetentionCleanup).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Cleanup completed successfully",
        data: mockResult,
      });
    });
  });

  describe("getRetentionLogs", () => {
    const mockLogs = [
      {
        id: "log-1",
        entity_name: "Student",
        entity_id: "student-1",
        action: "SOFT_DELETED",
        created_at: new Date(),
      },
    ];

    it("should get retention logs with default pagination", async () => {
      mockReq.query = {};
      prisma.default.dataRetentionLog.findMany.mockResolvedValue(mockLogs);
      prisma.default.dataRetentionLog.count.mockResolvedValue(1);

      await getRetentionLogs(mockReq, mockRes, mockNext);

      expect(prisma.default.dataRetentionLog.findMany).toHaveBeenCalledWith({
        where: {},
        orderBy: { created_at: "desc" },
        take: 50,
        skip: 0,
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Logs retrieved successfully",
        data: {
          logs: mockLogs,
          pagination: { total: 1, limit: 50, offset: 0 },
        },
      });
    });

    it("should filter logs by entityName", async () => {
      mockReq.query = { entityName: "Student" };
      prisma.default.dataRetentionLog.findMany.mockResolvedValue(mockLogs);
      prisma.default.dataRetentionLog.count.mockResolvedValue(1);

      await getRetentionLogs(mockReq, mockRes, mockNext);

      expect(prisma.default.dataRetentionLog.findMany).toHaveBeenCalledWith({
        where: { entity_name: "Student" },
        orderBy: { created_at: "desc" },
        take: 50,
        skip: 0,
      });
    });

    it("should filter logs by action", async () => {
      mockReq.query = { action: "SOFT_DELETED" };
      prisma.default.dataRetentionLog.findMany.mockResolvedValue(mockLogs);
      prisma.default.dataRetentionLog.count.mockResolvedValue(1);

      await getRetentionLogs(mockReq, mockRes, mockNext);

      expect(prisma.default.dataRetentionLog.findMany).toHaveBeenCalledWith({
        where: { action: "SOFT_DELETED" },
        orderBy: { created_at: "desc" },
        take: 50,
        skip: 0,
      });
    });

    it("should filter logs by date range", async () => {
      mockReq.query = { startDate: "2024-01-01", endDate: "2024-12-31" };
      prisma.default.dataRetentionLog.findMany.mockResolvedValue(mockLogs);
      prisma.default.dataRetentionLog.count.mockResolvedValue(1);

      await getRetentionLogs(mockReq, mockRes, mockNext);

      expect(prisma.default.dataRetentionLog.findMany).toHaveBeenCalledWith({
        where: {
          created_at: {
            gte: expect.any(Date),
            lte: expect.any(Date),
          },
        },
        orderBy: { created_at: "desc" },
        take: 50,
        skip: 0,
      });
    });

    it("should apply custom pagination", async () => {
      mockReq.query = { limit: "10", offset: "20" };
      prisma.default.dataRetentionLog.findMany.mockResolvedValue(mockLogs);
      prisma.default.dataRetentionLog.count.mockResolvedValue(100);

      await getRetentionLogs(mockReq, mockRes, mockNext);

      expect(prisma.default.dataRetentionLog.findMany).toHaveBeenCalledWith({
        where: {},
        orderBy: { created_at: "desc" },
        take: 10,
        skip: 20,
      });
    });
  });

  describe("getRetentionLogStats", () => {
    it("should get log stats successfully", async () => {
      mockReq.query = { days: "30" };

      prisma.default.dataRetentionLog.groupBy.mockResolvedValueOnce([
        { action: "SOFT_DELETED", _count: { id: 10 } },
        { action: "HARD_DELETED", _count: { id: 5 } },
      ]);
      prisma.default.dataRetentionLog.groupBy.mockResolvedValueOnce([
        { entity_name: "Student", _count: { id: 8 } },
        { entity_name: "Lesson", _count: { id: 7 } },
      ]);
      prisma.default.dataRetentionLog.count.mockResolvedValue(3);

      await getRetentionLogStats(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Log stats retrieved successfully",
        data: {
          period: { days: 30, since: expect.any(Date) },
          byAction: { SOFT_DELETED: 10, HARD_DELETED: 5 },
          byEntity: { Student: 8, Lesson: 7 },
          pendingDeletion: 3,
        },
      });
    });

    it("should use default days when not provided", async () => {
      mockReq.query = {};

      prisma.default.dataRetentionLog.groupBy.mockResolvedValue([]);
      prisma.default.dataRetentionLog.count.mockResolvedValue(0);

      await getRetentionLogStats(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            period: expect.objectContaining({ days: 30 }),
          }),
        })
      );
    });
  });
});
