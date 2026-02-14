/**
 * Lesson Routes Integration Tests
 *
 * Tests the lesson API endpoints for:
 * - CRUD operations on lessons (theory/practical)
 * - Permission-based access control
 * - Validation middleware
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import request from "supertest";
import express from "express";

// Mock express-rate-limit
jest.unstable_mockModule("express-rate-limit", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn: any) => fn),
}));

// Mock audit log middleware
jest.unstable_mockModule("../../../../src/middleware/auditLogMiddleware.js", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock validateExactFields
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/validateExactFields.js",
  () => ({
    __esModule: true,
    default: jest.fn(() => (req: any, res: any, next: any) => next()),
  })
);

// Mock lesson controller
const mockGetLessons = jest.fn();
const mockGetLesson = jest.fn();
const mockRegisterLesson = jest.fn();
const mockUpdateLesson = jest.fn();
const mockDeleteLesson = jest.fn();

const mockGetInstructorTheoryLessons = jest.fn();

jest.unstable_mockModule("../../../../src/controllers/fahrschule/lessonController.js", () => ({
  __esModule: true,
  getLessonsController: mockGetLessons,
  getLessonController: mockGetLesson,
  registerLesson: mockRegisterLesson,
  updateLessonController: mockUpdateLesson,
  deleteLessonController: mockDeleteLesson,
  getInstructorTheoryLessonsController: mockGetInstructorTheoryLessons,
}));

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/lessonValidationMiddleware.js",
  () => ({
    __esModule: true,
    createLessonValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    editLessonValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    deleteLessonValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  })
);

// Track middleware calls
let authenticatedAccount: any = null;
let hasRequiredPermission = true;

// Mock authentication middleware
jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: jest.fn((req: any, res: any, next: any) => {
    if (!authenticatedAccount) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }
    req.account = authenticatedAccount;
    next();
  }),
  authorizeAccountPermissions: jest.fn(
    (...requiredPermissions: string[]) =>
      (req: any, res: any, next: any) => {
        if (!hasRequiredPermission) {
          return res.status(403).json({
            success: false,
            message: "Insufficient permissions",
            required: requiredPermissions,
          });
        }
        next();
      }
  ),
}));

// Import after mocks
let lessonRouter: any;

describe("Lesson Routes Integration Tests", () => {
  let app: express.Application;

  const mockLesson = {
    id: "lesson-1",
    training_course_id: "course-1",
    chapter_id: "chapter-1",
    description: "Introduction to Traffic Rules",
    start: new Date("2025-01-15T09:00:00Z").toISOString(),
    end: new Date("2025-01-15T10:30:00Z").toISOString(),
    instructor_id: "instructor-1",
    students_id: ["student-1", "student-2"],
    status: "SCHEDULED",
    created_at: new Date().toISOString(),
  };

  beforeAll(async () => {
    lessonRouter = await import("../../../../src/routes/fahrschule/lessonRoutes.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();

    // Reset authentication state - default to instructor
    authenticatedAccount = {
      id: "instructor-account-id",
      entity_type: "INSTRUCTOR",
      entity_id: "instructor-1",
      fahrschule_id: "test-fahrschule-id",
      permissions: ["TEACH_LESSONS", "READ_USERS", "BOOK_LESSONS", "UPDATE_STUDENTS"],
    };
    hasRequiredPermission = true;

    // Set up express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/lessons", lessonRouter.default);

    // Set up default mock implementations
    setupDefaultMocks();
  });

  function setupDefaultMocks() {
    mockGetLessons.mockImplementation((req: any, res: any) =>
      res.status(200).json({ success: true, data: [mockLesson] })
    );
    mockGetLesson.mockImplementation((req: any, res: any) =>
      res.status(200).json({ success: true, data: mockLesson })
    );
    mockRegisterLesson.mockImplementation((req: any, res: any) =>
      res.status(201).json({ success: true, data: mockLesson })
    );
    mockUpdateLesson.mockImplementation((req: any, res: any) =>
      res.status(200).json({ success: true, data: { ...mockLesson, ...req.body } })
    );
    mockDeleteLesson.mockImplementation((req: any, res: any) =>
      res.status(200).json({ success: true, message: "Lessons deleted" })
    );
  }

  // ==========================================================================
  // GET /lessons
  // ==========================================================================

  describe("GET /lessons", () => {
    it("should return all lessons with 200 status", async () => {
      const response = await request(app).get("/api/v1/fahrschule/lessons").expect(200);

      expect(response.body.success).toBe(true);
      expect(mockGetLessons).toHaveBeenCalledTimes(1);
    });

    it("should return 401 when not authenticated", async () => {
      authenticatedAccount = null;

      const response = await request(app).get("/api/v1/fahrschule/lessons").expect(401);

      expect(response.body.success).toBe(false);
    });

    it("should return 403 when missing required permissions", async () => {
      hasRequiredPermission = false;

      await request(app).get("/api/v1/fahrschule/lessons").expect(403);
    });

    it("should allow student to view lessons with BOOK_LESSONS permission", async () => {
      authenticatedAccount = {
        id: "student-account-id",
        entity_type: "STUDENT",
        entity_id: "student-1",
        fahrschule_id: "test-fahrschule-id",
        permissions: ["BOOK_LESSONS"],
      };

      await request(app).get("/api/v1/fahrschule/lessons").expect(200);
    });
  });

  // ==========================================================================
  // GET /lessons/:id
  // ==========================================================================

  describe("GET /lessons/:id", () => {
    it("should return single lesson with 200 status", async () => {
      const response = await request(app).get("/api/v1/fahrschule/lessons/lesson-1").expect(200);

      expect(response.body.success).toBe(true);
      expect(mockGetLesson).toHaveBeenCalledTimes(1);
    });

    it("should return 401 when not authenticated", async () => {
      authenticatedAccount = null;

      await request(app).get("/api/v1/fahrschule/lessons/lesson-1").expect(401);
    });

    it("should return 404 when lesson not found", async () => {
      mockGetLesson.mockImplementation((req: any, res: any) =>
        res.status(404).json({ success: false, message: "Lesson not found" })
      );

      await request(app).get("/api/v1/fahrschule/lessons/non-existent").expect(404);
    });
  });

  // ==========================================================================
  // POST /lessons
  // ==========================================================================

  describe("POST /lessons", () => {
    const validPayload = {
      training_course_id: "course-1",
      chapter_id: "chapter-1",
      description: "New Lesson",
      start: "2025-01-20T09:00:00Z",
      end: "2025-01-20T10:30:00Z",
      instructor_id: "instructor-1",
      students_id: ["student-1"],
      status: "SCHEDULED",
    };

    it("should create lesson with 201 status", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/lessons")
        .send(validPayload)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(mockRegisterLesson).toHaveBeenCalledTimes(1);
    });

    it("should return 401 when not authenticated", async () => {
      authenticatedAccount = null;

      await request(app).post("/api/v1/fahrschule/lessons").send(validPayload).expect(401);
    });

    it("should return 403 when missing permission", async () => {
      hasRequiredPermission = false;

      await request(app).post("/api/v1/fahrschule/lessons").send(validPayload).expect(403);
    });

    it("should create lesson with multiple students", async () => {
      const payloadWithMultipleStudents = {
        ...validPayload,
        students_id: ["student-1", "student-2", "student-3"],
      };

      await request(app)
        .post("/api/v1/fahrschule/lessons")
        .send(payloadWithMultipleStudents)
        .expect(201);
    });

    it("should allow student to book lessons with BOOK_LESSONS permission", async () => {
      authenticatedAccount = {
        id: "student-account-id",
        entity_type: "STUDENT",
        entity_id: "student-1",
        fahrschule_id: "test-fahrschule-id",
        permissions: ["BOOK_LESSONS"],
      };

      await request(app).post("/api/v1/fahrschule/lessons").send(validPayload).expect(201);
    });
  });

  // ==========================================================================
  // PATCH /lessons/:id
  // ==========================================================================

  describe("PATCH /lessons/:id", () => {
    const updatePayload = {
      description: "Updated Lesson Description",
      status: "COMPLETED",
    };

    it("should update lesson with 200 status", async () => {
      const response = await request(app)
        .patch("/api/v1/fahrschule/lessons/lesson-1")
        .send(updatePayload)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockUpdateLesson).toHaveBeenCalledTimes(1);
    });

    it("should return 401 when not authenticated", async () => {
      authenticatedAccount = null;

      await request(app)
        .patch("/api/v1/fahrschule/lessons/lesson-1")
        .send(updatePayload)
        .expect(401);
    });

    it("should return 403 when missing permission", async () => {
      hasRequiredPermission = false;

      await request(app)
        .patch("/api/v1/fahrschule/lessons/lesson-1")
        .send(updatePayload)
        .expect(403);
    });

    it("should update lesson with archive", async () => {
      const archivePayload = {
        archived_at: new Date().toISOString(),
      };

      await request(app)
        .patch("/api/v1/fahrschule/lessons/lesson-1")
        .send(archivePayload)
        .expect(200);
    });
  });

  // ==========================================================================
  // DELETE /lessons
  // ==========================================================================

  describe("DELETE /lessons", () => {
    it("should delete lessons with 200 status", async () => {
      const response = await request(app)
        .delete("/api/v1/fahrschule/lessons")
        .send({ ids: ["lesson-1", "lesson-2"] })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteLesson).toHaveBeenCalledTimes(1);
    });

    it("should return 401 when not authenticated", async () => {
      authenticatedAccount = null;

      await request(app).delete("/api/v1/fahrschule/lessons").send({ ids: ["lesson-1"] }).expect(401);
    });

    it("should return 403 when missing permission", async () => {
      hasRequiredPermission = false;

      await request(app).delete("/api/v1/fahrschule/lessons").send({ ids: ["lesson-1"] }).expect(403);
    });

    it("should delete single lesson", async () => {
      await request(app).delete("/api/v1/fahrschule/lessons").send({ ids: ["lesson-1"] }).expect(200);
    });
  });

  // ==========================================================================
  // Error Handling
  // ==========================================================================

  describe("Error Handling", () => {
    it("should handle controller errors gracefully", async () => {
      mockGetLessons.mockImplementation((req: any, res: any) =>
        res.status(500).json({ success: false, message: "Internal server error" })
      );

      const response = await request(app).get("/api/v1/fahrschule/lessons").expect(500);

      expect(response.body.success).toBe(false);
    });

    it("should handle validation errors", async () => {
      mockRegisterLesson.mockImplementation((req: any, res: any) =>
        res.status(400).json({ success: false, message: "Validation failed" })
      );

      await request(app)
        .post("/api/v1/fahrschule/lessons")
        .send({ description: "Missing required fields" })
        .expect(400);
    });
  });
});
