/**
 * Business Routes Integration Tests
 *
 * Tests the business API endpoints for:
 * - CRUD operations on businesses
 * - Business statistics
 * - Business archiving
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

// Mock business controllers
const mockGetBusinesses = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: [], total: 0 })
);
const mockGetBusiness = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockCreateBusiness = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockUpdateBusiness = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDeleteBusinesses = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockArchiveBusiness = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetBusinessStats = jest.fn((req: any, res: any) => res.json({ success: true }));

jest.unstable_mockModule("../../../../src/controllers/standalone/business-controller.js", () => ({
  __esModule: true,
  getBusinessesController: mockGetBusinesses,
  getCurrentBusinessController: jest.fn((req: any, res: any) => res.json({ success: true })),
  updateCurrentBusinessController: jest.fn((req: any, res: any) => res.json({ success: true })),
  getBusinessController: mockGetBusiness,
  createBusinessController: mockCreateBusiness,
  updateBusinessController: mockUpdateBusiness,
  deleteBusinessesController: mockDeleteBusinesses,
  archiveBusinessController: mockArchiveBusiness,
  getBusinessStatsController: mockGetBusinessStats,
}));

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/validateExactFields.js",
  () => ({
    __esModule: true,
    default: jest.fn(() => (req: any, res: any, next: any) => next()),
  })
);

jest.unstable_mockModule(
  "../../../../src/middleware/validators/standalone/business-validation.js",
  () => ({
    __esModule: true,
    createBusinessValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    updateBusinessValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    deleteBusinessValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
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
  };
  next();
});

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
}));

describe("Business Routes Integration Tests", () => {
  let app: express.Express;
  let businessRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import("../../../../src/routes/standalone/business-routes.js");
    businessRoutes = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/standalone/businesses", businessRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/standalone/businesses").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetBusinesses.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], total: 0 });
      });

      const response = await request(app).get("/api/v1/standalone/businesses").expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /businesses", () => {
    it("should get all businesses", async () => {
      const mockData = [
        { id: "business-1", name: "Fahrschule Berlin", status: "ACTIVE" },
        { id: "business-2", name: "Fahrschule Hamburg", status: "ACTIVE" },
      ];
      mockGetBusinesses.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData, total: 2 });
      });

      const response = await request(app).get("/api/v1/standalone/businesses").expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(response.body.total).toBe(2);
      expect(mockGetBusinesses).toHaveBeenCalled();
    });

    it("should support search query parameter", async () => {
      mockGetBusinesses.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/standalone/businesses?search=Berlin")
        .expect(200);

      expect(response.body.query.search).toBe("Berlin");
    });

    it("should support status filter", async () => {
      mockGetBusinesses.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/standalone/businesses?status=ACTIVE")
        .expect(200);

      expect(response.body.query.status).toBe("ACTIVE");
    });

    it("should support pagination parameters", async () => {
      mockGetBusinesses.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [],
          total: 50,
          query: req.query,
        });
      });

      const response = await request(app)
        .get("/api/v1/standalone/businesses?limit=10&offset=20")
        .expect(200);

      expect(response.body.query.limit).toBe("10");
      expect(response.body.query.offset).toBe("20");
    });
  });

  describe("GET /businesses/:id", () => {
    it("should get a single business", async () => {
      const mockBusiness = {
        id: "business-123",
        name: "Fahrschule Berlin GmbH",
        legal_name: "Fahrschule Berlin GmbH",
        email: "info@fahrschule-berlin.de",
        phone: "+49 30 12345678",
        address: "Musterstraße 1",
        city: "Berlin",
        postcode: "10115",
        country: "DE",
        status: "ACTIVE",
      };
      mockGetBusiness.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockBusiness });
      });

      const response = await request(app)
        .get("/api/v1/standalone/businesses/business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("business-123");
      expect(response.body.data.name).toBe("Fahrschule Berlin GmbH");
      expect(mockGetBusiness).toHaveBeenCalled();
    });

    it("should return 404 for non-existent business", async () => {
      mockGetBusiness.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Business not found" });
      });

      const response = await request(app)
        .get("/api/v1/standalone/businesses/non-existent")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /businesses", () => {
    it("should create a new business", async () => {
      const businessData = {
        name: "Neue Fahrschule",
        legal_name: "Neue Fahrschule GmbH",
        email: "info@neue-fahrschule.de",
        phone: "+49 40 12345678",
        address: "Neue Straße 1",
        city: "Hamburg",
        postcode: "20095",
        country: "DE",
      };

      const mockCreated = { id: "business-new", ...businessData, status: "ACTIVE" };
      mockCreateBusiness.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: mockCreated });
      });

      const response = await request(app)
        .post("/api/v1/standalone/businesses")
        .send(businessData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Neue Fahrschule");
      expect(mockCreateBusiness).toHaveBeenCalled();
    });

    it("should create business with all optional fields", async () => {
      const businessData = {
        name: "Complete Fahrschule",
        legal_name: "Complete Fahrschule GmbH",
        email: "info@complete.de",
        phone: "+49 89 12345678",
        website: "https://complete-fahrschule.de",
        address: "Hauptstraße 100",
        city: "München",
        postcode: "80331",
        country: "DE",
        tax_id: "DE123456789",
        vat_number: "DE123456789",
        registration_number: "HRB 123456",
        registration_court: "München",
        managing_directors: "Max Mustermann",
        bank_name: "Deutsche Bank",
        bank_iban: "DE89370400440532013000",
        bank_bic: "DEUTDEFF",
        bank_account_holder: "Complete Fahrschule GmbH",
        default_tax_rate: 19,
        invoice_payment_terms_days: 30,
        invoice_prefix: "CF",
        default_customer_notes: "Vielen Dank für Ihr Vertrauen!",
        default_payment_terms: "Zahlbar innerhalb von 30 Tagen",
      };

      mockCreateBusiness.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { id: "business-new", ...businessData } });
      });

      const response = await request(app)
        .post("/api/v1/standalone/businesses")
        .send(businessData)
        .expect(201);

      expect(response.body.data.tax_id).toBe("DE123456789");
      expect(response.body.data.invoice_payment_terms_days).toBe(30);
    });

    it("should return 400 for missing required fields", async () => {
      mockCreateBusiness.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "Name is required" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/businesses")
        .send({ email: "test@test.de" })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("PATCH /businesses/:id", () => {
    it("should update a business", async () => {
      const updateData = { name: "Updated Fahrschule", city: "Frankfurt" };
      mockUpdateBusiness.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "business-123", ...updateData } });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/businesses/business-123")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Updated Fahrschule");
      expect(mockUpdateBusiness).toHaveBeenCalled();
    });

    it("should update business status", async () => {
      const updateData = { status: "INACTIVE" };
      mockUpdateBusiness.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "business-123", status: "INACTIVE" } });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/businesses/business-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.status).toBe("INACTIVE");
    });

    it("should update business bank details", async () => {
      const updateData = {
        bank_name: "Commerzbank",
        bank_iban: "DE89370400440532013001",
        bank_bic: "COBADEFFXXX",
      };
      mockUpdateBusiness.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "business-123", ...updateData } });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/businesses/business-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.bank_name).toBe("Commerzbank");
    });
  });

  describe("DELETE /businesses", () => {
    it("should delete businesses by IDs", async () => {
      mockDeleteBusinesses.mockImplementation((req: any, res: any) => {
        res.json({ success: true, deleted: 2, records: ["business-1", "business-2"] });
      });

      const response = await request(app)
        .delete("/api/v1/standalone/businesses")
        .send({ ids: ["business-1", "business-2"] })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.deleted).toBe(2);
      expect(mockDeleteBusinesses).toHaveBeenCalled();
    });

    it("should handle single business deletion", async () => {
      mockDeleteBusinesses.mockImplementation((req: any, res: any) => {
        res.json({ success: true, deleted: 1, records: ["business-1"] });
      });

      const response = await request(app)
        .delete("/api/v1/standalone/businesses")
        .send({ ids: ["business-1"] })
        .expect(200);

      expect(response.body.deleted).toBe(1);
    });

    it("should return 400 for empty ids array", async () => {
      mockDeleteBusinesses.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "At least one ID is required" });
      });

      const response = await request(app)
        .delete("/api/v1/standalone/businesses")
        .send({ ids: [] })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /businesses/:id/archive", () => {
    it("should archive a business", async () => {
      const mockArchived = {
        id: "business-123",
        name: "Fahrschule Berlin",
        status: "ARCHIVED",
        archived_at: new Date().toISOString(),
      };
      mockArchiveBusiness.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockArchived });
      });

      const response = await request(app)
        .post("/api/v1/standalone/businesses/business-123/archive")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("ARCHIVED");
      expect(mockArchiveBusiness).toHaveBeenCalled();
    });

    it("should return 404 for non-existent business", async () => {
      mockArchiveBusiness.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Business not found" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/businesses/non-existent/archive")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("GET /businesses/:id/stats", () => {
    it("should get business statistics", async () => {
      const mockStats = {
        total_invoices: 150,
        total_revenue: 75000,
        total_customers: 85,
        total_products: 25,
        pending_invoices: 12,
        overdue_invoices: 3,
      };
      mockGetBusinessStats.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockStats });
      });

      const response = await request(app)
        .get("/api/v1/standalone/businesses/business-123/stats")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.total_invoices).toBe(150);
      expect(response.body.data.total_revenue).toBe(75000);
      expect(mockGetBusinessStats).toHaveBeenCalled();
    });

    it("should return 404 for non-existent business stats", async () => {
      mockGetBusinessStats.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Business not found" });
      });

      const response = await request(app)
        .get("/api/v1/standalone/businesses/non-existent/stats")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("Route Parameter Validation", () => {
    it("should pass business ID correctly to controller", async () => {
      mockGetBusiness.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/standalone/businesses/test-business-id")
        .expect(200);

      expect(response.body.params.id).toBe("test-business-id");
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetBusinesses.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [],
          total: 0,
        });
      });

      const response = await request(app).get("/api/v1/standalone/businesses").expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app).get("/api/v1/standalone/businesses").expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });

  describe("Authentication for All Endpoints", () => {
    it("should return 401 for unauthenticated GET /businesses/:id", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/v1/standalone/businesses/business-123").expect(401);
    });

    it("should return 401 for unauthenticated POST /businesses", async () => {
      shouldAuthenticate = false;
      await request(app).post("/api/v1/standalone/businesses").send({}).expect(401);
    });

    it("should return 401 for unauthenticated PATCH /businesses/:id", async () => {
      shouldAuthenticate = false;
      await request(app).patch("/api/v1/standalone/businesses/business-123").send({}).expect(401);
    });

    it("should return 401 for unauthenticated DELETE /businesses", async () => {
      shouldAuthenticate = false;
      await request(app).delete("/api/v1/standalone/businesses").send({ ids: [] }).expect(401);
    });

    it("should return 401 for unauthenticated POST /businesses/:id/archive", async () => {
      shouldAuthenticate = false;
      await request(app).post("/api/v1/standalone/businesses/business-123/archive").expect(401);
    });

    it("should return 401 for unauthenticated GET /businesses/:id/stats", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/v1/standalone/businesses/business-123/stats").expect(401);
    });
  });

  describe("Request Body Handling", () => {
    it("should pass request body correctly to create controller", async () => {
      mockCreateBusiness.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "new-id", ...req.body },
        });
      });

      const businessData = { name: "Test Business", email: "test@test.de" };
      const response = await request(app)
        .post("/api/v1/standalone/businesses")
        .send(businessData)
        .expect(201);

      expect(response.body.data.name).toBe("Test Business");
      expect(response.body.data.email).toBe("test@test.de");
    });

    it("should pass request body correctly to update controller", async () => {
      mockUpdateBusiness.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: req.params.id, ...req.body },
        });
      });

      const updateData = { name: "Updated Name", city: "Updated City" };
      const response = await request(app)
        .patch("/api/v1/standalone/businesses/business-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.name).toBe("Updated Name");
      expect(response.body.data.city).toBe("Updated City");
    });
  });

  describe("Middleware Execution Order", () => {
    it("should call authentication middleware before controller", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/standalone/businesses").expect(401);

      expect(mockAuthenticateAccount).toHaveBeenCalled();
      expect(mockGetBusinesses).not.toHaveBeenCalled();
    });
  });
});
