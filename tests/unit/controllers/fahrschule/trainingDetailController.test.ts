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

// Mock the training detail service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/trainingDetail.js", () => ({
  __esModule: true,
  getSingleTrainingDetailService: jest.fn() as jest.Mock<any>,
  updateTrainingDetailsService: jest.fn() as jest.Mock<any>,
  deleteTrainingDetailsService: jest.fn() as jest.Mock<any>,
  getAllTrainingDetailsService: jest.fn() as jest.Mock<any>,
  createTrainingDetailService: jest.fn() as jest.Mock<any>,
}));

// Mock response translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn().mockReturnValue("de"),
  createResponseMessages: jest.fn().mockReturnValue({
    general: {
      recordDeleted: () => "Datensatz gelöscht",
      recordsDeleted: () => "Datensätze gelöscht",
    },
  }),
}));

// Helper to create mock request/response
function createMockReqRes(
  overrides: {
    params?: Record<string, string>;
    body?: Record<string, any>;
  } = {}
) {
  const req = {
    params: overrides.params || {},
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
// Training Detail Controller Tests
// ============================================================================

describe("Training Detail Controller", () => {
  let trainingDetailService: any;
  let controller: any;

  const mockTrainingDetail = {
    id: "detail-1",
    student_id: "student-1",
    class_id: "class-1",
    theory_hours: 14,
    practical_hours: 12,
    special_drives: {
      autobahn: 4,
      night: 3,
      overland: 5,
    },
    created_at: new Date("2025-01-15T10:00:00Z"),
    updated_at: new Date("2025-01-15T10:00:00Z"),
  };

  const mockTrainingDetail2 = {
    id: "detail-2",
    student_id: "student-2",
    class_id: "class-1",
    theory_hours: 10,
    practical_hours: 8,
    special_drives: {
      autobahn: 2,
      night: 2,
      overland: 3,
    },
    created_at: new Date("2025-01-15T11:00:00Z"),
    updated_at: new Date("2025-01-15T11:00:00Z"),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    trainingDetailService = await import(
      "../../../../src/services/db/fahrschule/trainingDetail.js"
    );
    controller = await import(
      "../../../../src/controllers/fahrschule/trainingDetailController.js"
    );
  });

  // ==========================================================================
  // GET /training-details/:id (or all)
  // ==========================================================================

  describe("getTrainingDetailsController", () => {
    it("should return single training detail when id is provided", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "detail-1" },
      });

      (trainingDetailService.getSingleTrainingDetailService as jest.Mock).mockResolvedValue(
        mockTrainingDetail
      );

      await controller.getTrainingDetailsController(req, res, next);

      expect(trainingDetailService.getSingleTrainingDetailService).toHaveBeenCalledWith("detail-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockTrainingDetail);
      expect(next).not.toHaveBeenCalled();
    });

    it("should return all training details when id is not provided", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
      });

      const mockDetails = [mockTrainingDetail, mockTrainingDetail2];
      (trainingDetailService.getAllTrainingDetailsService as jest.Mock).mockResolvedValue(
        mockDetails
      );

      await controller.getTrainingDetailsController(req, res, next);

      expect(trainingDetailService.getAllTrainingDetailsService).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockDetails);
    });

    it("should return empty array when no training details exist", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
      });

      (trainingDetailService.getAllTrainingDetailsService as jest.Mock).mockResolvedValue([]);

      await controller.getTrainingDetailsController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith([]);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "detail-1" },
      });
      const error = new Error("Database error");

      (trainingDetailService.getSingleTrainingDetailService as jest.Mock).mockRejectedValue(error);

      await controller.getTrainingDetailsController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // POST /training-details
  // ==========================================================================

  describe("registerTrainingDetailController", () => {
    it("should create training detail and return 201", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          student_id: "student-1",
          class_id: "class-1",
          theory_hours: 14,
          practical_hours: 12,
        },
      });

      (trainingDetailService.createTrainingDetailService as jest.Mock).mockResolvedValue(
        mockTrainingDetail
      );

      await controller.registerTrainingDetailController(req, res, next);

      expect(trainingDetailService.createTrainingDetailService).toHaveBeenCalledWith(req.body);
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(mockTrainingDetail);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: { student_id: "student-1" },
      });
      const error = new Error("Validation error");

      (trainingDetailService.createTrainingDetailService as jest.Mock).mockRejectedValue(error);

      await controller.registerTrainingDetailController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // PATCH /training-details/:id
  // ==========================================================================

  describe("updateTrainingDetailController", () => {
    it("should update training detail and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "detail-1" },
        body: { theory_hours: 16 },
      });

      const updatedDetail = { ...mockTrainingDetail, theory_hours: 16 };
      (trainingDetailService.updateTrainingDetailsService as jest.Mock).mockResolvedValue(
        updatedDetail
      );

      await controller.updateTrainingDetailController(req, res, next);

      expect(trainingDetailService.updateTrainingDetailsService).toHaveBeenCalledWith("detail-1", {
        theory_hours: 16,
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(updatedDetail);
    });

    it("should update multiple fields", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "detail-1" },
        body: { theory_hours: 16, practical_hours: 14 },
      });

      const updatedDetail = { ...mockTrainingDetail, theory_hours: 16, practical_hours: 14 };
      (trainingDetailService.updateTrainingDetailsService as jest.Mock).mockResolvedValue(
        updatedDetail
      );

      await controller.updateTrainingDetailController(req, res, next);

      expect(trainingDetailService.updateTrainingDetailsService).toHaveBeenCalledWith("detail-1", {
        theory_hours: 16,
        practical_hours: 14,
      });
    });

    it("should call next with error when detail not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
        body: { theory_hours: 16 },
      });
      const error = new Error("Training detail not found");

      (trainingDetailService.updateTrainingDetailsService as jest.Mock).mockRejectedValue(error);

      await controller.updateTrainingDetailController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // DELETE /training-details
  // ==========================================================================

  describe("deleteTrainingDetailController", () => {
    it("should delete training details and return success message", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: JSON.stringify(["detail-1", "detail-2"]) },
      });

      (trainingDetailService.deleteTrainingDetailsService as jest.Mock).mockResolvedValue({
        count: 2,
      });

      await controller.deleteTrainingDetailController(req, res, next);

      expect(trainingDetailService.deleteTrainingDetailsService).toHaveBeenCalledWith([
        "detail-1",
        "detail-2",
      ]);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        deleted: { count: 2 },
        message: "Datensätze gelöscht",
      });
    });

    it("should return singular message for single deletion", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: JSON.stringify(["detail-1"]) },
      });

      (trainingDetailService.deleteTrainingDetailsService as jest.Mock).mockResolvedValue({
        count: 1,
      });

      await controller.deleteTrainingDetailController(req, res, next);

      expect(res.json).toHaveBeenCalledWith({
        deleted: { count: 1 },
        message: "Datensatz gelöscht",
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: JSON.stringify(["detail-1"]) },
      });
      const error = new Error("Database error");

      (trainingDetailService.deleteTrainingDetailsService as jest.Mock).mockRejectedValue(error);

      await controller.deleteTrainingDetailController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
