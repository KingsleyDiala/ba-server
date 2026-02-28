/**
 * Benefactor Config Routes Integration Tests
 *
 * Tests the benefactor configuration API endpoints for:
 * - Student-based benefactor config CRUD (nested under /students/:studentId)
 * - Direct benefactor config access (/:id routes)
 * - Coverage calculation
 * - Authentication and validation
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

// Mock benefactor config controllers
const mockGetStudentBenefactorConfigs = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: [] })
);
const mockGetStudentBenefactorConfig = jest.fn((req: any, res: any) =>
  res.json({ success: true })
);
const mockCreateStudentBenefactorConfig = jest.fn((req: any, res: any) =>
  res.status(201).json({ success: true })
);
const mockUpdateStudentBenefactorConfig = jest.fn((req: any, res: any) =>
  res.json({ success: true })
);
const mockDeleteStudentBenefactorConfig = jest.fn((req: any, res: any) =>
  res.json({ success: true })
);
const mockCalculateBenefactorCoverage = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);

jest.unstable_mockModule(
  "../../../../src/controllers/fahrschule/benefactor-config-controller.js",
  () => ({
    __esModule: true,
    getStudentBenefactorConfigsController: mockGetStudentBenefactorConfigs,
    getStudentBenefactorConfigController: mockGetStudentBenefactorConfig,
    createStudentBenefactorConfigController: mockCreateStudentBenefactorConfig,
    updateStudentBenefactorConfigController: mockUpdateStudentBenefactorConfig,
    deleteStudentBenefactorConfigController: mockDeleteStudentBenefactorConfig,
    calculateBenefactorCoverageController: mockCalculateBenefactorCoverage,
  })
);

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/benefactor-config-validation-middleware.js",
  () => ({
    __esModule: true,
    createBenefactorConfigValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    updateBenefactorConfigValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    calculateCoverageValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  })
);

// Control flags for middleware behavior
let shouldAuthenticate = true;

// Mock account auth middleware
const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "account-123",
    entity_type: "ADMIN",
    entity_id: "admin-123",
    permissions: ["READ_STUDENTS", "UPDATE_STUDENTS", "CREATE_BENEFACTOR_CONFIGS"],
  };
  next();
});

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
  requirePermissions: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

describe("Benefactor Config Routes Integration Tests", () => {
  let app: express.Express;
  let studentBenefactorConfigRoutes: any;
  let benefactorConfigRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import(
      "../../../../src/routes/fahrschule/benefactor-config-routes.js"
    );
    studentBenefactorConfigRoutes = routeModule.studentBenefactorConfigRoutes;
    benefactorConfigRoutes = routeModule.benefactorConfigRoutes;

    // Set up Express app
    app = express();
    app.use(express.json());
    // Mount routes at their expected paths
    app.use("/api/v1/fahrschule/students/:studentId", studentBenefactorConfigRoutes);
    app.use("/api/v1/fahrschule/benefactor-configs", benefactorConfigRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests to student configs", async () => {
      shouldAuthenticate = false;

      await request(app)
        .get("/api/v1/fahrschule/students/student-123/benefactor-configs")
        .expect(401);
    });

    it("should return 401 for unauthenticated requests to direct config access", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/benefactor-configs/config-123").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetStudentBenefactorConfigs.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/students/student-123/benefactor-configs")
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  // ============================================================
  // Student-based Routes (nested under /students/:studentId)
  // ============================================================

  describe("GET /students/:studentId/benefactor-configs", () => {
    it("should get all benefactor configs for a student", async () => {
      const mockData = [
        {
          id: "config-1",
          student_id: "student-123",
          benefactor_id: "benefactor-1",
          coverage_type: "PERCENTAGE",
          coverage_value: 100,
        },
        {
          id: "config-2",
          student_id: "student-123",
          benefactor_id: "benefactor-2",
          coverage_type: "FIXED",
          coverage_value: 500,
        },
      ];
      mockGetStudentBenefactorConfigs.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/students/student-123/benefactor-configs")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(mockGetStudentBenefactorConfigs).toHaveBeenCalled();
    });

    it("should return empty array for student without configs", async () => {
      mockGetStudentBenefactorConfigs.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/students/student-123/benefactor-configs")
        .expect(200);

      expect(response.body.data).toHaveLength(0);
    });

    it("should pass studentId correctly via params", async () => {
      mockGetStudentBenefactorConfigs.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/students/test-student-id/benefactor-configs")
        .expect(200);

      expect(response.body.params.studentId).toBe("test-student-id");
    });
  });

  describe("POST /students/:studentId/benefactor-configs", () => {
    it("should create a new benefactor config for a student", async () => {
      const configData = {
        benefactor_id: "benefactor-123",
        coverage_type: "PERCENTAGE",
        coverage_value: 100,
        price_list_entry_types: ["DRIVING_LESSON", "THEORY_LESSON"],
      };

      const mockCreated = {
        id: "config-new",
        student_id: "student-123",
        ...configData,
      };
      mockCreateStudentBenefactorConfig.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: mockCreated });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/students/student-123/benefactor-configs")
        .send(configData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.benefactor_id).toBe("benefactor-123");
      expect(mockCreateStudentBenefactorConfig).toHaveBeenCalled();
    });

    it("should create config with fixed amount coverage", async () => {
      const configData = {
        benefactor_id: "benefactor-123",
        coverage_type: "FIXED",
        coverage_value: 2500,
        max_total_coverage: 10000,
      };

      mockCreateStudentBenefactorConfig.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "config-new", student_id: "student-123", ...configData },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/students/student-123/benefactor-configs")
        .send(configData)
        .expect(201);

      expect(response.body.data.coverage_type).toBe("FIXED");
      expect(response.body.data.coverage_value).toBe(2500);
      expect(response.body.data.max_total_coverage).toBe(10000);
    });

    it("should create config with validity dates", async () => {
      const configData = {
        benefactor_id: "benefactor-123",
        coverage_type: "PERCENTAGE",
        coverage_value: 80,
        valid_from: "2024-01-01",
        valid_until: "2024-12-31",
      };

      mockCreateStudentBenefactorConfig.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "config-new", student_id: "student-123", ...configData },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/students/student-123/benefactor-configs")
        .send(configData)
        .expect(201);

      expect(response.body.data.valid_from).toBe("2024-01-01");
      expect(response.body.data.valid_until).toBe("2024-12-31");
    });
  });

  describe("POST /students/:studentId/calculate-coverage", () => {
    it("should calculate benefactor coverage for a line item", async () => {
      const requestData = {
        line_item: {
          amount: 5500,
          type: "DRIVING_LESSON",
          quantity: 1,
        },
      };

      const mockCoverage = {
        total_amount: 5500,
        student_pays: 0,
        coverage_breakdown: [
          {
            benefactor_id: "benefactor-1",
            benefactor_name: "Arbeitsagentur Berlin",
            coverage_amount: 5500,
            coverage_type: "PERCENTAGE",
            coverage_value: 100,
          },
        ],
      };
      mockCalculateBenefactorCoverage.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockCoverage });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/students/student-123/calculate-coverage")
        .send(requestData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.total_amount).toBe(5500);
      expect(response.body.data.student_pays).toBe(0);
      expect(response.body.data.coverage_breakdown).toHaveLength(1);
      expect(mockCalculateBenefactorCoverage).toHaveBeenCalled();
    });

    it("should calculate partial coverage from multiple benefactors", async () => {
      const requestData = {
        line_item: {
          amount: 10000,
          type: "DRIVING_LESSON",
          quantity: 2,
        },
      };

      const mockCoverage = {
        total_amount: 10000,
        student_pays: 2000,
        coverage_breakdown: [
          {
            benefactor_id: "benefactor-1",
            benefactor_name: "Arbeitsagentur",
            coverage_amount: 5000,
            coverage_type: "FIXED",
          },
          {
            benefactor_id: "benefactor-2",
            benefactor_name: "Jobcenter",
            coverage_amount: 3000,
            coverage_type: "PERCENTAGE",
            coverage_value: 30,
          },
        ],
      };
      mockCalculateBenefactorCoverage.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockCoverage });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/students/student-123/calculate-coverage")
        .send(requestData)
        .expect(200);

      expect(response.body.data.student_pays).toBe(2000);
      expect(response.body.data.coverage_breakdown).toHaveLength(2);
    });

    it("should return zero coverage when no configs match", async () => {
      const requestData = {
        line_item: {
          amount: 5500,
          type: "EXAM_FEE",
          quantity: 1,
        },
      };

      mockCalculateBenefactorCoverage.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            total_amount: 5500,
            student_pays: 5500,
            coverage_breakdown: [],
          },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/students/student-123/calculate-coverage")
        .send(requestData)
        .expect(200);

      expect(response.body.data.student_pays).toBe(5500);
      expect(response.body.data.coverage_breakdown).toHaveLength(0);
    });
  });

  // ============================================================
  // Direct Config Routes (/:id)
  // ============================================================

  describe("GET /benefactor-configs/:id", () => {
    it("should get a single benefactor config", async () => {
      const mockConfig = {
        id: "config-123",
        student_id: "student-123",
        benefactor_id: "benefactor-123",
        benefactor: {
          id: "benefactor-123",
          name: "Arbeitsagentur Berlin",
        },
        coverage_type: "PERCENTAGE",
        coverage_value: 100,
        price_list_entry_types: ["DRIVING_LESSON"],
        valid_from: "2024-01-01",
        valid_until: "2024-12-31",
      };
      mockGetStudentBenefactorConfig.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockConfig });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/benefactor-configs/config-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("config-123");
      expect(response.body.data.benefactor.name).toBe("Arbeitsagentur Berlin");
      expect(mockGetStudentBenefactorConfig).toHaveBeenCalled();
    });

    it("should return 404 for non-existent config", async () => {
      mockGetStudentBenefactorConfig.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Config not found" });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/benefactor-configs/non-existent")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("PUT /benefactor-configs/:id", () => {
    it("should update a benefactor config", async () => {
      const updateData = {
        coverage_value: 80,
        max_total_coverage: 15000,
      };

      const mockUpdated = {
        id: "config-123",
        student_id: "student-123",
        benefactor_id: "benefactor-123",
        coverage_type: "PERCENTAGE",
        coverage_value: 80,
        max_total_coverage: 15000,
      };
      mockUpdateStudentBenefactorConfig.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockUpdated });
      });

      const response = await request(app)
        .put("/api/v1/fahrschule/benefactor-configs/config-123")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.coverage_value).toBe(80);
      expect(response.body.data.max_total_coverage).toBe(15000);
      expect(mockUpdateStudentBenefactorConfig).toHaveBeenCalled();
    });

    it("should update coverage type", async () => {
      const updateData = {
        coverage_type: "FIXED",
        coverage_value: 5000,
      };

      mockUpdateStudentBenefactorConfig.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "config-123", ...updateData },
        });
      });

      const response = await request(app)
        .put("/api/v1/fahrschule/benefactor-configs/config-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.coverage_type).toBe("FIXED");
    });

    it("should update validity dates", async () => {
      const updateData = {
        valid_from: "2024-06-01",
        valid_until: "2025-05-31",
      };

      mockUpdateStudentBenefactorConfig.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "config-123", ...updateData },
        });
      });

      const response = await request(app)
        .put("/api/v1/fahrschule/benefactor-configs/config-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.valid_from).toBe("2024-06-01");
      expect(response.body.data.valid_until).toBe("2025-05-31");
    });

    it("should update price list entry types", async () => {
      const updateData = {
        price_list_entry_types: ["DRIVING_LESSON", "THEORY_LESSON", "EXAM_FEE"],
      };

      mockUpdateStudentBenefactorConfig.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "config-123", ...updateData },
        });
      });

      const response = await request(app)
        .put("/api/v1/fahrschule/benefactor-configs/config-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.price_list_entry_types).toHaveLength(3);
    });
  });

  describe("DELETE /benefactor-configs/:id", () => {
    it("should delete a benefactor config", async () => {
      mockDeleteStudentBenefactorConfig.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "Config deleted" });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/benefactor-configs/config-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteStudentBenefactorConfig).toHaveBeenCalled();
    });

    it("should return 404 for non-existent config", async () => {
      mockDeleteStudentBenefactorConfig.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Config not found" });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/benefactor-configs/non-existent")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("Route Parameter Validation", () => {
    it("should pass studentId correctly to create controller", async () => {
      mockCreateStudentBenefactorConfig.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, params: req.params });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/students/test-student-id/benefactor-configs")
        .send({ benefactor_id: "benefactor-123" })
        .expect(201);

      expect(response.body.params.studentId).toBe("test-student-id");
    });

    it("should pass config ID correctly to get controller", async () => {
      mockGetStudentBenefactorConfig.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/benefactor-configs/test-config-id")
        .expect(200);

      expect(response.body.params.id).toBe("test-config-id");
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetStudentBenefactorConfigs.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [],
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/students/student-123/benefactor-configs")
        .expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app)
        .get("/api/v1/fahrschule/students/student-123/benefactor-configs")
        .expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });

  describe("Authentication for All Endpoints", () => {
    it("should return 401 for unauthenticated GET /students/:studentId/benefactor-configs", async () => {
      shouldAuthenticate = false;
      await request(app)
        .get("/api/v1/fahrschule/students/student-123/benefactor-configs")
        .expect(401);
    });

    it("should return 401 for unauthenticated POST /students/:studentId/benefactor-configs", async () => {
      shouldAuthenticate = false;
      await request(app)
        .post("/api/v1/fahrschule/students/student-123/benefactor-configs")
        .send({})
        .expect(401);
    });

    it("should return 401 for unauthenticated POST /students/:studentId/calculate-coverage", async () => {
      shouldAuthenticate = false;
      await request(app)
        .post("/api/v1/fahrschule/students/student-123/calculate-coverage")
        .send({})
        .expect(401);
    });

    it("should return 401 for unauthenticated GET /benefactor-configs/:id", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/v1/fahrschule/benefactor-configs/config-123").expect(401);
    });

    it("should return 401 for unauthenticated PUT /benefactor-configs/:id", async () => {
      shouldAuthenticate = false;
      await request(app)
        .put("/api/v1/fahrschule/benefactor-configs/config-123")
        .send({})
        .expect(401);
    });

    it("should return 401 for unauthenticated DELETE /benefactor-configs/:id", async () => {
      shouldAuthenticate = false;
      await request(app).delete("/api/v1/fahrschule/benefactor-configs/config-123").expect(401);
    });
  });

  describe("Request Body Handling", () => {
    it("should pass request body correctly to create controller", async () => {
      mockCreateStudentBenefactorConfig.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "new-id", ...req.body },
        });
      });

      const configData = { benefactor_id: "benefactor-123", coverage_type: "PERCENTAGE" };
      const response = await request(app)
        .post("/api/v1/fahrschule/students/student-123/benefactor-configs")
        .send(configData)
        .expect(201);

      expect(response.body.data.benefactor_id).toBe("benefactor-123");
      expect(response.body.data.coverage_type).toBe("PERCENTAGE");
    });

    it("should pass request body correctly to update controller", async () => {
      mockUpdateStudentBenefactorConfig.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: req.params.id, ...req.body },
        });
      });

      const updateData = { coverage_value: 75 };
      const response = await request(app)
        .put("/api/v1/fahrschule/benefactor-configs/config-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.coverage_value).toBe(75);
    });
  });

  describe("Middleware Execution Order", () => {
    it("should call authentication middleware before controller for student routes", async () => {
      shouldAuthenticate = false;

      await request(app)
        .get("/api/v1/fahrschule/students/student-123/benefactor-configs")
        .expect(401);

      expect(mockAuthenticateAccount).toHaveBeenCalled();
      expect(mockGetStudentBenefactorConfigs).not.toHaveBeenCalled();
    });

    it("should call authentication middleware before controller for direct routes", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/benefactor-configs/config-123").expect(401);

      expect(mockAuthenticateAccount).toHaveBeenCalled();
      expect(mockGetStudentBenefactorConfig).not.toHaveBeenCalled();
    });
  });
});
