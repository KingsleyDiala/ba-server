import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock Prisma client
jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    user: {
      delete: jest.fn(),
      update: jest.fn(),
    },
    account: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
    },
    student: {
      count: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    drivingInstructor: {
      count: jest.fn(),
    },
    theme: {
      count: jest.fn(),
    },
    availability: {
      count: jest.fn(),
    },
    auditLog: {
      count: jest.fn(),
    },
    session: {
      count: jest.fn(),
    },
    accountRole: {
      count: jest.fn(),
    },
    dataRetentionConfig: {
      findUnique: jest.fn(),
    },
    dataRetentionLog: {
      create: jest.fn(),
    },
  },
}));

// Mock retention config service
jest.unstable_mockModule(
  "../../../../../src/services/db/retention/retention-config-service.js",
  () => ({
    __esModule: true,
    getRetentionConfig: jest.fn(),
    canPerformDeletion: jest.fn(),
  })
);

// Mock mutation checkers
jest.unstable_mockModule(
  "../../../../../src/services/db/retention/mutation-checkers.js",
  () => ({
    __esModule: true,
    entityHasMutations: jest.fn(),
  })
);

describe("Smart Deletion Service", () => {
  let smartDelete: typeof import("../../../../../src/services/db/retention/deletion-service.js").smartDelete;
  let smartDeleteMany: typeof import("../../../../../src/services/db/retention/deletion-service.js").smartDeleteMany;
  let previewDeletion: typeof import("../../../../../src/services/db/retention/deletion-service.js").previewDeletion;
  let prisma: any;
  let getRetentionConfig: any;
  let canPerformDeletion: any;
  let entityHasMutations: any;

  beforeAll(async () => {
    prisma = (await import("../../../../../src/prismaClient.js")).default;
    const retentionConfigService = await import(
      "../../../../../src/services/db/retention/retention-config-service.js"
    );
    const mutationCheckers = await import(
      "../../../../../src/services/db/retention/mutation-checkers.js"
    );
    const deletionService = await import(
      "../../../../../src/services/db/retention/deletion-service.js"
    );

    getRetentionConfig = retentionConfigService.getRetentionConfig;
    canPerformDeletion = retentionConfigService.canPerformDeletion;
    entityHasMutations = mutationCheckers.entityHasMutations;
    smartDelete = deletionService.smartDelete;
    smartDeleteMany = deletionService.smartDeleteMany;
    previewDeletion = deletionService.previewDeletion;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("smartDelete", () => {
    const mockAccountId = "account-123";
    const mockEntityId = "entity-123";

    it("throws BadRequestError when no retention config exists", async () => {
      getRetentionConfig.mockResolvedValue(null);

      await expect(smartDelete("UnknownEntity", mockEntityId, mockAccountId)).rejects.toThrow(
        /No retention configuration found/i
      );
    });

    it("throws ForbiddenError when account cannot perform deletion", async () => {
      getRetentionConfig.mockResolvedValue({
        entity_name: "User",
        allow_hard_delete: true,
        soft_delete_days: 90,
      });
      canPerformDeletion.mockResolvedValue(false);

      await expect(smartDelete("User", mockEntityId, mockAccountId)).rejects.toThrow(
        /do not have permission/i
      );
    });

    it("performs hard delete when allowed and entity has no mutations", async () => {
      getRetentionConfig.mockResolvedValue({
        entity_name: "User",
        allow_hard_delete: true,
        soft_delete_days: 90,
      });
      canPerformDeletion.mockResolvedValue(true);
      entityHasMutations.mockResolvedValue(false);
      prisma.user.delete.mockResolvedValue({});
      prisma.dataRetentionLog.create.mockResolvedValue({});

      const result = await smartDelete("User", mockEntityId, mockAccountId);

      expect(result.action).toBe("HARD_DELETED");
      expect(prisma.user.delete).toHaveBeenCalledWith({
        where: { id: mockEntityId },
      });
      expect(prisma.dataRetentionLog.create).toHaveBeenCalled();
    });

    it("performs soft delete when entity has mutations", async () => {
      getRetentionConfig.mockResolvedValue({
        entity_name: "User",
        allow_hard_delete: true,
        soft_delete_days: 90,
      });
      canPerformDeletion.mockResolvedValue(true);
      entityHasMutations.mockResolvedValue(true);
      prisma.user.update.mockResolvedValue({});
      prisma.dataRetentionLog.create.mockResolvedValue({});

      const result = await smartDelete("User", mockEntityId, mockAccountId);

      expect(result.action).toBe("SOFT_DELETED");
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: mockEntityId },
        data: expect.objectContaining({
          deleted_at: expect.any(Date),
        }),
      });
    });

    it("performs soft delete when hard delete is not allowed", async () => {
      getRetentionConfig.mockResolvedValue({
        entity_name: "Student",
        allow_hard_delete: false,
        soft_delete_days: 3650,
      });
      canPerformDeletion.mockResolvedValue(true);
      entityHasMutations.mockResolvedValue(false);
      prisma.student.update.mockResolvedValue({});
      prisma.dataRetentionLog.create.mockResolvedValue({});

      const result = await smartDelete("Student", mockEntityId, mockAccountId);

      expect(result.action).toBe("SOFT_DELETED");
      expect(result.retentionDays).toBe(3650);
    });

    it("performs soft delete when forceSoftDelete option is true", async () => {
      getRetentionConfig.mockResolvedValue({
        entity_name: "User",
        allow_hard_delete: true,
        soft_delete_days: 90,
      });
      canPerformDeletion.mockResolvedValue(true);
      entityHasMutations.mockResolvedValue(false);
      prisma.user.update.mockResolvedValue({});
      prisma.dataRetentionLog.create.mockResolvedValue({});

      const result = await smartDelete("User", mockEntityId, mockAccountId, {
        forceSoftDelete: true,
      });

      expect(result.action).toBe("SOFT_DELETED");
    });

    it("includes reason in deletion log when provided", async () => {
      getRetentionConfig.mockResolvedValue({
        entity_name: "User",
        allow_hard_delete: true,
        soft_delete_days: 90,
      });
      canPerformDeletion.mockResolvedValue(true);
      entityHasMutations.mockResolvedValue(false);
      prisma.user.delete.mockResolvedValue({});
      prisma.dataRetentionLog.create.mockResolvedValue({});

      await smartDelete("User", mockEntityId, mockAccountId, {
        reason: "User requested account deletion",
      });

      expect(prisma.dataRetentionLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          metadata: expect.objectContaining({
            reason: "User requested account deletion",
          }),
        }),
      });
    });
  });

  describe("smartDeleteMany", () => {
    const mockAccountId = "account-123";

    it("returns results for each entity", async () => {
      getRetentionConfig.mockResolvedValue({
        entity_name: "User",
        allow_hard_delete: true,
        soft_delete_days: 90,
      });
      canPerformDeletion.mockResolvedValue(true);
      entityHasMutations
        .mockResolvedValueOnce(false) // First entity - no mutations
        .mockResolvedValueOnce(true); // Second entity - has mutations
      prisma.user.delete.mockResolvedValue({});
      prisma.user.update.mockResolvedValue({});
      prisma.dataRetentionLog.create.mockResolvedValue({});

      const results = await smartDeleteMany("User", ["id1", "id2"], mockAccountId);

      expect(results).toHaveLength(2);
      expect(results[0].action).toBe("HARD_DELETED");
      expect(results[1].action).toBe("SOFT_DELETED");
    });

    it("returns BLOCKED for entities that fail deletion", async () => {
      getRetentionConfig.mockResolvedValue({
        entity_name: "User",
        allow_hard_delete: true,
        soft_delete_days: 90,
      });
      canPerformDeletion.mockResolvedValue(true);
      entityHasMutations.mockResolvedValue(false);
      prisma.user.delete.mockRejectedValueOnce(new Error("Database error"));
      prisma.dataRetentionLog.create.mockResolvedValue({});

      const results = await smartDeleteMany("User", ["id1"], mockAccountId);

      expect(results[0].action).toBe("BLOCKED");
      expect(results[0].reason).toContain("Database error");
    });
  });

  describe("previewDeletion", () => {
    const mockAccountId = "account-123";
    const mockEntityId = "entity-123";

    it("returns preview with correct hard delete status when no mutations", async () => {
      getRetentionConfig.mockResolvedValue({
        entity_name: "User",
        allow_hard_delete: true,
        soft_delete_days: 90,
        requires_anonymization: false,
      });
      canPerformDeletion.mockResolvedValue(true);
      entityHasMutations.mockResolvedValue(false);

      const preview = await previewDeletion("User", mockEntityId, mockAccountId);

      expect(preview.wouldHardDelete).toBe(true);
      expect(preview.hasMutations).toBe(false);
      expect(preview.canDelete).toBe(true);
    });

    it("returns preview with soft delete when entity has mutations", async () => {
      getRetentionConfig.mockResolvedValue({
        entity_name: "User",
        allow_hard_delete: true,
        soft_delete_days: 90,
        requires_anonymization: true,
      });
      canPerformDeletion.mockResolvedValue(true);
      entityHasMutations.mockResolvedValue(true);

      const preview = await previewDeletion("User", mockEntityId, mockAccountId);

      expect(preview.wouldHardDelete).toBe(false);
      expect(preview.hasMutations).toBe(true);
      expect(preview.requiresAnonymization).toBe(true);
      expect(preview.retentionDays).toBe(90);
    });

    it("returns canDelete false when user lacks permission", async () => {
      getRetentionConfig.mockResolvedValue({
        entity_name: "User",
        allow_hard_delete: true,
        soft_delete_days: 90,
        requires_anonymization: false,
      });
      canPerformDeletion.mockResolvedValue(false);
      entityHasMutations.mockResolvedValue(false);

      const preview = await previewDeletion("User", mockEntityId, mockAccountId);

      expect(preview.canDelete).toBe(false);
    });
  });
});
