/**
 * Retention Config Change History Tests (F8)
 *
 * Tests that updateRetentionConfig creates audit log entries with old/new values,
 * and that getRetentionConfigHistory retrieves them correctly.
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  dataRetentionConfig: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  auditLog: {
    create: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock app error
jest.unstable_mockModule("../../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
  NotFoundError: class NotFoundError extends Error {
    statusCode = 404;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
}));

describe("Retention Config Change History (F8)", () => {
  let updateRetentionConfig: typeof import("../../../../../src/services/db/retention/retention-config-service.js").updateRetentionConfig;
  let getRetentionConfigHistory: typeof import("../../../../../src/services/db/retention/retention-config-service.js").getRetentionConfigHistory;

  const mockConfig = {
    id: "config-1",
    entity_name: "User",
    display_name: "User Accounts",
    category: "user",
    soft_delete_days: 90,
    archive_days: null,
    min_retention_days: 30,
    allow_hard_delete: true,
    requires_anonymization: false,
    delete_permission: null,
    created_at: new Date("2024-01-01"),
    updated_at: new Date("2024-01-01"),
    updated_by: null,
  };

  beforeAll(async () => {
    const service = await import("../../../../../src/services/db/retention/retention-config-service.js");
    updateRetentionConfig = service.updateRetentionConfig;
    getRetentionConfigHistory = service.getRetentionConfigHistory;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ===========================================================================
  // Audit Log Creation on Config Update
  // ===========================================================================
  describe("updateRetentionConfig creates audit log", () => {
    it("should create audit log with old and new soft_delete_days values", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(mockConfig);
      mockPrisma.dataRetentionConfig.update.mockResolvedValue({
        ...mockConfig,
        soft_delete_days: 180,
      });
      mockPrisma.auditLog.create.mockResolvedValue({});

      await updateRetentionConfig("User", { soft_delete_days: 180 }, "account-1");

      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
        data: {
          action: "RETENTION_CONFIG_UPDATED",
          account_id: "account-1",
          entity: "DataRetentionConfig",
          entity_id: "config-1",
          old_values: { soft_delete_days: 90 },
          new_values: { soft_delete_days: 180 },
        },
      });
    });

    it("should track multiple changed fields in a single audit log entry", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(mockConfig);
      mockPrisma.dataRetentionConfig.update.mockResolvedValue({
        ...mockConfig,
        soft_delete_days: 180,
        allow_hard_delete: false,
        requires_anonymization: true,
      });
      mockPrisma.auditLog.create.mockResolvedValue({});

      await updateRetentionConfig(
        "User",
        { soft_delete_days: 180, allow_hard_delete: false, requires_anonymization: true },
        "account-1"
      );

      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          old_values: {
            soft_delete_days: 90,
            allow_hard_delete: true,
            requires_anonymization: false,
          },
          new_values: {
            soft_delete_days: 180,
            allow_hard_delete: false,
            requires_anonymization: true,
          },
        }),
      });
    });

    it("should track archive_days change from null to a value", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(mockConfig);
      mockPrisma.dataRetentionConfig.update.mockResolvedValue({
        ...mockConfig,
        archive_days: 365,
      });
      mockPrisma.auditLog.create.mockResolvedValue({});

      await updateRetentionConfig("User", { archive_days: 365 }, "account-1");

      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          old_values: { archive_days: null },
          new_values: { archive_days: 365 },
        }),
      });
    });

    it("should NOT create audit log when no fields are changed (all undefined)", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(mockConfig);
      mockPrisma.dataRetentionConfig.update.mockResolvedValue(mockConfig);

      await updateRetentionConfig("User", {}, "account-1");

      expect(mockPrisma.auditLog.create).not.toHaveBeenCalled();
    });

    it("should use the correct entity_id from the config record", async () => {
      const configWithDifferentId = { ...mockConfig, id: "config-xyz-456" };
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(configWithDifferentId);
      mockPrisma.dataRetentionConfig.update.mockResolvedValue({
        ...configWithDifferentId,
        soft_delete_days: 60,
      });
      mockPrisma.auditLog.create.mockResolvedValue({});

      await updateRetentionConfig("User", { soft_delete_days: 60 }, "account-1");

      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          entity_id: "config-xyz-456",
        }),
      });
    });
  });

  // ===========================================================================
  // getRetentionConfigHistory
  // ===========================================================================
  describe("getRetentionConfigHistory", () => {
    it("should return audit log entries for a config entity", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(mockConfig);
      const mockLogs = [
        {
          id: "log-1",
          action: "RETENTION_CONFIG_UPDATED",
          created_at: new Date("2024-06-01"),
          account_id: "account-1",
          old_values: { soft_delete_days: 90 },
          new_values: { soft_delete_days: 180 },
        },
        {
          id: "log-2",
          action: "RETENTION_CONFIG_UPDATED",
          created_at: new Date("2024-05-01"),
          account_id: "account-2",
          old_values: { allow_hard_delete: true },
          new_values: { allow_hard_delete: false },
        },
      ];
      mockPrisma.auditLog.findMany.mockResolvedValue(mockLogs);
      mockPrisma.auditLog.count.mockResolvedValue(2);

      const result = await getRetentionConfigHistory("User");

      expect(result.logs).toHaveLength(2);
      expect(result.total).toBe(2);
      expect(result.logs[0].old_values).toEqual({ soft_delete_days: 90 });
      expect(result.logs[0].new_values).toEqual({ soft_delete_days: 180 });
    });

    it("should throw NotFoundError for non-existent entity", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(null);

      await expect(getRetentionConfigHistory("NonExistent")).rejects.toThrow(/not found/i);
    });

    it("should return empty logs when no history exists", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(mockConfig);
      mockPrisma.auditLog.findMany.mockResolvedValue([]);
      mockPrisma.auditLog.count.mockResolvedValue(0);

      const result = await getRetentionConfigHistory("User");

      expect(result.logs).toEqual([]);
      expect(result.total).toBe(0);
    });

    it("should query with correct filters (entity, entity_id, action)", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(mockConfig);
      mockPrisma.auditLog.findMany.mockResolvedValue([]);
      mockPrisma.auditLog.count.mockResolvedValue(0);

      await getRetentionConfigHistory("User");

      const expectedWhere = {
        entity: "DataRetentionConfig",
        entity_id: "config-1",
        action: "RETENTION_CONFIG_UPDATED",
      };

      expect(mockPrisma.auditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expectedWhere })
      );
      expect(mockPrisma.auditLog.count).toHaveBeenCalledWith({ where: expectedWhere });
    });

    it("should support pagination with limit and offset", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(mockConfig);
      mockPrisma.auditLog.findMany.mockResolvedValue([]);
      mockPrisma.auditLog.count.mockResolvedValue(100);

      await getRetentionConfigHistory("User", 10, 20);

      expect(mockPrisma.auditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 10, skip: 20 })
      );
    });

    it("should order history entries by created_at descending", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(mockConfig);
      mockPrisma.auditLog.findMany.mockResolvedValue([]);
      mockPrisma.auditLog.count.mockResolvedValue(0);

      await getRetentionConfigHistory("User");

      expect(mockPrisma.auditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ orderBy: { created_at: "desc" } })
      );
    });
  });
});
