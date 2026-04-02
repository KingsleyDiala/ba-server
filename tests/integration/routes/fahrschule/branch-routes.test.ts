/**
 * Branch Routes Integration Tests
 *
 * Tests the branch API endpoints for:
 * - CRUD operations on driving school branches/locations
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

// Mock branch controllers
const mockRegisterBranch = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockUpdateBranch = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDeleteBranch = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetBranches = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetBranch = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetBranchDependencies = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);

jest.unstable_mockModule("../../../../src/controllers/fahrschule/branchController.js", () => ({
  __esModule: true,
  registerBranch: mockRegisterBranch,
  updateBranch: mockUpdateBranch,
  deleteBranch: mockDeleteBranch,
  getBranches: mockGetBranches,
  getBranch: mockGetBranch,
  getBranchDependencies: mockGetBranchDependencies,
}));

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/branchMiddleware.js",
  () => ({
    __esModule: true,
    createBranchValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    updateBranchValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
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
    entity_type: "ADMIN",
    entity_id: "admin-123",
    permissions: ["READ_BRANCHES", "MANAGE_BRANCHES"],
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

describe("Branch Routes Integration Tests", () => {
  let app: express.Express;
  let branchRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import("../../../../src/routes/fahrschule/branchRoutes.js");
    branchRoutes = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/branches", branchRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
    shouldAllowPermissions = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/branches").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetBranches.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app).get("/api/v1/fahrschule/branches").expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /branches", () => {
    it("should get all branches", async () => {
      const mockData = [
        { id: "branch-1", name: "Berlin Mitte", city: "Berlin", is_active: true },
        { id: "branch-2", name: "Hamburg City", city: "Hamburg", is_active: true },
        { id: "branch-3", name: "München Zentrum", city: "München", is_active: false },
      ];
      mockGetBranches.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app).get("/api/v1/fahrschule/branches").expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(3);
      expect(mockGetBranches).toHaveBeenCalled();
    });

    it("should return 403 without READ_BRANCHES permission", async () => {
      shouldAllowPermissions = false;

      await request(app).get("/api/v1/fahrschule/branches").expect(403);
    });

    it("should support filtering by city", async () => {
      mockGetBranches.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/branches?city=Berlin")
        .expect(200);

      expect(response.body.query.city).toBe("Berlin");
    });

    it("should support filtering by active status", async () => {
      mockGetBranches.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/branches?is_active=true")
        .expect(200);

      expect(response.body.query.is_active).toBe("true");
    });
  });

  describe("GET /branches/:id", () => {
    it("should get a single branch", async () => {
      const mockBranch = {
        id: "branch-123",
        name: "Berlin Mitte",
        address: "Alexanderplatz 1",
        postcode: "10178",
        city: "Berlin",
        country: "Germany",
        phone: "+49 30 12345678",
        email: "berlin@fahrschule.de",
        is_active: true,
      };
      mockGetBranch.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockBranch });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/branches/branch-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("branch-123");
      expect(response.body.data.name).toBe("Berlin Mitte");
      expect(mockGetBranch).toHaveBeenCalled();
    });

    it("should return 403 without READ_BRANCHES permission", async () => {
      shouldAllowPermissions = false;

      await request(app).get("/api/v1/fahrschule/branches/branch-123").expect(403);
    });
  });

  describe("POST /branches", () => {
    it("should create a new branch", async () => {
      const branchData = {
        name: "Frankfurt Main",
        address: "Zeil 100",
        postcode: "60313",
        city: "Frankfurt",
        country: "Germany",
        phone: "+49 69 11111111",
        email: "frankfurt@fahrschule.de",
        is_active: true,
      };

      const mockCreated = { id: "branch-new", ...branchData };
      mockRegisterBranch.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: mockCreated });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/branches")
        .send(branchData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Frankfurt Main");
      expect(response.body.data.city).toBe("Frankfurt");
      expect(mockRegisterBranch).toHaveBeenCalled();
    });

    it("should return 403 without MANAGE_BRANCHES permission", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .post("/api/v1/fahrschule/branches")
        .send({ name: "Test Branch" })
        .expect(403);
    });
  });

  describe("PATCH /branches/:id", () => {
    it("should update a branch", async () => {
      const updateData = { name: "Berlin Mitte (Updated)", phone: "+49 30 99999999" };
      mockUpdateBranch.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "branch-123", ...updateData } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/branches/branch-123")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Berlin Mitte (Updated)");
      expect(mockUpdateBranch).toHaveBeenCalled();
    });

    it("should deactivate a branch", async () => {
      const updateData = { is_active: false };
      mockUpdateBranch.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "branch-123", is_active: false } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/branches/branch-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.is_active).toBe(false);
    });

    it("should archive a branch", async () => {
      const updateData = { archived_at: new Date().toISOString() };
      mockUpdateBranch.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "branch-123", ...updateData } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/branches/branch-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.archived_at).toBeDefined();
    });

    it("should return 403 without MANAGE_BRANCHES permission", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .patch("/api/v1/fahrschule/branches/branch-123")
        .send({ name: "Updated" })
        .expect(403);
    });
  });

  describe("DELETE /branches/:id", () => {
    it("should delete a branch by ID", async () => {
      mockDeleteBranch.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "Branch deleted" });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/branches/branch-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteBranch).toHaveBeenCalled();
    });

    it("should return 403 without MANAGE_BRANCHES permission", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .delete("/api/v1/fahrschule/branches/branch-1")
        .expect(403);
    });
  });

  describe("Route Parameter Validation", () => {
    it("should pass branch ID correctly to controller", async () => {
      mockGetBranch.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/branches/test-branch-id")
        .expect(200);

      expect(response.body.params.id).toBe("test-branch-id");
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetBranches.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [],
          pagination: { total: 0, page: 1, limit: 10 },
        });
      });

      const response = await request(app).get("/api/v1/fahrschule/branches").expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app).get("/api/v1/fahrschule/branches").expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });
});
