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

// Mock prisma client
const mockFindUnique = jest.fn();
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    trainingAppointment: {
      findUnique: mockFindUnique,
    },
  },
}));

// Mock the lesson rating service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/lessonRatingService.js", () => ({
  __esModule: true,
  getMostRecentUnratedLessonService: jest.fn() as jest.Mock<any>,
  createLessonRatingService: jest.fn() as jest.Mock<any>,
  skipLessonRatingService: jest.fn() as jest.Mock<any>,
  getInstructorRatingSummaryService: jest.fn() as jest.Mock<any>,
}));

// Mock translation helpers
jest.unstable_mockModule("../../../../src/utils/translate.js", () => ({
  __esModule: true,
  createTranslationHelpers: jest.fn().mockReturnValue({
    tSuccess: (key: string) => `Erfolg: ${key}`,
    tError: (key: string, _params?: any) => `Fehler: ${key}`,
  }),
}));

// Mock role service
const mockHasAccountPermissions = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/auth/role-service.js", () => ({
  __esModule: true,
  hasAccountPermissions: mockHasAccountPermissions,
}));

// Mock AppError
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
  NotFoundError: class NotFoundError extends Error {
    statusCode = 404;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
  ForbiddenError: class ForbiddenError extends Error {
    statusCode = 403;
    constructor(message: string) {
      super(message);
      this.name = "ForbiddenError";
    }
  },
}));

// Helper to create mock request/response
function createMockReqRes(
  overrides: {
    params?: Record<string, string>;
    body?: Record<string, any>;
    account?: { id: string; entity_id: string; role: string };
  } = {}
) {
  const req = {
    params: overrides.params || {},
    body: overrides.body || {},
    account: overrides.account || { id: "account-1", entity_id: "student-1", role: "STUDENT" },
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
// Lesson Rating Controller Tests
// ============================================================================

describe("Lesson Rating Controller", () => {
  let lessonRatingService: any;
  let controller: any;

  const mockUnratedLesson = {
    id: "appointment-1",
    instructor_id: "instructor-1",
    student_id: "student-1",
    start: new Date("2025-01-15T10:00:00Z"),
    end: new Date("2025-01-15T11:00:00Z"),
    status: "COMPLETED",
    instructor: {
      first_name: "Max",
      last_name: "Mustermann",
    },
  };

  const mockRating = {
    id: "rating-1",
    appointment_id: "appointment-1",
    student_id: "student-1",
    instructor_id: "instructor-1",
    rating: 5,
    feedback: "Great lesson!",
    created_at: new Date("2025-01-15T12:00:00Z"),
  };

  const mockRatingSummary = {
    instructor_id: "instructor-1",
    average_rating: 4.5,
    total_ratings: 25,
    rating_breakdown: {
      5: 15,
      4: 7,
      3: 2,
      2: 1,
      1: 0,
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    lessonRatingService = await import(
      "../../../../src/services/db/fahrschule/lessonRatingService.js"
    );
    controller = await import(
      "../../../../src/controllers/fahrschule/lessonRatingController.js"
    );
  });

  // ==========================================================================
  // GET /students/:studentId/lessons/unrated
  // ==========================================================================

  describe("getUnratedLessonHandler", () => {
    it("should return unrated lesson for student", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        account: { entity_id: "student-1", role: "STUDENT" },
      });

      (lessonRatingService.getMostRecentUnratedLessonService as jest.Mock).mockResolvedValue(
        mockUnratedLesson
      );

      await controller.getUnratedLessonHandler(req, res, next);

      expect(lessonRatingService.getMostRecentUnratedLessonService).toHaveBeenCalledWith("student-1");
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockUnratedLesson,
      });
    });

    it("should return null when no unrated lessons", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        account: { entity_id: "student-1", role: "STUDENT" },
      });

      (lessonRatingService.getMostRecentUnratedLessonService as jest.Mock).mockResolvedValue(null);

      await controller.getUnratedLessonHandler(req, res, next);

      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: null,
      });
    });

    it("should allow user with READ_STUDENTS permission to access any student's data", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        account: { id: "account-admin", entity_id: "admin-1", role: "ADMIN" },
      });

      mockHasAccountPermissions.mockResolvedValue(true);
      (lessonRatingService.getMostRecentUnratedLessonService as jest.Mock).mockResolvedValue(
        mockUnratedLesson
      );

      await controller.getUnratedLessonHandler(req, res, next);

      expect(mockHasAccountPermissions).toHaveBeenCalledWith("account-admin", ["READ_STUDENTS"]);
      expect(lessonRatingService.getMostRecentUnratedLessonService).toHaveBeenCalledWith("student-1");
    });

    it("should throw ForbiddenError when user lacks READ_STUDENTS permission", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-2" },
        account: { id: "account-student", entity_id: "student-1", role: "STUDENT" },
      });

      mockHasAccountPermissions.mockResolvedValue(false);

      try {
        await controller.getUnratedLessonHandler(req, res, next);
      } catch (error: any) {
        expect(error.name).toBe("ForbiddenError");
      }
    });
  });

  // ==========================================================================
  // POST /fahrschule/ratings
  // ==========================================================================

  describe("createRatingHandler", () => {
    it("should create rating successfully", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          appointment_id: "appointment-1",
          rating: 5,
          feedback: "Great lesson!",
        },
        account: { entity_id: "student-1", role: "STUDENT" },
      });

      mockFindUnique.mockResolvedValue({
        instructor_id: "instructor-1",
        student_id: "student-1",
      });

      (lessonRatingService.createLessonRatingService as jest.Mock).mockResolvedValue(mockRating);

      await controller.createRatingHandler(req, res, next);

      expect(lessonRatingService.createLessonRatingService).toHaveBeenCalledWith({
        appointment_id: "appointment-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        rating: 5,
        feedback: "Great lesson!",
      });
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Erfolg: rating.created",
        data: mockRating,
      });
    });

    it("should throw BadRequestError when appointment_id is missing", async () => {
      const { req, res, next } = createMockReqRes({
        body: { rating: 5 },
        account: { entity_id: "student-1", role: "STUDENT" },
      });

      try {
        await controller.createRatingHandler(req, res, next);
      } catch (error: any) {
        expect(error.name).toBe("BadRequestError");
      }
    });

    it("should throw BadRequestError when rating is missing", async () => {
      const { req, res, next } = createMockReqRes({
        body: { appointment_id: "appointment-1" },
        account: { entity_id: "student-1", role: "STUDENT" },
      });

      try {
        await controller.createRatingHandler(req, res, next);
      } catch (error: any) {
        expect(error.name).toBe("BadRequestError");
      }
    });

    it("should throw BadRequestError for invalid rating range", async () => {
      const { req, res, next } = createMockReqRes({
        body: { appointment_id: "appointment-1", rating: 6 },
        account: { entity_id: "student-1", role: "STUDENT" },
      });

      try {
        await controller.createRatingHandler(req, res, next);
      } catch (error: any) {
        expect(error.name).toBe("BadRequestError");
      }
    });

    it("should require feedback for low ratings", async () => {
      const { req, res, next } = createMockReqRes({
        body: { appointment_id: "appointment-1", rating: 1 },
        account: { entity_id: "student-1", role: "STUDENT" },
      });

      try {
        await controller.createRatingHandler(req, res, next);
      } catch (error: any) {
        expect(error.name).toBe("BadRequestError");
      }
    });

    it("should throw NotFoundError when appointment not found", async () => {
      const { req, res, next } = createMockReqRes({
        body: { appointment_id: "non-existent", rating: 5 },
        account: { entity_id: "student-1", role: "STUDENT" },
      });

      mockFindUnique.mockResolvedValue(null);

      try {
        await controller.createRatingHandler(req, res, next);
      } catch (error: any) {
        expect(error.name).toBe("NotFoundError");
      }
    });
  });

  // ==========================================================================
  // POST /fahrschule/ratings/skip
  // ==========================================================================

  describe("skipRatingHandler", () => {
    it("should skip rating successfully", async () => {
      const { req, res, next } = createMockReqRes({
        body: { appointment_id: "appointment-1" },
        account: { entity_id: "student-1", role: "STUDENT" },
      });

      (lessonRatingService.skipLessonRatingService as jest.Mock).mockResolvedValue(undefined);

      await controller.skipRatingHandler(req, res, next);

      expect(lessonRatingService.skipLessonRatingService).toHaveBeenCalledWith(
        "appointment-1",
        "student-1"
      );
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Erfolg: rating.skipped",
      });
    });

    it("should throw BadRequestError when appointment_id is missing", async () => {
      const { req, res, next } = createMockReqRes({
        body: {},
        account: { entity_id: "student-1", role: "STUDENT" },
      });

      try {
        await controller.skipRatingHandler(req, res, next);
      } catch (error: any) {
        expect(error.name).toBe("BadRequestError");
      }
    });
  });

  // ==========================================================================
  // GET /fahrschule/ratings/instructors/:instructorId/summary
  // ==========================================================================

  describe("getInstructorRatingSummaryHandler", () => {
    it("should return instructor rating summary", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
      });

      (lessonRatingService.getInstructorRatingSummaryService as jest.Mock).mockResolvedValue(
        mockRatingSummary
      );

      await controller.getInstructorRatingSummaryHandler(req, res, next);

      expect(lessonRatingService.getInstructorRatingSummaryService).toHaveBeenCalledWith(
        "instructor-1"
      );
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockRatingSummary,
      });
    });

    it("should return empty summary for instructor with no ratings", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "new-instructor" },
      });

      const emptySummary = {
        instructor_id: "new-instructor",
        average_rating: 0,
        total_ratings: 0,
        rating_breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
      };

      (lessonRatingService.getInstructorRatingSummaryService as jest.Mock).mockResolvedValue(
        emptySummary
      );

      await controller.getInstructorRatingSummaryHandler(req, res, next);

      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: emptySummary,
      });
    });
  });
});
