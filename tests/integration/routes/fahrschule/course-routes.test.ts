/**
 * Course Routes Integration Tests
 *
 * Tests the course API endpoints for:
 * - CRUD operations on courses
 * - Lesson chapters
 * - Permission-based access control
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

// Mock course controller - these need to be functions that Jest can track
const mockRegisterCourse = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockUpdateCourse = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDeleteCourse = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetCourses = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetCourse = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetLessonChapter = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));

jest.unstable_mockModule("../../../../src/controllers/fahrschule/courseController.js", () => ({
  __esModule: true,
  registerCourse: mockRegisterCourse,
  updateCourse: mockUpdateCourse,
  deleteCourse: mockDeleteCourse,
  getCourses: mockGetCourses,
  getCourse: mockGetCourse,
  getLessonChapterController: mockGetLessonChapter,
}));

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/courseValidationMiddleware.js",
  () => ({
    __esModule: true,
    createCourseValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    updateCourseValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    deleteCourseValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  })
);

jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/validateExactFields.js",
  () => ({
    __esModule: true,
    default: jest.fn(() => (req: any, res: any, next: any) => next()),
  })
);

// Control flags for middleware behavior - can be changed during tests
let shouldAuthenticate = true;
let shouldAllowPermissions = true;

// Mock account auth middleware - these need to return middleware functions
const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "account-123",
    entity_type: "INSTRUCTOR",
    entity_id: "instructor-123",
    permissions: ["READ_FAHRSCHULE", "MANAGE_FAHRSCHULE"],
  };
  next();
});

const mockRequirePermissions = jest.fn(
  () => (req: any, res: any, next: any) => {
    if (!shouldAllowPermissions) {
      return res.status(403).json({ success: false, message: "Forbidden" });
    }
    next();
  }
);

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
  requirePermissions: mockRequirePermissions,
}));

describe("Course Routes Integration Tests", () => {
  let app: express.Express;
  let courseRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import("../../../../src/routes/fahrschule/courseRoutes.js");
    courseRoutes = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/courses", courseRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();

    // Reset control flags to default (authenticated with permissions)
    shouldAuthenticate = true;
    shouldAllowPermissions = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/courses").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetCourses.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app).get("/api/v1/fahrschule/courses").expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /courses", () => {
    it("should get all courses", async () => {
      const mockData = [
        { id: "course-1", name: "Course 1" },
        { id: "course-2", name: "Course 2" },
      ];
      mockGetCourses.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app).get("/api/v1/fahrschule/courses").expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(mockGetCourses).toHaveBeenCalled();
    });

    it("should return 403 without READ_FAHRSCHULE permission", async () => {
      shouldAllowPermissions = false;

      await request(app).get("/api/v1/fahrschule/courses").expect(403);
    });
  });

  describe("GET /courses/chapters", () => {
    it("should get lesson chapters", async () => {
      const mockChapters = [
        { id: "chapter-1", name: "Chapter 1" },
        { id: "chapter-2", name: "Chapter 2" },
      ];
      mockGetLessonChapter.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockChapters });
      });

      const response = await request(app).get("/api/v1/fahrschule/courses/chapters").expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(mockGetLessonChapter).toHaveBeenCalled();
    });
  });

  describe("GET /courses/:id", () => {
    it("should get a single course", async () => {
      const mockCourse = { id: "course-123", name: "Test Course" };
      mockGetCourse.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockCourse });
      });

      const response = await request(app).get("/api/v1/fahrschule/courses/course-123").expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("course-123");
      expect(mockGetCourse).toHaveBeenCalled();
    });
  });

  describe("POST /courses", () => {
    it("should create a new course", async () => {
      const courseData = {
        name: "New Course",
        description: "Test description",
        start_date: "2024-01-01",
        end_date: "2024-12-31",
        max_participants: 20,
        branch_id: "branch-123",
      };

      const mockCreated = { id: "course-new", ...courseData };
      mockRegisterCourse.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: mockCreated });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/courses")
        .send(courseData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("New Course");
      expect(mockRegisterCourse).toHaveBeenCalled();
    });

    it("should return 403 without MANAGE_FAHRSCHULE permission", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .post("/api/v1/fahrschule/courses")
        .send({ name: "Test" })
        .expect(403);
    });
  });

  describe("PATCH /courses/:id", () => {
    it("should update a course", async () => {
      const updateData = { name: "Updated Course Name" };
      mockUpdateCourse.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "course-123", ...updateData } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/courses/course-123")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Updated Course Name");
      expect(mockUpdateCourse).toHaveBeenCalled();
    });

    it("should return 403 without MANAGE_FAHRSCHULE permission", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .patch("/api/v1/fahrschule/courses/course-123")
        .send({ name: "Updated" })
        .expect(403);
    });
  });

  describe("DELETE /courses", () => {
    it("should delete courses", async () => {
      mockDeleteCourse.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "Courses deleted" });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/courses")
        .send({ ids: ["course-1", "course-2"] })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteCourse).toHaveBeenCalled();
    });

    it("should return 403 without MANAGE_FAHRSCHULE permission", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .delete("/api/v1/fahrschule/courses")
        .send({ ids: ["course-1"] })
        .expect(403);
    });
  });

  describe("Route Parameter Validation", () => {
    it("should pass course ID correctly to controller", async () => {
      mockGetCourse.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/courses/test-course-id")
        .expect(200);

      expect(response.body.params.id).toBe("test-course-id");
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetCourses.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], pagination: { total: 0, page: 1, limit: 10 } });
      });

      const response = await request(app).get("/api/v1/fahrschule/courses").expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app).get("/api/v1/fahrschule/courses").expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });
});
