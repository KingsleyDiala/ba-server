/**
 * Tax Rate Controller Unit Tests
 *
 * Tests for tax rate static data HTTP handlers:
 * - Get all tax rates
 * - Get single tax rate by ID
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock Prisma Client
const mockTaxRateFindMany = jest.fn();
const mockTaxRateFindUnique = jest.fn();

jest.unstable_mockModule("@prisma/client", () => ({
  __esModule: true,
  PrismaClient: jest.fn().mockImplementation(() => ({
    taxRate: {
      findMany: mockTaxRateFindMany,
      findUnique: mockTaxRateFindUnique,
    },
  })),
}));

describe("Tax Rate Controller Tests", () => {
  let getTaxRates: any;
  let getTaxRate: any;

  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeAll(async () => {
    const controller = await import(
      "../../../../../src/controllers/fahrschule/static-data/taxRateController.js"
    );
    getTaxRates = controller.getTaxRates;
    getTaxRate = controller.getTaxRate;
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

  describe("getTaxRates", () => {
    const mockTaxRates = [
      {
        id: "tax-1",
        name: "Standard VAT",
        rate: 19.0,
        description: "Standard VAT rate in Germany",
        is_active: true,
        deleted_at: null,
        created_at: new Date("2024-01-01"),
      },
      {
        id: "tax-2",
        name: "Reduced VAT",
        rate: 7.0,
        description: "Reduced VAT rate for certain goods",
        is_active: true,
        deleted_at: null,
        created_at: new Date("2024-01-02"),
      },
      {
        id: "tax-3",
        name: "Tax Free",
        rate: 0.0,
        description: "No tax applicable",
        is_active: true,
        deleted_at: null,
        created_at: new Date("2024-01-03"),
      },
    ];

    it("should retrieve all active tax rates", async () => {
      mockTaxRateFindMany.mockResolvedValue(mockTaxRates);

      await getTaxRates(mockReq, mockRes, mockNext);

      expect(mockTaxRateFindMany).toHaveBeenCalledWith({
        where: { deleted_at: null, is_active: true },
        orderBy: { created_at: "asc" },
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(mockTaxRates);
    });

    it("should return empty array when no tax rates exist", async () => {
      mockTaxRateFindMany.mockResolvedValue([]);

      await getTaxRates(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith([]);
    });

    it("should handle database errors gracefully", async () => {
      const consoleSpy = jest.spyOn(console, "error").mockImplementation();
      mockTaxRateFindMany.mockRejectedValue(new Error("Database connection failed"));

      await getTaxRates(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: "Internal server error while retrieving tax rates.",
      });
      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  describe("getTaxRate", () => {
    const mockTaxRate = {
      id: "tax-1",
      name: "Standard VAT",
      rate: 19.0,
      description: "Standard VAT rate in Germany",
      is_active: true,
      deleted_at: null,
      created_at: new Date("2024-01-01"),
    };

    it("should retrieve a single tax rate by ID", async () => {
      mockReq.params = { id: "tax-1" };
      mockTaxRateFindUnique.mockResolvedValue(mockTaxRate);

      await getTaxRate(mockReq, mockRes, mockNext);

      expect(mockTaxRateFindUnique).toHaveBeenCalledWith({
        where: { id: "tax-1" },
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(mockTaxRate);
    });

    it("should return 400 when ID is not provided", async () => {
      mockReq.params = {};

      await getTaxRate(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: "Tax rate ID is required.",
      });
      expect(mockTaxRateFindUnique).not.toHaveBeenCalled();
    });

    it("should return 404 when tax rate not found", async () => {
      mockReq.params = { id: "non-existent" };
      mockTaxRateFindUnique.mockResolvedValue(null);

      await getTaxRate(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: "Tax rate not found or has been deleted.",
      });
    });

    it("should return 404 when tax rate is deleted", async () => {
      mockReq.params = { id: "tax-1" };
      mockTaxRateFindUnique.mockResolvedValue({
        ...mockTaxRate,
        deleted_at: new Date(),
      });

      await getTaxRate(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: "Tax rate not found or has been deleted.",
      });
    });

    it("should handle database errors gracefully", async () => {
      const consoleSpy = jest.spyOn(console, "error").mockImplementation();
      mockReq.params = { id: "tax-1" };
      mockTaxRateFindUnique.mockRejectedValue(new Error("Database connection failed"));

      await getTaxRate(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: "Internal server error while retrieving tax rate.",
      });
      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });
});
