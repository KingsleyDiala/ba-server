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

// Mock the course service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/courses.js", () => ({
  __esModule: true,
  getAllCourses: jest.fn() as jest.Mock<any>,
  getCourse: jest.fn() as jest.Mock<any>,
  createCourse: jest.fn() as jest.Mock<any>,
  updateCourse: jest.fn() as jest.Mock<any>,
  deleteCourses: jest.fn() as jest.Mock<any>,
  getLessonChaptersService: jest.fn() as jest.Mock<any>,
}));

// Mock response translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn().mockReturnValue("de"),
  createResponseMessages: jest.fn().mockReturnValue({
    course: {
      coursesRetrieved: () => "Kurse abgerufen",
      retrieved: () => "Kurs abgerufen",
      created: () => "Kurs erstellt",
      updated: () => "Kurs aktualisiert",
      coursesDeleted: () => "Kurse gelöscht",
    },
    lesson: {
      chaptersRetrieved: () => "Kapitel abgerufen",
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
// Course Controller Tests
// ============================================================================

describe("Course Controller", () => {
  let courseService: any;
  let controller: any;

  const mockCourse = {
    id: "course-1",
    title: "Theoriekurs Intensiv",
    description: "Intensiver Theoriekurs für Klasse B",
    class_id: "class-1",
    instructor_id: "instructor-1",
    start_date: new Date("2025-02-01T09:00:00Z"),
    end_date: new Date("2025-02-07T17:00:00Z"),
    status: "PLANNED",
    max_participants: 20,
    created_at: new Date("2025-01-15T10:00:00Z"),
    updated_at: new Date("2025-01-15T10:00:00Z"),
  };

  const mockCourse2 = {
    id: "course-2",
    title: "Erste Hilfe Kurs",
    description: "Erste Hilfe Ausbildung",
    class_id: "class-1",
    instructor_id: "instructor-2",
    start_date: new Date("2025-02-10T09:00:00Z"),
    end_date: new Date("2025-02-10T17:00:00Z"),
    status: "PLANNED",
    max_participants: 15,
    created_at: new Date("2025-01-15T11:00:00Z"),
    updated_at: new Date("2025-01-15T11:00:00Z"),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    courseService = await import(
      "../../../../src/services/db/fahrschule/courses.js"
    );
    controller = await import(
      "../../../../src/controllers/fahrschule/courseController.js"
    );
  });

  // ==========================================================================
  // GET /courses
  // ==========================================================================

  describe("getCourses", () => {
    it("should return all courses with 200 status and success wrapper", async () => {
      const { req, res, next } = createMockReqRes();
      const mockCourses = [mockCourse, mockCourse2];

      (courseService.getAllCourses as jest.Mock).mockResolvedValue(mockCourses);

      await controller.getCourses(req, res, next);

      expect(courseService.getAllCourses).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Kurse abgerufen",
        data: mockCourses,
      });
      expect(next).not.toHaveBeenCalled();
    });

    it("should return empty array when no courses exist", async () => {
      const { req, res, next } = createMockReqRes();

      (courseService.getAllCourses as jest.Mock).mockResolvedValue([]);

      await controller.getCourses(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Kurse abgerufen",
        data: [],
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes();
      const error = new Error("Database error");

      (courseService.getAllCourses as jest.Mock).mockRejectedValue(error);

      await controller.getCourses(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /courses/:id
  // ==========================================================================

  describe("getCourse", () => {
    it("should return single course with 200 status and success wrapper", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "course-1" },
      });

      (courseService.getCourse as jest.Mock).mockResolvedValue(mockCourse);

      await controller.getCourse(req, res, next);

      expect(courseService.getCourse).toHaveBeenCalledWith("course-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Kurs abgerufen",
        data: mockCourse,
      });
    });

    it("should call next with error when course not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
      });
      const error = new Error("Course not found");

      (courseService.getCourse as jest.Mock).mockRejectedValue(error);

      await controller.getCourse(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // POST /courses
  // ==========================================================================

  describe("registerCourse", () => {
    it("should create course and return 201 with success wrapper", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          title: "Theoriekurs Intensiv",
          description: "Intensiver Theoriekurs für Klasse B",
          class_id: "class-1",
          instructor_id: "instructor-1",
          start_date: "2025-02-01T09:00:00Z",
          end_date: "2025-02-07T17:00:00Z",
          max_participants: 20,
        },
      });

      (courseService.createCourse as jest.Mock).mockResolvedValue(mockCourse);

      await controller.registerCourse(req, res, next);

      expect(courseService.createCourse).toHaveBeenCalledWith({ payload: req.body });
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Kurs erstellt",
        data: mockCourse,
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          title: "New Course",
        },
      });
      const error = new Error("Validation error");

      (courseService.createCourse as jest.Mock).mockRejectedValue(error);

      await controller.registerCourse(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // PATCH /courses/:id
  // ==========================================================================

  describe("updateCourse", () => {
    it("should update course and return 200 with success wrapper", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "course-1" },
        body: { title: "Updated Theoriekurs" },
      });
      const updatedCourse = { ...mockCourse, title: "Updated Theoriekurs" };

      (courseService.updateCourse as jest.Mock).mockResolvedValue(updatedCourse);

      await controller.updateCourse(req, res, next);

      expect(courseService.updateCourse).toHaveBeenCalledWith({
        data: { title: "Updated Theoriekurs" },
        id: "course-1",
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Kurs aktualisiert",
        data: updatedCourse,
      });
    });

    it("should update course status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "course-1" },
        body: { status: "IN_PROGRESS" },
      });
      const updatedCourse = { ...mockCourse, status: "IN_PROGRESS" };

      (courseService.updateCourse as jest.Mock).mockResolvedValue(updatedCourse);

      await controller.updateCourse(req, res, next);

      expect(courseService.updateCourse).toHaveBeenCalledWith({
        data: { status: "IN_PROGRESS" },
        id: "course-1",
      });
    });

    it("should call next with error when course not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
        body: { title: "Updated" },
      });
      const error = new Error("Course not found");

      (courseService.updateCourse as jest.Mock).mockRejectedValue(error);

      await controller.updateCourse(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // DELETE /courses
  // ==========================================================================

  describe("deleteCourse", () => {
    it("should delete courses and return success message", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["course-1", "course-2"] },
      });

      (courseService.deleteCourses as jest.Mock).mockResolvedValue({ count: 2 });

      await controller.deleteCourse(req, res, next);

      expect(courseService.deleteCourses).toHaveBeenCalledWith(["course-1", "course-2"]);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        deleted: { count: 2 },
        message: "Kurse gelöscht",
        records: ["course-1", "course-2"],
      });
    });

    it("should delete single course", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["course-1"] },
      });

      (courseService.deleteCourses as jest.Mock).mockResolvedValue({ count: 1 });

      await controller.deleteCourse(req, res, next);

      expect(courseService.deleteCourses).toHaveBeenCalledWith(["course-1"]);
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["course-1"] },
      });
      const error = new Error("Database error");

      (courseService.deleteCourses as jest.Mock).mockRejectedValue(error);

      await controller.deleteCourse(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /courses/lesson-chapters
  // ==========================================================================

  describe("getLessonChapterController", () => {
    it("should return lesson chapters with comma-separated class_id", async () => {
      const { req, res, next } = createMockReqRes({
        query: { class_id: "class-1,class-2" },
      });
      const mockChapters = [
        { id: "chapter-1", title: "Kapitel 1" },
        { id: "chapter-2", title: "Kapitel 2" },
      ];

      (courseService.getLessonChaptersService as jest.Mock).mockResolvedValue(mockChapters);

      await controller.getLessonChapterController(req, res, next);

      expect(courseService.getLessonChaptersService).toHaveBeenCalledWith({
        class_id: ["class-1", "class-2"],
        duplicate: false,
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Kapitel abgerufen",
        data: mockChapters,
      });
    });

    it("should handle class_id as array", async () => {
      const { req, res, next } = createMockReqRes({
        query: { class_id: ["class-1", "class-2"] },
      });
      const mockChapters = [{ id: "chapter-1", title: "Kapitel 1" }];

      (courseService.getLessonChaptersService as jest.Mock).mockResolvedValue(mockChapters);

      await controller.getLessonChapterController(req, res, next);

      expect(courseService.getLessonChaptersService).toHaveBeenCalledWith({
        class_id: ["class-1", "class-2"],
        duplicate: false,
      });
    });

    it("should handle empty class_id", async () => {
      const { req, res, next } = createMockReqRes({
        query: {},
      });
      const mockChapters: any[] = [];

      (courseService.getLessonChaptersService as jest.Mock).mockResolvedValue(mockChapters);

      await controller.getLessonChapterController(req, res, next);

      expect(courseService.getLessonChaptersService).toHaveBeenCalledWith({
        class_id: [],
        duplicate: false,
      });
    });

    it("should handle duplicate parameter as true", async () => {
      const { req, res, next } = createMockReqRes({
        query: { class_id: "class-1", duplicate: "true" },
      });
      const mockChapters = [{ id: "chapter-1", title: "Kapitel 1" }];

      (courseService.getLessonChaptersService as jest.Mock).mockResolvedValue(mockChapters);

      await controller.getLessonChapterController(req, res, next);

      expect(courseService.getLessonChaptersService).toHaveBeenCalledWith({
        class_id: ["class-1"],
        duplicate: true,
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        query: { class_id: "class-1" },
      });
      const error = new Error("Database error");

      (courseService.getLessonChaptersService as jest.Mock).mockRejectedValue(error);

      await controller.getLessonChapterController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
