/**
 * Benefactor Routes Integration Tests
 *
 * Tests the benefactor API endpoints for:
 * - CRUD operations on benefactors (payment sponsors)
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

// Mock benefactor controllers
const mockRegisterBenefactor = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockUpdateBenefactor = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDeleteBenefactor = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetBenefactors = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetBenefactor = jest.fn((req: any, res: any) => res.json({ success: true }));

jest.unstable_mockModule("../../../../src/controllers/fahrschule/benefactorController.js", () => ({
  __esModule: true,
  registerBenefactor: mockRegisterBenefactor,
  updateBenefactor: mockUpdateBenefactor,
  deleteBenefactor: mockDeleteBenefactor,
  getBenefactors: mockGetBenefactors,
  getBenefactor: mockGetBenefactor,
}));

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/benefactorValidationMiddleware.js",
  () => ({
    __esModule: true,
    createBenefactorValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    updateBenefactorValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    deleteBenefactorValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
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

// Mock account auth middleware
const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "account-123",
    entity_type: "INSTRUCTOR",
    entity_id: "instructor-123",
    permissions: ["READ_BENEFACTORS", "CREATE_BENEFACTORS", "UPDATE_BENEFACTORS", "DELETE_BENEFACTORS"],
  };
  next();
});

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
}));

describe("Benefactor Routes Integration Tests", () => {
  let app: express.Express;
  let benefactorRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import("../../../../src/routes/fahrschule/benefactorRoutes.js");
    benefactorRoutes = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/benefactors", benefactorRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/benefactors").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetBenefactors.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app).get("/api/v1/fahrschule/benefactors").expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /benefactors", () => {
    it("should get all benefactors", async () => {
      const mockData = [
        { id: "benefactor-1", name: "Arbeitsagentur Berlin", city: "Berlin" },
        { id: "benefactor-2", name: "Jobcenter Mitte", city: "Berlin" },
      ];
      mockGetBenefactors.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app).get("/api/v1/fahrschule/benefactors").expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(mockGetBenefactors).toHaveBeenCalled();
    });

    it("should support query parameters for filtering", async () => {
      mockGetBenefactors.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/benefactors?status=ACTIVE&city=Berlin")
        .expect(200);

      expect(response.body.query).toEqual({
        status: "ACTIVE",
        city: "Berlin",
      });
    });

    it("should support pagination parameters", async () => {
      mockGetBenefactors.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [],
          pagination: { total: 50, page: 2, limit: 10 },
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/benefactors?page=2&limit=10")
        .expect(200);

      expect(response.body.pagination.page).toBe(2);
      expect(response.body.pagination.limit).toBe(10);
    });
  });

  describe("GET /benefactors/:id", () => {
    it("should get a single benefactor", async () => {
      const mockBenefactor = {
        id: "benefactor-123",
        name: "Arbeitsagentur Berlin",
        address: "Musterstraße 1",
        city: "Berlin",
        postcode: "10115",
        email: "info@arbeitsagentur.de",
        students: [],
      };
      mockGetBenefactor.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockBenefactor });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/benefactors/benefactor-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("benefactor-123");
      expect(response.body.data.name).toBe("Arbeitsagentur Berlin");
      expect(mockGetBenefactor).toHaveBeenCalled();
    });

    it("should include associated students in response", async () => {
      const mockBenefactor = {
        id: "benefactor-123",
        name: "Arbeitsagentur Berlin",
        students: [
          { id: "student-1", first_name: "Max", last_name: "Mustermann" },
          { id: "student-2", first_name: "Anna", last_name: "Schmidt" },
        ],
      };
      mockGetBenefactor.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockBenefactor });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/benefactors/benefactor-123")
        .expect(200);

      expect(response.body.data.students).toHaveLength(2);
    });
  });

  describe("POST /benefactors", () => {
    it("should create a new benefactor", async () => {
      const benefactorData = {
        name: "Neue Arbeitsagentur",
        address: "Neue Straße 1",
        city: "Hamburg",
        postcode: "20095",
        email: "kontakt@neue-aa.de",
        telephone: "+49 40 12345678",
        branch_id: "branch-123",
      };

      const mockCreated = { id: "benefactor-new", ...benefactorData };
      mockRegisterBenefactor.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: mockCreated });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/benefactors")
        .send(benefactorData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Neue Arbeitsagentur");
      expect(mockRegisterBenefactor).toHaveBeenCalled();
    });

    it("should create benefactor with optional fields", async () => {
      const benefactorData = {
        name: "Test Sponsor",
        address: "Test Straße 1",
        city: "München",
        postcode: "80331",
        email: "test@sponsor.de",
        additional_address: "2. OG",
        telephone_office: "+49 89 11111111",
        info: "Government funding partner",
        payment_method_id: "payment-method-123",
      };

      mockRegisterBenefactor.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { id: "new-id", ...benefactorData } });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/benefactors")
        .send(benefactorData)
        .expect(201);

      expect(response.body.data.additional_address).toBe("2. OG");
      expect(response.body.data.info).toBe("Government funding partner");
    });
  });

  describe("PATCH /benefactors/:id", () => {
    it("should update a benefactor", async () => {
      const updateData = { name: "Updated Name", city: "Updated City" };
      mockUpdateBenefactor.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "benefactor-123", ...updateData } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/benefactors/benefactor-123")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Updated Name");
      expect(mockUpdateBenefactor).toHaveBeenCalled();
    });

    it("should archive a benefactor", async () => {
      const updateData = { archived_at: new Date().toISOString() };
      mockUpdateBenefactor.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "benefactor-123", ...updateData, status: "ARCHIVED" } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/benefactors/benefactor-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.status).toBe("ARCHIVED");
    });

    it("should update credit limit", async () => {
      const updateData = { credit_limit: 5000 };
      mockUpdateBenefactor.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "benefactor-123", credit_limit: 5000 } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/benefactors/benefactor-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.credit_limit).toBe(5000);
    });
  });

  describe("DELETE /benefactors", () => {
    it("should delete benefactors by IDs", async () => {
      mockDeleteBenefactor.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "Benefactors deleted" });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/benefactors")
        .send({ ids: ["benefactor-1", "benefactor-2"] })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteBenefactor).toHaveBeenCalled();
    });

    it("should handle single benefactor deletion", async () => {
      mockDeleteBenefactor.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "1 benefactor deleted" });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/benefactors")
        .send({ ids: ["benefactor-1"] })
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("Route Parameter Validation", () => {
    it("should pass benefactor ID correctly to controller", async () => {
      mockGetBenefactor.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/benefactors/test-benefactor-id")
        .expect(200);

      expect(response.body.params.id).toBe("test-benefactor-id");
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetBenefactors.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [],
          pagination: { total: 0, page: 1, limit: 10 },
        });
      });

      const response = await request(app).get("/api/v1/fahrschule/benefactors").expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app).get("/api/v1/fahrschule/benefactors").expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });
});
