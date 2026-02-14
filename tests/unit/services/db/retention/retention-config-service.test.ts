/**
 * Retention Config Service Unit Tests
 *
 * Tests data retention configuration operations:
 * - getAllRetentionConfigs - Get all retention configurations
 * - getRetentionConfigsByCategory - Get configs by category
 * - getRetentionConfig - Get config for specific entity
 * - getRetentionConfigById - Get config by ID
 * - updateRetentionConfig - Update retention settings
 * - getRetentionConfigWithStats - Get config with pending deletion stats
 * - getAllRetentionConfigsWithStats - Get all configs with stats
 * - canPerformDeletion - Check if account can delete entity
 * - createRetentionConfig - Create new config (internal use)
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  dataRetentionConfig: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
    create: jest.fn(),
  },
  dataRetentionLog: {
    count: jest.fn(),
    findFirst: jest.fn(),
    groupBy: jest.fn(),
  },
  auditLog: {
    create: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
  },
  dataRetentionHold: {
    create: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
  },
  account: {
    findUnique: jest.fn(),
  },
  $queryRaw: jest.fn(),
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

describe("RetentionConfigService", () => {
  let retentionConfigService: typeof import("../../../../../src/services/db/retention/retention-config-service.js");

  const mockRetentionConfig = {
    id: "config-1",
    entity_name: "User",
    display_name: "User Accounts",
    category: "ACCOUNTS",
    soft_delete_days: 90,
    archive_days: null,
    min_retention_days: 30,
    allow_hard_delete: true,
    requires_anonymization: false,
    delete_permission: "DELETE_USERS",
    created_at: new Date(),
    updated_at: new Date(),
    updated_by: null,
  };

  const mockAccountWithSuperAdmin = {
    id: "account-1",
    account_roles: [
      {
        deleted_at: null,
        role: {
          name: "SUPER_ADMIN",
          permissions: [],
        },
      },
    ],
  };

  const mockAccountWithDeletePermission = {
    id: "account-2",
    account_roles: [
      {
        deleted_at: null,
        role: {
          name: "ADMIN",
          permissions: [
            {
              deleted_at: null,
              permission: { name: "DELETE_USERS" },
            },
          ],
        },
      },
    ],
  };

  const mockAccountWithoutPermission = {
    id: "account-3",
    account_roles: [
      {
        deleted_at: null,
        role: {
          name: "USER",
          permissions: [],
        },
      },
    ],
  };

  beforeAll(async () => {
    retentionConfigService = await import(
      "../../../../../src/services/db/retention/retention-config-service.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Default mock for audit log creation (used by updateRetentionConfig)
    mockPrisma.auditLog.create.mockResolvedValue({});
  });

  // ===========================================================================
  // getAllRetentionConfigs Tests
  // ===========================================================================
  describe("getAllRetentionConfigs", () => {
    it("should return all retention configurations", async () => {
      const configs = [
        mockRetentionConfig,
        { ...mockRetentionConfig, id: "config-2", entity_name: "Student" },
      ];
      mockPrisma.dataRetentionConfig.findMany.mockResolvedValue(configs);

      const result = await retentionConfigService.getAllRetentionConfigs();

      expect(result).toHaveLength(2);
      expect(mockPrisma.dataRetentionConfig.findMany).toHaveBeenCalledWith({
        orderBy: [{ category: "asc" }, { display_name: "asc" }],
      });
    });

    it("should return empty array when no configs exist", async () => {
      mockPrisma.dataRetentionConfig.findMany.mockResolvedValue([]);

      const result = await retentionConfigService.getAllRetentionConfigs();

      expect(result).toEqual([]);
    });

    it("should order by category and display_name", async () => {
      mockPrisma.dataRetentionConfig.findMany.mockResolvedValue([]);

      await retentionConfigService.getAllRetentionConfigs();

      expect(mockPrisma.dataRetentionConfig.findMany).toHaveBeenCalledWith({
        orderBy: [{ category: "asc" }, { display_name: "asc" }],
      });
    });
  });

  // ===========================================================================
  // getRetentionConfigsByCategory Tests
  // ===========================================================================
  describe("getRetentionConfigsByCategory", () => {
    it("should return configs for a specific category", async () => {
      const configs = [mockRetentionConfig];
      mockPrisma.dataRetentionConfig.findMany.mockResolvedValue(configs);

      const result = await retentionConfigService.getRetentionConfigsByCategory("ACCOUNTS");

      expect(result).toHaveLength(1);
      expect(mockPrisma.dataRetentionConfig.findMany).toHaveBeenCalledWith({
        where: { category: "ACCOUNTS" },
        orderBy: { display_name: "asc" },
      });
    });

    it("should return empty array for non-existent category", async () => {
      mockPrisma.dataRetentionConfig.findMany.mockResolvedValue([]);

      const result = await retentionConfigService.getRetentionConfigsByCategory("UNKNOWN");

      expect(result).toEqual([]);
    });
  });

  // ===========================================================================
  // getRetentionConfig Tests
  // ===========================================================================
  describe("getRetentionConfig", () => {
    it("should return config for specific entity name", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(mockRetentionConfig);

      const result = await retentionConfigService.getRetentionConfig("User");

      expect(result).toEqual(mockRetentionConfig);
      expect(mockPrisma.dataRetentionConfig.findUnique).toHaveBeenCalledWith({
        where: { entity_name: "User" },
      });
    });

    it("should return null when entity config not found", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(null);

      const result = await retentionConfigService.getRetentionConfig("Unknown");

      expect(result).toBeNull();
    });
  });

  // ===========================================================================
  // getRetentionConfigById Tests
  // ===========================================================================
  describe("getRetentionConfigById", () => {
    it("should return config by ID", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(mockRetentionConfig);

      const result = await retentionConfigService.getRetentionConfigById("config-1");

      expect(result).toEqual(mockRetentionConfig);
      expect(mockPrisma.dataRetentionConfig.findUnique).toHaveBeenCalledWith({
        where: { id: "config-1" },
      });
    });

    it("should return null when ID not found", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(null);

      const result = await retentionConfigService.getRetentionConfigById("non-existent");

      expect(result).toBeNull();
    });
  });

  // ===========================================================================
  // updateRetentionConfig Tests
  // ===========================================================================
  describe("updateRetentionConfig", () => {
    it("should update retention config successfully", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(mockRetentionConfig);
      mockPrisma.dataRetentionConfig.update.mockResolvedValue({
        ...mockRetentionConfig,
        soft_delete_days: 180,
      });

      const result = await retentionConfigService.updateRetentionConfig(
        "User",
        { soft_delete_days: 180 },
        "account-1"
      );

      expect(result.soft_delete_days).toBe(180);
      expect(mockPrisma.dataRetentionConfig.update).toHaveBeenCalledWith({
        where: { entity_name: "User" },
        data: {
          soft_delete_days: 180,
          updated_by: "account-1",
        },
      });
    });

    it("should throw NotFoundError when config not found", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(null);

      await expect(
        retentionConfigService.updateRetentionConfig("Unknown", { soft_delete_days: 90 }, "account-1")
      ).rejects.toThrow(/not found/i);
    });

    it("should throw BadRequestError when soft_delete_days < min_retention_days", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue({
        ...mockRetentionConfig,
        min_retention_days: 30,
      });

      await expect(
        retentionConfigService.updateRetentionConfig(
          "User",
          { soft_delete_days: 20 },
          "account-1"
        )
      ).rejects.toThrow(/cannot be less than minimum retention period/i);
    });

    it("should throw BadRequestError when soft_delete_days < 1", async () => {
      // Set min_retention_days to 0 so the first validation passes
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue({
        ...mockRetentionConfig,
        min_retention_days: 0,
      });

      await expect(
        retentionConfigService.updateRetentionConfig(
          "User",
          { soft_delete_days: 0 },
          "account-1"
        )
      ).rejects.toThrow(/must be at least 1 day/i);
    });

    it("should allow updating archive_days to null", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue({
        ...mockRetentionConfig,
        archive_days: 365,
      });
      mockPrisma.dataRetentionConfig.update.mockResolvedValue({
        ...mockRetentionConfig,
        archive_days: null,
      });

      const result = await retentionConfigService.updateRetentionConfig(
        "User",
        { archive_days: null },
        "account-1"
      );

      expect(result.archive_days).toBeNull();
    });

    it("should update allow_hard_delete flag", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(mockRetentionConfig);
      mockPrisma.dataRetentionConfig.update.mockResolvedValue({
        ...mockRetentionConfig,
        allow_hard_delete: false,
      });

      const result = await retentionConfigService.updateRetentionConfig(
        "User",
        { allow_hard_delete: false },
        "account-1"
      );

      expect(result.allow_hard_delete).toBe(false);
    });

    it("should update requires_anonymization flag", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(mockRetentionConfig);
      mockPrisma.dataRetentionConfig.update.mockResolvedValue({
        ...mockRetentionConfig,
        requires_anonymization: true,
      });

      const result = await retentionConfigService.updateRetentionConfig(
        "User",
        { requires_anonymization: true },
        "account-1"
      );

      expect(result.requires_anonymization).toBe(true);
    });

    it("should validate against new min_retention_days when both are updated", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(mockRetentionConfig);

      await expect(
        retentionConfigService.updateRetentionConfig(
          "User",
          { soft_delete_days: 60, min_retention_days: 90 },
          "account-1"
        )
      ).rejects.toThrow(/cannot be less than minimum retention period/i);
    });
  });

  // ===========================================================================
  // getRetentionConfigWithStats Tests
  // ===========================================================================
  describe("getRetentionConfigWithStats", () => {
    it("should return config with pending deletion count and last cleanup date", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(mockRetentionConfig);
      mockPrisma.dataRetentionLog.count.mockResolvedValue(5);
      mockPrisma.dataRetentionLog.findFirst.mockResolvedValue({
        purged_at: new Date("2024-01-15"),
      });

      const result = await retentionConfigService.getRetentionConfigWithStats("User");

      expect(result).not.toBeNull();
      expect(result!.pending_deletion_count).toBe(5);
      expect(result!.last_cleanup_date).toEqual(new Date("2024-01-15"));
    });

    it("should return null when config not found", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(null);

      const result = await retentionConfigService.getRetentionConfigWithStats("Unknown");

      expect(result).toBeNull();
    });

    it("should handle null last cleanup date", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(mockRetentionConfig);
      mockPrisma.dataRetentionLog.count.mockResolvedValue(0);
      mockPrisma.dataRetentionLog.findFirst.mockResolvedValue(null);

      const result = await retentionConfigService.getRetentionConfigWithStats("User");

      expect(result!.last_cleanup_date).toBeNull();
    });
  });

  // ===========================================================================
  // getAllRetentionConfigsWithStats Tests
  // ===========================================================================
  describe("getAllRetentionConfigsWithStats", () => {
    it("should return all configs with stats", async () => {
      const configs = [
        mockRetentionConfig,
        { ...mockRetentionConfig, id: "config-2", entity_name: "Student" },
      ];
      mockPrisma.dataRetentionConfig.findMany.mockResolvedValue(configs);
      mockPrisma.dataRetentionLog.groupBy.mockResolvedValue([
        { entity_name: "User", _count: { id: 5 } },
        { entity_name: "Student", _count: { id: 3 } },
      ]);
      mockPrisma.$queryRaw.mockResolvedValue([
        { entity_name: "User", last_purge: new Date("2024-01-15") },
      ]);

      const result = await retentionConfigService.getAllRetentionConfigsWithStats();

      expect(result).toHaveLength(2);
      expect(result[0].pending_deletion_count).toBe(5);
      expect(result[0].last_cleanup_date).toEqual(new Date("2024-01-15"));
      expect(result[1].pending_deletion_count).toBe(3);
      expect(result[1].last_cleanup_date).toBeNull();
    });

    it("should handle empty configs", async () => {
      mockPrisma.dataRetentionConfig.findMany.mockResolvedValue([]);
      mockPrisma.dataRetentionLog.groupBy.mockResolvedValue([]);
      mockPrisma.$queryRaw.mockResolvedValue([]);

      const result = await retentionConfigService.getAllRetentionConfigsWithStats();

      expect(result).toEqual([]);
    });
  });

  // ===========================================================================
  // canPerformDeletion Tests
  // ===========================================================================
  describe("canPerformDeletion", () => {
    it("should return true for SUPER_ADMIN", async () => {
      mockPrisma.account.findUnique.mockResolvedValue(mockAccountWithSuperAdmin);

      const result = await retentionConfigService.canPerformDeletion("User", "account-1");

      expect(result).toBe(true);
    });

    it("should return true when account has required delete permission", async () => {
      mockPrisma.account.findUnique.mockResolvedValue(mockAccountWithDeletePermission);
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(mockRetentionConfig);

      const result = await retentionConfigService.canPerformDeletion("User", "account-2");

      expect(result).toBe(true);
    });

    it("should return false when account lacks permission", async () => {
      mockPrisma.account.findUnique.mockResolvedValue(mockAccountWithoutPermission);
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(mockRetentionConfig);

      const result = await retentionConfigService.canPerformDeletion("User", "account-3");

      expect(result).toBe(false);
    });

    it("should return false when account not found", async () => {
      mockPrisma.account.findUnique.mockResolvedValue(null);

      const result = await retentionConfigService.canPerformDeletion("User", "non-existent");

      expect(result).toBe(false);
    });

    it("should return false when config not found", async () => {
      mockPrisma.account.findUnique.mockResolvedValue(mockAccountWithDeletePermission);
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(null);

      const result = await retentionConfigService.canPerformDeletion("Unknown", "account-2");

      expect(result).toBe(false);
    });

    it("should return false when no delete_permission specified and not SUPER_ADMIN", async () => {
      mockPrisma.account.findUnique.mockResolvedValue(mockAccountWithDeletePermission);
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue({
        ...mockRetentionConfig,
        delete_permission: null,
      });

      const result = await retentionConfigService.canPerformDeletion("User", "account-2");

      expect(result).toBe(false);
    });
  });

  // ===========================================================================
  // createRetentionConfig Tests
  // ===========================================================================
  describe("createRetentionConfig", () => {
    it("should create a new retention config", async () => {
      const newConfig = {
        entity_name: "NewEntity",
        display_name: "New Entity",
        category: "CUSTOM",
        soft_delete_days: 90,
        archive_days: null,
        min_retention_days: 30,
        allow_hard_delete: true,
        requires_anonymization: false,
        delete_permission: null,
        updated_by: null,
      };

      mockPrisma.dataRetentionConfig.create.mockResolvedValue({
        id: "new-config",
        ...newConfig,
        created_at: new Date(),
        updated_at: new Date(),
      });

      const result = await retentionConfigService.createRetentionConfig(newConfig as any);

      expect(result.entity_name).toBe("NewEntity");
      expect(mockPrisma.dataRetentionConfig.create).toHaveBeenCalledWith({
        data: newConfig,
      });
    });
  });

  // ===========================================================================
  // GDPR Compliance Scenarios
  // ===========================================================================
  describe("GDPR Compliance Scenarios", () => {
    it("should enforce minimum retention for personal data entities", async () => {
      const personalDataConfig = {
        ...mockRetentionConfig,
        entity_name: "Student",
        min_retention_days: 3650, // 10 years for German driving school records
      };
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(personalDataConfig);

      await expect(
        retentionConfigService.updateRetentionConfig(
          "Student",
          { soft_delete_days: 365 },
          "account-1"
        )
      ).rejects.toThrow(/cannot be less than minimum retention period/i);
    });

    it("should allow anonymization flag for sensitive data", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(mockRetentionConfig);
      mockPrisma.dataRetentionConfig.update.mockResolvedValue({
        ...mockRetentionConfig,
        requires_anonymization: true,
      });

      const result = await retentionConfigService.updateRetentionConfig(
        "User",
        { requires_anonymization: true },
        "account-1"
      );

      expect(result.requires_anonymization).toBe(true);
    });

    it("should restrict hard deletion when configured", async () => {
      mockPrisma.dataRetentionConfig.findUnique.mockResolvedValue(mockRetentionConfig);
      mockPrisma.dataRetentionConfig.update.mockResolvedValue({
        ...mockRetentionConfig,
        allow_hard_delete: false,
      });

      const result = await retentionConfigService.updateRetentionConfig(
        "User",
        { allow_hard_delete: false },
        "account-1"
      );

      expect(result.allow_hard_delete).toBe(false);
    });
  });
});
