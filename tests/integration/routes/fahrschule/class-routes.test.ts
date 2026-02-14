/**
 * Class Routes Integration Tests
 *
 * Tests the class API endpoints for:
 * - CRUD operations on driving license classes (Klasse A, B, etc.)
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

// Mock class controllers
const mockRegisterClass = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockUpdateClass = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDeleteClass = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetClasses = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetClass = jest.fn((req: any, res: any) => res.json({ success: true }));

jest.unstable_mockModule("../../../../src/controllers/fahrschule/classController.js", () => ({
  __esModule: true,
  registerClass: mockRegisterClass,
  updateClass: mockUpdateClass,
  deleteClass: mockDeleteClass,
  getClasses: mockGetClasses,
  getClass: mockGetClass,
}));

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/classMiddleware.js",
  () => ({
    __esModule: true,
    createClassValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    updateClassValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    deleteClassValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  })
);

jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/validateExactFields.js",
  () => ({
    __esModule: true,
    default: jest.fn(() => (req: any, res: any, next: any) => next()),
  })
);

// Control flags for middleware behavior
let shouldAuthenticate = true;
let shouldAllowPermissions = true;

// Mock account auth middleware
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

describe("Class Routes Integration Tests", () => {
  let app: express.Express;
  let classRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import("../../../../src/routes/fahrschule/classRoutes.js");
    classRoutes = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/classes", classRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
    shouldAllowPermissions = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/classes").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetClasses.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app).get("/api/v1/fahrschule/classes").expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /classes", () => {
    it("should get all classes", async () => {
      const mockData = [
        { id: "class-1", name: "Klasse B", category: "B", is_active: true },
        { id: "class-2", name: "Klasse A", category: "A", is_active: true },
        { id: "class-3", name: "Klasse C", category: "C", is_active: false },
      ];
      mockGetClasses.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app).get("/api/v1/fahrschule/classes").expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(3);
      expect(mockGetClasses).toHaveBeenCalled();
    });

    it("should return 403 without READ_FAHRSCHULE permission", async () => {
      shouldAllowPermissions = false;

      await request(app).get("/api/v1/fahrschule/classes").expect(403);
    });

    it("should support filtering by category", async () => {
      mockGetClasses.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/classes?category=B")
        .expect(200);

      expect(response.body.query.category).toBe("B");
    });
  });

  describe("GET /classes/:id", () => {
    it("should get a single class", async () => {
      const mockClass = {
        id: "class-123",
        name: "Klasse B",
        description: "PKW Führerschein",
        category: "B",
        is_active: true,
      };
      mockGetClass.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockClass });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/classes/class-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("class-123");
      expect(response.body.data.name).toBe("Klasse B");
      expect(mockGetClass).toHaveBeenCalled();
    });

    it("should return 403 without READ_FAHRSCHULE permission", async () => {
      shouldAllowPermissions = false;

      await request(app).get("/api/v1/fahrschule/classes/class-123").expect(403);
    });
  });

  describe("POST /classes", () => {
    it("should create a new class", async () => {
      const classData = {
        name: "Klasse BE",
        description: "PKW mit Anhänger",
        category: "BE",
        is_active: true,
      };

      const mockCreated = { id: "class-new", ...classData };
      mockRegisterClass.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: mockCreated });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/classes")
        .send(classData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Klasse BE");
      expect(response.body.data.category).toBe("BE");
      expect(mockRegisterClass).toHaveBeenCalled();
    });

    it("should return 403 without MANAGE_FAHRSCHULE permission", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .post("/api/v1/fahrschule/classes")
        .send({ name: "Test Class" })
        .expect(403);
    });
  });

  describe("PATCH /classes/:id", () => {
    it("should update a class", async () => {
      const updateData = { name: "Klasse B (Updated)", description: "Updated description" };
      mockUpdateClass.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "class-123", ...updateData } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/classes/class-123")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Klasse B (Updated)");
      expect(mockUpdateClass).toHaveBeenCalled();
    });

    it("should deactivate a class", async () => {
      const updateData = { is_active: false };
      mockUpdateClass.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "class-123", is_active: false } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/classes/class-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.is_active).toBe(false);
    });

    it("should archive a class", async () => {
      const updateData = { archived_at: new Date().toISOString() };
      mockUpdateClass.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "class-123", ...updateData } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/classes/class-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.archived_at).toBeDefined();
    });

    it("should return 403 without MANAGE_FAHRSCHULE permission", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .patch("/api/v1/fahrschule/classes/class-123")
        .send({ name: "Updated" })
        .expect(403);
    });
  });

  describe("DELETE /classes", () => {
    it("should delete classes by IDs", async () => {
      mockDeleteClass.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "Classes deleted" });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/classes")
        .send({ ids: ["class-1", "class-2"] })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteClass).toHaveBeenCalled();
    });

    it("should return 403 without MANAGE_FAHRSCHULE permission", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .delete("/api/v1/fahrschule/classes")
        .send({ ids: ["class-1"] })
        .expect(403);
    });
  });

  describe("Route Parameter Validation", () => {
    it("should pass class ID correctly to controller", async () => {
      mockGetClass.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/classes/test-class-id")
        .expect(200);

      expect(response.body.params.id).toBe("test-class-id");
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetClasses.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [],
          pagination: { total: 0, page: 1, limit: 10 },
        });
      });

      const response = await request(app).get("/api/v1/fahrschule/classes").expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app).get("/api/v1/fahrschule/classes").expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });
});
