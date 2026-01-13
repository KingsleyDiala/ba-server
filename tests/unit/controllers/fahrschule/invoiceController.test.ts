import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import type { Request, Response, NextFunction } from "express";
import { Decimal } from "@prisma/client/runtime/library";

// Silence console.warn and console.error during tests
const originalWarn = console.warn;
const originalError = console.error;
beforeAll(() => {
  console.warn = jest.fn();
  console.error = jest.fn();
});
afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
});

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn) => fn),
}));

// Mock the invoice service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/invoiceService.js", () => ({
  __esModule: true,
  getAllInvoicesService: jest.fn() as jest.Mock<any>,
  getInvoicePDFService: jest.fn() as jest.Mock<any>,
  createInvoiceService: jest.fn() as jest.Mock<any>,
  updateInvoiceService: jest.fn() as jest.Mock<any>,
  deleteInvoicesService: jest.fn() as jest.Mock<any>,
  checkInvoiceExist: jest.fn() as jest.Mock<any>,
  validateInvoice: jest.fn() as jest.Mock<any>,
  regenerateAllInvoicePDFs: jest.fn() as jest.Mock<any>,
  getInvoiceFilterDependencies: jest.fn() as jest.Mock<any>,
}));

// Mock the payment service (for createInvoiceService)
jest.unstable_mockModule("../../../../src/services/db/fahrschule/paymentService.js", () => ({
  __esModule: true,
  createInvoiceService: jest.fn() as jest.Mock<any>,
  generateInvoiceNumber: jest.fn() as jest.Mock<any>,
  createTopUpService: jest.fn() as jest.Mock<any>,
  createDeductionService: jest.fn() as jest.Mock<any>,
  createRefundService: jest.fn() as jest.Mock<any>,
  processInvoicePaymentService: jest.fn() as jest.Mock<any>,
  updateInvoiceStatusService: jest.fn() as jest.Mock<any>,
  getBookingEligibility: jest.fn() as jest.Mock<any>,
  recordCashPaymentService: jest.fn() as jest.Mock<any>,
  createCreditNoteService: jest.fn() as jest.Mock<any>,
}));

// Helper to create mock request/response
function createMockReqRes(overrides: {
  params?: Record<string, string>;
  query?: Record<string, string>;
  body?: Record<string, any>;
} = {}) {
  const req = {
    params: overrides.params || {},
    query: overrides.query || {},
    body: overrides.body || {},
    ip: "127.0.0.1",
    get: jest.fn().mockReturnValue("test-user-agent"),
    headers: {
      "user-agent": "test-user-agent",
    },
    account: { id: "test-account-id" },
  } as unknown as Request;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    send: jest.fn().mockReturnThis(),
    set: jest.fn().mockReturnThis(),
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

// ============================================================================
// Invoice Controller Tests
// ============================================================================

describe("Invoice Controller", () => {
  let invoiceService: any;
  let paymentService: any;
  let controller: any;

  const mockInvoice = {
    id: "invoice-1",
    invoice_number: 1001,
    status: "DRAFT",
    student_id: "student-1",
    subtotal: new Decimal(100),
    tax_amount: new Decimal(19),
    total_amount: new Decimal(119),
    created_at: new Date("2025-01-15T10:00:00Z"),
    updated_at: new Date("2025-01-15T10:00:00Z"),
    student: {
      id: "student-1",
      first_name: "Max",
      last_name: "Mustermann",
      email: "max@example.com",
    },
    line_items: [
      {
        id: "line-1",
        description: "Driving Lesson",
        quantity: 2,
        unit_price: new Decimal(50),
        line_total: new Decimal(100),
      },
    ],
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    invoiceService = await import("../../../../src/services/db/fahrschule/invoiceService.js");
    paymentService = await import("../../../../src/services/db/fahrschule/paymentService.js");
    controller = await import("../../../../src/controllers/fahrschule/invoice-controller.js");
  });

  // ==========================================================================
  // getAllInvoicesController
  // ==========================================================================

  describe("getAllInvoicesController", () => {
    it("should return all invoices", async () => {
      const { req, res, next } = createMockReqRes();

      const mockInvoices = [
        mockInvoice,
        { ...mockInvoice, id: "invoice-2", invoice_number: 1002 },
      ];

      const mockResult = { invoices: mockInvoices, total: 2, page: 1, limit: 10 };
      (invoiceService.getAllInvoicesService as jest.Mock<any>).mockResolvedValue(mockResult);

      await controller.getAllInvoicesController(req, res, next);

      expect(invoiceService.getAllInvoicesService).toHaveBeenCalledWith({});
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Invoices fetched successfully",
        data: mockResult,
      });
    });

    it("should call next on error", async () => {
      const { req, res, next } = createMockReqRes();

      const error = new Error("Database error");
      (invoiceService.getAllInvoicesService as jest.Mock<any>).mockRejectedValue(error);

      await controller.getAllInvoicesController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // getInvoiceController
  // ==========================================================================

  describe("getInvoiceController", () => {
    it("should return a single invoice by ID", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
      });

      const mockResult = { invoices: [mockInvoice], total: 1, page: 1, limit: 10 };
      (invoiceService.getAllInvoicesService as jest.Mock<any>).mockResolvedValue(mockResult);

      await controller.getInvoiceController(req, res, next);

      expect(invoiceService.getAllInvoicesService).toHaveBeenCalledWith({ id: "invoice-1" });
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Invoice fetched successfully",
        data: mockInvoice,
      });
    });

    it("should call next on error", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
      });

      const error = new Error("Invoice not found");
      (invoiceService.getAllInvoicesService as jest.Mock<any>).mockRejectedValue(error);

      await controller.getInvoiceController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // getInvoicePdfController
  // ==========================================================================

  describe("getInvoicePdfController", () => {
    it("should return PDF buffer with correct headers", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
      });

      const mockPdfBuffer = Buffer.from("mock-pdf-content");
      (invoiceService.getInvoicePDFService as jest.Mock<any>).mockResolvedValue(mockPdfBuffer);

      await controller.getInvoicePdfController(req, res, next);

      expect(invoiceService.getInvoicePDFService).toHaveBeenCalledWith("invoice-1");
      expect(res.set).toHaveBeenCalledWith({
        "Content-Type": "application/pdf",
        "Content-Disposition": "attachment; filename=invoice.pdf",
        "Content-Length": mockPdfBuffer.length.toString(),
      });
      expect(res.send).toHaveBeenCalledWith(mockPdfBuffer);
    });

    it("should call next on error", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
      });

      const error = new Error("Invoice not found");
      (invoiceService.getInvoicePDFService as jest.Mock<any>).mockRejectedValue(error);

      await controller.getInvoicePdfController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should handle large PDF files", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
      });

      // Create a larger mock PDF buffer (1MB)
      const largePdfBuffer = Buffer.alloc(1024 * 1024);
      (invoiceService.getInvoicePDFService as jest.Mock<any>).mockResolvedValue(largePdfBuffer);

      await controller.getInvoicePdfController(req, res, next);

      expect(res.set).toHaveBeenCalledWith(
        expect.objectContaining({
          "Content-Length": largePdfBuffer.length.toString(),
        })
      );
      expect(res.send).toHaveBeenCalledWith(largePdfBuffer);
    });
  });

  // ==========================================================================
  // createInvoiceController
  // ==========================================================================

  describe("createInvoiceController", () => {
    it("should create an invoice successfully", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          student_id: "student-1",
          due_date: "2025-02-15",
          notes: "Invoice for January lessons",
          line_items: [
            {
              description: "Driving Lesson",
              quantity: 2,
              unit_price: 50,
              tax_rate: 0.19,
            },
          ],
        },
      });

      const mockCreatedInvoice = {
        ...mockInvoice,
        status: "DRAFT",
      };

      (paymentService.createInvoiceService as jest.Mock<any>).mockResolvedValue(mockCreatedInvoice);

      await controller.createInvoiceController(req, res, next);

      expect(paymentService.createInvoiceService).toHaveBeenCalledWith(req.body, {
        userId: "test-account-id",
        ipAddress: "127.0.0.1",
        userAgent: "test-user-agent",
      });
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Invoice created successfully",
        data: mockCreatedInvoice,
      });
    });

    it("should call next on validation error", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          // Missing required fields
          notes: "Invalid invoice",
        },
      });

      const error = new Error("student_id is required");
      (paymentService.createInvoiceService as jest.Mock<any>).mockRejectedValue(error);

      await controller.createInvoiceController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should call next on database error", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          student_id: "student-1",
          line_items: [],
        },
      });

      const error = new Error("Database connection failed");
      (paymentService.createInvoiceService as jest.Mock<any>).mockRejectedValue(error);

      await controller.createInvoiceController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // updateInvoiceController
  // ==========================================================================

  describe("updateInvoiceController", () => {
    it("should update an invoice successfully", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
        body: {
          notes: "Updated notes",
          due_date: "2025-02-20",
        },
      });

      const mockUpdatedInvoice = {
        ...mockInvoice,
        notes: "Updated notes",
        due_date: new Date("2025-02-20"),
      };

      (invoiceService.updateInvoiceService as jest.Mock<any>).mockResolvedValue(mockUpdatedInvoice);

      await controller.updateInvoiceController(req, res, next);

      expect(invoiceService.updateInvoiceService).toHaveBeenCalledWith({
        id: "invoice-1",
        data: req.body,
      });
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Invoice updated successfully",
        data: mockUpdatedInvoice,
      });
    });

    it("should call next when invoice not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
        body: { notes: "Updated" },
      });

      const error = new Error("Invoice not found");
      (invoiceService.updateInvoiceService as jest.Mock<any>).mockRejectedValue(error);

      await controller.updateInvoiceController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should call next when updating finalized invoice", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
        body: { notes: "Updated" },
      });

      const error = new Error("Cannot update finalized invoice");
      (invoiceService.updateInvoiceService as jest.Mock<any>).mockRejectedValue(error);

      await controller.updateInvoiceController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // deleteInvoicesController
  // ==========================================================================

  describe("deleteInvoicesController", () => {
    it("should delete a single invoice", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["invoice-1"] },
      });

      (invoiceService.deleteInvoicesService as jest.Mock<any>).mockResolvedValue(undefined);

      await controller.deleteInvoicesController(req, res, next);

      expect(invoiceService.deleteInvoicesService).toHaveBeenCalledWith(["invoice-1"]);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Invoices deleted successfully",
      });
    });

    it("should delete multiple invoices", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["invoice-1", "invoice-2", "invoice-3"] },
      });

      (invoiceService.deleteInvoicesService as jest.Mock<any>).mockResolvedValue(undefined);

      await controller.deleteInvoicesController(req, res, next);

      expect(invoiceService.deleteInvoicesService).toHaveBeenCalledWith([
        "invoice-1",
        "invoice-2",
        "invoice-3",
      ]);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Invoices deleted successfully",
      });
    });

    it("should call next on error", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["invoice-1"] },
      });

      const error = new Error("Cannot delete finalized invoice");
      (invoiceService.deleteInvoicesService as jest.Mock<any>).mockRejectedValue(error);

      await controller.deleteInvoicesController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should handle empty ids array", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: [] },
      });

      (invoiceService.deleteInvoicesService as jest.Mock<any>).mockResolvedValue(undefined);

      await controller.deleteInvoicesController(req, res, next);

      expect(invoiceService.deleteInvoicesService).toHaveBeenCalledWith([]);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Invoices deleted successfully",
      });
    });
  });

  // ==========================================================================
  // checkInvoiceExistController
  // ==========================================================================

  describe("checkInvoiceExistController", () => {
    it("should return true when invoice exists", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
      });

      (invoiceService.checkInvoiceExist as jest.Mock<any>).mockResolvedValue(true);

      await controller.checkInvoiceExistController(req, res, next);

      expect(invoiceService.checkInvoiceExist).toHaveBeenCalledWith("invoice-1");
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: { exists: true },
      });
    });

    it("should return false when invoice does not exist", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
      });

      (invoiceService.checkInvoiceExist as jest.Mock<any>).mockResolvedValue(false);

      await controller.checkInvoiceExistController(req, res, next);

      expect(invoiceService.checkInvoiceExist).toHaveBeenCalledWith("non-existent");
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: { exists: false },
      });
    });

    it("should call next on error", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
      });

      const error = new Error("Database error");
      (invoiceService.checkInvoiceExist as jest.Mock<any>).mockRejectedValue(error);

      await controller.checkInvoiceExistController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
