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

// Mock the class service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/classes.js", () => ({
  __esModule: true,
  getAllClasses: jest.fn() as jest.Mock<any>,
  getClass: jest.fn() as jest.Mock<any>,
  createClass: jest.fn() as jest.Mock<any>,
  updateClass: jest.fn() as jest.Mock<any>,
  deleteClasses: jest.fn() as jest.Mock<any>,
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
// Class Controller Tests
// ============================================================================

describe("Class Controller", () => {
  let classService: any;
  let controller: any;

  const mockClass = {
    id: "class-1",
    name: "Klasse B",
    description: "PKW Führerschein",
    category: "PKW",
    base_price: 2500,
    theory_lessons: 14,
    practical_lessons: 12,
    created_at: new Date("2025-01-15T10:00:00Z"),
    updated_at: new Date("2025-01-15T10:00:00Z"),
  };

  const mockClass2 = {
    id: "class-2",
    name: "Klasse A",
    description: "Motorrad Führerschein",
    category: "Motorrad",
    base_price: 1800,
    theory_lessons: 12,
    practical_lessons: 10,
    created_at: new Date("2025-01-15T11:00:00Z"),
    updated_at: new Date("2025-01-15T11:00:00Z"),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    classService = await import(
      "../../../../src/services/db/fahrschule/classes.js"
    );
    controller = await import(
      "../../../../src/controllers/fahrschule/classController.js"
    );
  });

  // ==========================================================================
  // GET /classes
  // ==========================================================================

  describe("getClasses", () => {
    it("should return all classes with 200 status", async () => {
      const { req, res, next } = createMockReqRes();
      const mockClasses = [mockClass, mockClass2];

      (classService.getAllClasses as jest.Mock).mockResolvedValue(mockClasses);

      await controller.getClasses(req, res, next);

      expect(classService.getAllClasses).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockClasses);
      expect(next).not.toHaveBeenCalled();
    });

    it("should return empty array when no classes exist", async () => {
      const { req, res, next } = createMockReqRes();

      (classService.getAllClasses as jest.Mock).mockResolvedValue([]);

      await controller.getClasses(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith([]);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes();
      const error = new Error("Database error");

      (classService.getAllClasses as jest.Mock).mockRejectedValue(error);

      await controller.getClasses(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /classes/class (uses query param for id)
  // ==========================================================================

  describe("getClass", () => {
    it("should return single class with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        query: { id: "class-1" },
      });

      (classService.getClass as jest.Mock).mockResolvedValue(mockClass);

      await controller.getClass(req, res, next);

      expect(classService.getClass).toHaveBeenCalledWith("class-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockClass);
    });

    it("should call next with error when class not found", async () => {
      const { req, res, next } = createMockReqRes({
        query: { id: "non-existent" },
      });
      const error = new Error("Class not found");

      (classService.getClass as jest.Mock).mockRejectedValue(error);

      await controller.getClass(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should call service with undefined when id not provided", async () => {
      const { req, res, next } = createMockReqRes({
        query: {},
      });

      (classService.getClass as jest.Mock).mockResolvedValue(null);

      await controller.getClass(req, res, next);

      expect(classService.getClass).toHaveBeenCalledWith(undefined);
    });
  });

  // ==========================================================================
  // POST /classes
  // ==========================================================================

  describe("registerClass", () => {
    it("should create class and return 201", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          name: "Klasse B",
          description: "PKW Führerschein",
          category: "PKW",
          base_price: 2500,
          theory_lessons: 14,
          practical_lessons: 12,
        },
      });

      (classService.createClass as jest.Mock).mockResolvedValue(mockClass);

      await controller.registerClass(req, res, next);

      expect(classService.createClass).toHaveBeenCalledWith(req.body);
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(mockClass);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          name: "New Class",
        },
      });
      const error = new Error("Validation error");

      (classService.createClass as jest.Mock).mockRejectedValue(error);

      await controller.registerClass(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // PATCH /classes/:id
  // ==========================================================================

  describe("updateClass", () => {
    it("should update class and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "class-1" },
        body: { name: "Updated Klasse B" },
      });
      const updatedClass = { ...mockClass, name: "Updated Klasse B" };

      (classService.updateClass as jest.Mock).mockResolvedValue(updatedClass);

      await controller.updateClass(req, res, next);

      expect(classService.updateClass).toHaveBeenCalledWith("class-1", {
        name: "Updated Klasse B",
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(updatedClass);
    });

    it("should update class with multiple fields", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "class-1" },
        body: {
          name: "Updated Class",
          base_price: 3000,
          theory_lessons: 16,
        },
      });
      const updatedClass = {
        ...mockClass,
        name: "Updated Class",
        base_price: 3000,
        theory_lessons: 16,
      };

      (classService.updateClass as jest.Mock).mockResolvedValue(updatedClass);

      await controller.updateClass(req, res, next);

      expect(classService.updateClass).toHaveBeenCalledWith("class-1", {
        name: "Updated Class",
        base_price: 3000,
        theory_lessons: 16,
      });
    });

    it("should call next with error when class not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
        body: { name: "Updated" },
      });
      const error = new Error("Class not found");

      (classService.updateClass as jest.Mock).mockRejectedValue(error);

      await controller.updateClass(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // DELETE /classes
  // ==========================================================================

  describe("deleteClass", () => {
    it("should delete classes and return success message", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["class-1", "class-2"] },
      });

      (classService.deleteClasses as jest.Mock).mockResolvedValue({ count: 2 });

      await controller.deleteClass(req, res, next);

      expect(classService.deleteClasses).toHaveBeenCalledWith(["class-1", "class-2"]);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        deleted: { count: 2 },
        message: "Datensätze gelöscht",
        records: ["class-1", "class-2"],
      });
    });

    it("should delete single class", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["class-1"] },
      });

      (classService.deleteClasses as jest.Mock).mockResolvedValue({ count: 1 });

      await controller.deleteClass(req, res, next);

      expect(classService.deleteClasses).toHaveBeenCalledWith(["class-1"]);
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["class-1"] },
      });
      const error = new Error("Database error");

      (classService.deleteClasses as jest.Mock).mockRejectedValue(error);

      await controller.deleteClass(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
