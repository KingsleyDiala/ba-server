/**
 * Invoice Routes Integration Tests
 *
 * Tests the standalone invoice API endpoints for:
 * - Invoice CRUD operations
 * - Invoice status transitions (send, mark paid, void)
 * - PDF generation
 * - Payment processing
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

// Mock invoice controllers
const mockGetInvoices = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: [], total: 0 })
);
const mockGetInvoice = jest.fn((req: any, res: any) => res.json({ success: true, data: null }));
const mockGetInvoicePdf = jest.fn((req: any, res: any) =>
  res.setHeader("Content-Type", "application/pdf").send(Buffer.from("PDF"))
);
const mockCreateInvoice = jest.fn((req: any, res: any) =>
  res.status(201).json({ success: true })
);
const mockUpdateInvoice = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockSendInvoice = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockMarkInvoicePaid = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockVoidInvoice = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDeleteInvoices = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetInvoiceStats = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));

jest.unstable_mockModule(
  "../../../../src/controllers/standalone/standalone-invoice-controller.js",
  () => ({
    __esModule: true,
    getInvoicesController: mockGetInvoices,
    getInvoiceController: mockGetInvoice,
    getInvoicePdfController: mockGetInvoicePdf,
    createInvoiceController: mockCreateInvoice,
    updateInvoiceController: mockUpdateInvoice,
    sendInvoiceController: mockSendInvoice,
    markInvoicePaidController: mockMarkInvoicePaid,
    voidInvoiceController: mockVoidInvoice,
    deleteInvoicesController: mockDeleteInvoices,
    getInvoiceStatsController: mockGetInvoiceStats,
  })
);

// Mock payment controllers
const mockCreateStripePaymentLink = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: { url: "https://checkout.stripe.com/xxx" } })
);
const mockCreatePayPalOrder = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: { id: "paypal-order-id", approve_url: "https://paypal.com/xxx" } })
);
const mockCapturePayPalOrder = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);
const mockGetPayPalOrderStatus = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);
const mockRecordPayment = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetPaymentStatus = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockGetPaymentLink = jest.fn((req: any, res: any) => res.json({ success: true, data: null }));

jest.unstable_mockModule(
  "../../../../src/controllers/standalone/standalone-payment-controller.js",
  () => ({
    __esModule: true,
    createStripePaymentLinkController: mockCreateStripePaymentLink,
    createPayPalOrderController: mockCreatePayPalOrder,
    capturePayPalOrderController: mockCapturePayPalOrder,
    getPayPalOrderStatusController: mockGetPayPalOrderStatus,
    recordPaymentController: mockRecordPayment,
    getPaymentStatusController: mockGetPaymentStatus,
    getPaymentLinkController: mockGetPaymentLink,
  })
);

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/validateExactFields.js",
  () => ({
    __esModule: true,
    default: jest.fn(() => (req: any, res: any, next: any) => next()),
  })
);

jest.unstable_mockModule(
  "../../../../src/middleware/validators/standalone/invoice-validation.js",
  () => ({
    __esModule: true,
    createInvoiceValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    updateInvoiceValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    sendInvoiceValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    markPaidValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    voidInvoiceValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    deleteInvoicesValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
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

describe("Invoice Routes Integration Tests", () => {
  let app: express.Express;
  let invoiceRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import("../../../../src/routes/standalone/invoice-routes.js");
    invoiceRoutes = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/standalone/invoices", invoiceRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/standalone/invoices").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetInvoices.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], total: 0 });
      });

      const response = await request(app).get("/api/v1/standalone/invoices").expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /invoices", () => {
    it("should get all invoices for a business", async () => {
      const mockInvoiceData = [
        {
          id: "invoice-1",
          invoice_number_formatted: "INV-2024-00001",
          customer_name: "Test Customer",
          total_amount: 150.0,
          status: "DRAFT",
        },
        {
          id: "invoice-2",
          invoice_number_formatted: "INV-2024-00002",
          customer_name: "Another Customer",
          total_amount: 250.0,
          status: "SENT",
        },
      ];
      mockGetInvoices.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockInvoiceData, total: 2 });
      });

      const response = await request(app)
        .get("/api/v1/standalone/invoices?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(response.body.total).toBe(2);
      expect(mockGetInvoices).toHaveBeenCalled();
    });

    it("should support filtering by status", async () => {
      mockGetInvoices.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], total: 0, query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/standalone/invoices?business_id=business-123&status=PAID")
        .expect(200);

      expect(response.body.query.status).toBe("PAID");
    });

    it("should support filtering by customer_id", async () => {
      mockGetInvoices.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], total: 0, query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/standalone/invoices?business_id=business-123&customer_id=customer-123")
        .expect(200);

      expect(response.body.query.customer_id).toBe("customer-123");
    });

    it("should support search", async () => {
      mockGetInvoices.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], total: 0, query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/standalone/invoices?business_id=business-123&search=test")
        .expect(200);

      expect(response.body.query.search).toBe("test");
    });

    it("should support date range filtering", async () => {
      mockGetInvoices.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], total: 0, query: req.query });
      });

      const response = await request(app)
        .get(
          "/api/v1/standalone/invoices?business_id=business-123&from_date=2024-01-01&to_date=2024-12-31"
        )
        .expect(200);

      expect(response.body.query.from_date).toBe("2024-01-01");
      expect(response.body.query.to_date).toBe("2024-12-31");
    });

    it("should support pagination", async () => {
      mockGetInvoices.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], total: 50, query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/standalone/invoices?business_id=business-123&limit=10&offset=20")
        .expect(200);

      expect(response.body.query.limit).toBe("10");
      expect(response.body.query.offset).toBe("20");
    });
  });

  describe("GET /invoices/stats", () => {
    it("should get invoice statistics", async () => {
      const mockStats = {
        total_invoices: 100,
        total_revenue: 50000.0,
        unpaid_amount: 5000.0,
        overdue_count: 5,
        by_status: {
          DRAFT: 10,
          SENT: 20,
          PAID: 60,
          OVERDUE: 5,
          VOIDED: 5,
        },
      };
      mockGetInvoiceStats.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockStats });
      });

      const response = await request(app)
        .get("/api/v1/standalone/invoices/stats?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.total_invoices).toBe(100);
      expect(response.body.data.total_revenue).toBe(50000.0);
      expect(mockGetInvoiceStats).toHaveBeenCalled();
    });
  });

  describe("GET /invoices/:id", () => {
    it("should get a single invoice by ID", async () => {
      const mockInvoice = {
        id: "invoice-123",
        invoice_number_formatted: "INV-2024-00001",
        business_id: "business-123",
        customer: {
          id: "customer-123",
          name: "Test Customer",
          email: "test@example.com",
        },
        line_items: [
          { description: "Service A", quantity: 1, unit_price: 100.0, total: 100.0 },
        ],
        subtotal: 100.0,
        tax_amount: 19.0,
        total_amount: 119.0,
        status: "DRAFT",
      };
      mockGetInvoice.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockInvoice });
      });

      const response = await request(app)
        .get("/api/v1/standalone/invoices/invoice-123?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("invoice-123");
      expect(response.body.data.total_amount).toBe(119.0);
      expect(mockGetInvoice).toHaveBeenCalled();
    });

    it("should return 404 when invoice not found", async () => {
      mockGetInvoice.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Invoice not found" });
      });

      const response = await request(app)
        .get("/api/v1/standalone/invoices/non-existent?business_id=business-123")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("GET /invoices/:id/pdf", () => {
    it("should generate and download invoice PDF", async () => {
      const pdfBuffer = Buffer.from("PDF content");
      mockGetInvoicePdf.mockImplementation((req: any, res: any) => {
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", 'attachment; filename="Rechnung-INV-2024-00001.pdf"');
        res.send(pdfBuffer);
      });

      const response = await request(app)
        .get("/api/v1/standalone/invoices/invoice-123/pdf?business_id=business-123")
        .expect(200);

      expect(response.header["content-type"]).toBe("application/pdf");
      expect(mockGetInvoicePdf).toHaveBeenCalled();
    });

    it("should return 404 when invoice not found", async () => {
      mockGetInvoicePdf.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Invoice not found" });
      });

      await request(app)
        .get("/api/v1/standalone/invoices/non-existent/pdf?business_id=business-123")
        .expect(404);
    });
  });

  describe("POST /invoices", () => {
    it("should create a new invoice", async () => {
      const invoiceData = {
        business_id: "business-123",
        customer_id: "customer-123",
        invoice_type: "INVOICE",
        issue_date: "2024-01-15",
        due_date: "2024-02-15",
        line_items: [
          { description: "Service A", quantity: 2, unit_price: 50.0 },
        ],
      };

      const mockCreated = {
        id: "invoice-new",
        invoice_number_formatted: "INV-2024-00001",
        ...invoiceData,
        subtotal: 100.0,
        tax_amount: 19.0,
        total_amount: 119.0,
        status: "DRAFT",
      };
      mockCreateInvoice.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: mockCreated });
      });

      const response = await request(app)
        .post("/api/v1/standalone/invoices")
        .send(invoiceData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.invoice_number_formatted).toBe("INV-2024-00001");
      expect(mockCreateInvoice).toHaveBeenCalled();
    });

    it("should return 400 when required fields are missing", async () => {
      mockCreateInvoice.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "business_id is required" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/invoices")
        .send({ customer_id: "customer-123" })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("PATCH /invoices/:id", () => {
    it("should update an invoice", async () => {
      const updateData = {
        business_id: "business-123",
        due_date: "2024-03-15",
        notes: "Updated notes",
      };
      mockUpdateInvoice.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "invoice-123", ...updateData } });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/invoices/invoice-123")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.notes).toBe("Updated notes");
      expect(mockUpdateInvoice).toHaveBeenCalled();
    });

    it("should return 400 when trying to update sent invoice", async () => {
      mockUpdateInvoice.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "Cannot update sent invoice" });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/invoices/invoice-123")
        .send({ business_id: "business-123", notes: "Updated" })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /invoices/:id/send", () => {
    it("should send an invoice", async () => {
      const mockSentInvoice = {
        id: "invoice-123",
        status: "SENT",
        sent_at: new Date().toISOString(),
      };
      mockSendInvoice.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockSentInvoice, message: "Invoice sent successfully" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/invoices/invoice-123/send")
        .send({ business_id: "business-123" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("SENT");
      expect(mockSendInvoice).toHaveBeenCalled();
    });

    it("should send to custom email address", async () => {
      mockSendInvoice.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { status: "SENT" }, body: req.body });
      });

      const response = await request(app)
        .post("/api/v1/standalone/invoices/invoice-123/send")
        .send({ business_id: "business-123", email: "custom@example.com" })
        .expect(200);

      expect(response.body.body.email).toBe("custom@example.com");
    });

    it("should return 400 when invoice already sent", async () => {
      mockSendInvoice.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "Invoice already sent" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/invoices/invoice-123/send")
        .send({ business_id: "business-123" })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /invoices/:id/mark-paid", () => {
    it("should mark invoice as paid", async () => {
      const mockPaidInvoice = {
        id: "invoice-123",
        status: "PAID",
        paid_at: new Date().toISOString(),
        payment_method: "bank_transfer",
        payment_reference: "REF-123456",
      };
      mockMarkInvoicePaid.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockPaidInvoice });
      });

      const response = await request(app)
        .post("/api/v1/standalone/invoices/invoice-123/mark-paid")
        .send({
          business_id: "business-123",
          payment_method: "bank_transfer",
          payment_reference: "REF-123456",
          amount: 119.0,
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("PAID");
      expect(mockMarkInvoicePaid).toHaveBeenCalled();
    });

    it("should return 400 when invoice is voided", async () => {
      mockMarkInvoicePaid.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "Cannot mark voided invoice as paid" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/invoices/invoice-123/mark-paid")
        .send({ business_id: "business-123", amount: 100 })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /invoices/:id/void", () => {
    it("should void an invoice", async () => {
      const mockVoidedInvoice = {
        id: "invoice-123",
        status: "VOIDED",
        voided_at: new Date().toISOString(),
        void_reason: "Customer cancelled",
      };
      mockVoidInvoice.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockVoidedInvoice });
      });

      const response = await request(app)
        .post("/api/v1/standalone/invoices/invoice-123/void")
        .send({ business_id: "business-123", reason: "Customer cancelled" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("VOIDED");
      expect(mockVoidInvoice).toHaveBeenCalled();
    });

    it("should return 400 when invoice already paid", async () => {
      mockVoidInvoice.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "Cannot void paid invoice" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/invoices/invoice-123/void")
        .send({ business_id: "business-123", reason: "Test" })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("DELETE /invoices", () => {
    it("should soft delete multiple invoices", async () => {
      mockDeleteInvoices.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { count: 2 } });
      });

      const response = await request(app)
        .delete("/api/v1/standalone/invoices")
        .send({ business_id: "business-123", ids: ["invoice-1", "invoice-2"] })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.count).toBe(2);
      expect(mockDeleteInvoices).toHaveBeenCalled();
    });

    it("should return 400 when trying to delete sent invoices", async () => {
      mockDeleteInvoices.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "Cannot delete sent invoices" });
      });

      const response = await request(app)
        .delete("/api/v1/standalone/invoices")
        .send({ business_id: "business-123", ids: ["invoice-1"] })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("Payment Routes", () => {
    describe("GET /invoices/:id/payment-status", () => {
      it("should get payment status for an invoice", async () => {
        const mockStatus = {
          invoice_id: "invoice-123",
          status: "PENDING",
          amount_due: 119.0,
          amount_paid: 0,
        };
        mockGetPaymentStatus.mockImplementation((req: any, res: any) => {
          res.json({ success: true, data: mockStatus });
        });

        const response = await request(app)
          .get("/api/v1/standalone/invoices/invoice-123/payment-status?business_id=business-123")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data.status).toBe("PENDING");
        expect(mockGetPaymentStatus).toHaveBeenCalled();
      });
    });

    describe("GET /invoices/:id/payment-link", () => {
      it("should get active payment link", async () => {
        const mockLink = {
          url: "https://checkout.stripe.com/xxx",
          expires_at: "2024-01-20T00:00:00Z",
          provider: "stripe",
        };
        mockGetPaymentLink.mockImplementation((req: any, res: any) => {
          res.json({ success: true, data: mockLink });
        });

        const response = await request(app)
          .get("/api/v1/standalone/invoices/invoice-123/payment-link?business_id=business-123")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data.url).toBeDefined();
        expect(mockGetPaymentLink).toHaveBeenCalled();
      });

      it("should return null when no active link exists", async () => {
        mockGetPaymentLink.mockImplementation((req: any, res: any) => {
          res.json({ success: true, data: null });
        });

        const response = await request(app)
          .get("/api/v1/standalone/invoices/invoice-123/payment-link?business_id=business-123")
          .expect(200);

        expect(response.body.data).toBeNull();
      });
    });

    describe("POST /invoices/:id/stripe/create-link", () => {
      it("should create Stripe payment link", async () => {
        const mockPaymentLink = {
          url: "https://checkout.stripe.com/pay/xxx",
          expires_at: "2024-01-20T00:00:00Z",
        };
        mockCreateStripePaymentLink.mockImplementation((req: any, res: any) => {
          res.json({ success: true, data: mockPaymentLink });
        });

        const response = await request(app)
          .post("/api/v1/standalone/invoices/invoice-123/stripe/create-link")
          .send({
            business_id: "business-123",
            success_url: "https://example.com/success",
            cancel_url: "https://example.com/cancel",
          })
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data.url).toBeDefined();
        expect(mockCreateStripePaymentLink).toHaveBeenCalled();
      });

      it("should return 400 when Stripe is not enabled", async () => {
        mockCreateStripePaymentLink.mockImplementation((req: any, res: any) => {
          res.status(400).json({ success: false, message: "Stripe payments not enabled" });
        });

        const response = await request(app)
          .post("/api/v1/standalone/invoices/invoice-123/stripe/create-link")
          .send({ business_id: "business-123" })
          .expect(400);

        expect(response.body.success).toBe(false);
      });
    });

    describe("POST /invoices/:id/paypal/create-order", () => {
      it("should create PayPal order", async () => {
        const mockOrder = {
          id: "paypal-order-123",
          approve_url: "https://www.paypal.com/checkoutnow?token=xxx",
        };
        mockCreatePayPalOrder.mockImplementation((req: any, res: any) => {
          res.json({ success: true, data: mockOrder });
        });

        const response = await request(app)
          .post("/api/v1/standalone/invoices/invoice-123/paypal/create-order")
          .send({
            business_id: "business-123",
            return_url: "https://example.com/success",
            cancel_url: "https://example.com/cancel",
          })
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data.approve_url).toBeDefined();
        expect(mockCreatePayPalOrder).toHaveBeenCalled();
      });
    });

    describe("POST /invoices/paypal/capture/:orderId", () => {
      it("should capture PayPal order", async () => {
        const mockCapture = {
          status: "COMPLETED",
          capture_id: "capture-123",
        };
        mockCapturePayPalOrder.mockImplementation((req: any, res: any) => {
          res.json({ success: true, data: mockCapture });
        });

        const response = await request(app)
          .post("/api/v1/standalone/invoices/paypal/capture/paypal-order-123")
          .send({ business_id: "business-123" })
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data.status).toBe("COMPLETED");
        expect(mockCapturePayPalOrder).toHaveBeenCalled();
      });
    });

    describe("GET /invoices/paypal/status/:orderId", () => {
      it("should get PayPal order status", async () => {
        const mockStatus = {
          order_id: "paypal-order-123",
          status: "APPROVED",
        };
        mockGetPayPalOrderStatus.mockImplementation((req: any, res: any) => {
          res.json({ success: true, data: mockStatus });
        });

        const response = await request(app)
          .get(
            "/api/v1/standalone/invoices/paypal/status/paypal-order-123?business_id=business-123"
          )
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data.status).toBe("APPROVED");
        expect(mockGetPayPalOrderStatus).toHaveBeenCalled();
      });
    });

    describe("POST /invoices/:id/record-payment", () => {
      it("should record a manual payment", async () => {
        const mockPayment = {
          id: "payment-123",
          invoice_id: "invoice-123",
          amount: 119.0,
          payment_method: "bank_transfer",
          payment_reference: "REF-123456",
        };
        mockRecordPayment.mockImplementation((req: any, res: any) => {
          res.json({ success: true, data: mockPayment });
        });

        const response = await request(app)
          .post("/api/v1/standalone/invoices/invoice-123/record-payment")
          .send({
            business_id: "business-123",
            amount: 119.0,
            payment_method: "bank_transfer",
            payment_reference: "REF-123456",
          })
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data.amount).toBe(119.0);
        expect(mockRecordPayment).toHaveBeenCalled();
      });
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetInvoices.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [],
          total: 0,
        });
      });

      const response = await request(app)
        .get("/api/v1/standalone/invoices?business_id=business-123")
        .expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app).get("/api/v1/standalone/invoices").expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });
});
