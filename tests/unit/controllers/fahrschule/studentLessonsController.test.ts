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

// Mock the student lessons service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/studentLessons.js", () => ({
  __esModule: true,
  getStudentLessons: jest.fn() as jest.Mock<any>,
  getStudentLessonById: jest.fn() as jest.Mock<any>,
  requestCancellation: jest.fn() as jest.Mock<any>,
  getInstructorCancellationRequests: jest.fn() as jest.Mock<any>,
  approveCancellationRequest: jest.fn() as jest.Mock<any>,
  rejectCancellationRequest: jest.fn() as jest.Mock<any>,
}));

// Mock response translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn().mockReturnValue("de"),
  createResponseMessages: jest.fn().mockReturnValue({
    error: {
      general: (key: string) => `Fehler: ${key}`,
    },
    general: {
      dataSaved: () => "Daten gespeichert",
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
// Student Lessons Controller Tests
// ============================================================================

describe("Student Lessons Controller", () => {
  let studentLessonsService: any;
  let controller: any;

  const mockLesson = {
    id: "lesson-1",
    student_id: "student-1",
    instructor_id: "instructor-1",
    start: new Date("2025-01-15T10:00:00Z"),
    end: new Date("2025-01-15T11:00:00Z"),
    status: "SCHEDULED",
    lesson_type: "PRACTICAL",
  };

  const mockCancellationRequest = {
    id: "request-1",
    appointment_id: "lesson-1",
    student_id: "student-1",
    reason: "Personal emergency",
    status: "PENDING",
    created_at: new Date("2025-01-15T08:00:00Z"),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    studentLessonsService = await import(
      "../../../../src/services/db/fahrschule/studentLessons.js"
    );
    controller = await import(
      "../../../../src/controllers/fahrschule/studentLessonsController.js"
    );
  });

  // ==========================================================================
  // GET /students/:studentId/lessons
  // ==========================================================================

  describe("getStudentLessonsHandler", () => {
    it("should return student lessons with pagination", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
      });

      const mockResult = {
        data: [mockLesson],
        total: 1,
        upcoming_count: 1,
        past_count: 0,
      };

      (studentLessonsService.getStudentLessons as jest.Mock).mockResolvedValue(mockResult);

      await controller.getStudentLessonsHandler(req, res, next);

      expect(studentLessonsService.getStudentLessons).toHaveBeenCalledWith(
        "student-1",
        { status: undefined, lesson_type: undefined, class_id: undefined },
        { page: 1, limit: 20 }
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockResult.data,
        meta: {
          total: 1,
          upcoming_count: 1,
          past_count: 0,
          page: 1,
          limit: 20,
        },
      });
    });

    it("should pass query parameters to service", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        query: {
          status: "upcoming",
          lesson_type: "PRACTICAL",
          class_id: "class-1",
          page: "2",
          limit: "10",
        },
      });

      const mockResult = { data: [], total: 0, upcoming_count: 0, past_count: 0 };
      (studentLessonsService.getStudentLessons as jest.Mock).mockResolvedValue(mockResult);

      await controller.getStudentLessonsHandler(req, res, next);

      expect(studentLessonsService.getStudentLessons).toHaveBeenCalledWith(
        "student-1",
        { status: "upcoming", lesson_type: "PRACTICAL", class_id: "class-1" },
        { page: 2, limit: 10 }
      );
    });

    it("should return 400 when studentId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
      });

      await controller.getStudentLessonsHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: "Fehler: student_id_required",
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
      });
      const error = new Error("Database error");

      (studentLessonsService.getStudentLessons as jest.Mock).mockRejectedValue(error);

      await controller.getStudentLessonsHandler(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /students/:studentId/lessons/:lessonId
  // ==========================================================================

  describe("getStudentLessonHandler", () => {
    it("should return single lesson with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1", lessonId: "lesson-1" },
      });

      (studentLessonsService.getStudentLessonById as jest.Mock).mockResolvedValue(mockLesson);

      await controller.getStudentLessonHandler(req, res, next);

      expect(studentLessonsService.getStudentLessonById).toHaveBeenCalledWith("lesson-1", "student-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockLesson,
      });
    });

    it("should return 400 when params are missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
      });

      await controller.getStudentLessonHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 404 when lesson not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1", lessonId: "non-existent" },
      });

      (studentLessonsService.getStudentLessonById as jest.Mock).mockResolvedValue(null);

      await controller.getStudentLessonHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
    });
  });

  // ==========================================================================
  // POST /students/:studentId/lessons/:lessonId/cancel
  // ==========================================================================

  describe("requestCancellationHandler", () => {
    it("should request cancellation successfully", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1", lessonId: "lesson-1" },
        body: { reason: "Personal emergency" },
      });

      const mockResult = {
        ...mockCancellationRequest,
        message: "Cancellation request submitted",
      };

      (studentLessonsService.requestCancellation as jest.Mock).mockResolvedValue(mockResult);

      await controller.requestCancellationHandler(req, res, next);

      expect(studentLessonsService.requestCancellation).toHaveBeenCalledWith({
        appointment_id: "lesson-1",
        student_id: "student-1",
        reason: "Personal emergency",
      });
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should return 400 when params are missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: { reason: "Personal emergency" },
      });

      await controller.requestCancellationHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 when reason is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1", lessonId: "lesson-1" },
        body: {},
      });

      await controller.requestCancellationHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 when reason is empty", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1", lessonId: "lesson-1" },
        body: { reason: "   " },
      });

      await controller.requestCancellationHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 404 when lesson not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1", lessonId: "non-existent" },
        body: { reason: "Personal emergency" },
      });

      (studentLessonsService.requestCancellation as jest.Mock).mockRejectedValue(
        new Error("Lesson not found or access denied")
      );

      await controller.requestCancellationHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
    });
  });

  // ==========================================================================
  // GET /instructors/:instructorId/cancellation-requests
  // ==========================================================================

  describe("getInstructorCancellationRequestsHandler", () => {
    it("should return cancellation requests with pagination", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
      });

      const mockResult = {
        data: [mockCancellationRequest],
        total: 1,
      };

      (studentLessonsService.getInstructorCancellationRequests as jest.Mock).mockResolvedValue(
        mockResult
      );

      await controller.getInstructorCancellationRequestsHandler(req, res, next);

      expect(studentLessonsService.getInstructorCancellationRequests).toHaveBeenCalledWith(
        "instructor-1",
        { page: 1, limit: 20 }
      );
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should return 400 when instructorId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
      });

      await controller.getInstructorCancellationRequestsHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });
  });

  // ==========================================================================
  // PATCH /instructors/:instructorId/cancellation-requests/:requestId/approve
  // ==========================================================================

  describe("approveCancellationRequestHandler", () => {
    it("should approve cancellation request successfully", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1", requestId: "request-1" },
        body: { response: "Approved due to emergency" },
      });

      (studentLessonsService.approveCancellationRequest as jest.Mock).mockResolvedValue(true);

      await controller.approveCancellationRequestHandler(req, res, next);

      expect(studentLessonsService.approveCancellationRequest).toHaveBeenCalledWith(
        "request-1",
        "instructor-1",
        "Approved due to emergency"
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Daten gespeichert",
      });
    });

    it("should return 400 when params are missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
      });

      await controller.approveCancellationRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 404 when request not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1", requestId: "non-existent" },
      });

      (studentLessonsService.approveCancellationRequest as jest.Mock).mockResolvedValue(false);

      await controller.approveCancellationRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
    });
  });

  // ==========================================================================
  // PATCH /instructors/:instructorId/cancellation-requests/:requestId/reject
  // ==========================================================================

  describe("rejectCancellationRequestHandler", () => {
    it("should reject cancellation request successfully", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1", requestId: "request-1" },
        body: { response: "Cannot cancel within 24 hours" },
      });

      (studentLessonsService.rejectCancellationRequest as jest.Mock).mockResolvedValue(true);

      await controller.rejectCancellationRequestHandler(req, res, next);

      expect(studentLessonsService.rejectCancellationRequest).toHaveBeenCalledWith(
        "request-1",
        "instructor-1",
        "Cannot cancel within 24 hours"
      );
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should return 404 when request not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1", requestId: "non-existent" },
      });

      (studentLessonsService.rejectCancellationRequest as jest.Mock).mockResolvedValue(false);

      await controller.rejectCancellationRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
    });
  });
});
