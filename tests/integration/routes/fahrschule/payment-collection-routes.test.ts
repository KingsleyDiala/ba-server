/**
 * Payment Collection Routes Integration Tests
 *
 * Tests the payment collection API endpoints for:
 * - Getting payment collection settings
 * - Getting payer info (wizard step 1)
 * - Getting unpaid invoices (wizard step 2)
 * - Getting advance payment preview (Smart Top-Up)
 * - Listing and getting payment records
 * - Processing payments
 * - Voiding payments
 * - Getting receipt PDFs
 * - Regenerating receipts (admin)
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

// Mock payment collection controllers
const mockGetPaymentCollectionSettingsController = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);
const mockGetPayerInfoController = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);
const mockGetUnpaidInvoicesController = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: [] })
);
const mockGetAdvancePaymentPreviewController = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);
const mockListPaymentRecordsController = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: [], pagination: {} })
);
const mockGetPaymentRecordController = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);
const mockGetPaymentReceiptPDFController = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);
const mockProcessPaymentController = jest.fn((req: any, res: any) =>
  res.status(201).json({ success: true, data: {} })
);
const mockVoidPaymentController = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);
const mockRegeneratePaymentReceiptsController = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);

jest.unstable_mockModule(
  "../../../../src/controllers/fahrschule/paymentCollectionController.js",
  () => ({
    __esModule: true,
    getPaymentCollectionSettingsController: mockGetPaymentCollectionSettingsController,
    getPayerInfoController: mockGetPayerInfoController,
    getUnpaidInvoicesController: mockGetUnpaidInvoicesController,
    getAdvancePaymentPreviewController: mockGetAdvancePaymentPreviewController,
    listPaymentRecordsController: mockListPaymentRecordsController,
    getPaymentRecordController: mockGetPaymentRecordController,
    getPaymentReceiptPDFController: mockGetPaymentReceiptPDFController,
    processPaymentController: mockProcessPaymentController,
    voidPaymentController: mockVoidPaymentController,
    regeneratePaymentReceiptsController: mockRegeneratePaymentReceiptsController,
  })
);

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/paymentCollectionValidationMiddleware.js",
  () => ({
    __esModule: true,
    processPaymentValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    voidPaymentValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    getPayerInfoValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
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
    permissions: ["READ_INVOICES", "UPDATE_INVOICES", "DELETE_INVOICES"],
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

describe("Payment Collection Routes Integration Tests", () => {
  let app: express.Express;
  let paymentCollectionRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import(
      "../../../../src/routes/fahrschule/paymentCollectionRoutes.js"
    );
    paymentCollectionRoutes = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/payment-collection", paymentCollectionRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
    shouldAllowPermissions = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;

      await request(app)
        .get("/api/v1/fahrschule/payment-collection/settings")
        .expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetPaymentCollectionSettingsController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: {} });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/payment-collection/settings")
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /payment-collection/settings", () => {
    it("should get payment collection settings", async () => {
      const mockSettings = {
        default_payment_method: "CASH",
        allow_partial_payments: true,
        receipt_template: "default",
        auto_apply_credit: true,
      };
      mockGetPaymentCollectionSettingsController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockSettings });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/payment-collection/settings")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.default_payment_method).toBe("CASH");
      expect(response.body.data.allow_partial_payments).toBe(true);
      expect(mockGetPaymentCollectionSettingsController).toHaveBeenCalled();
    });

    it("should return 403 without READ_INVOICES permission", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .get("/api/v1/fahrschule/payment-collection/settings")
        .expect(403);
    });
  });

  describe("GET /payment-collection/payers/:type/:id", () => {
    it("should get payer info for student", async () => {
      const mockPayerInfo = {
        id: "student-123",
        type: "student",
        name: "Max Mustermann",
        email: "max@example.com",
        credit_balance: 150.0,
        total_outstanding: 450.0,
      };
      mockGetPayerInfoController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockPayerInfo });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/payment-collection/payers/student/student-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.type).toBe("student");
      expect(response.body.data.credit_balance).toBe(150.0);
      expect(mockGetPayerInfoController).toHaveBeenCalled();
    });

    it("should get payer info for benefactor", async () => {
      const mockPayerInfo = {
        id: "benefactor-456",
        type: "benefactor",
        name: "Firma GmbH",
        email: "billing@firma.de",
        credit_balance: 0,
        total_outstanding: 1200.0,
      };
      mockGetPayerInfoController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockPayerInfo });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/payment-collection/payers/benefactor/benefactor-456")
        .expect(200);

      expect(response.body.data.type).toBe("benefactor");
    });

    it("should pass type and id parameters correctly", async () => {
      mockGetPayerInfoController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/payment-collection/payers/student/test-id")
        .expect(200);

      expect(response.body.params.type).toBe("student");
      expect(response.body.params.id).toBe("test-id");
    });
  });

  describe("GET /payment-collection/invoices/:type/:id", () => {
    it("should get unpaid invoices for payer", async () => {
      const mockInvoices = [
        {
          id: "invoice-1",
          invoice_number: "INV-2024-001",
          amount: 250.0,
          amount_due: 250.0,
          due_date: "2024-02-15",
          status: "SENT",
        },
        {
          id: "invoice-2",
          invoice_number: "INV-2024-002",
          amount: 200.0,
          amount_due: 100.0,
          due_date: "2024-02-20",
          status: "PARTIALLY_PAID",
        },
      ];
      mockGetUnpaidInvoicesController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockInvoices });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/payment-collection/invoices/student/student-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(mockGetUnpaidInvoicesController).toHaveBeenCalled();
    });
  });

  describe("GET /payment-collection/preview/:type/:id", () => {
    it("should get advance payment preview", async () => {
      const mockPreview = {
        amount: 500.0,
        allocations: [
          { invoice_id: "invoice-1", amount: 250.0 },
          { invoice_id: "invoice-2", amount: 100.0 },
        ],
        remaining_credit: 150.0,
        total_applied: 350.0,
      };
      mockGetAdvancePaymentPreviewController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockPreview });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/payment-collection/preview/student/student-123?amount=500")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.amount).toBe(500.0);
      expect(response.body.data.allocations).toHaveLength(2);
      expect(mockGetAdvancePaymentPreviewController).toHaveBeenCalled();
    });
  });

  describe("GET /payment-collection", () => {
    it("should list payment records with pagination", async () => {
      const mockRecords = [
        {
          id: "payment-1",
          amount: 250.0,
          payment_method: "CASH",
          created_at: "2024-01-15T10:00:00Z",
        },
        {
          id: "payment-2",
          amount: 150.0,
          payment_method: "CARD",
          created_at: "2024-01-14T14:30:00Z",
        },
      ];
      mockListPaymentRecordsController.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: mockRecords,
          pagination: { page: 1, limit: 10, total: 2 },
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/payment-collection")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(response.body.pagination).toBeDefined();
      expect(mockListPaymentRecordsController).toHaveBeenCalled();
    });

    it("should support pagination query parameters", async () => {
      mockListPaymentRecordsController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/payment-collection?page=2&limit=20")
        .expect(200);

      expect(response.body.query.page).toBe("2");
      expect(response.body.query.limit).toBe("20");
    });
  });

  describe("GET /payment-collection/:paymentId", () => {
    it("should get a single payment record", async () => {
      const mockRecord = {
        id: "payment-123",
        amount: 350.0,
        payment_method: "BANK_TRANSFER",
        payer_type: "student",
        payer_id: "student-456",
        receipt_number: "REC-2024-001",
        created_at: "2024-01-15T10:00:00Z",
        allocations: [{ invoice_id: "inv-1", amount: 350.0 }],
      };
      mockGetPaymentRecordController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockRecord });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/payment-collection/payment-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("payment-123");
      expect(response.body.data.receipt_number).toBe("REC-2024-001");
      expect(mockGetPaymentRecordController).toHaveBeenCalled();
    });

    it("should pass paymentId parameter correctly", async () => {
      mockGetPaymentRecordController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/payment-collection/test-payment-id")
        .expect(200);

      expect(response.body.params.paymentId).toBe("test-payment-id");
    });
  });

  describe("GET /payment-collection/:paymentId/receipt-pdf", () => {
    it("should get receipt PDF", async () => {
      mockGetPaymentReceiptPDFController.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            url: "https://s3.example.com/receipts/payment-123.pdf",
          },
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/payment-collection/payment-123/receipt-pdf")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.url).toContain("payment-123.pdf");
      expect(mockGetPaymentReceiptPDFController).toHaveBeenCalled();
    });
  });

  describe("POST /payment-collection/process", () => {
    it("should process a payment", async () => {
      const paymentData = {
        payer_type: "student",
        payer_id: "student-123",
        amount: 250.0,
        payment_method: "CASH",
        allocations: [{ invoice_id: "invoice-1", amount: 250.0 }],
      };
      const mockCreated = {
        id: "payment-new",
        ...paymentData,
        receipt_number: "REC-2024-002",
        created_at: new Date().toISOString(),
      };
      mockProcessPaymentController.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: mockCreated });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/payment-collection/process")
        .send(paymentData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.amount).toBe(250.0);
      expect(response.body.data.receipt_number).toBe("REC-2024-002");
      expect(mockProcessPaymentController).toHaveBeenCalled();
    });

    it("should return 403 without UPDATE_INVOICES permission", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .post("/api/v1/fahrschule/payment-collection/process")
        .send({ amount: 100 })
        .expect(403);
    });
  });

  describe("POST /payment-collection/:paymentId/void", () => {
    it("should void a payment", async () => {
      const voidData = { reason: "Customer request" };
      mockVoidPaymentController.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            id: "payment-123",
            status: "VOIDED",
            voided_at: new Date().toISOString(),
            void_reason: "Customer request",
          },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/payment-collection/payment-123/void")
        .send(voidData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("VOIDED");
      expect(response.body.data.void_reason).toBe("Customer request");
      expect(mockVoidPaymentController).toHaveBeenCalled();
    });

    it("should return 403 without DELETE_INVOICES permission", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .post("/api/v1/fahrschule/payment-collection/payment-123/void")
        .send({ reason: "Test" })
        .expect(403);
    });
  });

  describe("POST /payment-collection/admin/regenerate-receipts", () => {
    it("should regenerate payment receipts", async () => {
      mockRegeneratePaymentReceiptsController.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            processed: 15,
            regenerated: 15,
            failed: 0,
          },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/payment-collection/admin/regenerate-receipts")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.regenerated).toBe(15);
      expect(mockRegeneratePaymentReceiptsController).toHaveBeenCalled();
    });

    it("should return 403 without UPDATE_INVOICES permission", async () => {
      shouldAllowPermissions = false;

      await request(app)
        .post("/api/v1/fahrschule/payment-collection/admin/regenerate-receipts")
        .expect(403);
    });
  });

  describe("Payment Methods", () => {
    it("should accept CASH payment method", async () => {
      mockProcessPaymentController.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, body: req.body });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/payment-collection/process")
        .send({ payment_method: "CASH", amount: 100 })
        .expect(201);

      expect(response.body.body.payment_method).toBe("CASH");
    });

    it("should accept CARD payment method", async () => {
      mockProcessPaymentController.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, body: req.body });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/payment-collection/process")
        .send({ payment_method: "CARD", amount: 100 })
        .expect(201);

      expect(response.body.body.payment_method).toBe("CARD");
    });

    it("should accept BANK_TRANSFER payment method", async () => {
      mockProcessPaymentController.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, body: req.body });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/payment-collection/process")
        .send({ payment_method: "BANK_TRANSFER", amount: 100 })
        .expect(201);

      expect(response.body.body.payment_method).toBe("BANK_TRANSFER");
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockListPaymentRecordsController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], pagination: {} });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/payment-collection")
        .expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app)
        .get("/api/v1/fahrschule/payment-collection")
        .expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });
});
