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

// Mock the tuv service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/tuvs.js", () => ({
  __esModule: true,
  getAllTuvs: jest.fn() as jest.Mock<any>,
  getTuv: jest.fn() as jest.Mock<any>,
  createTuv: jest.fn() as jest.Mock<any>,
  updateTuv: jest.fn() as jest.Mock<any>,
  deleteTuvs: jest.fn() as jest.Mock<any>,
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
// TUV Controller Tests
// ============================================================================

describe("TUV Controller", () => {
  let tuvService: any;
  let controller: any;

  const mockTuv = {
    id: "tuv-1",
    name: "TÜV Rheinland",
    address: "Musterstraße 1, 12345 Berlin",
    phone: "+49 123 456789",
    email: "info@tuv-rheinland.de",
    created_at: new Date("2025-01-15T10:00:00Z"),
    updated_at: new Date("2025-01-15T10:00:00Z"),
  };

  const mockTuv2 = {
    id: "tuv-2",
    name: "DEKRA",
    address: "Teststraße 2, 54321 München",
    phone: "+49 987 654321",
    email: "info@dekra.de",
    created_at: new Date("2025-01-15T11:00:00Z"),
    updated_at: new Date("2025-01-15T11:00:00Z"),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    tuvService = await import("../../../../src/services/db/fahrschule/tuvs.js");
    controller = await import("../../../../src/controllers/fahrschule/tuvController.js");
  });

  // ==========================================================================
  // GET /tuvs
  // ==========================================================================

  describe("getTuvs", () => {
    it("should return all TUVs with 200 status", async () => {
      const { req, res, next } = createMockReqRes();
      const mockTuvs = [mockTuv, mockTuv2];

      (tuvService.getAllTuvs as jest.Mock).mockResolvedValue(mockTuvs);

      await controller.getTuvs(req, res, next);

      expect(tuvService.getAllTuvs).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockTuvs);
      expect(next).not.toHaveBeenCalled();
    });

    it("should return empty array when no TUVs exist", async () => {
      const { req, res, next } = createMockReqRes();

      (tuvService.getAllTuvs as jest.Mock).mockResolvedValue([]);

      await controller.getTuvs(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith([]);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes();
      const error = new Error("Database error");

      (tuvService.getAllTuvs as jest.Mock).mockRejectedValue(error);

      await controller.getTuvs(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /tuvs/tuv (uses query param for id)
  // ==========================================================================

  describe("getTuv", () => {
    it("should return single TUV with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        query: { id: "tuv-1" },
      });

      (tuvService.getTuv as jest.Mock).mockResolvedValue(mockTuv);

      await controller.getTuv(req, res, next);

      expect(tuvService.getTuv).toHaveBeenCalledWith("tuv-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockTuv);
    });

    it("should call next with error when TUV not found", async () => {
      const { req, res, next } = createMockReqRes({
        query: { id: "non-existent" },
      });
      const error = new Error("TUV not found");

      (tuvService.getTuv as jest.Mock).mockRejectedValue(error);

      await controller.getTuv(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should call service with undefined when id not provided", async () => {
      const { req, res, next } = createMockReqRes({
        query: {},
      });

      (tuvService.getTuv as jest.Mock).mockResolvedValue(null);

      await controller.getTuv(req, res, next);

      expect(tuvService.getTuv).toHaveBeenCalledWith(undefined);
    });
  });

  // ==========================================================================
  // POST /tuvs
  // ==========================================================================

  describe("registerTuv", () => {
    it("should create TUV and return 201", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          name: "TÜV Rheinland",
          address: "Musterstraße 1, 12345 Berlin",
          phone: "+49 123 456789",
          email: "info@tuv-rheinland.de",
        },
      });

      (tuvService.createTuv as jest.Mock).mockResolvedValue(mockTuv);

      await controller.registerTuv(req, res, next);

      expect(tuvService.createTuv).toHaveBeenCalledWith(req.body);
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(mockTuv);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: { name: "New TUV" },
      });
      const error = new Error("Validation error");

      (tuvService.createTuv as jest.Mock).mockRejectedValue(error);

      await controller.registerTuv(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // PATCH /tuvs/tuv
  // ==========================================================================

  describe("updateTuv", () => {
    it("should update TUV and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        body: { id: "tuv-1", name: "Updated TÜV Name" },
      });
      const updatedTuv = { ...mockTuv, name: "Updated TÜV Name" };

      (tuvService.updateTuv as jest.Mock).mockResolvedValue(updatedTuv);

      await controller.updateTuv(req, res, next);

      expect(tuvService.updateTuv).toHaveBeenCalledWith("tuv-1", { name: "Updated TÜV Name" });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(updatedTuv);
    });

    it("should update TUV with multiple fields", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          id: "tuv-1",
          name: "Updated Name",
          phone: "+49 111 222333",
          address: "New Address",
        },
      });
      const updatedTuv = {
        ...mockTuv,
        name: "Updated Name",
        phone: "+49 111 222333",
        address: "New Address",
      };

      (tuvService.updateTuv as jest.Mock).mockResolvedValue(updatedTuv);

      await controller.updateTuv(req, res, next);

      expect(tuvService.updateTuv).toHaveBeenCalledWith("tuv-1", {
        name: "Updated Name",
        phone: "+49 111 222333",
        address: "New Address",
      });
    });

    it("should call next with error when TUV not found", async () => {
      const { req, res, next } = createMockReqRes({
        body: { id: "non-existent", name: "Updated" },
      });
      const error = new Error("TUV not found");

      (tuvService.updateTuv as jest.Mock).mockRejectedValue(error);

      await controller.updateTuv(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // DELETE /tuvs
  // ==========================================================================

  describe("deleteTuv", () => {
    it("should delete TUVs and return success message", async () => {
      const { req, res, next } = createMockReqRes({
        body: { id: ["tuv-1", "tuv-2"] },
      });

      (tuvService.deleteTuvs as jest.Mock).mockResolvedValue({ count: 2 });

      await controller.deleteTuv(req, res, next);

      expect(tuvService.deleteTuvs).toHaveBeenCalledWith(["tuv-1", "tuv-2"]);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        deleted: { count: 2 },
        message: "Datensätze gelöscht",
        records: ["tuv-1", "tuv-2"],
      });
    });

    it("should delete single TUV", async () => {
      const { req, res, next } = createMockReqRes({
        body: { id: ["tuv-1"] },
      });

      (tuvService.deleteTuvs as jest.Mock).mockResolvedValue({ count: 1 });

      await controller.deleteTuv(req, res, next);

      expect(tuvService.deleteTuvs).toHaveBeenCalledWith(["tuv-1"]);
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: { id: ["tuv-1"] },
      });
      const error = new Error("Database error");

      (tuvService.deleteTuvs as jest.Mock).mockRejectedValue(error);

      await controller.deleteTuv(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
