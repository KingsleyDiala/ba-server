/**
 * Legal Hold Service Tests (F7)
 *
 * Tests legal hold / litigation preservation functionality:
 * - placeHold: Create legal holds on entities
 * - releaseHold: Release legal holds with validation
 * - getActiveHolds: Get unreleased holds
 * - getAllHolds: Get all holds with optional filters
 * - isEntityOnHold: Check specific + wildcard holds
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  dataRetentionHold: {
    create: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
  },
  dataRetentionConfig: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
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

describe("Legal Hold Service (F7)", () => {
  let placeHold: typeof import("../../../../../src/services/db/retention/retention-config-service.js").placeHold;
  let releaseHold: typeof import("../../../../../src/services/db/retention/retention-config-service.js").releaseHold;
  let getActiveHolds: typeof import("../../../../../src/services/db/retention/retention-config-service.js").getActiveHolds;
  let getAllHolds: typeof import("../../../../../src/services/db/retention/retention-config-service.js").getAllHolds;
  let isEntityOnHold: typeof import("../../../../../src/services/db/retention/retention-config-service.js").isEntityOnHold;

  const mockHold = {
    id: "hold-1",
    entity_name: "Student",
    entity_id: "student-123",
    reason: "Pending litigation",
    notes: "Court case #2024-456",
    placed_by: "account-admin",
    placed_at: new Date("2024-06-01"),
    released_at: null,
    released_by: null,
  };

  const mockWildcardHold = {
    id: "hold-2",
    entity_name: "Student",
    entity_id: null,
    reason: "Regulatory investigation",
    notes: null,
    placed_by: "account-admin",
    placed_at: new Date("2024-06-15"),
    released_at: null,
    released_by: null,
  };

  const mockReleasedHold = {
    ...mockHold,
    id: "hold-3",
    released_at: new Date("2024-07-01"),
    released_by: "account-admin",
  };

  beforeAll(async () => {
    const service = await import("../../../../../src/services/db/retention/retention-config-service.js");
    placeHold = service.placeHold;
    releaseHold = service.releaseHold;
    getActiveHolds = service.getActiveHolds;
    getAllHolds = service.getAllHolds;
    isEntityOnHold = service.isEntityOnHold;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ===========================================================================
  // placeHold
  // ===========================================================================
  describe("placeHold", () => {
    it("should create a specific entity hold", async () => {
      mockPrisma.dataRetentionHold.create.mockResolvedValue(mockHold);

      const result = await placeHold({
        entity_name: "Student",
        entity_id: "student-123",
        reason: "Pending litigation",
        notes: "Court case #2024-456",
        placed_by: "account-admin",
      });

      expect(result).toEqual(mockHold);
      expect(mockPrisma.dataRetentionHold.create).toHaveBeenCalledWith({
        data: {
          entity_name: "Student",
          entity_id: "student-123",
          reason: "Pending litigation",
          notes: "Court case #2024-456",
          placed_by: "account-admin",
        },
      });
    });

    it("should create a wildcard hold when entity_id is null", async () => {
      mockPrisma.dataRetentionHold.create.mockResolvedValue(mockWildcardHold);

      const result = await placeHold({
        entity_name: "Student",
        entity_id: null,
        reason: "Regulatory investigation",
        placed_by: "account-admin",
      });

      expect(result.entity_id).toBeNull();
      expect(mockPrisma.dataRetentionHold.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          entity_id: null,
        }),
      });
    });

    it("should set notes to null when not provided", async () => {
      mockPrisma.dataRetentionHold.create.mockResolvedValue({ ...mockHold, notes: null });

      await placeHold({
        entity_name: "Student",
        entity_id: "student-123",
        reason: "Test reason",
        placed_by: "account-admin",
      });

      expect(mockPrisma.dataRetentionHold.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          notes: null,
        }),
      });
    });

    it("should set entity_id to null when not provided", async () => {
      mockPrisma.dataRetentionHold.create.mockResolvedValue(mockWildcardHold);

      await placeHold({
        entity_name: "Student",
        reason: "Test reason",
        placed_by: "account-admin",
      });

      expect(mockPrisma.dataRetentionHold.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          entity_id: null,
        }),
      });
    });
  });

  // ===========================================================================
  // releaseHold
  // ===========================================================================
  describe("releaseHold", () => {
    it("should release an active hold", async () => {
      mockPrisma.dataRetentionHold.findUnique.mockResolvedValue(mockHold);
      mockPrisma.dataRetentionHold.update.mockResolvedValue({
        ...mockHold,
        released_at: new Date(),
        released_by: "account-admin",
      });

      const result = await releaseHold("hold-1", "account-admin");

      expect(result.released_at).not.toBeNull();
      expect(result.released_by).toBe("account-admin");
      expect(mockPrisma.dataRetentionHold.update).toHaveBeenCalledWith({
        where: { id: "hold-1" },
        data: {
          released_at: expect.any(Date),
          released_by: "account-admin",
        },
      });
    });

    it("should throw NotFoundError when hold does not exist", async () => {
      mockPrisma.dataRetentionHold.findUnique.mockResolvedValue(null);

      await expect(releaseHold("non-existent", "account-admin")).rejects.toThrow(/not found/i);
    });

    it("should throw BadRequestError when hold is already released", async () => {
      mockPrisma.dataRetentionHold.findUnique.mockResolvedValue(mockReleasedHold);

      await expect(releaseHold("hold-3", "account-admin")).rejects.toThrow(/already been released/i);
    });
  });

  // ===========================================================================
  // getActiveHolds
  // ===========================================================================
  describe("getActiveHolds", () => {
    it("should return all active (unreleased) holds", async () => {
      mockPrisma.dataRetentionHold.findMany.mockResolvedValue([mockHold, mockWildcardHold]);

      const result = await getActiveHolds();

      expect(result).toHaveLength(2);
      expect(mockPrisma.dataRetentionHold.findMany).toHaveBeenCalledWith({
        where: { released_at: null },
        orderBy: { placed_at: "desc" },
      });
    });

    it("should filter by entity_name when provided", async () => {
      mockPrisma.dataRetentionHold.findMany.mockResolvedValue([mockHold]);

      await getActiveHolds("Student");

      expect(mockPrisma.dataRetentionHold.findMany).toHaveBeenCalledWith({
        where: { released_at: null, entity_name: "Student" },
        orderBy: { placed_at: "desc" },
      });
    });

    it("should return empty array when no active holds exist", async () => {
      mockPrisma.dataRetentionHold.findMany.mockResolvedValue([]);

      const result = await getActiveHolds();

      expect(result).toEqual([]);
    });
  });

  // ===========================================================================
  // getAllHolds
  // ===========================================================================
  describe("getAllHolds", () => {
    it("should return only active holds by default", async () => {
      mockPrisma.dataRetentionHold.findMany.mockResolvedValue([mockHold]);

      await getAllHolds();

      expect(mockPrisma.dataRetentionHold.findMany).toHaveBeenCalledWith({
        where: { released_at: null },
        orderBy: { placed_at: "desc" },
      });
    });

    it("should include released holds when include_released is true", async () => {
      mockPrisma.dataRetentionHold.findMany.mockResolvedValue([mockHold, mockReleasedHold]);

      await getAllHolds({ include_released: true });

      expect(mockPrisma.dataRetentionHold.findMany).toHaveBeenCalledWith({
        where: {},
        orderBy: { placed_at: "desc" },
      });
    });

    it("should filter by entity_name", async () => {
      mockPrisma.dataRetentionHold.findMany.mockResolvedValue([mockHold]);

      await getAllHolds({ entity_name: "Student" });

      expect(mockPrisma.dataRetentionHold.findMany).toHaveBeenCalledWith({
        where: { entity_name: "Student", released_at: null },
        orderBy: { placed_at: "desc" },
      });
    });

    it("should combine entity_name filter with include_released", async () => {
      mockPrisma.dataRetentionHold.findMany.mockResolvedValue([]);

      await getAllHolds({ entity_name: "User", include_released: true });

      expect(mockPrisma.dataRetentionHold.findMany).toHaveBeenCalledWith({
        where: { entity_name: "User" },
        orderBy: { placed_at: "desc" },
      });
    });
  });

  // ===========================================================================
  // isEntityOnHold
  // ===========================================================================
  describe("isEntityOnHold", () => {
    it("should return true when entity has a specific hold", async () => {
      mockPrisma.dataRetentionHold.findFirst.mockResolvedValue(mockHold);

      const result = await isEntityOnHold("Student", "student-123");

      expect(result).toBe(true);
    });

    it("should return true when entity type has a wildcard hold", async () => {
      mockPrisma.dataRetentionHold.findFirst.mockResolvedValue(mockWildcardHold);

      const result = await isEntityOnHold("Student", "student-999");

      expect(result).toBe(true);
    });

    it("should return false when no hold exists", async () => {
      mockPrisma.dataRetentionHold.findFirst.mockResolvedValue(null);

      const result = await isEntityOnHold("User", "user-123");

      expect(result).toBe(false);
    });

    it("should query for both specific and wildcard holds", async () => {
      mockPrisma.dataRetentionHold.findFirst.mockResolvedValue(null);

      await isEntityOnHold("Student", "student-123");

      expect(mockPrisma.dataRetentionHold.findFirst).toHaveBeenCalledWith({
        where: {
          entity_name: "Student",
          released_at: null,
          OR: [
            { entity_id: "student-123" },
            { entity_id: null },
          ],
        },
      });
    });

    it("should only match active (unreleased) holds", async () => {
      mockPrisma.dataRetentionHold.findFirst.mockResolvedValue(null);

      await isEntityOnHold("Student", "student-123");

      expect(mockPrisma.dataRetentionHold.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            released_at: null,
          }),
        })
      );
    });
  });
});
