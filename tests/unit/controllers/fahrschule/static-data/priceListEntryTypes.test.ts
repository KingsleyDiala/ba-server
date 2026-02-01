/**
 * Price List Entry Types Controller Unit Tests
 *
 * Tests for price list entry types static data HTTP handlers:
 * - Get all price list entry types
 * - Get single price list entry type by ID
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock Prisma Client
const mockPriceListEntryTypeFindMany = jest.fn();
const mockPriceListEntryTypeFindUnique = jest.fn();

jest.unstable_mockModule("@prisma/client", () => ({
  __esModule: true,
  PrismaClient: jest.fn().mockImplementation(() => ({
    priceListEntryType: {
      findMany: mockPriceListEntryTypeFindMany,
      findUnique: mockPriceListEntryTypeFindUnique,
    },
  })),
}));

describe("Price List Entry Types Controller Tests", () => {
  let getPriceListEntryTypes: any;
  let getPriceListEntryType: any;

  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeAll(async () => {
    const controller = await import(
      "../../../../../src/controllers/fahrschule/static-data/priceListEntryTypes.js"
    );
    getPriceListEntryTypes = controller.getPriceListEntryTypes;
    getPriceListEntryType = controller.getPriceListEntryType;
  });

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      params: {},
      query: {},
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("getPriceListEntryTypes", () => {
    const mockEntryTypes = [
      {
        id: "type-1",
        name: "Driving Lesson",
        code: "DRIVING_LESSON",
        description: "Standard driving lesson",
        deleted_at: null,
        created_at: new Date("2024-01-01"),
      },
      {
        id: "type-2",
        name: "Theory Lesson",
        code: "THEORY_LESSON",
        description: "Theory class session",
        deleted_at: null,
        created_at: new Date("2024-01-02"),
      },
      {
        id: "type-3",
        name: "Registration Fee",
        code: "REGISTRATION_FEE",
        description: "One-time registration fee",
        deleted_at: null,
        created_at: new Date("2024-01-03"),
      },
      {
        id: "type-4",
        name: "Exam Fee",
        code: "EXAM_FEE",
        description: "Practical exam fee",
        deleted_at: null,
        created_at: new Date("2024-01-04"),
      },
    ];

    it("should retrieve all active price list entry types", async () => {
      mockPriceListEntryTypeFindMany.mockResolvedValue(mockEntryTypes);

      await getPriceListEntryTypes(mockReq, mockRes, mockNext);

      expect(mockPriceListEntryTypeFindMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        orderBy: { created_at: "asc" },
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(mockEntryTypes);
    });

    it("should return empty array when no entry types exist", async () => {
      mockPriceListEntryTypeFindMany.mockResolvedValue([]);

      await getPriceListEntryTypes(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith([]);
    });

    it("should handle database errors gracefully", async () => {
      const consoleSpy = jest.spyOn(console, "error").mockImplementation();
      mockPriceListEntryTypeFindMany.mockRejectedValue(new Error("Database connection failed"));

      await getPriceListEntryTypes(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: "Internal server error while retrieving price list entry types.",
      });
      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  describe("getPriceListEntryType", () => {
    const mockEntryType = {
      id: "type-1",
      name: "Driving Lesson",
      code: "DRIVING_LESSON",
      description: "Standard driving lesson",
      deleted_at: null,
      created_at: new Date("2024-01-01"),
    };

    it("should retrieve a single price list entry type by ID", async () => {
      mockReq.params = { id: "type-1" };
      mockPriceListEntryTypeFindUnique.mockResolvedValue(mockEntryType);

      await getPriceListEntryType(mockReq, mockRes, mockNext);

      expect(mockPriceListEntryTypeFindUnique).toHaveBeenCalledWith({
        where: { id: "type-1" },
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(mockEntryType);
    });

    it("should return 400 when ID is not provided", async () => {
      mockReq.params = {};

      await getPriceListEntryType(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: "Price list entry type ID is required.",
      });
      expect(mockPriceListEntryTypeFindUnique).not.toHaveBeenCalled();
    });

    it("should return 404 when entry type not found", async () => {
      mockReq.params = { id: "non-existent" };
      mockPriceListEntryTypeFindUnique.mockResolvedValue(null);

      await getPriceListEntryType(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: "Price list entry type not found or has been deleted.",
      });
    });

    it("should return 404 when entry type is deleted", async () => {
      mockReq.params = { id: "type-1" };
      mockPriceListEntryTypeFindUnique.mockResolvedValue({
        ...mockEntryType,
        deleted_at: new Date(),
      });

      await getPriceListEntryType(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: "Price list entry type not found or has been deleted.",
      });
    });

    it("should handle database errors gracefully", async () => {
      const consoleSpy = jest.spyOn(console, "error").mockImplementation();
      mockReq.params = { id: "type-1" };
      mockPriceListEntryTypeFindUnique.mockRejectedValue(new Error("Database connection failed"));

      await getPriceListEntryType(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: "Internal server error while retrieving price list entry type.",
      });
      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });
});
