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

// Mock the lesson template service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/lessonTemplateService.js", () => ({
  __esModule: true,
  getAllLessonTemplates: jest.fn() as jest.Mock<any>,
  getLessonTemplate: jest.fn() as jest.Mock<any>,
  createLessonTemplate: jest.fn() as jest.Mock<any>,
  updateLessonTemplate: jest.fn() as jest.Mock<any>,
  deleteLessonTemplate: jest.fn() as jest.Mock<any>,
}));

// Mock response translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn().mockReturnValue("de"),
  createResponseMessages: jest.fn().mockReturnValue({
    lessonTemplate: {
      templatesRetrieved: () => "Vorlagen abgerufen",
      templateRetrieved: () => "Vorlage abgerufen",
      templateCreated: () => "Vorlage erstellt",
      templateUpdated: () => "Vorlage aktualisiert",
      templateDeleted: () => "Vorlage gelöscht",
    },
  }),
}));

// Helper to create mock request/response
function createMockReqRes(
  overrides: {
    params?: Record<string, string>;
    query?: Record<string, any>;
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
// Lesson Template Controller Tests
// ============================================================================

describe("Lesson Template Controller", () => {
  let lessonTemplateService: any;
  let controller: any;

  const mockTemplate = {
    id: "template-1",
    name: "Theorie Grundstoff",
    description: "Grundstoff für alle Führerscheinklassen",
    branch_id: "branch-1",
    duration_minutes: 90,
    max_participants: 20,
    lesson_type: "THEORY",
    topics: ["Verkehrsregeln", "Vorfahrt"],
    created_at: new Date("2025-01-15T10:00:00Z"),
    updated_at: new Date("2025-01-15T10:00:00Z"),
  };

  const mockTemplate2 = {
    id: "template-2",
    name: "Praxis Stadtfahrt",
    description: "Praktische Fahrstunde in der Stadt",
    branch_id: "branch-1",
    duration_minutes: 45,
    max_participants: 1,
    lesson_type: "PRACTICAL",
    topics: ["Stadtverkehr", "Ampeln"],
    created_at: new Date("2025-01-15T11:00:00Z"),
    updated_at: new Date("2025-01-15T11:00:00Z"),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    lessonTemplateService = await import(
      "../../../../src/services/db/fahrschule/lessonTemplateService.js"
    );
    controller = await import(
      "../../../../src/controllers/fahrschule/lessonTemplateController.js"
    );
  });

  // ==========================================================================
  // GET /lesson-templates
  // ==========================================================================

  describe("getLessonTemplatesController", () => {
    it("should return all templates with pagination", async () => {
      const { req, res, next } = createMockReqRes();
      const mockResult = {
        templates: [mockTemplate, mockTemplate2],
        total: 2,
        limit: 50,
        offset: 0,
      };

      (lessonTemplateService.getAllLessonTemplates as jest.Mock).mockResolvedValue(mockResult);

      await controller.getLessonTemplatesController(req, res, next);

      expect(lessonTemplateService.getAllLessonTemplates).toHaveBeenCalledWith({
        branch_id: undefined,
        search: undefined,
        limit: undefined,
        offset: undefined,
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Vorlagen abgerufen",
        data: mockResult.templates,
        pagination: {
          total: 2,
          limit: 50,
          offset: 0,
        },
      });
      expect(next).not.toHaveBeenCalled();
    });

    it("should pass query parameters to service", async () => {
      const { req, res, next } = createMockReqRes({
        query: {
          branch_id: "branch-1",
          search: "theorie",
          limit: "10",
          offset: "5",
        },
      });
      const mockResult = {
        templates: [mockTemplate],
        total: 1,
        limit: 10,
        offset: 5,
      };

      (lessonTemplateService.getAllLessonTemplates as jest.Mock).mockResolvedValue(mockResult);

      await controller.getLessonTemplatesController(req, res, next);

      expect(lessonTemplateService.getAllLessonTemplates).toHaveBeenCalledWith({
        branch_id: "branch-1",
        search: "theorie",
        limit: 10,
        offset: 5,
      });
    });

    it("should return empty array when no templates exist", async () => {
      const { req, res, next } = createMockReqRes();
      const mockResult = {
        templates: [],
        total: 0,
        limit: 50,
        offset: 0,
      };

      (lessonTemplateService.getAllLessonTemplates as jest.Mock).mockResolvedValue(mockResult);

      await controller.getLessonTemplatesController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Vorlagen abgerufen",
        data: [],
        pagination: {
          total: 0,
          limit: 50,
          offset: 0,
        },
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes();
      const error = new Error("Database error");

      (lessonTemplateService.getAllLessonTemplates as jest.Mock).mockRejectedValue(error);

      await controller.getLessonTemplatesController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /lesson-templates/:id
  // ==========================================================================

  describe("getLessonTemplateController", () => {
    it("should return single template with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "template-1" },
      });

      (lessonTemplateService.getLessonTemplate as jest.Mock).mockResolvedValue(mockTemplate);

      await controller.getLessonTemplateController(req, res, next);

      expect(lessonTemplateService.getLessonTemplate).toHaveBeenCalledWith("template-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Vorlage abgerufen",
        data: mockTemplate,
      });
    });

    it("should call next with error when template not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
      });
      const error = new Error("Template not found");

      (lessonTemplateService.getLessonTemplate as jest.Mock).mockRejectedValue(error);

      await controller.getLessonTemplateController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // POST /lesson-templates
  // ==========================================================================

  describe("createLessonTemplateController", () => {
    it("should create template and return 201", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          name: "Theorie Grundstoff",
          description: "Grundstoff für alle Führerscheinklassen",
          branch_id: "branch-1",
          duration_minutes: 90,
          max_participants: 20,
          lesson_type: "THEORY",
        },
      });

      (lessonTemplateService.createLessonTemplate as jest.Mock).mockResolvedValue(mockTemplate);

      await controller.createLessonTemplateController(req, res, next);

      expect(lessonTemplateService.createLessonTemplate).toHaveBeenCalledWith(req.body);
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Vorlage erstellt",
        data: mockTemplate,
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: { name: "Test Template" },
      });
      const error = new Error("Validation error");

      (lessonTemplateService.createLessonTemplate as jest.Mock).mockRejectedValue(error);

      await controller.createLessonTemplateController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // PATCH /lesson-templates/:id
  // ==========================================================================

  describe("updateLessonTemplateController", () => {
    it("should update template and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "template-1" },
        body: { name: "Updated Template Name" },
      });

      const updatedTemplate = { ...mockTemplate, name: "Updated Template Name" };

      (lessonTemplateService.updateLessonTemplate as jest.Mock).mockResolvedValue(updatedTemplate);

      await controller.updateLessonTemplateController(req, res, next);

      expect(lessonTemplateService.updateLessonTemplate).toHaveBeenCalledWith("template-1", {
        name: "Updated Template Name",
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Vorlage aktualisiert",
        data: updatedTemplate,
      });
    });

    it("should update template with multiple fields", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "template-1" },
        body: {
          name: "Updated Name",
          duration_minutes: 120,
          max_participants: 25,
        },
      });

      const updatedTemplate = {
        ...mockTemplate,
        name: "Updated Name",
        duration_minutes: 120,
        max_participants: 25,
      };

      (lessonTemplateService.updateLessonTemplate as jest.Mock).mockResolvedValue(updatedTemplate);

      await controller.updateLessonTemplateController(req, res, next);

      expect(lessonTemplateService.updateLessonTemplate).toHaveBeenCalledWith("template-1", {
        name: "Updated Name",
        duration_minutes: 120,
        max_participants: 25,
      });
    });

    it("should call next with error when template not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
        body: { name: "Updated" },
      });
      const error = new Error("Template not found");

      (lessonTemplateService.updateLessonTemplate as jest.Mock).mockRejectedValue(error);

      await controller.updateLessonTemplateController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // DELETE /lesson-templates/:id
  // ==========================================================================

  describe("deleteLessonTemplateController", () => {
    it("should delete template and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "template-1" },
      });

      const deleteResult = { id: "template-1", deleted: true };

      (lessonTemplateService.deleteLessonTemplate as jest.Mock).mockResolvedValue(deleteResult);

      await controller.deleteLessonTemplateController(req, res, next);

      expect(lessonTemplateService.deleteLessonTemplate).toHaveBeenCalledWith("template-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Vorlage gelöscht",
        data: deleteResult,
      });
    });

    it("should call next with error when template not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
      });
      const error = new Error("Template not found");

      (lessonTemplateService.deleteLessonTemplate as jest.Mock).mockRejectedValue(error);

      await controller.deleteLessonTemplateController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
