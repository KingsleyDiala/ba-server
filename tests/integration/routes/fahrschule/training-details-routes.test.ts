/**
 * Training Details Routes Integration Tests
 *
 * Tests the training details API endpoints for:
 * - CRUD operations on training details (mandatory hours configuration)
 * - Permission-based access control
 * - Validation of training detail data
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

// Mock training detail controllers
const mockGetTrainingDetails = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockRegisterTrainingDetail = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockUpdateTrainingDetail = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDeleteTrainingDetail = jest.fn((req: any, res: any) => res.json({ success: true }));

jest.unstable_mockModule("../../../../src/controllers/fahrschule/trainingDetailController.js", () => ({
  __esModule: true,
  registerTrainingDetailController: mockRegisterTrainingDetail,
  updateTrainingDetailController: mockUpdateTrainingDetail,
  deleteTrainingDetailController: mockDeleteTrainingDetail,
  getTrainingDetailsController: mockGetTrainingDetails,
}));

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/trainingDetailValidationMiddleware.js",
  () => ({
    __esModule: true,
    createTrainingDetailValidatorMiddleware: (req: any, res: any, next: any) => next(),
    updateTrainingDetailValidatorMiddleware: (req: any, res: any, next: any) => next(),
    deleteTrainingDetailValidatorMiddleware: (req: any, res: any, next: any) => next(),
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
let hasReadPermission = true;
let hasManagePermission = true;

// Mock account auth middleware
const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "account-123",
    entity_type: "USER",
    entity_id: "user-123",
    permissions: ["READ_FAHRSCHULE", "MANAGE_FAHRSCHULE"],
  };
  next();
});

const mockRequirePermissions = jest.fn((permission: string) => (req: any, res: any, next: any) => {
  if (permission === "READ_FAHRSCHULE" && !hasReadPermission) {
    return res.status(403).json({ success: false, message: "Forbidden" });
  }
  if (permission === "MANAGE_FAHRSCHULE" && !hasManagePermission) {
    return res.status(403).json({ success: false, message: "Forbidden" });
  }
  next();
});

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
  requirePermissions: mockRequirePermissions,
}));

describe("Training Details Routes Integration Tests", () => {
  let app: express.Express;
  let trainingDetailRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import("../../../../src/routes/fahrschule/trainingDetailsRoutes.js");
    trainingDetailRoutes = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/training-details", trainingDetailRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
    hasReadPermission = true;
    hasManagePermission = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated GET requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/training-details").expect(401);
    });

    it("should return 401 for unauthenticated POST requests", async () => {
      shouldAuthenticate = false;

      await request(app).post("/api/v1/fahrschule/training-details").send({}).expect(401);
    });

    it("should return 401 for unauthenticated PATCH requests", async () => {
      shouldAuthenticate = false;

      await request(app).patch("/api/v1/fahrschule/training-details/td-123").send({}).expect(401);
    });

    it("should return 401 for unauthenticated DELETE requests", async () => {
      shouldAuthenticate = false;

      await request(app).delete("/api/v1/fahrschule/training-details/td-123").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetTrainingDetails.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app).get("/api/v1/fahrschule/training-details").expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("Permission Checks", () => {
    it("should return 403 for GET without READ_FAHRSCHULE permission", async () => {
      hasReadPermission = false;

      await request(app).get("/api/v1/fahrschule/training-details").expect(403);
    });

    it("should return 403 for POST without MANAGE_FAHRSCHULE permission", async () => {
      hasManagePermission = false;

      await request(app).post("/api/v1/fahrschule/training-details").send({}).expect(403);
    });

    it("should return 403 for PATCH without MANAGE_FAHRSCHULE permission", async () => {
      hasManagePermission = false;

      await request(app).patch("/api/v1/fahrschule/training-details/td-123").send({}).expect(403);
    });

    it("should return 403 for DELETE without MANAGE_FAHRSCHULE permission", async () => {
      hasManagePermission = false;

      await request(app).delete("/api/v1/fahrschule/training-details/td-123").expect(403);
    });
  });

  describe("GET /training-details", () => {
    it("should get all training details", async () => {
      const mockData = [
        { id: "td-1", class_id: "class-1", mandatory_hours: 12, type: "FAHRSTUNDE" },
        { id: "td-2", class_id: "class-1", mandatory_hours: 4, type: "SONDERFAHRT_ÜBERLAND" },
        { id: "td-3", class_id: "class-1", mandatory_hours: 3, type: "SONDERFAHRT_AUTOBAHN" },
      ];
      mockGetTrainingDetails.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app).get("/api/v1/fahrschule/training-details").expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(3);
      expect(mockGetTrainingDetails).toHaveBeenCalled();
    });

    it("should filter training details by class", async () => {
      mockGetTrainingDetails.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/training-details?class_id=class-b")
        .expect(200);

      expect(response.body.query.class_id).toBe("class-b");
    });

    it("should return empty array when no training details exist", async () => {
      mockGetTrainingDetails.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app).get("/api/v1/fahrschule/training-details").expect(200);

      expect(response.body.data).toEqual([]);
    });
  });

  describe("GET /training-details/:id", () => {
    it("should get a specific training detail by ID", async () => {
      const mockData = { id: "td-123", class_id: "class-1", mandatory_hours: 12, type: "FAHRSTUNDE" };
      mockGetTrainingDetails.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app).get("/api/v1/fahrschule/training-details/td-123").expect(200);

      expect(response.body.success).toBe(true);
      expect(mockGetTrainingDetails).toHaveBeenCalled();
    });

    it("should return 404 for non-existent training detail", async () => {
      mockGetTrainingDetails.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Training detail not found" });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/training-details/non-existent")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /training-details", () => {
    it("should create a new training detail", async () => {
      const createData = {
        class_id: "class-b",
        mandatory_hours: 12,
        type: "FAHRSTUNDE",
        mins_per_hour: 45,
      };

      mockRegisterTrainingDetail.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { id: "td-new", ...createData } });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/training-details")
        .send(createData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.mandatory_hours).toBe(12);
      expect(mockRegisterTrainingDetail).toHaveBeenCalled();
    });

    it("should create training detail with duplicate class details", async () => {
      const createData = {
        class_id: "class-be",
        mandatory_hours: 10,
        type: "SONDERFAHRT_ÜBERLAND",
        duplicate_class_details: true,
        duplicate_class_id: "class-b",
      };

      mockRegisterTrainingDetail.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { id: "td-new", ...createData } });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/training-details")
        .send(createData)
        .expect(201);

      expect(response.body.data.duplicate_class_details).toBe(true);
      expect(response.body.data.duplicate_class_id).toBe("class-b");
    });

    it("should handle duplicate training detail error", async () => {
      mockRegisterTrainingDetail.mockImplementation((req: any, res: any) => {
        res.status(409).json({
          success: false,
          message: "Training detail for this type already exists in this class",
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/training-details")
        .send({ class_id: "class-b", mandatory_hours: 12, type: "FAHRSTUNDE" })
        .expect(409);

      expect(response.body.success).toBe(false);
    });
  });

  describe("PATCH /training-details/:id", () => {
    it("should update an existing training detail", async () => {
      const updateData = { mandatory_hours: 15 };

      mockUpdateTrainingDetail.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "td-123", class_id: "class-b", mandatory_hours: 15, type: "FAHRSTUNDE" },
        });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/training-details/td-123")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.mandatory_hours).toBe(15);
      expect(mockUpdateTrainingDetail).toHaveBeenCalled();
    });

    it("should archive a training detail", async () => {
      const archiveData = { archived_at: new Date().toISOString() };

      mockUpdateTrainingDetail.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "td-123", archived_at: archiveData.archived_at },
        });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/training-details/td-123")
        .send(archiveData)
        .expect(200);

      expect(response.body.data.archived_at).toBeDefined();
    });

    it("should return 404 for non-existent training detail", async () => {
      mockUpdateTrainingDetail.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Training detail not found" });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/training-details/non-existent")
        .send({ mandatory_hours: 20 })
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("DELETE /training-details/:id", () => {
    it("should delete a training detail", async () => {
      mockDeleteTrainingDetail.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "Training detail deleted" });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/training-details/td-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteTrainingDetail).toHaveBeenCalled();
    });

    it("should return 404 for non-existent training detail", async () => {
      mockDeleteTrainingDetail.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Training detail not found" });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/training-details/non-existent")
        .expect(404);

      expect(response.body.success).toBe(false);
    });

    it("should handle soft delete", async () => {
      mockDeleteTrainingDetail.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "td-123", deleted_at: new Date().toISOString() },
          message: "Training detail soft deleted",
        });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/training-details/td-123")
        .expect(200);

      expect(response.body.data.deleted_at).toBeDefined();
    });
  });

  describe("Route Parameter Validation", () => {
    it("should pass training detail ID correctly to GET controller", async () => {
      mockGetTrainingDetails.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/training-details/test-td-id")
        .expect(200);

      expect(response.body.params.id).toBe("test-td-id");
    });

    it("should pass training detail ID correctly to PATCH controller", async () => {
      mockUpdateTrainingDetail.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/training-details/my-td-id")
        .send({ mandatory_hours: 10 })
        .expect(200);

      expect(response.body.params.id).toBe("my-td-id");
    });

    it("should pass training detail ID correctly to DELETE controller", async () => {
      mockDeleteTrainingDetail.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/training-details/delete-td-id")
        .expect(200);

      expect(response.body.params.id).toBe("delete-td-id");
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetTrainingDetails.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [],
          pagination: { total: 0, page: 1, limit: 10 },
        });
      });

      const response = await request(app).get("/api/v1/fahrschule/training-details").expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app).get("/api/v1/fahrschule/training-details").expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });

  describe("Training Detail Types", () => {
    it("should handle FAHRSTUNDE type", async () => {
      mockRegisterTrainingDetail.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "td-1", type: "FAHRSTUNDE", mandatory_hours: 12 },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/training-details")
        .send({ class_id: "class-b", type: "FAHRSTUNDE", mandatory_hours: 12 })
        .expect(201);

      expect(response.body.data.type).toBe("FAHRSTUNDE");
    });

    it("should handle SONDERFAHRT_ÜBERLAND type", async () => {
      mockRegisterTrainingDetail.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "td-2", type: "SONDERFAHRT_ÜBERLAND", mandatory_hours: 5 },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/training-details")
        .send({ class_id: "class-b", type: "SONDERFAHRT_ÜBERLAND", mandatory_hours: 5 })
        .expect(201);

      expect(response.body.data.type).toBe("SONDERFAHRT_ÜBERLAND");
    });

    it("should handle SONDERFAHRT_AUTOBAHN type", async () => {
      mockRegisterTrainingDetail.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "td-3", type: "SONDERFAHRT_AUTOBAHN", mandatory_hours: 4 },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/training-details")
        .send({ class_id: "class-b", type: "SONDERFAHRT_AUTOBAHN", mandatory_hours: 4 })
        .expect(201);

      expect(response.body.data.type).toBe("SONDERFAHRT_AUTOBAHN");
    });

    it("should handle SONDERFAHRT_DUNKELHEIT type", async () => {
      mockRegisterTrainingDetail.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "td-4", type: "SONDERFAHRT_DUNKELHEIT", mandatory_hours: 3 },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/training-details")
        .send({ class_id: "class-b", type: "SONDERFAHRT_DUNKELHEIT", mandatory_hours: 3 })
        .expect(201);

      expect(response.body.data.type).toBe("SONDERFAHRT_DUNKELHEIT");
    });
  });

  describe("Minutes Per Hour Configuration", () => {
    it("should create training detail with 45 minutes per hour", async () => {
      mockRegisterTrainingDetail.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "td-1", mandatory_hours: 12, mins_per_hour: 45 },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/training-details")
        .send({ class_id: "class-b", type: "FAHRSTUNDE", mandatory_hours: 12, mins_per_hour: 45 })
        .expect(201);

      expect(response.body.data.mins_per_hour).toBe(45);
    });

    it("should create training detail with 90 minutes per hour (double lesson)", async () => {
      mockRegisterTrainingDetail.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "td-1", mandatory_hours: 6, mins_per_hour: 90 },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/training-details")
        .send({ class_id: "class-b", type: "FAHRSTUNDE", mandatory_hours: 6, mins_per_hour: 90 })
        .expect(201);

      expect(response.body.data.mins_per_hour).toBe(90);
    });
  });
});
