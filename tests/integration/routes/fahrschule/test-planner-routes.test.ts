/**
 * Test Planner Routes Integration Tests
 *
 * Tests the test planner API endpoints for:
 * - CRUD operations on test plans (Prüfungstermine)
 * - Available test plans retrieval
 * - Permission-based access control (SCHEDULE_EXAMS)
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

// Mock test plan controllers
const mockGetTestPlans = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetTestPlan = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetAvailableTestPlans = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockRegisterTestPlan = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockUpdateTestPlan = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDeleteTestPlan = jest.fn((req: any, res: any) => res.json({ success: true }));

jest.unstable_mockModule("../../../../src/controllers/fahrschule/testPlanController.js", () => ({
  __esModule: true,
  registerTestPlan: mockRegisterTestPlan,
  updateTestPlan: mockUpdateTestPlan,
  deleteTestPlan: mockDeleteTestPlan,
  getTestPlan: mockGetTestPlan,
  getTestPlans: mockGetTestPlans,
  getAvailableTestPlans: mockGetAvailableTestPlans,
}));

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/testPlannerMiddleware.js",
  () => ({
    __esModule: true,
    createTestPlannerValidatorMiddleware: (req: any, res: any, next: any) => next(),
    updateTestPlannerValidatorMiddleware: (req: any, res: any, next: any) => next(),
  })
);

jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/validateExactFields.js",
  () => ({
    __esModule: true,
    default: jest.fn(() => (req: any, res: any, next: any) => next()),
    validateExactQueryFields: jest.fn(() => (req: any, res: any, next: any) => next()),
  })
);

// Control flags for middleware behavior
let shouldAuthenticate = true;
let hasScheduleExamsPermission = true;

// Mock account auth middleware
const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "account-123",
    entity_type: "USER",
    entity_id: "user-123",
    permissions: ["SCHEDULE_EXAMS"],
  };
  next();
});

const mockRequirePermissions = jest.fn((permission: string) => (req: any, res: any, next: any) => {
  if (permission === "SCHEDULE_EXAMS" && !hasScheduleExamsPermission) {
    return res.status(403).json({ success: false, message: "Forbidden" });
  }
  next();
});

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
  requirePermissions: mockRequirePermissions,
}));

describe("Test Planner Routes Integration Tests", () => {
  let app: express.Express;
  let testPlannerRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import("../../../../src/routes/fahrschule/testPlannerRoutes.js");
    testPlannerRoutes = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/test-plans", testPlannerRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
    hasScheduleExamsPermission = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated GET requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/test-plans").expect(401);
    });

    it("should return 401 for unauthenticated POST requests", async () => {
      shouldAuthenticate = false;

      await request(app).post("/api/v1/fahrschule/test-plans").send({}).expect(401);
    });

    it("should return 401 for unauthenticated PATCH requests", async () => {
      shouldAuthenticate = false;

      await request(app).patch("/api/v1/fahrschule/test-plans/tp-123").send({}).expect(401);
    });

    it("should return 401 for unauthenticated DELETE requests", async () => {
      shouldAuthenticate = false;

      await request(app).delete("/api/v1/fahrschule/test-plans").send({}).expect(401);
    });

    it("should return 401 for unauthenticated available test plans request", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/test-plans/available").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetTestPlans.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app).get("/api/v1/fahrschule/test-plans").expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("Permission Checks", () => {
    it("should return 403 for GET without SCHEDULE_EXAMS permission", async () => {
      hasScheduleExamsPermission = false;

      await request(app).get("/api/v1/fahrschule/test-plans").expect(403);
    });

    it("should return 403 for POST without SCHEDULE_EXAMS permission", async () => {
      hasScheduleExamsPermission = false;

      await request(app).post("/api/v1/fahrschule/test-plans").send({}).expect(403);
    });

    it("should return 403 for PATCH without SCHEDULE_EXAMS permission", async () => {
      hasScheduleExamsPermission = false;

      await request(app).patch("/api/v1/fahrschule/test-plans/tp-123").send({}).expect(403);
    });

    it("should return 403 for DELETE without SCHEDULE_EXAMS permission", async () => {
      hasScheduleExamsPermission = false;

      await request(app).delete("/api/v1/fahrschule/test-plans").send({}).expect(403);
    });

    it("should return 403 for available test plans without SCHEDULE_EXAMS permission", async () => {
      hasScheduleExamsPermission = false;

      await request(app).get("/api/v1/fahrschule/test-plans/available").expect(403);
    });
  });

  describe("GET /test-plans", () => {
    it("should get all test plans", async () => {
      const mockData = [
        { id: "tp-1", type: "THEORIE", test_center: "TUV Berlin", date: "2024-02-01", seats_available: 10 },
        { id: "tp-2", type: "PRAXIS", test_center: "TUV Hamburg", date: "2024-02-02", seats_available: 5 },
      ];
      mockGetTestPlans.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app).get("/api/v1/fahrschule/test-plans").expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(mockGetTestPlans).toHaveBeenCalled();
    });

    it("should return empty array when no test plans exist", async () => {
      mockGetTestPlans.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app).get("/api/v1/fahrschule/test-plans").expect(200);

      expect(response.body.data).toEqual([]);
    });
  });

  describe("GET /test-plans/available", () => {
    it("should get available test plans", async () => {
      const mockData = [
        { id: "tp-1", type: "THEORIE", seats_available: 8, seats_booked: 2 },
        { id: "tp-2", type: "PRAXIS", seats_available: 3, seats_booked: 2 },
      ];
      mockGetAvailableTestPlans.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app).get("/api/v1/fahrschule/test-plans/available").expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(mockGetAvailableTestPlans).toHaveBeenCalled();
    });

    it("should filter available test plans by student_id", async () => {
      mockGetAvailableTestPlans.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/test-plans/available?student_id=student-123")
        .expect(200);

      expect(response.body.query.student_id).toBe("student-123");
    });

    it("should filter available test plans by type", async () => {
      mockGetAvailableTestPlans.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/test-plans/available?type=THEORIE")
        .expect(200);

      expect(response.body.query.type).toBe("THEORIE");
    });

    it("should include eligibility information when requested", async () => {
      mockGetAvailableTestPlans.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [
            { id: "tp-1", type: "THEORIE", eligible: true },
            { id: "tp-2", type: "PRAXIS", eligible: false, reason: "Theory exam not passed" },
          ],
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/test-plans/available?include_eligibility=true")
        .expect(200);

      expect(response.body.data[1].eligible).toBe(false);
    });
  });

  describe("GET /test-plans/:id", () => {
    it("should get a specific test plan by ID", async () => {
      const mockData = {
        id: "tp-123",
        type: "THEORIE",
        test_center: "TUV Berlin",
        date: "2024-02-01",
        seats_available: 10,
        seats_booked: 3,
        status: "SCHEDULED",
      };
      mockGetTestPlan.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app).get("/api/v1/fahrschule/test-plans/tp-123").expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("tp-123");
      expect(mockGetTestPlan).toHaveBeenCalled();
    });

    it("should return 404 for non-existent test plan", async () => {
      mockGetTestPlan.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Test plan not found" });
      });

      const response = await request(app).get("/api/v1/fahrschule/test-plans/non-existent").expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /test-plans", () => {
    it("should create a new theory test plan", async () => {
      const createData = {
        type: "THEORIE",
        test_center: "TUV Berlin",
        date: "2024-02-15",
        seats_available: 15,
        notes: "Morning session",
        classes: ["class-b", "class-a"],
      };

      mockRegisterTestPlan.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "tp-new", seats_booked: 0, status: "SCHEDULED", ...createData },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/test-plans")
        .send(createData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.type).toBe("THEORIE");
      expect(response.body.data.seats_available).toBe(15);
      expect(mockRegisterTestPlan).toHaveBeenCalled();
    });

    it("should create a new practical test plan", async () => {
      const createData = {
        type: "PRAXIS",
        test_center: "TUV Hamburg",
        date: "2024-02-20",
        seats_available: 5,
        classes: ["class-b"],
      };

      mockRegisterTestPlan.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "tp-new", seats_booked: 0, status: "SCHEDULED", ...createData },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/test-plans")
        .send(createData)
        .expect(201);

      expect(response.body.data.type).toBe("PRAXIS");
    });

    it("should handle date conflict error", async () => {
      mockRegisterTestPlan.mockImplementation((req: any, res: any) => {
        res.status(409).json({
          success: false,
          message: "A test plan already exists for this date and test center",
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/test-plans")
        .send({ type: "THEORIE", test_center: "TUV Berlin", date: "2024-02-15" })
        .expect(409);

      expect(response.body.success).toBe(false);
    });
  });

  describe("PATCH /test-plans/:id", () => {
    it("should update an existing test plan", async () => {
      const updateData = { seats_available: 20, notes: "Updated capacity" };

      mockUpdateTestPlan.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            id: "tp-123",
            type: "THEORIE",
            seats_available: 20,
            notes: "Updated capacity",
          },
        });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/test-plans/tp-123")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.seats_available).toBe(20);
      expect(mockUpdateTestPlan).toHaveBeenCalled();
    });

    it("should update test plan status", async () => {
      mockUpdateTestPlan.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "tp-123", status: "CANCELLED" },
        });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/test-plans/tp-123")
        .send({ status: "CANCELLED" })
        .expect(200);

      expect(response.body.data.status).toBe("CANCELLED");
    });

    it("should archive a test plan", async () => {
      const archiveDate = new Date().toISOString();
      mockUpdateTestPlan.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "tp-123", archived_at: archiveDate },
        });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/test-plans/tp-123")
        .send({ archived_at: archiveDate })
        .expect(200);

      expect(response.body.data.archived_at).toBeDefined();
    });

    it("should return 404 for non-existent test plan", async () => {
      mockUpdateTestPlan.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Test plan not found" });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/test-plans/non-existent")
        .send({ seats_available: 10 })
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("DELETE /test-plans", () => {
    it("should delete test plans", async () => {
      mockDeleteTestPlan.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "Test plans deleted" });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/test-plans")
        .send({ ids: ["tp-1", "tp-2"] })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteTestPlan).toHaveBeenCalled();
    });

    it("should handle delete with no IDs", async () => {
      mockDeleteTestPlan.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "No IDs provided" });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/test-plans")
        .send({ ids: [] })
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it("should handle partial delete failure", async () => {
      mockDeleteTestPlan.mockImplementation((req: any, res: any) => {
        res.status(207).json({
          success: true,
          deleted: ["tp-1"],
          failed: [{ id: "tp-2", reason: "Test plan has booked students" }],
        });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/test-plans")
        .send({ ids: ["tp-1", "tp-2"] })
        .expect(207);

      expect(response.body.deleted).toContain("tp-1");
      expect(response.body.failed).toHaveLength(1);
    });
  });

  describe("Route Parameter Validation", () => {
    it("should pass test plan ID correctly to GET controller", async () => {
      mockGetTestPlan.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app).get("/api/v1/fahrschule/test-plans/test-tp-id").expect(200);

      expect(response.body.params.id).toBe("test-tp-id");
    });

    it("should pass test plan ID correctly to PATCH controller", async () => {
      mockUpdateTestPlan.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/test-plans/my-tp-id")
        .send({ seats_available: 10 })
        .expect(200);

      expect(response.body.params.id).toBe("my-tp-id");
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetTestPlans.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [],
          pagination: { total: 0, page: 1, limit: 10 },
        });
      });

      const response = await request(app).get("/api/v1/fahrschule/test-plans").expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app).get("/api/v1/fahrschule/test-plans").expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });

  describe("Test Plan Types", () => {
    it("should handle THEORIE test type", async () => {
      mockRegisterTestPlan.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "tp-1", type: "THEORIE" },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/test-plans")
        .send({ type: "THEORIE", test_center: "TUV", date: "2024-02-01", seats_available: 10 })
        .expect(201);

      expect(response.body.data.type).toBe("THEORIE");
    });

    it("should handle PRAXIS test type", async () => {
      mockRegisterTestPlan.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "tp-2", type: "PRAXIS" },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/test-plans")
        .send({ type: "PRAXIS", test_center: "TUV", date: "2024-02-01", seats_available: 5 })
        .expect(201);

      expect(response.body.data.type).toBe("PRAXIS");
    });
  });

  describe("Seat Management", () => {
    it("should track booked seats", async () => {
      mockGetTestPlan.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "tp-123", seats_available: 10, seats_booked: 7 },
        });
      });

      const response = await request(app).get("/api/v1/fahrschule/test-plans/tp-123").expect(200);

      expect(response.body.data.seats_available).toBe(10);
      expect(response.body.data.seats_booked).toBe(7);
    });

    it("should handle full test plan", async () => {
      mockGetAvailableTestPlans.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [{ id: "tp-1", seats_available: 10, seats_booked: 10, is_full: true }],
        });
      });

      const response = await request(app).get("/api/v1/fahrschule/test-plans/available").expect(200);

      expect(response.body.data[0].is_full).toBe(true);
    });
  });

  describe("Test Plan Status", () => {
    it("should filter by SCHEDULED status", async () => {
      mockGetTestPlans.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [{ id: "tp-1", status: "SCHEDULED" }],
        });
      });

      const response = await request(app).get("/api/v1/fahrschule/test-plans").expect(200);

      expect(response.body.data[0].status).toBe("SCHEDULED");
    });

    it("should handle CANCELLED status", async () => {
      mockUpdateTestPlan.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "tp-1", status: "CANCELLED" },
          message: "Test plan cancelled",
        });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/test-plans/tp-1")
        .send({ status: "CANCELLED" })
        .expect(200);

      expect(response.body.data.status).toBe("CANCELLED");
    });

    it("should handle COMPLETED status", async () => {
      mockUpdateTestPlan.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "tp-1", status: "COMPLETED" },
        });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/test-plans/tp-1")
        .send({ status: "COMPLETED" })
        .expect(200);

      expect(response.body.data.status).toBe("COMPLETED");
    });
  });

  describe("Class Association", () => {
    it("should create test plan with multiple classes", async () => {
      mockRegisterTestPlan.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "tp-1", classes: ["class-b", "class-a", "class-be"] },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/test-plans")
        .send({
          type: "THEORIE",
          test_center: "TUV",
          date: "2024-02-01",
          seats_available: 20,
          classes: ["class-b", "class-a", "class-be"],
        })
        .expect(201);

      expect(response.body.data.classes).toHaveLength(3);
    });

    it("should update test plan classes", async () => {
      mockUpdateTestPlan.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "tp-1", classes: ["class-b", "class-c"] },
        });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/test-plans/tp-1")
        .send({ classes: ["class-b", "class-c"] })
        .expect(200);

      expect(response.body.data.classes).toContain("class-c");
    });
  });
});
