import { jest, describe, it, expect, beforeEach } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn) => fn),
}));

// Mock business service
jest.unstable_mockModule("../../../../src/services/db/standalone/businessService.js", () => ({
  __esModule: true,
  getAllBusinessesService: jest.fn(),
  getCurrentBusinessService: jest.fn(),
  getBusinessService: jest.fn(),
  createBusinessService: jest.fn(),
  updateBusinessService: jest.fn(),
  deleteBusinessesService: jest.fn(),
  archiveBusinessService: jest.fn(),
  getBusinessStatsService: jest.fn(),
}));

// Mock translation helpers
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({
    general: {
      dataSaved: () => "Data saved successfully",
      recordsDeleted: () => "Records deleted successfully",
    },
  })),
}));

// Import mocked services
const businessService = (await import(
  "../../../../src/services/db/standalone/businessService.js"
)) as any;

// Import controller functions after mocks
const {
  getBusinessesController,
  getCurrentBusinessController,
  getBusinessController,
  createBusinessController,
  updateBusinessController,
  deleteBusinessesController,
  archiveBusinessController,
  getBusinessStatsController,
} = await import("../../../../src/controllers/standalone/business-controller.js");

describe("Business Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  const mockBusiness = {
    id: "biz-1",
    name: "Test Business",
    email: "test@example.com",
    status: "ACTIVE",
    country: "DE",
    default_tax_rate: 0.19,
    invoice_payment_terms_days: 14,
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      headers: {},
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  // ================================================================
  // getBusinessesController Tests
  // ================================================================
  describe("getBusinessesController", () => {
    it("should return businesses successfully", async () => {
      mockReq.query = { limit: "10", offset: "0" };

      const mockResult = {
        data: [mockBusiness],
        total: 1,
      };

      businessService.getAllBusinessesService.mockResolvedValue(mockResult);

      await getBusinessesController(mockReq, mockRes, mockNext);

      expect(businessService.getAllBusinessesService).toHaveBeenCalledWith(
        expect.objectContaining({
          limit: 10,
          offset: 0,
        }),
        "en"
      );

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: [mockBusiness],
        total: 1,
      });
    });

    it("should handle search and status filters", async () => {
      mockReq.query = { search: "acme", status: "ACTIVE" };

      businessService.getAllBusinessesService.mockResolvedValue({ data: [], total: 0 });

      await getBusinessesController(mockReq, mockRes, mockNext);

      expect(businessService.getAllBusinessesService).toHaveBeenCalledWith(
        expect.objectContaining({
          search: "acme",
          status: "ACTIVE",
        }),
        "en"
      );
    });

    it("should call next on error", async () => {
      mockReq.query = {};
      const error = new Error("Database error");
      businessService.getAllBusinessesService.mockRejectedValue(error);

      await getBusinessesController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // getBusinessController Tests
  // ================================================================
  describe("getBusinessController", () => {
    it("should return a single business by ID", async () => {
      mockReq.params = { id: "biz-1" };

      businessService.getBusinessService.mockResolvedValue(mockBusiness);

      await getBusinessController(mockReq, mockRes, mockNext);

      expect(businessService.getBusinessService).toHaveBeenCalledWith("biz-1", "en");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockBusiness,
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "non-existent" };
      const error = new Error("Not found");
      businessService.getBusinessService.mockRejectedValue(error);

      await getBusinessController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // createBusinessController Tests
  // ================================================================
  describe("createBusinessController", () => {
    it("should create a business successfully", async () => {
      mockReq.body = {
        name: "New Business",
        email: "new@example.com",
      };

      const newBusiness = { ...mockBusiness, id: "biz-new", name: "New Business" };
      businessService.createBusinessService.mockResolvedValue(newBusiness);

      await createBusinessController(mockReq, mockRes, mockNext);

      expect(businessService.createBusinessService).toHaveBeenCalledWith(mockReq.body, "en");
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Data saved successfully",
        data: newBusiness,
      });
    });

    it("should call next on error", async () => {
      mockReq.body = { name: "New Business", email: "existing@example.com" };
      const error = new Error("Email already exists");
      businessService.createBusinessService.mockRejectedValue(error);

      await createBusinessController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // updateBusinessController Tests
  // ================================================================
  describe("updateBusinessController", () => {
    it("should update a business successfully", async () => {
      mockReq.params = { id: "biz-1" };
      mockReq.body = { name: "Updated Business" };

      const updatedBusiness = { ...mockBusiness, name: "Updated Business" };
      businessService.updateBusinessService.mockResolvedValue(updatedBusiness);

      await updateBusinessController(mockReq, mockRes, mockNext);

      expect(businessService.updateBusinessService).toHaveBeenCalledWith(
        "biz-1",
        mockReq.body,
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Data saved successfully",
        data: updatedBusiness,
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "non-existent" };
      mockReq.body = { name: "Updated" };
      const error = new Error("Not found");
      businessService.updateBusinessService.mockRejectedValue(error);

      await updateBusinessController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // deleteBusinessesController Tests
  // ================================================================
  describe("deleteBusinessesController", () => {
    it("should delete businesses successfully", async () => {
      mockReq.body = { ids: ["biz-1", "biz-2"] };

      businessService.deleteBusinessesService.mockResolvedValue({ count: 2 });

      await deleteBusinessesController(mockReq, mockRes, mockNext);

      expect(businessService.deleteBusinessesService).toHaveBeenCalledWith(
        ["biz-1", "biz-2"],
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Records deleted successfully",
        deleted: 2,
        records: ["biz-1", "biz-2"],
      });
    });

    it("should call next on error", async () => {
      mockReq.body = { ids: [] };
      const error = new Error("IDs required");
      businessService.deleteBusinessesService.mockRejectedValue(error);

      await deleteBusinessesController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // archiveBusinessController Tests
  // ================================================================
  describe("archiveBusinessController", () => {
    it("should archive a business successfully", async () => {
      mockReq.params = { id: "biz-1" };

      const archivedBusiness = { ...mockBusiness, status: "INACTIVE", archived_at: new Date() };
      businessService.archiveBusinessService.mockResolvedValue(archivedBusiness);

      await archiveBusinessController(mockReq, mockRes, mockNext);

      expect(businessService.archiveBusinessService).toHaveBeenCalledWith("biz-1", "en");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Data saved successfully",
        data: archivedBusiness,
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "non-existent" };
      const error = new Error("Not found");
      businessService.archiveBusinessService.mockRejectedValue(error);

      await archiveBusinessController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // getBusinessStatsController Tests
  // ================================================================
  describe("getBusinessStatsController", () => {
    it("should return business statistics successfully", async () => {
      mockReq.params = { id: "biz-1" };

      const mockStats = {
        totalCustomers: 50,
        totalProducts: 25,
        totalInvoices: 100,
        totalRevenue: 50000,
        outstandingBalance: 5000,
      };

      businessService.getBusinessStatsService.mockResolvedValue(mockStats);

      await getBusinessStatsController(mockReq, mockRes, mockNext);

      expect(businessService.getBusinessStatsService).toHaveBeenCalledWith("biz-1", "en");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockStats,
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "non-existent" };
      const error = new Error("Not found");
      businessService.getBusinessStatsService.mockRejectedValue(error);

      await getBusinessStatsController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });
});
