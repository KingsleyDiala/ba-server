/**
 * Customer Routes Integration Tests
 *
 * Tests the customer API endpoints for:
 * - CRUD operations on customers
 * - Customer import from FS Manager
 * - Contact linking/unlinking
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

// Mock customer controllers
const mockGetCustomers = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: { customers: [], total: 0 } })
);
const mockGetCustomer = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockCreateCustomer = jest.fn((req: any, res: any) =>
  res.status(201).json({ success: true })
);
const mockUpdateCustomer = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDeleteCustomers = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockImportCustomer = jest.fn((req: any, res: any) =>
  res.status(201).json({ success: true })
);
const mockGetImportSources = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: [] })
);
const mockLinkContact = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockUnlinkContact = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetCustomerContact = jest.fn((req: any, res: any) => res.json({ success: true }));

jest.unstable_mockModule("../../../../src/controllers/standalone/customer-controller.js", () => ({
  __esModule: true,
  getCustomersController: mockGetCustomers,
  getCustomerController: mockGetCustomer,
  createCustomerController: mockCreateCustomer,
  updateCustomerController: mockUpdateCustomer,
  deleteCustomersController: mockDeleteCustomers,
  importCustomerController: mockImportCustomer,
  getAvailableImportSourcesController: mockGetImportSources,
  linkCustomerContactController: mockLinkContact,
  unlinkCustomerContactController: mockUnlinkContact,
  getCustomerContactController: mockGetCustomerContact,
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
  "../../../../src/middleware/validators/standalone/customer-validation.js",
  () => ({
    __esModule: true,
    createCustomerValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    updateCustomerValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    deleteCustomerValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    importCustomerValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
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

describe("Customer Routes Integration Tests", () => {
  let app: express.Express;
  let customerRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import("../../../../src/routes/standalone/customer-routes.js");
    customerRoutes = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/standalone/customers", customerRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/standalone/customers").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetCustomers.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { customers: [], total: 0 } });
      });

      const response = await request(app)
        .get("/api/v1/standalone/customers?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /customers", () => {
    it("should get all customers for a business", async () => {
      const mockData = {
        customers: [
          { id: "customer-1", name: "Max Mustermann", customer_type: "INDIVIDUAL" },
          { id: "customer-2", name: "Firma GmbH", customer_type: "BUSINESS" },
        ],
        total: 2,
        page: 1,
        limit: 10,
      };
      mockGetCustomers.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/standalone/customers?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.customers).toHaveLength(2);
      expect(response.body.data.total).toBe(2);
      expect(mockGetCustomers).toHaveBeenCalled();
    });

    it("should return 400 when business_id is missing", async () => {
      mockGetCustomers.mockImplementation((req: any, res: any) => {
        if (!req.query.business_id) {
          return res.status(400).json({ success: false, message: "business_id is required" });
        }
        res.json({ success: true, data: { customers: [], total: 0 } });
      });

      const response = await request(app).get("/api/v1/standalone/customers").expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe("business_id is required");
    });

    it("should support search query parameter", async () => {
      mockGetCustomers.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { customers: [] }, query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/standalone/customers?business_id=business-123&search=Mustermann")
        .expect(200);

      expect(response.body.query.search).toBe("Mustermann");
    });

    it("should support status filter", async () => {
      mockGetCustomers.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { customers: [] }, query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/standalone/customers?business_id=business-123&status=ACTIVE")
        .expect(200);

      expect(response.body.query.status).toBe("ACTIVE");
    });

    it("should support customer_type filter", async () => {
      mockGetCustomers.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { customers: [] }, query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/standalone/customers?business_id=business-123&customer_type=BUSINESS")
        .expect(200);

      expect(response.body.query.customer_type).toBe("BUSINESS");
    });

    it("should support pagination parameters", async () => {
      mockGetCustomers.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { customers: [], total: 50, page: 2, limit: 10 },
          query: req.query,
        });
      });

      const response = await request(app)
        .get("/api/v1/standalone/customers?business_id=business-123&page=2&limit=10")
        .expect(200);

      expect(response.body.query.page).toBe("2");
      expect(response.body.query.limit).toBe("10");
    });
  });

  describe("GET /customers/import-sources", () => {
    it("should get available import sources", async () => {
      const mockSources = [
        { id: "student-1", name: "Max Mustermann", type: "STUDENT" },
        { id: "benefactor-1", name: "Arbeitsagentur Berlin", type: "BENEFACTOR" },
      ];
      mockGetImportSources.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockSources });
      });

      const response = await request(app)
        .get(
          "/api/v1/standalone/customers/import-sources?business_id=business-123&source=STUDENT"
        )
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(mockGetImportSources).toHaveBeenCalled();
    });

    it("should return 400 when business_id is missing", async () => {
      mockGetImportSources.mockImplementation((req: any, res: any) => {
        if (!req.query.business_id) {
          return res
            .status(400)
            .json({ success: false, message: "business_id and source are required" });
        }
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/standalone/customers/import-sources")
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it("should support search filter for import sources", async () => {
      mockGetImportSources.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get(
          "/api/v1/standalone/customers/import-sources?business_id=business-123&source=STUDENT&search=Max"
        )
        .expect(200);

      expect(response.body.query.search).toBe("Max");
    });
  });

  describe("GET /customers/:id", () => {
    it("should get a single customer", async () => {
      const mockCustomer = {
        id: "customer-123",
        business_id: "business-123",
        name: "Max Mustermann",
        email: "max@example.de",
        phone: "+49 30 12345678",
        address: "Musterstraße 1",
        city: "Berlin",
        postcode: "10115",
        country: "DE",
        customer_type: "INDIVIDUAL",
        status: "ACTIVE",
      };
      mockGetCustomer.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockCustomer });
      });

      const response = await request(app)
        .get("/api/v1/standalone/customers/customer-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("customer-123");
      expect(response.body.data.name).toBe("Max Mustermann");
      expect(mockGetCustomer).toHaveBeenCalled();
    });

    it("should return 404 for non-existent customer", async () => {
      mockGetCustomer.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Customer not found" });
      });

      const response = await request(app)
        .get("/api/v1/standalone/customers/non-existent")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /customers", () => {
    it("should create a new customer", async () => {
      const customerData = {
        business_id: "business-123",
        name: "Neuer Kunde",
        email: "kunde@example.de",
        phone: "+49 40 12345678",
        customer_type: "INDIVIDUAL",
        address: "Neue Straße 1",
        city: "Hamburg",
        postcode: "20095",
        country: "DE",
      };

      const mockCreated = { id: "customer-new", ...customerData, status: "ACTIVE" };
      mockCreateCustomer.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: mockCreated });
      });

      const response = await request(app)
        .post("/api/v1/standalone/customers")
        .send(customerData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Neuer Kunde");
      expect(mockCreateCustomer).toHaveBeenCalled();
    });

    it("should create business customer", async () => {
      const customerData = {
        business_id: "business-123",
        name: "Firma GmbH",
        email: "info@firma.de",
        customer_type: "BUSINESS",
        vat_number: "DE123456789",
        contact_person: "Max Mustermann",
      };

      mockCreateCustomer.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { id: "customer-new", ...customerData } });
      });

      const response = await request(app)
        .post("/api/v1/standalone/customers")
        .send(customerData)
        .expect(201);

      expect(response.body.data.customer_type).toBe("BUSINESS");
      expect(response.body.data.vat_number).toBe("DE123456789");
    });

    it("should create customer with optional fields", async () => {
      const customerData = {
        business_id: "business-123",
        name: "Full Customer",
        email: "full@example.de",
        customer_type: "INDIVIDUAL",
        notes: "Important customer notes",
        credit_limit: 5000,
        contact_id: "contact-123",
      };

      mockCreateCustomer.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { id: "customer-new", ...customerData } });
      });

      const response = await request(app)
        .post("/api/v1/standalone/customers")
        .send(customerData)
        .expect(201);

      expect(response.body.data.notes).toBe("Important customer notes");
      expect(response.body.data.credit_limit).toBe(5000);
    });
  });

  describe("POST /customers/import", () => {
    it("should import customer from student", async () => {
      const importData = {
        business_id: "business-123",
        source: "STUDENT",
        source_entity_id: "student-123",
      };

      const mockImported = {
        id: "customer-new",
        business_id: "business-123",
        name: "Max Mustermann",
        email: "max@example.de",
        customer_type: "INDIVIDUAL",
        import_source: "STUDENT",
        import_source_id: "student-123",
      };
      mockImportCustomer.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: mockImported });
      });

      const response = await request(app)
        .post("/api/v1/standalone/customers/import")
        .send(importData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.import_source).toBe("STUDENT");
      expect(mockImportCustomer).toHaveBeenCalled();
    });

    it("should import customer from benefactor", async () => {
      const importData = {
        business_id: "business-123",
        source: "BENEFACTOR",
        source_entity_id: "benefactor-123",
      };

      const mockImported = {
        id: "customer-new",
        business_id: "business-123",
        name: "Arbeitsagentur Berlin",
        customer_type: "BUSINESS",
        import_source: "BENEFACTOR",
        import_source_id: "benefactor-123",
      };
      mockImportCustomer.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: mockImported });
      });

      const response = await request(app)
        .post("/api/v1/standalone/customers/import")
        .send(importData)
        .expect(201);

      expect(response.body.data.import_source).toBe("BENEFACTOR");
      expect(response.body.data.customer_type).toBe("BUSINESS");
    });
  });

  describe("PATCH /customers/:id", () => {
    it("should update a customer", async () => {
      const updateData = { name: "Updated Customer", city: "Frankfurt" };
      mockUpdateCustomer.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "customer-123", ...updateData } });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/customers/customer-123")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Updated Customer");
      expect(mockUpdateCustomer).toHaveBeenCalled();
    });

    it("should update customer status", async () => {
      const updateData = { status: "INACTIVE" };
      mockUpdateCustomer.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "customer-123", status: "INACTIVE" } });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/customers/customer-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.status).toBe("INACTIVE");
    });

    it("should update customer credit limit", async () => {
      const updateData = { credit_limit: 10000 };
      mockUpdateCustomer.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "customer-123", credit_limit: 10000 } });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/customers/customer-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.credit_limit).toBe(10000);
    });
  });

  describe("DELETE /customers", () => {
    it("should delete customers by IDs", async () => {
      mockDeleteCustomers.mockImplementation((req: any, res: any) => {
        res.json({ success: true, deleted: 2, records: ["customer-1", "customer-2"] });
      });

      const response = await request(app)
        .delete("/api/v1/standalone/customers")
        .send({ ids: ["customer-1", "customer-2"] })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.deleted).toBe(2);
      expect(mockDeleteCustomers).toHaveBeenCalled();
    });

    it("should handle single customer deletion", async () => {
      mockDeleteCustomers.mockImplementation((req: any, res: any) => {
        res.json({ success: true, deleted: 1, records: ["customer-1"] });
      });

      const response = await request(app)
        .delete("/api/v1/standalone/customers")
        .send({ ids: ["customer-1"] })
        .expect(200);

      expect(response.body.deleted).toBe(1);
    });
  });

  describe("GET /customers/:id/contact", () => {
    it("should get linked contact for a customer", async () => {
      const mockContact = {
        id: "contact-123",
        first_name: "Max",
        last_name: "Mustermann",
        email: "max@example.de",
      };
      mockGetCustomerContact.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockContact });
      });

      const response = await request(app)
        .get("/api/v1/standalone/customers/customer-123/contact")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.first_name).toBe("Max");
      expect(mockGetCustomerContact).toHaveBeenCalled();
    });

    it("should return null for customer without linked contact", async () => {
      mockGetCustomerContact.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: null });
      });

      const response = await request(app)
        .get("/api/v1/standalone/customers/customer-123/contact")
        .expect(200);

      expect(response.body.data).toBeNull();
    });
  });

  describe("POST /customers/:id/link-contact", () => {
    it("should link customer to contact", async () => {
      const mockUpdatedCustomer = {
        id: "customer-123",
        name: "Max Mustermann",
        contact_id: "contact-123",
      };
      mockLinkContact.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockUpdatedCustomer });
      });

      const response = await request(app)
        .post("/api/v1/standalone/customers/customer-123/link-contact")
        .send({ contact_id: "contact-123" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.contact_id).toBe("contact-123");
      expect(mockLinkContact).toHaveBeenCalled();
    });

    it("should return 400 when contact_id is missing", async () => {
      mockLinkContact.mockImplementation((req: any, res: any) => {
        if (!req.body.contact_id) {
          return res.status(400).json({ success: false, message: "contact_id is required" });
        }
        res.json({ success: true });
      });

      const response = await request(app)
        .post("/api/v1/standalone/customers/customer-123/link-contact")
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("DELETE /customers/:id/link-contact", () => {
    it("should unlink customer from contact", async () => {
      const mockUpdatedCustomer = {
        id: "customer-123",
        name: "Max Mustermann",
        contact_id: null,
      };
      mockUnlinkContact.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockUpdatedCustomer });
      });

      const response = await request(app)
        .delete("/api/v1/standalone/customers/customer-123/link-contact")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.contact_id).toBeNull();
      expect(mockUnlinkContact).toHaveBeenCalled();
    });
  });

  describe("Route Parameter Validation", () => {
    it("should pass customer ID correctly to controller", async () => {
      mockGetCustomer.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/standalone/customers/test-customer-id")
        .expect(200);

      expect(response.body.params.id).toBe("test-customer-id");
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetCustomers.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { customers: [], total: 0, page: 1, limit: 10 },
        });
      });

      const response = await request(app)
        .get("/api/v1/standalone/customers?business_id=business-123")
        .expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app).get("/api/v1/standalone/customers").expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });

  describe("Authentication for All Endpoints", () => {
    it("should return 401 for unauthenticated GET /customers/:id", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/v1/standalone/customers/customer-123").expect(401);
    });

    it("should return 401 for unauthenticated POST /customers", async () => {
      shouldAuthenticate = false;
      await request(app).post("/api/v1/standalone/customers").send({}).expect(401);
    });

    it("should return 401 for unauthenticated PATCH /customers/:id", async () => {
      shouldAuthenticate = false;
      await request(app).patch("/api/v1/standalone/customers/customer-123").send({}).expect(401);
    });

    it("should return 401 for unauthenticated DELETE /customers", async () => {
      shouldAuthenticate = false;
      await request(app).delete("/api/v1/standalone/customers").send({ ids: [] }).expect(401);
    });

    it("should return 401 for unauthenticated GET /customers/import-sources", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/v1/standalone/customers/import-sources").expect(401);
    });

    it("should return 401 for unauthenticated POST /customers/import", async () => {
      shouldAuthenticate = false;
      await request(app).post("/api/v1/standalone/customers/import").send({}).expect(401);
    });

    it("should return 401 for unauthenticated GET /customers/:id/contact", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/v1/standalone/customers/customer-123/contact").expect(401);
    });

    it("should return 401 for unauthenticated POST /customers/:id/link-contact", async () => {
      shouldAuthenticate = false;
      await request(app)
        .post("/api/v1/standalone/customers/customer-123/link-contact")
        .send({})
        .expect(401);
    });

    it("should return 401 for unauthenticated DELETE /customers/:id/link-contact", async () => {
      shouldAuthenticate = false;
      await request(app)
        .delete("/api/v1/standalone/customers/customer-123/link-contact")
        .expect(401);
    });
  });

  describe("Request Body Handling", () => {
    it("should pass request body correctly to create controller", async () => {
      mockCreateCustomer.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "new-id", ...req.body },
        });
      });

      const customerData = { name: "Test Customer", email: "test@test.de" };
      const response = await request(app)
        .post("/api/v1/standalone/customers")
        .send(customerData)
        .expect(201);

      expect(response.body.data.name).toBe("Test Customer");
      expect(response.body.data.email).toBe("test@test.de");
    });

    it("should pass request body correctly to update controller", async () => {
      mockUpdateCustomer.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: req.params.id, ...req.body },
        });
      });

      const updateData = { name: "Updated Name", city: "Updated City" };
      const response = await request(app)
        .patch("/api/v1/standalone/customers/customer-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.name).toBe("Updated Name");
      expect(response.body.data.city).toBe("Updated City");
    });
  });

  describe("Middleware Execution Order", () => {
    it("should call authentication middleware before controller", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/standalone/customers").expect(401);

      expect(mockAuthenticateAccount).toHaveBeenCalled();
      expect(mockGetCustomers).not.toHaveBeenCalled();
    });
  });
});
