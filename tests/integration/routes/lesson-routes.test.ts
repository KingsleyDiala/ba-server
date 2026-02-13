import { jest } from "@jest/globals";
import request from "supertest";
import express from "express";

// Mock express-rate-limit to prevent console errors
jest.unstable_mockModule("express-rate-limit", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock lesson service
jest.unstable_mockModule("../../../src/services/db/fahrschule/lessonService.js", () => ({
  __esModule: true,
  getAllLessonsService: jest.fn(),
  getLessonService: jest.fn(),
  createLessonService: jest.fn(),
  updateLessonService: jest.fn(),
  deleteLessonsService: jest.fn(),
}));

// Mock lesson controller
jest.unstable_mockModule("../../../src/controllers/fahrschule/lessonController.js", () => ({
  __esModule: true,
  getLessonsController: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "Lessons retrieved successfully",
      data: [],
      controller: "getLessonsController",
    })
  ),
  getLessonController: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "Lesson retrieved successfully",
      data: { id: req.params.id },
      controller: "getLessonController",
    })
  ),
  registerLesson: jest.fn((req: any, res: any) =>
    res.status(201).json({
      success: true,
      message: "Lesson created successfully",
      data: { id: "new-lesson-id", ...req.body },
      controller: "registerLesson",
    })
  ),
  updateLessonController: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "Lesson updated successfully",
      data: { id: req.params.id, ...req.body },
      controller: "updateLessonController",
    })
  ),
  deleteLessonController: jest.fn((req: any, res: any) =>
    res.status(200).json({
      deleted: true,
      message: "Lessons deleted successfully",
      records: req.body.ids,
      controller: "deleteLessonController",
    })
  ),
  getInstructorTheoryLessonsController: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      data: [],
      controller: "getInstructorTheoryLessonsController",
    })
  ),
}));

// Mock authentication middleware
jest.unstable_mockModule("../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: jest.fn((req: any, res: any, next: any) => {
    req.account = { id: "account-1", user_id: "user-1" };
    next();
  }),
  authorizeAccountPermissions: jest.fn(
    (...permissions: string[]) =>
      (req: any, res: any, next: any) =>
        next()
  ),
}));

// Mock validation middleware
jest.unstable_mockModule(
  "../../../src/middleware/validators/fahrschule/lessonValidationMiddleware.js",
  () => ({
    __esModule: true,
    createLessonValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    editLessonValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    deleteLessonValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  })
);

// Mock validateExactFields middleware
jest.unstable_mockModule(
  "../../../src/middleware/validators/fahrschule/validateExactFields.js",
  () => ({
    __esModule: true,
    default: jest.fn((fields: string[]) => (req: any, res: any, next: any) => next()),
  })
);

// Mock auditLogMiddleware
jest.unstable_mockModule("../../../src/middleware/auditLogMiddleware.js", () => ({
  __esModule: true,
  default: jest.fn((entity: string) => (req: any, res: any, next: any) => next()),
}));

describe("Lesson Routes Integration Tests", () => {
  let app: express.Application;
  let lessonController: any;
  let authMiddleware: any;
  let validationMiddleware: any;
  let validateExactFields: any;
  let auditLogMiddleware: any;

  beforeAll(async () => {
    lessonController = await import("../../../src/controllers/fahrschule/lessonController.js");
    authMiddleware = await import("../../../src/middleware/account-auth-middleware.js");
    validationMiddleware = await import(
      "../../../src/middleware/validators/fahrschule/lessonValidationMiddleware.js"
    );
    validateExactFields = await import(
      "../../../src/middleware/validators/fahrschule/validateExactFields.js"
    );
    auditLogMiddleware = await import("../../../src/middleware/auditLogMiddleware.js");
  });

  beforeEach(async () => {
    jest.clearAllMocks();

    // Import the router fresh for each test
    const lessonRouter = await import("../../../src/routes/fahrschule/lessonRoutes.js");

    app = express();
    app.use(express.json());
    app.use("/api/v1/lessons", lessonRouter.default);
  });

  // ===================================    GET ALL LESSONS ROUTE TEST    ======================================
  describe("GET /api/v1/lessons", () => {
    it("should route to getLessonsController", async () => {
      const response = await request(app).get("/api/v1/lessons").expect(200);

      expect(response.body.controller).toBe("getLessonsController");
      expect(lessonController.getLessonsController).toHaveBeenCalledTimes(1);
    });

    it("should require authentication", async () => {
      await request(app).get("/api/v1/lessons");

      expect(authMiddleware.authenticateAccount).toHaveBeenCalled();
    });

    it("should return lessons data", async () => {
      const response = await request(app).get("/api/v1/lessons").expect(200);

      expect(response.body).toHaveProperty("success", true);
      expect(response.body).toHaveProperty("message");
      expect(response.body).toHaveProperty("data");
    });

    it("should support query parameters", async () => {
      await request(app)
        .get("/api/v1/lessons")
        .query({
          training_course_id: "course-1",
          instructor_id: "instructor-1",
          status: "scheduled",
        })
        .expect(200);

      expect(lessonController.getLessonsController).toHaveBeenCalled();
    });
  });

  // ===================================    GET SINGLE LESSON ROUTE TEST    ======================================
  describe("GET /api/v1/lessons/:id", () => {
    it("should route to getLessonController", async () => {
      const response = await request(app).get("/api/v1/lessons/lesson-123").expect(200);

      expect(response.body.controller).toBe("getLessonController");
      expect(lessonController.getLessonController).toHaveBeenCalledTimes(1);
    });

    it("should require authentication", async () => {
      await request(app).get("/api/v1/lessons/lesson-123");

      expect(authMiddleware.authenticateAccount).toHaveBeenCalled();
    });

    it("should pass lesson id to controller", async () => {
      const response = await request(app).get("/api/v1/lessons/lesson-123").expect(200);

      expect(response.body.data.id).toBe("lesson-123");
    });

    it("should return lesson data", async () => {
      const response = await request(app).get("/api/v1/lessons/lesson-123").expect(200);

      expect(response.body).toHaveProperty("success", true);
      expect(response.body).toHaveProperty("message");
      expect(response.body).toHaveProperty("data");
      expect(response.body.data).toHaveProperty("id");
    });
  });

  // ===================================    CREATE LESSON ROUTE TEST    ======================================
  describe("POST /api/v1/lessons", () => {
    const validLessonData = {
      training_course_id: "course-1",
      chapter_id: ["chapter-1", "chapter-2"],
      description: "Theory lesson on traffic rules",
      start: "2025-12-10T10:00:00Z",
      end: "2025-12-10T12:00:00Z",
      instructor_id: "instructor-1",
      students_id: ["student-1"],
      status: "scheduled",
    };

    it("should route to registerLesson", async () => {
      const response = await request(app).post("/api/v1/lessons").send(validLessonData).expect(201);

      expect(response.body.controller).toBe("registerLesson");
      expect(lessonController.registerLesson).toHaveBeenCalledTimes(1);
    });

    it("should require authentication", async () => {
      await request(app).post("/api/v1/lessons").send(validLessonData);

      expect(authMiddleware.authenticateAccount).toHaveBeenCalled();
    });

    it("should apply validation middleware", async () => {
      await request(app).post("/api/v1/lessons").send(validLessonData);

      expect(validationMiddleware.createLessonValidatorMiddleware).toHaveBeenCalled();
    });

    it("should return created lesson with 201 status", async () => {
      const response = await request(app).post("/api/v1/lessons").send(validLessonData).expect(201);

      expect(response.body).toHaveProperty("success", true);
      expect(response.body).toHaveProperty("message");
      expect(response.body).toHaveProperty("data");
      expect(response.body.data).toHaveProperty("id");
      expect(response.body.data.training_course_id).toBe(validLessonData.training_course_id);
    });

    it("should accept minimal required fields", async () => {
      const minimalData = {
        training_course_id: "course-1",
        start: "2025-12-10T10:00:00Z",
        end: "2025-12-10T12:00:00Z",
        instructor_id: "instructor-1",
        status: "scheduled",
      };

      const response = await request(app).post("/api/v1/lessons").send(minimalData).expect(201);

      expect(response.body.success).toBe(true);
    });

    it("should accept lesson with multiple students", async () => {
      const multiStudentData = {
        ...validLessonData,
        students_id: ["student-1", "student-2", "student-3"],
      };

      const response = await request(app)
        .post("/api/v1/lessons")
        .send(multiStudentData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.students_id).toEqual(multiStudentData.students_id);
    });

    it("should accept lesson with multiple chapters", async () => {
      const multiChapterData = {
        ...validLessonData,
        chapter_id: ["chapter-1", "chapter-2", "chapter-3"],
      };

      const response = await request(app)
        .post("/api/v1/lessons")
        .send(multiChapterData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.chapter_id).toEqual(multiChapterData.chapter_id);
    });
  });

  // ===================================    UPDATE LESSON ROUTE TEST    ======================================
  describe("PATCH /api/v1/lessons/:id", () => {
    const updateData = {
      description: "Updated lesson description",
      start: "2025-12-10T14:00:00Z",
      end: "2025-12-10T16:00:00Z",
      status: "completed",
    };

    it("should route to updateLessonController", async () => {
      const response = await request(app)
        .patch("/api/v1/lessons/lesson-123")
        .send(updateData)
        .expect(200);

      expect(response.body.controller).toBe("updateLessonController");
      expect(lessonController.updateLessonController).toHaveBeenCalledTimes(1);
    });

    it("should require authentication", async () => {
      await request(app).patch("/api/v1/lessons/lesson-123").send(updateData);

      expect(authMiddleware.authenticateAccount).toHaveBeenCalled();
    });

    it("should apply validation middleware", async () => {
      await request(app).patch("/api/v1/lessons/lesson-123").send(updateData);

      expect(validationMiddleware.editLessonValidatorMiddleware).toHaveBeenCalled();
    });

    it("should pass lesson id and update data to controller", async () => {
      const response = await request(app)
        .patch("/api/v1/lessons/lesson-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.id).toBe("lesson-123");
      expect(response.body.data.description).toBe(updateData.description);
    });

    it("should return updated lesson", async () => {
      const response = await request(app)
        .patch("/api/v1/lessons/lesson-123")
        .send(updateData)
        .expect(200);

      expect(response.body).toHaveProperty("success", true);
      expect(response.body).toHaveProperty("message");
      expect(response.body).toHaveProperty("data");
    });

    it("should support partial updates", async () => {
      const partialUpdate = {
        status: "cancelled",
      };

      const response = await request(app)
        .patch("/api/v1/lessons/lesson-123")
        .send(partialUpdate)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe(partialUpdate.status);
    });

    it("should support updating instructor", async () => {
      const instructorUpdate = {
        instructor_id: "instructor-2",
      };

      const response = await request(app)
        .patch("/api/v1/lessons/lesson-123")
        .send(instructorUpdate)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.instructor_id).toBe(instructorUpdate.instructor_id);
    });

    it("should support updating students", async () => {
      const studentsUpdate = {
        students_id: ["student-2", "student-3"],
      };

      const response = await request(app)
        .patch("/api/v1/lessons/lesson-123")
        .send(studentsUpdate)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.students_id).toEqual(studentsUpdate.students_id);
    });

    it("should support updating chapters", async () => {
      const chaptersUpdate = {
        chapter_id: ["chapter-3", "chapter-4"],
      };

      const response = await request(app)
        .patch("/api/v1/lessons/lesson-123")
        .send(chaptersUpdate)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.chapter_id).toEqual(chaptersUpdate.chapter_id);
    });
  });

  // ===================================    DELETE LESSONS ROUTE TEST    ======================================
  describe("DELETE /api/v1/lessons", () => {
    it("should route to deleteLessonController", async () => {
      const response = await request(app)
        .delete("/api/v1/lessons")
        .send({ ids: ["lesson-1", "lesson-2"] })
        .expect(200);

      expect(response.body.controller).toBe("deleteLessonController");
      expect(lessonController.deleteLessonController).toHaveBeenCalledTimes(1);
    });

    it("should require authentication", async () => {
      await request(app)
        .delete("/api/v1/lessons")
        .send({ ids: ["lesson-1"] });

      expect(authMiddleware.authenticateAccount).toHaveBeenCalled();
    });

    it("should apply validation middleware", async () => {
      await request(app)
        .delete("/api/v1/lessons")
        .send({ ids: ["lesson-1"] });

      expect(validationMiddleware.deleteLessonValidatorMiddleware).toHaveBeenCalled();
    });

    it("should pass lesson ids to controller", async () => {
      const ids = ["lesson-1", "lesson-2", "lesson-3"];
      const response = await request(app).delete("/api/v1/lessons").send({ ids }).expect(200);

      expect(response.body.records).toEqual(ids);
    });

    it("should return deleted lessons", async () => {
      const response = await request(app)
        .delete("/api/v1/lessons")
        .send({ ids: ["lesson-1"] })
        .expect(200);

      expect(response.body).toHaveProperty("deleted", true);
      expect(response.body).toHaveProperty("message");
      expect(response.body).toHaveProperty("records");
    });

    it("should support deleting single lesson", async () => {
      const response = await request(app)
        .delete("/api/v1/lessons")
        .send({ ids: ["lesson-1"] })
        .expect(200);

      expect(response.body.deleted).toBe(true);
      expect(response.body.records).toHaveLength(1);
    });

    it("should support deleting multiple lessons", async () => {
      const ids = ["lesson-1", "lesson-2", "lesson-3", "lesson-4"];
      const response = await request(app).delete("/api/v1/lessons").send({ ids }).expect(200);

      expect(response.body.deleted).toBe(true);
      expect(response.body.records).toHaveLength(4);
      expect(response.body.records).toEqual(ids);
    });
  });

  // ===================================    MIDDLEWARE CHAIN TESTS    ======================================
  describe("Middleware Chain", () => {
    it("should apply authentication to all routes", async () => {
      jest.clearAllMocks();

      await request(app).get("/api/v1/lessons");
      await request(app).get("/api/v1/lessons/lesson-123");
      await request(app).post("/api/v1/lessons").send({
        training_course_id: "course-1",
        start: "2025-12-10T10:00:00Z",
        end: "2025-12-10T12:00:00Z",
        instructor_id: "instructor-1",
        status: "scheduled",
      });
      await request(app).patch("/api/v1/lessons/lesson-123").send({ status: "completed" });
      await request(app)
        .delete("/api/v1/lessons")
        .send({ ids: ["lesson-1"] });

      expect(authMiddleware.authenticateAccount).toHaveBeenCalledTimes(5);
    });

    it("should apply validation middleware to POST, PATCH, and DELETE routes", async () => {
      jest.clearAllMocks();

      await request(app).post("/api/v1/lessons").send({
        training_course_id: "course-1",
        start: "2025-12-10T10:00:00Z",
        end: "2025-12-10T12:00:00Z",
        instructor_id: "instructor-1",
        status: "scheduled",
      });
      await request(app).patch("/api/v1/lessons/lesson-123").send({ status: "completed" });
      await request(app)
        .delete("/api/v1/lessons")
        .send({ ids: ["lesson-1"] });

      expect(validationMiddleware.createLessonValidatorMiddleware).toHaveBeenCalledTimes(1);
      expect(validationMiddleware.editLessonValidatorMiddleware).toHaveBeenCalledTimes(1);
      expect(validationMiddleware.deleteLessonValidatorMiddleware).toHaveBeenCalledTimes(1);
    });

    it("should not apply validation middleware to GET routes", async () => {
      jest.clearAllMocks();

      await request(app).get("/api/v1/lessons");
      await request(app).get("/api/v1/lessons/lesson-123");

      expect(validationMiddleware.createLessonValidatorMiddleware).not.toHaveBeenCalled();
      expect(validationMiddleware.editLessonValidatorMiddleware).not.toHaveBeenCalled();
      expect(validationMiddleware.deleteLessonValidatorMiddleware).not.toHaveBeenCalled();
    });
  });

  // ===================================    RESPONSE FORMAT TESTS    ======================================
  describe("Response Format", () => {
    it("should return consistent response format for list endpoint", async () => {
      const response = await request(app).get("/api/v1/lessons").expect(200);

      expect(response.body).toMatchObject({
        success: true,
        message: expect.any(String),
        data: expect.any(Array),
      });
    });

    it("should return consistent response format for single endpoint", async () => {
      const response = await request(app).get("/api/v1/lessons/lesson-123").expect(200);

      expect(response.body).toMatchObject({
        success: true,
        message: expect.any(String),
        data: expect.any(Object),
      });
    });

    it("should return consistent response format for create endpoint", async () => {
      const response = await request(app)
        .post("/api/v1/lessons")
        .send({
          training_course_id: "course-1",
          start: "2025-12-10T10:00:00Z",
          end: "2025-12-10T12:00:00Z",
          instructor_id: "instructor-1",
          status: "scheduled",
        })
        .expect(201);

      expect(response.body).toMatchObject({
        success: true,
        message: expect.any(String),
        data: expect.any(Object),
      });
    });

    it("should return consistent response format for update endpoint", async () => {
      const response = await request(app)
        .patch("/api/v1/lessons/lesson-123")
        .send({ status: "completed" })
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        message: expect.any(String),
        data: expect.any(Object),
      });
    });

    it("should return consistent response format for delete endpoint", async () => {
      const response = await request(app)
        .delete("/api/v1/lessons")
        .send({ ids: ["lesson-1"] })
        .expect(200);

      expect(response.body).toMatchObject({
        deleted: expect.any(Boolean),
        message: expect.any(String),
        records: expect.any(Array),
      });
    });
  });

  // ===================================    ROUTE PARAMETER TESTS    ======================================
  describe("Route Parameters", () => {
    it("should handle valid lesson ID in URL", async () => {
      const response = await request(app).get("/api/v1/lessons/valid-lesson-id").expect(200);

      expect(response.body.data.id).toBe("valid-lesson-id");
    });

    it("should handle UUID format lesson ID", async () => {
      const uuid = "123e4567-e89b-12d3-a456-426614174000";
      const response = await request(app).get(`/api/v1/lessons/${uuid}`).expect(200);

      expect(response.body.data.id).toBe(uuid);
    });

    it("should handle alphanumeric lesson ID", async () => {
      const alphanumericId = "lesson-abc123-xyz789";
      const response = await request(app).get(`/api/v1/lessons/${alphanumericId}`).expect(200);

      expect(response.body.data.id).toBe(alphanumericId);
    });
  });

  // ===================================    HTTP METHOD TESTS    ======================================
  describe("HTTP Methods", () => {
    it("should support GET method for list endpoint", async () => {
      await request(app).get("/api/v1/lessons").expect(200);
    });

    it("should support POST method for create endpoint", async () => {
      await request(app)
        .post("/api/v1/lessons")
        .send({
          training_course_id: "course-1",
          start: "2025-12-10T10:00:00Z",
          end: "2025-12-10T12:00:00Z",
          instructor_id: "instructor-1",
          status: "scheduled",
        })
        .expect(201);
    });

    it("should support PATCH method for update endpoint", async () => {
      await request(app)
        .patch("/api/v1/lessons/lesson-123")
        .send({ status: "completed" })
        .expect(200);
    });

    it("should support DELETE method for delete endpoint", async () => {
      await request(app)
        .delete("/api/v1/lessons")
        .send({ ids: ["lesson-1"] })
        .expect(200);
    });

    it("should not support PUT method on single lesson endpoint", async () => {
      await request(app)
        .put("/api/v1/lessons/lesson-123")
        .send({ status: "completed" })
        .expect(404);
    });

    it("should not support POST method on single lesson endpoint", async () => {
      await request(app)
        .post("/api/v1/lessons/lesson-123")
        .send({ status: "completed" })
        .expect(404);
    });
  });
});
