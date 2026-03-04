import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import type { Request, Response, NextFunction } from "express";

// Silence console.warn and console.error during tests
const originalWarn = console.warn;
const originalError = console.error;
beforeAll(() => {
  console.warn = jest.fn();
  console.error = jest.fn();
});
afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
});

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock the benefactor service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/benefactors.js", () => ({
  __esModule: true,
  getAllBenefactors: jest.fn() as jest.Mock<any>,
  getBenefactor: jest.fn() as jest.Mock<any>,
  createBenefactor: jest.fn() as jest.Mock<any>,
  updateBenefactor: jest.fn() as jest.Mock<any>,
  deleteBenefactors: jest.fn() as jest.Mock<any>,
}));

// Mock response translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn().mockReturnValue("de"),
  createResponseMessages: jest.fn().mockReturnValue({
    general: {
      recordsDeleted: () => "Datensätze gelöscht",
    },
  }),
}));

// Helper to create mock request/response
function createMockReqRes(
  overrides: {
    params?: Record<string, string>;
    query?: Record<string, string>;
    body?: Record<string, any>;
  } = {}
) {
  const req = {
    params: overrides.params || {},
    query: overrides.query || {},
    body: overrides.body || {},
    ip: "127.0.0.1",
    get: jest.fn().mockReturnValue("test-user-agent"),
    headers: { "accept-language": "de" },
  } as unknown as Request;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    send: jest.fn().mockReturnThis(),
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

// ============================================================================
// Benefactor Controller Tests
// ============================================================================

describe("Benefactor Controller", () => {
  let benefactorService: any;
  let controller: any;

  const mockBenefactor = {
    id: "benefactor-1",
    first_name: "Thomas",
    last_name: "Meyer",
    email: "thomas@example.com",
    phone: "+49123456789",
    address: "Hauptstraße 1",
    city: "Berlin",
    postal_code: "10115",
    created_at: new Date("2025-01-15T10:00:00Z"),
    updated_at: new Date("2025-01-15T10:00:00Z"),
    students: [],
  };

  const mockBenefactor2 = {
    id: "benefactor-2",
    first_name: "Anna",
    last_name: "Weber",
    email: "anna@example.com",
    phone: "+49987654321",
    address: "Nebenstraße 2",
    city: "München",
    postal_code: "80331",
    created_at: new Date("2025-01-15T11:00:00Z"),
    updated_at: new Date("2025-01-15T11:00:00Z"),
    students: [],
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    benefactorService = await import(
      "../../../../src/services/db/fahrschule/benefactors.js"
    );
    controller = await import(
      "../../../../src/controllers/fahrschule/benefactorController.js"
    );
  });

  // ==========================================================================
  // GET /benefactors
  // ==========================================================================

  describe("getBenefactors", () => {
    it("should return all benefactors with 200 status", async () => {
      const { req, res, next } = createMockReqRes();
      const mockBenefactors = [mockBenefactor, mockBenefactor2];

      (benefactorService.getAllBenefactors as jest.Mock).mockResolvedValue(mockBenefactors);

      await controller.getBenefactors(req, res, next);

      expect(benefactorService.getAllBenefactors).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockBenefactors);
      expect(next).not.toHaveBeenCalled();
    });

    it("should return empty array when no benefactors exist", async () => {
      const { req, res, next } = createMockReqRes();

      (benefactorService.getAllBenefactors as jest.Mock).mockResolvedValue([]);

      await controller.getBenefactors(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith([]);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes();
      const error = new Error("Database error");

      (benefactorService.getAllBenefactors as jest.Mock).mockRejectedValue(error);

      await controller.getBenefactors(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /benefactors/:id
  // ==========================================================================

  describe("getBenefactor", () => {
    it("should return single benefactor with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "benefactor-1" },
      });

      (benefactorService.getBenefactor as jest.Mock).mockResolvedValue(mockBenefactor);

      await controller.getBenefactor(req, res, next);

      expect(benefactorService.getBenefactor).toHaveBeenCalledWith({ id: "benefactor-1" });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockBenefactor);
    });

    it("should call next with error when benefactor not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
      });
      const error = new Error("Benefactor not found");

      (benefactorService.getBenefactor as jest.Mock).mockRejectedValue(error);

      await controller.getBenefactor(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // POST /benefactors
  // ==========================================================================

  describe("registerBenefactor", () => {
    it("should create benefactor and return 201", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          first_name: "Thomas",
          last_name: "Meyer",
          email: "thomas@example.com",
          phone: "+49123456789",
          address: "Hauptstraße 1",
          city: "Berlin",
          postal_code: "10115",
        },
      });

      (benefactorService.createBenefactor as jest.Mock).mockResolvedValue(mockBenefactor);

      await controller.registerBenefactor(req, res, next);

      expect(benefactorService.createBenefactor).toHaveBeenCalledWith(req.body);
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(mockBenefactor);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          first_name: "Thomas",
          email: "thomas@example.com",
        },
      });
      const error = new Error("Validation error");

      (benefactorService.createBenefactor as jest.Mock).mockRejectedValue(error);

      await controller.registerBenefactor(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // PATCH /benefactors/:id
  // ==========================================================================

  describe("updateBenefactor", () => {
    it("should update benefactor and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "benefactor-1" },
        body: { first_name: "Updated Thomas" },
      });
      const updatedBenefactor = { ...mockBenefactor, first_name: "Updated Thomas" };

      (benefactorService.updateBenefactor as jest.Mock).mockResolvedValue(updatedBenefactor);

      await controller.updateBenefactor(req, res, next);

      expect(benefactorService.updateBenefactor).toHaveBeenCalledWith("benefactor-1", {
        first_name: "Updated Thomas",
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(updatedBenefactor);
    });

    it("should update benefactor with students assignment", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "benefactor-1" },
        body: {
          first_name: "Updated Thomas",
          students: ["student-1", "student-2"],
        },
      });
      const updatedBenefactor = {
        ...mockBenefactor,
        first_name: "Updated Thomas",
        students: [{ id: "student-1" }, { id: "student-2" }],
      };

      (benefactorService.updateBenefactor as jest.Mock).mockResolvedValue(updatedBenefactor);

      await controller.updateBenefactor(req, res, next);

      expect(benefactorService.updateBenefactor).toHaveBeenCalledWith("benefactor-1", {
        first_name: "Updated Thomas",
        students: ["student-1", "student-2"],
      });
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should call next with error when benefactor not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
        body: { first_name: "Updated" },
      });
      const error = new Error("Benefactor not found");

      (benefactorService.updateBenefactor as jest.Mock).mockRejectedValue(error);

      await controller.updateBenefactor(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // DELETE /benefactors
  // ==========================================================================

  describe("deleteBenefactor", () => {
    it("should delete benefactors and return success message", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["benefactor-1", "benefactor-2"] },
      });

      (benefactorService.deleteBenefactors as jest.Mock).mockResolvedValue({ count: 2 });

      await controller.deleteBenefactor(req, res, next);

      expect(benefactorService.deleteBenefactors).toHaveBeenCalledWith(
        ["benefactor-1", "benefactor-2"],
        "de",
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        deleted: { count: 2 },
        message: "Datensätze gelöscht",
        records: ["benefactor-1", "benefactor-2"],
      });
    });

    it("should delete single benefactor", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["benefactor-1"] },
      });

      (benefactorService.deleteBenefactors as jest.Mock).mockResolvedValue({ count: 1 });

      await controller.deleteBenefactor(req, res, next);

      expect(benefactorService.deleteBenefactors).toHaveBeenCalledWith(["benefactor-1"], "de");
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["benefactor-1"] },
      });
      const error = new Error("Database error");

      (benefactorService.deleteBenefactors as jest.Mock).mockRejectedValue(error);

      await controller.deleteBenefactor(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
