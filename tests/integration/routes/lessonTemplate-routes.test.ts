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

// Mock lesson template service
jest.unstable_mockModule("../../../src/services/db/fahrschule/lessonTemplateService.js", () => ({
  __esModule: true,
  getAllLessonTemplates: jest.fn(),
  getLessonTemplate: jest.fn(),
  createLessonTemplate: jest.fn(),
  updateLessonTemplate: jest.fn(),
  deleteLessonTemplate: jest.fn(),
}));

// Mock lesson template controller
jest.unstable_mockModule("../../../src/controllers/fahrschule/lessonTemplateController.js", () => ({
  __esModule: true,
  getLessonTemplatesController: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "Lesson templates retrieved successfully",
      data: [],
      pagination: { total: 0, limit: 10, offset: 0 },
      controller: "getLessonTemplatesController",
    })
  ),
  getLessonTemplateController: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "Lesson template retrieved successfully",
      data: { id: req.params.id },
      controller: "getLessonTemplateController",
    })
  ),
  createLessonTemplateController: jest.fn((req: any, res: any) =>
    res.status(201).json({
      success: true,
      message: "Lesson template created successfully",
      data: { id: "new-template-id", ...req.body },
      controller: "createLessonTemplateController",
    })
  ),
  updateLessonTemplateController: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "Lesson template updated successfully",
      data: { id: req.params.id, ...req.body },
      controller: "updateLessonTemplateController",
    })
  ),
  deleteLessonTemplateController: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "Lesson template deleted successfully",
      data: { id: req.params.id },
      controller: "deleteLessonTemplateController",
    })
  ),
}));

// Mock authentication middleware
let requireRolesMock: jest.Mock;
let roleMiddleware: jest.Mock;

jest.unstable_mockModule("../../../src/middleware/account-auth-middleware.js", () => {
  roleMiddleware = jest.fn((req: any, res: any, next: any) => {
    // Mock successful role check for tests
    next();
  });

  requireRolesMock = jest.fn(() => roleMiddleware);

  return {
    __esModule: true,
    authenticateAccount: jest.fn((req: any, res: any, next: any) => {
      req.account = { id: "account-1", user_id: "user-1" };
      next();
    }),
    requireRoles: requireRolesMock,
  };
});

// Mock audit log middleware
jest.unstable_mockModule("../../../src/middleware/auditLogMiddleware.js", () => ({
  __esModule: true,
  default: jest.fn(() => jest.fn((req: any, res: any, next: any) => next())),
}));

// Mock validation middleware
jest.unstable_mockModule(
  "../../../src/middleware/validators/fahrschule/lessonTemplateValidationMiddleware.js",
  () => ({
    __esModule: true,
    createLessonTemplateValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    updateLessonTemplateValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  })
);

describe("LessonTemplate Routes Integration Tests", () => {
  let app: express.Application;
  let lessonTemplateController: any;
  let authMiddleware: any;
  let validationMiddleware: any;

  beforeAll(async () => {
    lessonTemplateController = await import(
      "../../../src/controllers/fahrschule/lessonTemplateController.js"
    );
    authMiddleware = await import("../../../src/middleware/account-auth-middleware.js");
    validationMiddleware = await import(
      "../../../src/middleware/validators/fahrschule/lessonTemplateValidationMiddleware.js"
    );
  });

  beforeEach(async () => {
    jest.clearAllMocks();

    // Import the router fresh for each test
    const lessonTemplateRouter = await import(
      "../../../src/routes/fahrschule/lessonTemplateRoutes.js"
    );

    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/lesson-templates", lessonTemplateRouter.default);
  });

  // ===================================    GET ALL LESSON TEMPLATES ROUTE TEST    ======================================
  describe("GET /api/v1/fahrschule/lesson-templates", () => {
    it("should route to getLessonTemplatesController", async () => {
      const response = await request(app).get("/api/v1/fahrschule/lesson-templates").expect(200);

      expect(response.body.controller).toBe("getLessonTemplatesController");
      expect(lessonTemplateController.getLessonTemplatesController).toHaveBeenCalledTimes(1);
    });

    it("should require authentication", async () => {
      await request(app).get("/api/v1/fahrschule/lesson-templates");

      expect(authMiddleware.authenticateAccount).toHaveBeenCalled();
    });

    it("should return templates with pagination metadata", async () => {
      const response = await request(app).get("/api/v1/fahrschule/lesson-templates").expect(200);

      expect(response.body).toHaveProperty("success", true);
      expect(response.body).toHaveProperty("message");
      expect(response.body).toHaveProperty("data");
      expect(response.body).toHaveProperty("pagination");
      expect(response.body.pagination).toHaveProperty("total");
      expect(response.body.pagination).toHaveProperty("limit");
      expect(response.body.pagination).toHaveProperty("offset");
    });

    it("should support query parameters", async () => {
      await request(app)
        .get("/api/v1/fahrschule/lesson-templates")
        .query({
          search: "theory",
          limit: 20,
          offset: 10,
        })
        .expect(200);

      expect(lessonTemplateController.getLessonTemplatesController).toHaveBeenCalled();
    });
  });

  // ===================================    GET SINGLE LESSON TEMPLATE ROUTE TEST    ======================================
  describe("GET /api/v1/fahrschule/lesson-templates/:id", () => {
    it("should route to getLessonTemplateController", async () => {
      const response = await request(app)
        .get("/api/v1/fahrschule/lesson-templates/template-123")
        .expect(200);

      expect(response.body.controller).toBe("getLessonTemplateController");
      expect(lessonTemplateController.getLessonTemplateController).toHaveBeenCalledTimes(1);
    });

    it("should require authentication", async () => {
      await request(app).get("/api/v1/fahrschule/lesson-templates/template-123");

      expect(authMiddleware.authenticateAccount).toHaveBeenCalled();
    });

    it("should pass template id to controller", async () => {
      const response = await request(app)
        .get("/api/v1/fahrschule/lesson-templates/template-123")
        .expect(200);

      expect(response.body.data.id).toBe("template-123");
    });

    it("should return template data", async () => {
      const response = await request(app)
        .get("/api/v1/fahrschule/lesson-templates/template-123")
        .expect(200);

      expect(response.body).toHaveProperty("success", true);
      expect(response.body).toHaveProperty("message");
      expect(response.body).toHaveProperty("data");
      expect(response.body.data).toHaveProperty("id");
    });
  });

  // ===================================    CREATE LESSON TEMPLATE ROUTE TEST    ======================================
  describe("POST /api/v1/fahrschule/lesson-templates", () => {
    const validTemplateData = {
      name: "Theory Lesson - 90 mins",
      description: "Standard theory lesson",
      duration_minutes: 90,
      chapter_ids: ["chapter-1"],
      instructor_id: "instructor-1",
    };

    it("should route to createLessonTemplateController", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/lesson-templates")
        .send(validTemplateData)
        .expect(201);

      expect(response.body.controller).toBe("createLessonTemplateController");
      expect(lessonTemplateController.createLessonTemplateController).toHaveBeenCalledTimes(1);
    });

    it("should require authentication", async () => {
      await request(app).post("/api/v1/fahrschule/lesson-templates").send(validTemplateData);

      expect(authMiddleware.authenticateAccount).toHaveBeenCalled();
    });

    it("should apply validation middleware", async () => {
      await request(app).post("/api/v1/fahrschule/lesson-templates").send(validTemplateData);

      expect(validationMiddleware.createLessonTemplateValidatorMiddleware).toHaveBeenCalled();
    });

    it("should return created template with 201 status", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/lesson-templates")
        .send(validTemplateData)
        .expect(201);

      expect(response.body).toHaveProperty("success", true);
      expect(response.body).toHaveProperty("message");
      expect(response.body).toHaveProperty("data");
      expect(response.body.data).toHaveProperty("id");
      expect(response.body.data.name).toBe(validTemplateData.name);
    });

    it("should accept minimal required fields", async () => {
      const minimalData = {
        name: "Simple Template",
        duration_minutes: 60,
      };

      const response = await request(app)
        .post("/api/v1/fahrschule/lesson-templates")
        .send(minimalData)
        .expect(201);

      expect(response.body.success).toBe(true);
    });
  });

  // ===================================    UPDATE LESSON TEMPLATE ROUTE TEST    ======================================
  describe("PATCH /api/v1/fahrschule/lesson-templates/:id", () => {
    const updateData = {
      name: "Updated Theory Lesson",
      duration_minutes: 120,
    };

    it("should route to updateLessonTemplateController", async () => {
      const response = await request(app)
        .patch("/api/v1/fahrschule/lesson-templates/template-123")
        .send(updateData)
        .expect(200);

      expect(response.body.controller).toBe("updateLessonTemplateController");
      expect(lessonTemplateController.updateLessonTemplateController).toHaveBeenCalledTimes(1);
    });

    it("should require authentication", async () => {
      await request(app).patch("/api/v1/fahrschule/lesson-templates/template-123").send(updateData);

      expect(authMiddleware.authenticateAccount).toHaveBeenCalled();
    });

    it("should apply validation middleware", async () => {
      await request(app).patch("/api/v1/fahrschule/lesson-templates/template-123").send(updateData);

      expect(validationMiddleware.updateLessonTemplateValidatorMiddleware).toHaveBeenCalled();
    });

    it("should pass template id and update data to controller", async () => {
      const response = await request(app)
        .patch("/api/v1/fahrschule/lesson-templates/template-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.id).toBe("template-123");
      expect(response.body.data.name).toBe(updateData.name);
    });

    it("should return updated template", async () => {
      const response = await request(app)
        .patch("/api/v1/fahrschule/lesson-templates/template-123")
        .send(updateData)
        .expect(200);

      expect(response.body).toHaveProperty("success", true);
      expect(response.body).toHaveProperty("message");
      expect(response.body).toHaveProperty("data");
    });

    it("should support partial updates", async () => {
      const partialUpdate = {
        name: "New Name Only",
      };

      const response = await request(app)
        .patch("/api/v1/fahrschule/lesson-templates/template-123")
        .send(partialUpdate)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe(partialUpdate.name);
    });
  });

  // ===================================    DELETE LESSON TEMPLATE ROUTE TEST    ======================================
  describe("DELETE /api/v1/fahrschule/lesson-templates/:id", () => {
    it("should route to deleteLessonTemplateController", async () => {
      const response = await request(app)
        .delete("/api/v1/fahrschule/lesson-templates/template-123")
        .expect(200);

      expect(response.body.controller).toBe("deleteLessonTemplateController");
      expect(lessonTemplateController.deleteLessonTemplateController).toHaveBeenCalledTimes(1);
    });

    it("should require authentication", async () => {
      await request(app).delete("/api/v1/fahrschule/lesson-templates/template-123");

      expect(authMiddleware.authenticateAccount).toHaveBeenCalled();
    });

    it("should pass template id to controller", async () => {
      const response = await request(app)
        .delete("/api/v1/fahrschule/lesson-templates/template-123")
        .expect(200);

      expect(response.body.data.id).toBe("template-123");
    });

    it("should return deleted template", async () => {
      const response = await request(app)
        .delete("/api/v1/fahrschule/lesson-templates/template-123")
        .expect(200);

      expect(response.body).toHaveProperty("success", true);
      expect(response.body).toHaveProperty("message");
      expect(response.body).toHaveProperty("data");
    });
  });

  // ===================================    MIDDLEWARE CHAIN TESTS    ======================================
  describe("Middleware Chain", () => {
    it("should apply authentication to all routes", async () => {
      jest.clearAllMocks();

      await request(app).get("/api/v1/fahrschule/lesson-templates");
      await request(app).get("/api/v1/fahrschule/lesson-templates/template-123");
      await request(app).post("/api/v1/fahrschule/lesson-templates").send({ name: "Test" });
      await request(app)
        .patch("/api/v1/fahrschule/lesson-templates/template-123")
        .send({ name: "Test" });
      await request(app).delete("/api/v1/fahrschule/lesson-templates/template-123");

      expect(authMiddleware.authenticateAccount).toHaveBeenCalledTimes(5);
    });

    it("should apply validation middleware only to POST and PATCH routes", async () => {
      jest.clearAllMocks();

      await request(app).post("/api/v1/fahrschule/lesson-templates").send({ name: "Test" });
      await request(app)
        .patch("/api/v1/fahrschule/lesson-templates/template-123")
        .send({ name: "Test" });

      expect(validationMiddleware.createLessonTemplateValidatorMiddleware).toHaveBeenCalledTimes(1);
      expect(validationMiddleware.updateLessonTemplateValidatorMiddleware).toHaveBeenCalledTimes(1);
    });

    it("should not apply validation middleware to GET and DELETE routes", async () => {
      jest.clearAllMocks();

      await request(app).get("/api/v1/fahrschule/lesson-templates");
      await request(app).get("/api/v1/fahrschule/lesson-templates/template-123");
      await request(app).delete("/api/v1/fahrschule/lesson-templates/template-123");

      expect(validationMiddleware.createLessonTemplateValidatorMiddleware).not.toHaveBeenCalled();
      expect(validationMiddleware.updateLessonTemplateValidatorMiddleware).not.toHaveBeenCalled();
    });
  });

  // ===================================    RBAC TESTS    ======================================
  describe("Role-Based Access Control", () => {
    it("should not call role middleware for GET requests", async () => {
      // Clear only the roleMiddleware calls, not requireRolesMock
      roleMiddleware.mockClear();

      await request(app).get("/api/v1/fahrschule/lesson-templates").expect(200);
      await request(app).get("/api/v1/fahrschule/lesson-templates/template-123").expect(200);

      // Role middleware should not be called for GET requests
      expect(roleMiddleware).not.toHaveBeenCalled();
    });

    it("should enforce role restrictions for POST request", async () => {
      roleMiddleware.mockClear();

      await request(app)
        .post("/api/v1/fahrschule/lesson-templates")
        .send({ name: "Test", duration_minutes: 90 })
        .expect(201);

      // The role middleware should have been called to verify permissions
      expect(roleMiddleware).toHaveBeenCalled();
    });

    it("should enforce role restrictions for PATCH request", async () => {
      roleMiddleware.mockClear();

      await request(app)
        .patch("/api/v1/fahrschule/lesson-templates/template-123")
        .send({ name: "Updated" })
        .expect(200);

      // The role middleware should have been called to verify permissions
      expect(roleMiddleware).toHaveBeenCalled();
    });

    it("should enforce role restrictions for DELETE request", async () => {
      roleMiddleware.mockClear();

      await request(app).delete("/api/v1/fahrschule/lesson-templates/template-123").expect(200);

      // The role middleware should have been called to verify permissions
      expect(roleMiddleware).toHaveBeenCalled();
    });
  });

  // ===================================    RESPONSE FORMAT TESTS    ======================================
  describe("Response Format", () => {
    it("should return consistent response format for list endpoint", async () => {
      const response = await request(app).get("/api/v1/fahrschule/lesson-templates").expect(200);

      expect(response.body).toMatchObject({
        success: true,
        message: expect.any(String),
        data: expect.any(Array),
        pagination: {
          total: expect.any(Number),
          limit: expect.any(Number),
          offset: expect.any(Number),
        },
      });
    });

    it("should return consistent response format for single endpoint", async () => {
      const response = await request(app)
        .get("/api/v1/fahrschule/lesson-templates/template-123")
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        message: expect.any(String),
        data: expect.any(Object),
      });
    });

    it("should return consistent response format for create endpoint", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/lesson-templates")
        .send({
          name: "Test Template",
          duration_minutes: 90,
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
        .patch("/api/v1/fahrschule/lesson-templates/template-123")
        .send({
          name: "Updated Template",
        })
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        message: expect.any(String),
        data: expect.any(Object),
      });
    });

    it("should return consistent response format for delete endpoint", async () => {
      const response = await request(app)
        .delete("/api/v1/fahrschule/lesson-templates/template-123")
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        message: expect.any(String),
        data: expect.any(Object),
      });
    });
  });
});
