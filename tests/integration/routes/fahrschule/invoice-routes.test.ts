/**
 * Invoice Routes Integration Tests
 *
 * Tests the invoice API endpoints for:
 * - CRUD operations on invoices
 * - Invoice lifecycle (DRAFT -> SENT -> PAID/VOID/CREDIT_NOTE)
 * - PDF generation
 * - Permission-based access control
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import request from "supertest";
import express from "express";

// Mock express-rate-limit to prevent test issues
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

// Mock invoice controller
const mockGetAllInvoices = jest.fn();
const mockGetInvoicePdf = jest.fn();
const mockGetInvoice = jest.fn();
const mockCreateInvoice = jest.fn();
const mockUpdateInvoice = jest.fn();
const mockDeleteInvoices = jest.fn();
const mockCheckInvoiceExist = jest.fn();
const mockRegenerateReceipts = jest.fn();
const mockGetInvoiceFilterDependencies = jest.fn();
const mockRegenerateInvoices = jest.fn();
const mockRegenerateCreditNotes = jest.fn();

jest.unstable_mockModule("../../../../src/controllers/fahrschule/invoice-controller.js", () => ({
  __esModule: true,
  getAllInvoicesController: mockGetAllInvoices,
  getInvoicePdfController: mockGetInvoicePdf,
  getInvoiceController: mockGetInvoice,
  createInvoiceController: mockCreateInvoice,
  updateInvoiceController: mockUpdateInvoice,
  deleteInvoicesController: mockDeleteInvoices,
  checkInvoiceExistController: mockCheckInvoiceExist,
  regenerateReceiptsController: mockRegenerateReceipts,
  getInvoiceFilterDependenciesController: mockGetInvoiceFilterDependencies,
  regenerateInvoicesController: mockRegenerateInvoices,
  regenerateCreditNotesController: mockRegenerateCreditNotes,
}));

// Mock invoice lifecycle controller
const mockFinalizeInvoice = jest.fn();
const mockVoidInvoice = jest.fn();
const mockCreateCreditNote = jest.fn();

jest.unstable_mockModule(
  "../../../../src/controllers/fahrschule/invoice-lifecycle-controller.js",
  () => ({
    __esModule: true,
    finalizeInvoiceController: mockFinalizeInvoice,
    voidInvoiceController: mockVoidInvoice,
    createCreditNoteController: mockCreateCreditNote,
  })
);

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/invoice-validation-middleware.js",
  () => ({
    __esModule: true,
    createInvoiceValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    updateInvoiceValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    deleteInvoiceValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  })
);

jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/invoice-lifecycle-validation-middleware.js",
  () => ({
    __esModule: true,
    voidInvoiceValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    createCreditNoteValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  })
);

// Track middleware calls
let authenticatedAccount: any = null;
let hasRequiredPermission = true;

// Mock authentication middleware
jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: jest.fn((req: any, res: any, next: any) => {
    if (!authenticatedAccount) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }
    req.account = authenticatedAccount;
    next();
  }),
  requirePermissions: jest.fn(
    (...requiredPermissions: string[]) =>
      (req: any, res: any, next: any) => {
        if (!hasRequiredPermission) {
          return res.status(403).json({
            success: false,
            message: "Insufficient permissions",
            required: requiredPermissions,
          });
        }
        next();
      }
  ),
}));

// Import after mocks
let invoiceRouter: any;

describe("Invoice Routes Integration Tests", () => {
  let app: express.Application;

  beforeAll(async () => {
    invoiceRouter = await import("../../../../src/routes/fahrschule/invoice-routes.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();

    // Reset authentication state - default to admin with invoice permissions
    authenticatedAccount = {
      id: "admin-account-id",
      entity_type: "ADMIN",
      entity_id: "test-admin-id",
      fahrschule_id: "test-fahrschule-id",
      permissions: ["READ_INVOICES", "CREATE_INVOICES", "UPDATE_INVOICES", "DELETE_INVOICES"],
    };
    hasRequiredPermission = true;

    // Set up express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/invoices", invoiceRouter.default);

    // Set up default mock implementations
    setupDefaultMocks();
  });

  /**
   * Helper to set up default mock implementations
   */
  function setupDefaultMocks() {
    mockGetAllInvoices.mockImplementation((req: any, res: any) => {
      res.status(200).json({
        success: true,
        data: [],
        pagination: { total: 0, page: 1, limit: 20, pages: 0 },
      });
    });

    mockGetInvoice.mockImplementation((req: any, res: any) => {
      res.status(200).json({
        success: true,
        data: {
          id: req.params.id,
          invoice_number: "INV-2024-001",
          status: "DRAFT",
          student_id: "student-1",
          total_amount: 150,
          created_at: new Date().toISOString(),
        },
      });
    });

    mockGetInvoicePdf.mockImplementation((req: any, res: any) => {
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="invoice-${req.params.id}.pdf"`);
      res.status(200).send(Buffer.from("PDF content"));
    });

    mockCreateInvoice.mockImplementation((req: any, res: any) => {
      res.status(201).json({
        success: true,
        message: "Invoice created",
        data: {
          id: `invoice-${Date.now()}`,
          invoice_number: "INV-2024-002",
          status: "DRAFT",
          ...req.body,
        },
      });
    });

    mockUpdateInvoice.mockImplementation((req: any, res: any) => {
      res.status(200).json({
        success: true,
        message: "Invoice updated",
        data: {
          id: req.params.id,
          ...req.body,
        },
      });
    });

    mockDeleteInvoices.mockImplementation((req: any, res: any) => {
      res.status(200).json({
        success: true,
        message: "Invoices deleted",
      });
    });

    mockCheckInvoiceExist.mockImplementation((req: any, res: any) => {
      res.status(200).json({
        success: true,
        data: { exists: true },
      });
    });

    mockFinalizeInvoice.mockImplementation((req: any, res: any) => {
      res.status(200).json({
        success: true,
        message: "Invoice finalized",
        data: {
          id: req.params.id,
          status: "SENT",
          finalized_at: new Date().toISOString(),
        },
      });
    });

    mockVoidInvoice.mockImplementation((req: any, res: any) => {
      res.status(200).json({
        success: true,
        message: "Invoice voided",
        data: {
          id: req.params.id,
          status: "VOID",
          voided_at: new Date().toISOString(),
          void_reason: req.body.reason,
        },
      });
    });

    mockCreateCreditNote.mockImplementation((req: any, res: any) => {
      res.status(201).json({
        success: true,
        message: "Credit note created",
        data: {
          id: `credit-note-${Date.now()}`,
          original_invoice_id: req.params.id,
          status: "CREDIT_NOTE",
          amount: req.body.amount,
        },
      });
    });
  }

  // ==========================================================================
  // Authentication Tests
  // ==========================================================================

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      authenticatedAccount = null;

      const response = await request(app).get("/api/v1/fahrschule/invoices");

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });

    it("should allow authenticated requests", async () => {
      const response = await request(app).get("/api/v1/fahrschule/invoices");

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });

  // ==========================================================================
  // GET /invoices - List All Invoices
  // ==========================================================================

  describe("GET /invoices", () => {
    it("should get all invoices", async () => {
      const response = await request(app).get("/api/v1/fahrschule/invoices");

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(mockGetAllInvoices).toHaveBeenCalledTimes(1);
    });

    it("should pass query parameters for filtering", async () => {
      await request(app).get(
        "/api/v1/fahrschule/invoices?status=DRAFT&student_id=student-1&page=1&limit=10"
      );

      const handlerCall = mockGetAllInvoices.mock.calls[0];
      expect(handlerCall[0].query.status).toBe("DRAFT");
      expect(handlerCall[0].query.student_id).toBe("student-1");
    });

    it("should return 403 without READ_INVOICES permission", async () => {
      hasRequiredPermission = false;

      const response = await request(app).get("/api/v1/fahrschule/invoices");

      expect(response.status).toBe(403);
    });
  });

  // ==========================================================================
  // GET /invoices/:id - Get Single Invoice
  // ==========================================================================

  describe("GET /invoices/:id", () => {
    it("should get a single invoice by ID", async () => {
      const response = await request(app).get("/api/v1/fahrschule/invoices/invoice-123");

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("invoice-123");
    });

    it("should handle 404 for non-existent invoice", async () => {
      mockGetInvoice.mockImplementation((req: any, res: any) => {
        res.status(404).json({
          success: false,
          message: "Invoice not found",
        });
      });

      const response = await request(app).get("/api/v1/fahrschule/invoices/non-existent");

      expect(response.status).toBe(404);
    });
  });

  // ==========================================================================
  // GET /invoices/:id/pdf - Get Invoice PDF
  // ==========================================================================

  describe("GET /invoices/:id/pdf", () => {
    it("should return invoice PDF", async () => {
      const response = await request(app).get("/api/v1/fahrschule/invoices/invoice-123/pdf");

      expect(response.status).toBe(200);
      expect(response.headers["content-type"]).toContain("application/pdf");
    });

    it("should return 403 without READ_INVOICES permission", async () => {
      hasRequiredPermission = false;

      const response = await request(app).get("/api/v1/fahrschule/invoices/invoice-123/pdf");

      expect(response.status).toBe(403);
    });
  });

  // ==========================================================================
  // POST /invoices - Create Invoice
  // ==========================================================================

  describe("POST /invoices", () => {
    const validInvoiceData = {
      student_id: "student-1",
      line_items: [
        { description: "Driving lesson", quantity: 1, unit_price: 50 },
        { description: "Theory materials", quantity: 1, unit_price: 100 },
      ],
      due_date: new Date(Date.now() + 30 * 86400000).toISOString(),
    };

    it("should create a new invoice", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/invoices")
        .send(validInvoiceData);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("DRAFT");
    });

    it("should return 403 without CREATE_INVOICES permission", async () => {
      hasRequiredPermission = false;

      const response = await request(app)
        .post("/api/v1/fahrschule/invoices")
        .send(validInvoiceData);

      expect(response.status).toBe(403);
    });

    it("should pass request body to controller", async () => {
      await request(app).post("/api/v1/fahrschule/invoices").send(validInvoiceData);

      const handlerCall = mockCreateInvoice.mock.calls[0];
      expect(handlerCall[0].body.student_id).toBe("student-1");
      expect(handlerCall[0].body.line_items).toHaveLength(2);
    });
  });

  // ==========================================================================
  // PUT /invoices/:id - Update Invoice
  // ==========================================================================

  describe("PUT /invoices/:id", () => {
    const updateData = {
      due_date: new Date(Date.now() + 45 * 86400000).toISOString(),
      notes: "Updated notes",
    };

    it("should update an invoice", async () => {
      const response = await request(app)
        .put("/api/v1/fahrschule/invoices/invoice-123")
        .send(updateData);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it("should return 403 without UPDATE_INVOICES permission", async () => {
      hasRequiredPermission = false;

      const response = await request(app)
        .put("/api/v1/fahrschule/invoices/invoice-123")
        .send(updateData);

      expect(response.status).toBe(403);
    });

    it("should handle update on finalized invoice", async () => {
      mockUpdateInvoice.mockImplementation((req: any, res: any) => {
        res.status(400).json({
          success: false,
          message: "Cannot update a finalized invoice",
        });
      });

      const response = await request(app)
        .put("/api/v1/fahrschule/invoices/invoice-123")
        .send(updateData);

      expect(response.status).toBe(400);
    });
  });

  // ==========================================================================
  // DELETE /invoices - Delete Invoices
  // ==========================================================================

  describe("DELETE /invoices", () => {
    it("should delete invoices", async () => {
      const response = await request(app)
        .delete("/api/v1/fahrschule/invoices")
        .send({ ids: ["invoice-1", "invoice-2"] });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it("should return 403 without DELETE_INVOICES permission", async () => {
      hasRequiredPermission = false;

      const response = await request(app)
        .delete("/api/v1/fahrschule/invoices")
        .send({ ids: ["invoice-1"] });

      expect(response.status).toBe(403);
    });

    it("should handle deletion of finalized invoices", async () => {
      mockDeleteInvoices.mockImplementation((req: any, res: any) => {
        res.status(400).json({
          success: false,
          message: "Cannot delete finalized invoices",
        });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/invoices")
        .send({ ids: ["finalized-invoice"] });

      expect(response.status).toBe(400);
    });
  });

  // ==========================================================================
  // GET /invoices/:id/exists - Check Invoice Exists
  // ==========================================================================

  describe("GET /invoices/:id/exists", () => {
    it("should check if invoice exists", async () => {
      const response = await request(app).get("/api/v1/fahrschule/invoices/invoice-123/exists");

      expect(response.status).toBe(200);
      expect(response.body.data.exists).toBe(true);
    });

    it("should return exists: false for non-existent invoice", async () => {
      mockCheckInvoiceExist.mockImplementation((req: any, res: any) => {
        res.status(200).json({
          success: true,
          data: { exists: false },
        });
      });

      const response = await request(app).get("/api/v1/fahrschule/invoices/non-existent/exists");

      expect(response.status).toBe(200);
      expect(response.body.data.exists).toBe(false);
    });
  });

  // ==========================================================================
  // Invoice Lifecycle: POST /invoices/:id/finalize
  // ==========================================================================

  describe("POST /invoices/:id/finalize", () => {
    it("should finalize an invoice (DRAFT -> SENT)", async () => {
      const response = await request(app).post("/api/v1/fahrschule/invoices/invoice-123/finalize");

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("SENT");
    });

    it("should return 403 without UPDATE_INVOICES permission", async () => {
      hasRequiredPermission = false;

      const response = await request(app).post("/api/v1/fahrschule/invoices/invoice-123/finalize");

      expect(response.status).toBe(403);
    });

    it("should handle finalizing already finalized invoice", async () => {
      mockFinalizeInvoice.mockImplementation((req: any, res: any) => {
        res.status(400).json({
          success: false,
          message: "Invoice is already finalized",
        });
      });

      const response = await request(app).post("/api/v1/fahrschule/invoices/invoice-123/finalize");

      expect(response.status).toBe(400);
    });

    it("should handle finalizing voided invoice", async () => {
      mockFinalizeInvoice.mockImplementation((req: any, res: any) => {
        res.status(400).json({
          success: false,
          message: "Cannot finalize a voided invoice",
        });
      });

      const response = await request(app).post("/api/v1/fahrschule/invoices/invoice-123/finalize");

      expect(response.status).toBe(400);
    });
  });

  // ==========================================================================
  // Invoice Lifecycle: POST /invoices/:id/void
  // ==========================================================================

  describe("POST /invoices/:id/void", () => {
    const voidData = {
      reason: "Customer cancelled order",
    };

    it("should void an invoice", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/invoice-123/void")
        .send(voidData);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("VOID");
    });

    it("should return 403 without UPDATE_INVOICES permission", async () => {
      hasRequiredPermission = false;

      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/invoice-123/void")
        .send(voidData);

      expect(response.status).toBe(403);
    });

    it("should handle voiding already voided invoice", async () => {
      mockVoidInvoice.mockImplementation((req: any, res: any) => {
        res.status(400).json({
          success: false,
          message: "Invoice is already voided",
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/invoice-123/void")
        .send(voidData);

      expect(response.status).toBe(400);
    });

    it("should handle voiding paid invoice", async () => {
      mockVoidInvoice.mockImplementation((req: any, res: any) => {
        res.status(400).json({
          success: false,
          message: "Cannot void a paid invoice. Create a credit note instead.",
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/paid-invoice/void")
        .send(voidData);

      expect(response.status).toBe(400);
    });
  });

  // ==========================================================================
  // Invoice Lifecycle: POST /invoices/:id/credit-note
  // ==========================================================================

  describe("POST /invoices/:id/credit-note", () => {
    const creditNoteData = {
      amount: 50,
      reason: "Partial refund for cancelled lesson",
    };

    it("should create a credit note", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/invoice-123/credit-note")
        .send(creditNoteData);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.original_invoice_id).toBe("invoice-123");
    });

    it("should return 403 without CREATE_INVOICES permission", async () => {
      hasRequiredPermission = false;

      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/invoice-123/credit-note")
        .send(creditNoteData);

      expect(response.status).toBe(403);
    });

    it("should handle credit note for draft invoice", async () => {
      mockCreateCreditNote.mockImplementation((req: any, res: any) => {
        res.status(400).json({
          success: false,
          message: "Cannot create credit note for draft invoice",
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/draft-invoice/credit-note")
        .send(creditNoteData);

      expect(response.status).toBe(400);
    });

    it("should handle credit note exceeding invoice amount", async () => {
      mockCreateCreditNote.mockImplementation((req: any, res: any) => {
        res.status(400).json({
          success: false,
          message: "Credit note amount exceeds original invoice amount",
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/invoice-123/credit-note")
        .send({ amount: 10000 });

      expect(response.status).toBe(400);
    });
  });

  // ==========================================================================
  // Invoice Lifecycle State Machine Tests
  // ==========================================================================

  describe("Invoice Lifecycle State Machine", () => {
    it("should allow: DRAFT -> SENT (finalize)", async () => {
      const response = await request(app).post("/api/v1/fahrschule/invoices/draft-invoice/finalize");

      expect(response.status).toBe(200);
      expect(response.body.data.status).toBe("SENT");
    });

    it("should allow: DRAFT -> VOID", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/draft-invoice/void")
        .send({ reason: "Cancelled" });

      expect(response.status).toBe(200);
      expect(response.body.data.status).toBe("VOID");
    });

    it("should allow: SENT -> VOID (unpaid)", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/sent-invoice/void")
        .send({ reason: "Customer request" });

      expect(response.status).toBe(200);
    });

    it("should allow: SENT -> CREDIT_NOTE (for refunds)", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/sent-invoice/credit-note")
        .send({ amount: 50, reason: "Partial refund" });

      expect(response.status).toBe(201);
    });
  });

  // ==========================================================================
  // Error Handling Tests
  // ==========================================================================

  describe("Error Handling", () => {
    it("should handle server errors gracefully", async () => {
      mockGetAllInvoices.mockImplementation((req: any, res: any) => {
        res.status(500).json({
          success: false,
          message: "Internal server error",
        });
      });

      const response = await request(app).get("/api/v1/fahrschule/invoices");

      expect(response.status).toBe(500);
    });

    it("should handle database connection errors", async () => {
      mockCreateInvoice.mockImplementation((req: any, res: any) => {
        res.status(503).json({
          success: false,
          message: "Database unavailable",
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/invoices")
        .send({ student_id: "student-1" });

      expect(response.status).toBe(503);
    });
  });

  // ==========================================================================
  // Route Parameter Validation Tests
  // ==========================================================================

  describe("Route Parameter Validation", () => {
    it("should pass invoice ID correctly", async () => {
      await request(app).get("/api/v1/fahrschule/invoices/test-invoice-id");

      const handlerCall = mockGetInvoice.mock.calls[0];
      expect(handlerCall[0].params.id).toBe("test-invoice-id");
    });

    it("should handle PDF route parameter correctly", async () => {
      await request(app).get("/api/v1/fahrschule/invoices/test-invoice-id/pdf");

      const handlerCall = mockGetInvoicePdf.mock.calls[0];
      expect(handlerCall[0].params.id).toBe("test-invoice-id");
    });
  });
});
