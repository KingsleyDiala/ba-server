/**
 * Invoice Line Item Routes Integration Tests
 *
 * Tests the invoice line item API endpoints for:
 * - Getting line items for an invoice
 * - Creating line items
 * - Getting single line items
 * - Updating line items
 * - Deleting line items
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

// Mock invoice line item controllers
const mockGetInvoiceLineItemsController = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: [] })
);
const mockGetInvoiceLineItemController = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);
const mockCreateInvoiceLineItemController = jest.fn((req: any, res: any) =>
  res.status(201).json({ success: true, data: {} })
);
const mockUpdateInvoiceLineItemController = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);
const mockDeleteInvoiceLineItemController = jest.fn((req: any, res: any) =>
  res.json({ success: true, message: "Deleted" })
);

jest.unstable_mockModule(
  "../../../../src/controllers/fahrschule/invoice-line-item-controller.js",
  () => ({
    __esModule: true,
    getInvoiceLineItemsController: mockGetInvoiceLineItemsController,
    getInvoiceLineItemController: mockGetInvoiceLineItemController,
    createInvoiceLineItemController: mockCreateInvoiceLineItemController,
    updateInvoiceLineItemController: mockUpdateInvoiceLineItemController,
    deleteInvoiceLineItemController: mockDeleteInvoiceLineItemController,
  })
);

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/invoice-line-item-validation-middleware.js",
  () => ({
    __esModule: true,
    createLineItemValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    updateLineItemValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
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
    permissions: ["READ_INVOICES", "UPDATE_INVOICES", "DELETE_INVOICES"],
  };
  next();
});

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
  requirePermissions: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

describe("Invoice Line Item Routes Integration Tests", () => {
  let app: express.Express;
  let invoiceLineItemRoutes: any;
  let lineItemRoutes: any;

  beforeAll(async () => {
    // Import routes after mocks are set up
    const routeModule = await import(
      "../../../../src/routes/fahrschule/invoice-line-item-routes.js"
    );
    invoiceLineItemRoutes = routeModule.invoiceLineItemRoutes;
    lineItemRoutes = routeModule.lineItemRoutes;

    // Set up Express app with both route sets
    app = express();
    app.use(express.json());
    // Invoice-based routes (mounted under /invoices/:invoiceId)
    app.use("/api/v1/fahrschule/invoices/:invoiceId", invoiceLineItemRoutes);
    // Direct line item routes
    app.use("/api/v1/fahrschule/line-items", lineItemRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests to get line items", async () => {
      shouldAuthenticate = false;

      await request(app)
        .get("/api/v1/fahrschule/invoices/invoice-123/line-items")
        .expect(401);
    });

    it("should return 401 for unauthenticated requests to create line item", async () => {
      shouldAuthenticate = false;

      await request(app)
        .post("/api/v1/fahrschule/invoices/invoice-123/line-items")
        .send({ description: "Test", amount: 100 })
        .expect(401);
    });

    it("should return 401 for unauthenticated requests to get single line item", async () => {
      shouldAuthenticate = false;

      await request(app)
        .get("/api/v1/fahrschule/line-items/line-item-123")
        .expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetInvoiceLineItemsController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/invoices/invoice-123/line-items")
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /invoices/:invoiceId/line-items", () => {
    it("should get all line items for an invoice", async () => {
      const mockData = [
        {
          id: "line-item-1",
          invoice_id: "invoice-123",
          description: "Driving lesson - Standard",
          quantity: 1,
          unit_price: 50.0,
          total_price: 50.0,
        },
        {
          id: "line-item-2",
          invoice_id: "invoice-123",
          description: "Highway driving lesson",
          quantity: 2,
          unit_price: 60.0,
          total_price: 120.0,
        },
      ];
      mockGetInvoiceLineItemsController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/invoices/invoice-123/line-items")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(mockGetInvoiceLineItemsController).toHaveBeenCalled();
    });

    it("should pass invoiceId parameter correctly", async () => {
      mockGetInvoiceLineItemsController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/invoices/test-invoice-id/line-items")
        .expect(200);

      expect(response.body.params.invoiceId).toBe("test-invoice-id");
    });
  });

  describe("POST /invoices/:invoiceId/line-items", () => {
    it("should create a new line item", async () => {
      const lineItemData = {
        description: "Night driving lesson",
        quantity: 1,
        unit_price: 70.0,
        tax_rate_id: "tax-rate-1",
      };
      const mockCreated = {
        id: "line-item-new",
        invoice_id: "invoice-123",
        ...lineItemData,
        total_price: 70.0,
        created_at: new Date().toISOString(),
      };
      mockCreateInvoiceLineItemController.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: mockCreated });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/invoice-123/line-items")
        .send(lineItemData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.description).toBe("Night driving lesson");
      expect(response.body.data.unit_price).toBe(70.0);
      expect(mockCreateInvoiceLineItemController).toHaveBeenCalled();
    });

    it("should pass invoiceId and body data to controller", async () => {
      mockCreateInvoiceLineItemController.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, params: req.params, body: req.body });
      });

      const lineItemData = {
        description: "Test lesson",
        quantity: 2,
        unit_price: 45.0,
      };

      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/test-invoice/line-items")
        .send(lineItemData)
        .expect(201);

      expect(response.body.params.invoiceId).toBe("test-invoice");
      expect(response.body.body.description).toBe("Test lesson");
      expect(response.body.body.quantity).toBe(2);
    });
  });

  describe("GET /line-items/:id", () => {
    it("should get a single line item", async () => {
      const mockLineItem = {
        id: "line-item-123",
        invoice_id: "invoice-456",
        description: "Practical driving test preparation",
        quantity: 1,
        unit_price: 150.0,
        total_price: 150.0,
        tax_rate: {
          id: "tax-1",
          rate: 19,
          name: "VAT",
        },
      };
      mockGetInvoiceLineItemController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockLineItem });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/line-items/line-item-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("line-item-123");
      expect(response.body.data.description).toBe("Practical driving test preparation");
      expect(mockGetInvoiceLineItemController).toHaveBeenCalled();
    });

    it("should pass id parameter correctly", async () => {
      mockGetInvoiceLineItemController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/line-items/test-line-item-id")
        .expect(200);

      expect(response.body.params.id).toBe("test-line-item-id");
    });
  });

  describe("PUT /line-items/:id", () => {
    it("should update a line item", async () => {
      const updateData = {
        description: "Updated description",
        quantity: 3,
        unit_price: 55.0,
      };
      mockUpdateInvoiceLineItemController.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            id: "line-item-123",
            ...updateData,
            total_price: 165.0,
          },
        });
      });

      const response = await request(app)
        .put("/api/v1/fahrschule/line-items/line-item-123")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.description).toBe("Updated description");
      expect(response.body.data.quantity).toBe(3);
      expect(response.body.data.total_price).toBe(165.0);
      expect(mockUpdateInvoiceLineItemController).toHaveBeenCalled();
    });

    it("should update only specified fields", async () => {
      const updateData = { unit_price: 75.0 };
      mockUpdateInvoiceLineItemController.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            id: "line-item-123",
            description: "Original description",
            quantity: 1,
            unit_price: 75.0,
          },
        });
      });

      const response = await request(app)
        .put("/api/v1/fahrschule/line-items/line-item-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.unit_price).toBe(75.0);
    });
  });

  describe("DELETE /line-items/:id", () => {
    it("should delete a line item", async () => {
      mockDeleteInvoiceLineItemController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "Line item deleted successfully" });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/line-items/line-item-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe("Line item deleted successfully");
      expect(mockDeleteInvoiceLineItemController).toHaveBeenCalled();
    });

    it("should pass id parameter correctly", async () => {
      mockDeleteInvoiceLineItemController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/line-items/test-delete-id")
        .expect(200);

      expect(response.body.params.id).toBe("test-delete-id");
    });
  });

  describe("Line Item Data Validation", () => {
    it("should accept line item with all fields", async () => {
      const fullLineItem = {
        description: "Complete lesson package",
        quantity: 10,
        unit_price: 45.0,
        tax_rate_id: "tax-1",
        discount: 10,
        notes: "Special package discount applied",
      };
      mockCreateInvoiceLineItemController.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, body: req.body });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/invoice-123/line-items")
        .send(fullLineItem)
        .expect(201);

      expect(response.body.body.quantity).toBe(10);
      expect(response.body.body.unit_price).toBe(45.0);
      expect(response.body.body.discount).toBe(10);
    });

    it("should handle decimal prices correctly", async () => {
      mockCreateInvoiceLineItemController.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: {
            unit_price: 49.99,
            total_price: 99.98,
          },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/invoice-123/line-items")
        .send({
          description: "Lesson",
          quantity: 2,
          unit_price: 49.99,
        })
        .expect(201);

      expect(response.body.data.unit_price).toBe(49.99);
      expect(response.body.data.total_price).toBe(99.98);
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetInvoiceLineItemsController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/invoices/invoice-123/line-items")
        .expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app)
        .get("/api/v1/fahrschule/invoices/invoice-123/line-items")
        .expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });
});
