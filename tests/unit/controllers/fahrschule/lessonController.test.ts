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

// Mock express-async-handler — must catch errors and pass to next like the real one
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn: Function) => (req: any, res: any, next: any) => {
    return Promise.resolve(fn(req, res, next)).catch(next);
  }),
}));

// Mock the lesson service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/lessonService.js", () => ({
  __esModule: true,
  getAllLessonsService: jest.fn() as jest.Mock<any>,
  getLessonService: jest.fn() as jest.Mock<any>,
  createLessonService: jest.fn() as jest.Mock<any>,
  updateLessonService: jest.fn() as jest.Mock<any>,
  deleteLessonsService: jest.fn() as jest.Mock<any>,
  getStudentTheoryLessonsService: jest.fn() as jest.Mock<any>,
  getStudentTheoryLessonDetailService: jest.fn() as jest.Mock<any>,
  getInstructorTheoryLessonsService: jest.fn() as jest.Mock<any>,
}));

// Mock response translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn().mockReturnValue("de"),
  createResponseMessages: jest.fn().mockReturnValue({
    lesson: {
      lessonsRetrieved: () => "Lektionen abgerufen",
      retrieved: () => "Lektion abgerufen",
      created: () => "Lektion erstellt",
      updated: () => "Lektion aktualisiert",
    },
    general: {
      lessonsDeleted: () => "Lektionen gelöscht",
    },
    error: {
      general: (key: string) => key,
      auth: {
        accessDenied: () => "Zugriff verweigert",
      },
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
// Lesson Controller Tests
// ============================================================================

describe("Lesson Controller", () => {
  let lessonService: any;
  let controller: any;

  const mockLesson = {
    id: "lesson-1",
    title: "Verkehrszeichen",
    description: "Einführung in Verkehrszeichen",
    chapter_id: "chapter-1",
    training_course_id: "course-1",
    duration: 90,
    start_time: new Date("2025-02-01T09:00:00Z"),
    end_time: new Date("2025-02-01T10:30:00Z"),
    created_at: new Date("2025-01-15T10:00:00Z"),
    updated_at: new Date("2025-01-15T10:00:00Z"),
  };

  const mockLesson2 = {
    id: "lesson-2",
    title: "Vorfahrt",
    description: "Vorfahrtsregeln und Kreuzungen",
    chapter_id: "chapter-2",
    training_course_id: "course-1",
    duration: 90,
    start_time: new Date("2025-02-02T09:00:00Z"),
    end_time: new Date("2025-02-02T10:30:00Z"),
    created_at: new Date("2025-01-15T11:00:00Z"),
    updated_at: new Date("2025-01-15T11:00:00Z"),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    lessonService = await import(
      "../../../../src/services/db/fahrschule/lessonService.js"
    );
    controller = await import(
      "../../../../src/controllers/fahrschule/lessonController.js"
    );
  });

  // ==========================================================================
  // GET /lessons
  // ==========================================================================

  describe("getLessonsController", () => {
    it("should return all lessons with 200 status and success wrapper", async () => {
      const { req, res, next } = createMockReqRes();
      const mockLessons = [mockLesson, mockLesson2];

      (lessonService.getAllLessonsService as jest.Mock).mockResolvedValue(mockLessons);

      await controller.getLessonsController(req, res, next);

      expect(lessonService.getAllLessonsService).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Lektionen abgerufen",
        data: mockLessons,
      });
      expect(next).not.toHaveBeenCalled();
    });

    it("should return empty array when no lessons exist", async () => {
      const { req, res, next } = createMockReqRes();

      (lessonService.getAllLessonsService as jest.Mock).mockResolvedValue([]);

      await controller.getLessonsController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Lektionen abgerufen",
        data: [],
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes();
      const error = new Error("Database error");

      (lessonService.getAllLessonsService as jest.Mock).mockRejectedValue(error);

      await controller.getLessonsController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /lessons/:id
  // ==========================================================================

  describe("getLessonController", () => {
    it("should return single lesson with 200 status and success wrapper", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "lesson-1" },
      });

      (lessonService.getLessonService as jest.Mock).mockResolvedValue(mockLesson);

      await controller.getLessonController(req, res, next);

      expect(lessonService.getLessonService).toHaveBeenCalledWith("lesson-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Lektion abgerufen",
        data: mockLesson,
      });
    });

    it("should call next with error when lesson not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
      });
      const error = new Error("Lesson not found");

      (lessonService.getLessonService as jest.Mock).mockRejectedValue(error);

      await controller.getLessonController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // POST /lessons
  // ==========================================================================

  describe("registerLesson", () => {
    it("should create lesson and return 201 with success wrapper", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          title: "Verkehrszeichen",
          description: "Einführung in Verkehrszeichen",
          chapter_id: "chapter-1",
          training_course_id: "course-1",
          duration: 90,
        },
      });

      (lessonService.createLessonService as jest.Mock).mockResolvedValue(mockLesson);

      await controller.registerLesson(req, res, next);

      expect(lessonService.createLessonService).toHaveBeenCalledWith({
        payload: req.body,
        language: "de",
      });
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Lektion erstellt",
        data: mockLesson,
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          title: "New Lesson",
        },
      });
      const error = new Error("Validation error");

      (lessonService.createLessonService as jest.Mock).mockRejectedValue(error);

      await controller.registerLesson(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // PUT /lessons/:id
  // ==========================================================================

  describe("updateLessonController", () => {
    it("should update lesson and return 200 with success wrapper", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "lesson-1" },
        body: { title: "Updated Verkehrszeichen" },
      });
      const updatedLesson = { ...mockLesson, title: "Updated Verkehrszeichen" };

      (lessonService.updateLessonService as jest.Mock).mockResolvedValue(updatedLesson);

      await controller.updateLessonController(req, res, next);

      expect(lessonService.updateLessonService).toHaveBeenCalledWith({
        data: { title: "Updated Verkehrszeichen" },
        id: "lesson-1",
        language: "de",
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Lektion aktualisiert",
        data: updatedLesson,
      });
    });

    it("should call next with error when lesson not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
        body: { title: "Updated" },
      });
      const error = new Error("Lesson not found");

      (lessonService.updateLessonService as jest.Mock).mockRejectedValue(error);

      await controller.updateLessonController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // DELETE /lessons
  // ==========================================================================

  describe("deleteLessonController", () => {
    it("should delete lessons and return success message", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["lesson-1", "lesson-2"] },
      });

      (lessonService.deleteLessonsService as jest.Mock).mockResolvedValue({ count: 2 });

      await controller.deleteLessonController(req, res, next);

      expect(lessonService.deleteLessonsService).toHaveBeenCalledWith(["lesson-1", "lesson-2"]);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        deleted: { count: 2 },
        message: "Lektionen gelöscht",
        records: ["lesson-1", "lesson-2"],
      });
    });

    it("should delete single lesson", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["lesson-1"] },
      });

      (lessonService.deleteLessonsService as jest.Mock).mockResolvedValue({ count: 1 });

      await controller.deleteLessonController(req, res, next);

      expect(lessonService.deleteLessonsService).toHaveBeenCalledWith(["lesson-1"]);
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["lesson-1"] },
      });
      const error = new Error("Database error");

      (lessonService.deleteLessonsService as jest.Mock).mockRejectedValue(error);

      await controller.deleteLessonController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /students/:studentId/theory-lessons
  // ==========================================================================

  describe("getStudentTheoryLessonsController", () => {
    it("should return student theory lessons with pagination", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        query: { status: "upcoming", page: "1", limit: "10" },
      });
      const mockResult = {
        data: [mockLesson, mockLesson2],
        total: 2,
        upcoming_count: 2,
        past_count: 0,
        completed_count: 0,
      };

      (lessonService.getStudentTheoryLessonsService as jest.Mock).mockResolvedValue(mockResult);

      await controller.getStudentTheoryLessonsController(req, res, next);

      expect(lessonService.getStudentTheoryLessonsService).toHaveBeenCalledWith(
        "student-1",
        { status: "upcoming", class_id: undefined },
        { page: 1, limit: 10 }
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: [mockLesson, mockLesson2],
        meta: {
          total: 2,
          upcoming_count: 2,
          past_count: 0,
          completed_count: 0,
          page: 1,
          limit: 10,
        },
      });
    });

    it("should use default pagination when not provided", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        query: {},
      });
      const mockResult = {
        data: [],
        total: 0,
        upcoming_count: 0,
        past_count: 0,
        completed_count: 0,
      };

      (lessonService.getStudentTheoryLessonsService as jest.Mock).mockResolvedValue(mockResult);

      await controller.getStudentTheoryLessonsController(req, res, next);

      expect(lessonService.getStudentTheoryLessonsService).toHaveBeenCalledWith(
        "student-1",
        { status: undefined, class_id: undefined },
        { page: 1, limit: 50 }
      );
    });

    it("should return 400 when studentId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
        query: {},
      });

      await controller.getStudentTheoryLessonsController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: "student_id_required",
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        query: {},
      });
      const error = new Error("Database error");

      (lessonService.getStudentTheoryLessonsService as jest.Mock).mockRejectedValue(error);

      await controller.getStudentTheoryLessonsController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /students/:studentId/lessons/theory/:lessonId
  // ==========================================================================

  describe("getStudentTheoryLessonDetailController", () => {
    it("should return lesson detail with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1", lessonId: "lesson-1" },
      });

      (lessonService.getStudentTheoryLessonDetailService as jest.Mock).mockResolvedValue(
        mockLesson
      );

      await controller.getStudentTheoryLessonDetailController(req, res, next);

      expect(lessonService.getStudentTheoryLessonDetailService).toHaveBeenCalledWith(
        "lesson-1",
        "student-1"
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockLesson,
      });
    });

    it("should return 400 when studentId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { lessonId: "lesson-1" },
      });

      await controller.getStudentTheoryLessonDetailController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: "missing_required_params",
      });
    });

    it("should return 400 when lessonId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
      });

      await controller.getStudentTheoryLessonDetailController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: "missing_required_params",
      });
    });

    it("should return 404 when lesson not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1", lessonId: "non-existent" },
      });

      (lessonService.getStudentTheoryLessonDetailService as jest.Mock).mockResolvedValue(null);

      await controller.getStudentTheoryLessonDetailController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: "lesson_not_found",
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1", lessonId: "lesson-1" },
      });
      const error = new Error("Database error");

      (lessonService.getStudentTheoryLessonDetailService as jest.Mock).mockRejectedValue(error);

      await controller.getStudentTheoryLessonDetailController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
