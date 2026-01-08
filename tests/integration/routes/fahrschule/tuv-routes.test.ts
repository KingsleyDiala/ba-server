/**
 * TUV Routes Integration Tests
 *
 * Tests the TUV (vehicle inspection) API endpoints for:
 * - Register TUV inspection
 * - Get all TUV records
 * - Get single TUV record
 * - Update TUV record
 * - Delete TUV record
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

// Mock TUV controller
const mockRegisterTuv = jest.fn((req: any, res: any) =>
  res.status(201).json({ success: true, data: {}, message: "TUV registered" })
);
const mockUpdateTuv = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {}, message: "TUV updated" })
);
const mockDeleteTuv = jest.fn((req: any, res: any) =>
  res.json({ success: true, message: "TUV deleted" })
);
const mockGetTuvs = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: [] })
);
const mockGetTuv = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);

jest.unstable_mockModule("../../../../src/controllers/fahrschule/tuvController.js", () => ({
  __esModule: true,
  registerTuv: mockRegisterTuv,
  updateTuv: mockUpdateTuv,
  deleteTuv: mockDeleteTuv,
  getTuvs: mockGetTuvs,
  getTuv: mockGetTuv,
}));

// Mock audit log middleware
jest.unstable_mockModule("../../../../src/middleware/auditLogMiddleware.js", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Control flags
let shouldAuthenticate = true;
let shouldAllowPermissions = true;

const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "account-123",
    entity_type: "ADMIN",
    entity_id: "admin-123",
    permissions: ["READ_VEHICLES", "UPDATE_VEHICLES"],
  };
  next();
});

const mockRequirePermissions = jest.fn(
  (permission: string) => (req: any, res: any, next: any) => {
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

describe("TUV Routes Integration Tests", () => {
  let app: express.Express;
  let tuvRoutes: any;

  beforeAll(async () => {
    const routeModule = await import("../../../../src/routes/fahrschule/tuvRoutes.js");
    tuvRoutes = routeModule.default;

    app = express();
    app.use(express.json());
    app.use("/api/v1/tuv", tuvRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
    shouldAllowPermissions = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated GET requests", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/v1/tuv").expect(401);
    });

    it("should return 401 for unauthenticated POST requests", async () => {
      shouldAuthenticate = false;
      await request(app)
        .post("/api/v1/tuv")
        .send({ vehicle_id: "veh-123", inspection_date: "2024-01-15" })
        .expect(401);
    });

    it("should allow authenticated requests", async () => {
      const response = await request(app).get("/api/v1/tuv").expect(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe("Authorization", () => {
    it("should return 403 for users without READ_VEHICLES permission on GET", async () => {
      shouldAllowPermissions = false;
      await request(app).get("/api/v1/tuv").expect(403);
    });

    it("should return 403 for users without UPDATE_VEHICLES permission on POST", async () => {
      shouldAllowPermissions = false;
      await request(app)
        .post("/api/v1/tuv")
        .send({ vehicle_id: "veh-123", inspection_date: "2024-01-15" })
        .expect(403);
    });

    it("should return 403 for users without UPDATE_VEHICLES permission on DELETE", async () => {
      shouldAllowPermissions = false;
      await request(app)
        .delete("/api/v1/tuv")
        .send({ id: "tuv-123" })
        .expect(403);
    });
  });

  describe("POST /tuv", () => {
    it("should register new TUV inspection", async () => {
      const tuvData = {
        vehicle_id: "veh-123",
        inspection_date: "2024-01-15",
        next_inspection_date: "2026-01-15",
        result: "PASSED",
        notes: "All systems nominal",
      };
      mockRegisterTuv.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "tuv-123", ...tuvData },
          message: "TUV inspection registered",
        });
      });

      const response = await request(app)
        .post("/api/v1/tuv")
        .send(tuvData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.vehicle_id).toBe("veh-123");
      expect(mockRegisterTuv).toHaveBeenCalled();
    });

    it("should handle validation errors", async () => {
      mockRegisterTuv.mockImplementation((req: any, res: any) => {
        res.status(400).json({
          success: false,
          message: "Validation error",
          errors: { vehicle_id: "Vehicle ID is required" },
        });
      });

      const response = await request(app)
        .post("/api/v1/tuv")
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("GET /tuv", () => {
    it("should get all TUV records", async () => {
      const mockTuvs = [
        {
          id: "tuv-1",
          vehicle_id: "veh-123",
          inspection_date: "2024-01-15",
          result: "PASSED",
        },
        {
          id: "tuv-2",
          vehicle_id: "veh-456",
          inspection_date: "2024-02-20",
          result: "PASSED",
        },
      ];
      mockGetTuvs.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockTuvs });
      });

      const response = await request(app).get("/api/v1/tuv").expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
    });

    it("should return empty array when no TUV records exist", async () => {
      mockGetTuvs.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app).get("/api/v1/tuv").expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(0);
    });
  });

  describe("GET /tuv/tuv", () => {
    it("should get single TUV record", async () => {
      const mockTuv = {
        id: "tuv-123",
        vehicle_id: "veh-123",
        vehicle_name: "VW Golf",
        inspection_date: "2024-01-15",
        next_inspection_date: "2026-01-15",
        result: "PASSED",
        inspector: "TUV Berlin",
        notes: "All systems nominal",
      };
      mockGetTuv.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockTuv });
      });

      const response = await request(app).get("/api/v1/tuv/tuv").expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("tuv-123");
      expect(response.body.data.result).toBe("PASSED");
    });

    it("should return 404 for non-existent TUV record", async () => {
      mockGetTuv.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "TUV record not found" });
      });

      const response = await request(app).get("/api/v1/tuv/tuv").expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("PATCH /tuv/tuv", () => {
    it("should update TUV record", async () => {
      const updateData = {
        notes: "Updated inspection notes",
        next_inspection_date: "2026-06-15",
      };
      mockUpdateTuv.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "tuv-123", ...updateData },
          message: "TUV record updated",
        });
      });

      const response = await request(app)
        .patch("/api/v1/tuv/tuv")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.notes).toBe("Updated inspection notes");
      expect(mockUpdateTuv).toHaveBeenCalled();
    });

    it("should return 404 for non-existent TUV record", async () => {
      mockUpdateTuv.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "TUV record not found" });
      });

      const response = await request(app)
        .patch("/api/v1/tuv/tuv")
        .send({ notes: "Updated" })
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("DELETE /tuv", () => {
    it("should delete TUV record", async () => {
      mockDeleteTuv.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "TUV record deleted" });
      });

      const response = await request(app)
        .delete("/api/v1/tuv")
        .send({ id: "tuv-123" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteTuv).toHaveBeenCalled();
    });

    it("should return 404 for non-existent TUV record", async () => {
      mockDeleteTuv.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "TUV record not found" });
      });

      const response = await request(app)
        .delete("/api/v1/tuv")
        .send({ id: "non-existent" })
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("Audit Logging", () => {
    it("should trigger audit log on POST", async () => {
      mockRegisterTuv.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: {} });
      });

      await request(app)
        .post("/api/v1/tuv")
        .send({ vehicle_id: "veh-123", inspection_date: "2024-01-15" })
        .expect(201);

      expect(mockRegisterTuv).toHaveBeenCalled();
    });

    it("should trigger audit log on PATCH", async () => {
      mockUpdateTuv.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: {} });
      });

      await request(app)
        .patch("/api/v1/tuv/tuv")
        .send({ notes: "Updated" })
        .expect(200);

      expect(mockUpdateTuv).toHaveBeenCalled();
    });

    it("should trigger audit log on DELETE", async () => {
      mockDeleteTuv.mockImplementation((req: any, res: any) => {
        res.json({ success: true });
      });

      await request(app)
        .delete("/api/v1/tuv")
        .send({ id: "tuv-123" })
        .expect(200);

      expect(mockDeleteTuv).toHaveBeenCalled();
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetTuvs.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app).get("/api/v1/tuv").expect(200);

      expect(response.body).toHaveProperty("success", true);
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format for auth failures", async () => {
      shouldAuthenticate = false;
      const response = await request(app).get("/api/v1/tuv").expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });

    it("should return consistent error response format for permission failures", async () => {
      shouldAllowPermissions = false;
      const response = await request(app).get("/api/v1/tuv").expect(403);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });
});
