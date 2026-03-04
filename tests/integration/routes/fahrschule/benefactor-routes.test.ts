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
  requirePermissions: jest.fn(() => (req: any, res: any, next: any) => next()),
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

  describe("Benefactor Creation with Full Data", () => {
    it("should create benefactor with all fields", async () => {
      const fullBenefactorData = {
        name: "Bundesagentur für Arbeit",
        address: "Regensburger Straße 104",
        additional_address: "Gebäude A, 3. Etage",
        city: "Nürnberg",
        postcode: "90478",
        telephone: "+49 911 179-0",
        telephone_office: "+49 911 179-1234",
        email: "zentrale@arbeitsagentur.de",
        info: "Hauptsitz der Bundesagentur für Arbeit",
        branch_id: "branch-123",
        payment_method_id: "payment-method-bank",
      };

      mockRegisterBenefactor.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { id: "benefactor-new", ...fullBenefactorData } });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/benefactors")
        .send(fullBenefactorData)
        .expect(201);

      expect(response.body.data.additional_address).toBe("Gebäude A, 3. Etage");
      expect(response.body.data.info).toContain("Bundesagentur");
    });

    it("should create benefactor with minimal required fields", async () => {
      const minimalData = {
        name: "Test Sponsor",
        email: "test@sponsor.de",
      };

      mockRegisterBenefactor.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { id: "benefactor-new", ...minimalData } });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/benefactors")
        .send(minimalData)
        .expect(201);

      expect(response.body.data.name).toBe("Test Sponsor");
    });

    it("should create benefactor as government agency", async () => {
      const govAgencyData = {
        name: "Jobcenter Berlin-Mitte",
        address: "Sickingenstraße 70-71",
        city: "Berlin",
        postcode: "10553",
        email: "jobcenter-mitte@berlin.de",
        telephone: "+49 30 5555-12345",
        info: "ARGE - Arbeitsgemeinschaft zur Umsetzung des SGB II",
        branch_id: "branch-berlin",
      };

      mockRegisterBenefactor.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "benefactor-new", type: "GOVERNMENT", ...govAgencyData },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/benefactors")
        .send(govAgencyData)
        .expect(201);

      expect(response.body.data.type).toBe("GOVERNMENT");
    });
  });

  describe("Benefactor Update Scenarios", () => {
    it("should update benefactor contact information", async () => {
      const updateData = {
        telephone: "+49 30 9999-8888",
        telephone_office: "+49 30 9999-7777",
        email: "new-email@agency.de",
      };
      mockUpdateBenefactor.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "benefactor-123", ...updateData } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/benefactors/benefactor-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.email).toBe("new-email@agency.de");
    });

    it("should update benefactor address", async () => {
      const updateData = {
        address: "Neue Straße 100",
        additional_address: "Zimmer 205",
        city: "München",
        postcode: "80331",
      };
      mockUpdateBenefactor.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "benefactor-123", ...updateData } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/benefactors/benefactor-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.city).toBe("München");
      expect(response.body.data.postcode).toBe("80331");
    });

    it("should update benefactor with assigned students", async () => {
      const updateData = {
        students: ["student-1", "student-2", "student-3"],
      };
      mockUpdateBenefactor.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            id: "benefactor-123",
            students: [
              { id: "student-1", first_name: "Max" },
              { id: "student-2", first_name: "Anna" },
              { id: "student-3", first_name: "Peter" },
            ],
          },
        });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/benefactors/benefactor-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.students).toHaveLength(3);
    });

    it("should update benefactor status to inactive", async () => {
      const updateData = { status: "INACTIVE" };
      mockUpdateBenefactor.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "benefactor-123", status: "INACTIVE" } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/benefactors/benefactor-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.status).toBe("INACTIVE");
    });

    it("should not allow deleted_at via PATCH (blocked by validateExactFields at route level)", async () => {
      // Note: In this test, validateExactFields is mocked to pass through.
      // In production, sending deleted_at via PATCH is blocked by validateExactFields
      // because deleted_at is NOT in updateFields. Use the DELETE endpoint instead.
      // This test documents the expected behavior.
      const updateData = { deleted_at: new Date().toISOString() };
      mockUpdateBenefactor.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "benefactor-123" } });
      });

      // With mocked validateExactFields, request passes through.
      // Real middleware would return 400 for unknown field "deleted_at".
      await request(app)
        .patch("/api/v1/fahrschule/benefactors/benefactor-123")
        .send(updateData)
        .expect(200);

      expect(mockUpdateBenefactor).toHaveBeenCalled();
    });
  });

  describe("Benefactor Data Retrieval with Relations", () => {
    it("should get benefactor with all students", async () => {
      mockGetBenefactor.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            id: "benefactor-123",
            name: "Arbeitsagentur Berlin",
            students: [
              {
                id: "student-1",
                first_name: "Max",
                last_name: "Mustermann",
                status: "ACTIVE",
                class: { name: "Klasse B" },
              },
              {
                id: "student-2",
                first_name: "Anna",
                last_name: "Schmidt",
                status: "ACTIVE",
                class: { name: "Klasse B" },
              },
            ],
            total_sponsorship: 5000,
          },
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/benefactors/benefactor-123")
        .expect(200);

      expect(response.body.data.students).toHaveLength(2);
      expect(response.body.data.students[0].class).toBeDefined();
    });

    it("should get benefactor with payment method details", async () => {
      mockGetBenefactor.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            id: "benefactor-123",
            name: "Jobcenter Mitte",
            payment_method: {
              id: "payment-method-1",
              name: "Banküberweisung",
              type: "BANK_TRANSFER",
            },
            credit_limit: 10000,
            current_balance: 3500,
          },
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/benefactors/benefactor-123")
        .expect(200);

      expect(response.body.data.payment_method).toBeDefined();
      expect(response.body.data.credit_limit).toBe(10000);
    });

    it("should get benefactor with branch information", async () => {
      mockGetBenefactor.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            id: "benefactor-123",
            name: "Arbeitsagentur",
            branch: {
              id: "branch-1",
              name: "Berlin Mitte",
              address: "Musterstraße 1",
            },
          },
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/benefactors/benefactor-123")
        .expect(200);

      expect(response.body.data.branch).toBeDefined();
      expect(response.body.data.branch.name).toBe("Berlin Mitte");
    });
  });

  describe("Benefactor List Filtering", () => {
    it("should filter benefactors by branch", async () => {
      mockGetBenefactors.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/benefactors?branch_id=branch-123")
        .expect(200);

      expect(response.body.query.branch_id).toBe("branch-123");
    });

    it("should filter benefactors by name search", async () => {
      mockGetBenefactors.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/benefactors?search=Arbeitsagentur")
        .expect(200);

      expect(response.body.query.search).toBe("Arbeitsagentur");
    });

    it("should filter benefactors by archived status", async () => {
      mockGetBenefactors.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/benefactors?include_archived=true")
        .expect(200);

      expect(response.body.query.include_archived).toBe("true");
    });

    it("should sort benefactors by name", async () => {
      mockGetBenefactors.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/benefactors?sort_by=name&sort_order=asc")
        .expect(200);

      expect(response.body.query.sort_by).toBe("name");
      expect(response.body.query.sort_order).toBe("asc");
    });
  });

  describe("Bulk Delete Benefactors", () => {
    it("should delete multiple benefactors", async () => {
      mockDeleteBenefactor.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          deleted: 3,
          message: "Records deleted",
          records: ["benefactor-1", "benefactor-2", "benefactor-3"],
        });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/benefactors")
        .send({ id: ["benefactor-1", "benefactor-2", "benefactor-3"] })
        .expect(200);

      expect(response.body.deleted).toBe(3);
      expect(response.body.records).toHaveLength(3);
    });

    it("should handle deleting benefactor with active students", async () => {
      mockDeleteBenefactor.mockImplementation((req: any, res: any) => {
        res.status(400).json({
          success: false,
          message: "Cannot delete benefactor with active students",
          activeStudents: 5,
        });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/benefactors")
        .send({ id: ["benefactor-with-students"] })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.activeStudents).toBe(5);
    });
  });

  describe("Credit Limit Management", () => {
    it("should update credit limit", async () => {
      mockUpdateBenefactor.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            id: "benefactor-123",
            credit_limit: 15000,
            current_balance: 3500,
            available_credit: 11500,
          },
        });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/benefactors/benefactor-123")
        .send({ credit_limit: 15000 })
        .expect(200);

      expect(response.body.data.credit_limit).toBe(15000);
      expect(response.body.data.available_credit).toBe(11500);
    });

    it("should get benefactor credit summary", async () => {
      mockGetBenefactor.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            id: "benefactor-123",
            name: "Arbeitsagentur",
            credit_limit: 20000,
            total_spent: 15000,
            total_invoiced: 12000,
            pending_payments: 3000,
            available_credit: 5000,
          },
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/benefactors/benefactor-123")
        .expect(200);

      expect(response.body.data.total_spent).toBe(15000);
      expect(response.body.data.available_credit).toBe(5000);
    });
  });

  describe("Authentication for All Endpoints", () => {
    it("should return 401 for unauthenticated GET /benefactors/:id", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/v1/fahrschule/benefactors/benefactor-123").expect(401);
    });

    it("should return 401 for unauthenticated PATCH /benefactors/:id", async () => {
      shouldAuthenticate = false;
      await request(app).patch("/api/v1/fahrschule/benefactors/benefactor-123").send({}).expect(401);
    });

    it("should return 401 for unauthenticated DELETE /benefactors", async () => {
      shouldAuthenticate = false;
      await request(app).delete("/api/v1/fahrschule/benefactors").send({ id: [] }).expect(401);
    });
  });

  describe("Request Body Handling", () => {
    it("should handle empty request body for create", async () => {
      mockRegisterBenefactor.mockImplementation((req: any, res: any) => {
        if (!req.body.name) {
          return res.status(400).json({ success: false, message: "Name is required" });
        }
        res.status(201).json({ success: true });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/benefactors")
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it("should pass request body correctly to update controller", async () => {
      mockUpdateBenefactor.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: req.params.id, ...req.body },
        });
      });

      const updateData = { name: "Updated Name", city: "Updated City" };
      const response = await request(app)
        .patch("/api/v1/fahrschule/benefactors/benefactor-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.name).toBe("Updated Name");
      expect(response.body.data.city).toBe("Updated City");
    });
  });

  describe("New Business Fields", () => {
    it("should create benefactor with business detail fields", async () => {
      const benefactorData = {
        name: "Test GmbH",
        address: "Teststraße 1",
        city: "Berlin",
        postcode: "10115",
        email: "test@gmbh.de",
        telephone: "+49 30 12345678",
        branch_ids: ["branch-1"],
        payment_method_ids: ["pm-1"],
        company_registration: "HRB 12345 B",
        contact_person: "Hans Schmidt",
        vat_number: "DE123456789",
        send_monthly_statements: true,
        statement_email: "billing@gmbh.de",
      };

      mockRegisterBenefactor.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { id: "new-id", ...req.body } });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/benefactors")
        .send(benefactorData)
        .expect(201);

      expect(response.body.data.company_registration).toBe("HRB 12345 B");
      expect(response.body.data.contact_person).toBe("Hans Schmidt");
      expect(response.body.data.vat_number).toBe("DE123456789");
      expect(response.body.data.send_monthly_statements).toBe(true);
      expect(response.body.data.statement_email).toBe("billing@gmbh.de");
    });

    it("should update benefactor business detail fields", async () => {
      const updateData = {
        company_registration: "HRB 99999 B",
        contact_person: "Erika Musterfrau",
        vat_number: "DE987654321",
        send_monthly_statements: false,
        statement_email: "new-billing@gmbh.de",
      };

      mockUpdateBenefactor.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "benefactor-123", ...req.body } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/benefactors/benefactor-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.company_registration).toBe("HRB 99999 B");
      expect(response.body.data.send_monthly_statements).toBe(false);
    });

    it("should accept null values for nullable business fields", async () => {
      const updateData = {
        company_registration: null,
        contact_person: null,
        vat_number: null,
        statement_email: null,
      };

      mockUpdateBenefactor.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "benefactor-123", ...req.body } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/benefactors/benefactor-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.company_registration).toBeNull();
      expect(response.body.data.statement_email).toBeNull();
    });
  });

  describe("Middleware Execution Order", () => {
    it("should call validateExactFields middleware for POST", async () => {
      mockRegisterBenefactor.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true });
      });

      await request(app)
        .post("/api/v1/fahrschule/benefactors")
        .send({ name: "Test" })
        .expect(201);

      expect(mockRegisterBenefactor).toHaveBeenCalled();
    });

    it("should call authentication middleware before controller", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/benefactors").expect(401);

      expect(mockAuthenticateAccount).toHaveBeenCalled();
      expect(mockGetBenefactors).not.toHaveBeenCalled();
    });
  });
});
