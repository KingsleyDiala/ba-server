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

// Mock the payment service (invoice lifecycle functions)
jest.unstable_mockModule("../../../../src/services/db/fahrschule/paymentService.js", () => ({
  __esModule: true,
  finalizeInvoiceService: jest.fn() as jest.Mock<any>,
  voidInvoiceService: jest.fn() as jest.Mock<any>,
  createCreditNoteService: jest.fn() as jest.Mock<any>,
}));

// Mock the invoice service (for PDF generation)
jest.unstable_mockModule("../../../../src/services/db/fahrschule/invoiceService.js", () => ({
  __esModule: true,
  getInvoicePDFService: jest.fn() as jest.Mock<any>,
}));

// Mock the invoice email service
jest.unstable_mockModule("../../../../src/services/email/invoiceEmailService.js", () => ({
  __esModule: true,
  sendInvoiceEmail: jest.fn() as jest.Mock<any>,
  sendVoidNotificationEmail: jest.fn() as jest.Mock<any>,
  sendCreditNoteEmail: jest.fn() as jest.Mock<any>,
  isConfigured: jest.fn() as jest.Mock<any>,
}));

// Mock translation helpers
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({
    invoice: {
      finalized: () => "Invoice finalized successfully",
      voided: () => "Invoice voided successfully",
      credit_note_created: () => "Credit note created successfully",
    },
    error: {
      general: (key: string) => `Error: ${key}`,
    },
  })),
}));

jest.unstable_mockModule("../../../../src/utils/translate.js", () => ({
  __esModule: true,
  translateSuccess: jest.fn(
    (key: string, _lang: string, params?: Record<string, any>) =>
      `Success: ${key} ${params ? JSON.stringify(params) : ""}`
  ),
  translateError: jest.fn((key: string) => `Error: ${key}`),
}));

// Helper to create mock request/response
function createMockReqRes(overrides: {
  params?: Record<string, string>;
  body?: Record<string, any>;
  user?: { id?: string };
} = {}) {
  const req = {
    params: overrides.params || {},
    body: overrides.body || {},
    user: overrides.user,
    ip: "127.0.0.1",
    get: jest.fn().mockReturnValue("test-user-agent"),
  } as unknown as Request;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    send: jest.fn().mockReturnThis(),
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

// ============================================================================
// Invoice Lifecycle Controller Tests
// ============================================================================

describe("Invoice Lifecycle Controller", () => {
  let paymentService: any;
  let invoiceService: any;
  let emailService: any;
  let controller: any;

  const mockInvoice = {
    id: "invoice-1",
    invoice_number: 1001,
    status: "SENT",
    student_id: "student-1",
    subtotal: new Decimal(100),
    tax_amount: new Decimal(19),
    total_amount: new Decimal(119),
    student: {
      id: "student-1",
      first_name: "Max",
      last_name: "Mustermann",
      email: "max@example.com",
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    paymentService = await import("../../../../src/services/db/fahrschule/paymentService.js");
    invoiceService = await import("../../../../src/services/db/fahrschule/invoiceService.js");
    emailService = await import("../../../../src/services/email/invoiceEmailService.js");
    controller = await import(
      "../../../../src/controllers/fahrschule/invoice-lifecycle-controller.js"
    );
  });

  // ==========================================================================
  // finalizeInvoiceController
  // ==========================================================================

  describe("finalizeInvoiceController", () => {
    it("should finalize an invoice and send email successfully", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
        user: { id: "user-1" },
      });

      const mockFinalizedInvoice = {
        ...mockInvoice,
        status: "SENT",
        sent_at: new Date(),
      };

      (paymentService.finalizeInvoiceService as jest.Mock<any>).mockResolvedValue(
        mockFinalizedInvoice
      );
      (emailService.isConfigured as jest.Mock<any>).mockReturnValue(true);
      (invoiceService.getInvoicePDFService as jest.Mock<any>).mockResolvedValue(
        Buffer.from("pdf-content")
      );
      (emailService.sendInvoiceEmail as jest.Mock<any>).mockResolvedValue({ success: true });

      await controller.finalizeInvoiceController(req, res, next);

      expect(paymentService.finalizeInvoiceService).toHaveBeenCalledWith("invoice-1", {
        userId: "user-1",
        ipAddress: "127.0.0.1",
        userAgent: "test-user-agent",
      });
      expect(invoiceService.getInvoicePDFService).toHaveBeenCalledWith("invoice-1");
      expect(emailService.sendInvoiceEmail).toHaveBeenCalledWith({
        invoiceId: "invoice-1",
        pdfBuffer: expect.any(Buffer),
      });
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.finalized"),
        data: expect.objectContaining({
          emailSent: true,
        }),
      });
    });

    it("should finalize invoice without email when email service is not configured", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
        user: { id: "user-1" },
      });

      const mockFinalizedInvoice = {
        ...mockInvoice,
        status: "SENT",
      };

      (paymentService.finalizeInvoiceService as jest.Mock<any>).mockResolvedValue(
        mockFinalizedInvoice
      );
      (emailService.isConfigured as jest.Mock<any>).mockReturnValue(false);

      await controller.finalizeInvoiceController(req, res, next);

      expect(paymentService.finalizeInvoiceService).toHaveBeenCalled();
      expect(emailService.sendInvoiceEmail).not.toHaveBeenCalled();
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.finalized"),
        data: expect.objectContaining({
          emailSent: false,
        }),
      });
    });

    it("should finalize invoice even if email sending fails", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
        user: { id: "user-1" },
      });

      (paymentService.finalizeInvoiceService as jest.Mock<any>).mockResolvedValue(mockInvoice);
      (emailService.isConfigured as jest.Mock<any>).mockReturnValue(true);
      (invoiceService.getInvoicePDFService as jest.Mock<any>).mockResolvedValue(
        Buffer.from("pdf-content")
      );
      (emailService.sendInvoiceEmail as jest.Mock<any>).mockRejectedValue(
        new Error("SMTP error")
      );

      await controller.finalizeInvoiceController(req, res, next);

      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.finalized"),
        data: expect.objectContaining({
          emailSent: false,
        }),
      });
    });

    it("should call next on service error", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
        user: { id: "user-1" },
      });

      const error = new Error("Invoice already finalized");
      (paymentService.finalizeInvoiceService as jest.Mock<any>).mockRejectedValue(error);

      await controller.finalizeInvoiceController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should finalize invoice even if PDF generation fails", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
        user: { id: "user-1" },
      });

      (paymentService.finalizeInvoiceService as jest.Mock<any>).mockResolvedValue(mockInvoice);
      (emailService.isConfigured as jest.Mock<any>).mockReturnValue(true);
      (invoiceService.getInvoicePDFService as jest.Mock<any>).mockRejectedValue(
        new Error("PDF generation failed")
      );

      await controller.finalizeInvoiceController(req, res, next);

      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.finalized"),
        data: expect.objectContaining({
          emailSent: false,
        }),
      });
    });
  });

  // ==========================================================================
  // voidInvoiceController
  // ==========================================================================

  describe("voidInvoiceController", () => {
    it("should void an invoice and send notification successfully", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
        body: { reason: "Customer requested cancellation" },
        user: { id: "user-1" },
      });

      const mockVoidedInvoice = {
        ...mockInvoice,
        status: "VOIDED",
        void_reason: "Customer requested cancellation",
        voided_at: new Date(),
      };

      (paymentService.voidInvoiceService as jest.Mock<any>).mockResolvedValue(mockVoidedInvoice);
      (emailService.isConfigured as jest.Mock<any>).mockReturnValue(true);
      (emailService.sendVoidNotificationEmail as jest.Mock<any>).mockResolvedValue({
        success: true,
      });

      await controller.voidInvoiceController(req, res, next);

      expect(paymentService.voidInvoiceService).toHaveBeenCalledWith(
        "invoice-1",
        "Customer requested cancellation",
        {
          userId: "user-1",
          ipAddress: "127.0.0.1",
          userAgent: "test-user-agent",
        }
      );
      expect(emailService.sendVoidNotificationEmail).toHaveBeenCalledWith("invoice-1");
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.voided"),
        data: expect.objectContaining({
          invoice: mockVoidedInvoice,
          emailSent: true,
        }),
      });
    });

    it("should void invoice without email when email service is not configured", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
        body: { reason: "Error in invoice" },
        user: { id: "user-1" },
      });

      const mockVoidedInvoice = {
        ...mockInvoice,
        status: "VOIDED",
      };

      (paymentService.voidInvoiceService as jest.Mock<any>).mockResolvedValue(mockVoidedInvoice);
      (emailService.isConfigured as jest.Mock<any>).mockReturnValue(false);

      await controller.voidInvoiceController(req, res, next);

      expect(emailService.sendVoidNotificationEmail).not.toHaveBeenCalled();
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.voided"),
        data: expect.objectContaining({
          emailSent: false,
        }),
      });
    });

    it("should void invoice even if email notification fails", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
        body: { reason: "Duplicate invoice" },
        user: { id: "user-1" },
      });

      (paymentService.voidInvoiceService as jest.Mock<any>).mockResolvedValue({
        ...mockInvoice,
        status: "VOIDED",
      });
      (emailService.isConfigured as jest.Mock<any>).mockReturnValue(true);
      (emailService.sendVoidNotificationEmail as jest.Mock<any>).mockRejectedValue(
        new Error("Email failed")
      );

      await controller.voidInvoiceController(req, res, next);

      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.voided"),
        data: expect.objectContaining({
          emailSent: false,
        }),
      });
    });

    it("should call next on service error", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
        body: { reason: "Test" },
        user: { id: "user-1" },
      });

      const error = new Error("Cannot void paid invoice");
      (paymentService.voidInvoiceService as jest.Mock<any>).mockRejectedValue(error);

      await controller.voidInvoiceController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should void invoice without reason", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
        body: {},
        user: { id: "user-1" },
      });

      (paymentService.voidInvoiceService as jest.Mock<any>).mockResolvedValue({
        ...mockInvoice,
        status: "VOIDED",
      });
      (emailService.isConfigured as jest.Mock<any>).mockReturnValue(false);

      await controller.voidInvoiceController(req, res, next);

      expect(paymentService.voidInvoiceService).toHaveBeenCalledWith(
        "invoice-1",
        undefined,
        expect.any(Object)
      );
    });
  });

  // ==========================================================================
  // createCreditNoteController
  // ==========================================================================

  describe("createCreditNoteController", () => {
    it("should create a credit note and send email successfully", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
        body: {
          reason: "Partial refund for cancelled lessons",
          line_items: [
            {
              description: "Refund - Driving Lesson",
              quantity: 1,
              unit_price: 50,
              tax_rate: 0.19,
            },
          ],
        },
        user: { id: "user-1" },
      });

      const mockCreditNote = {
        id: "credit-note-1",
        invoice_number: -1001,
        original_invoice_id: "invoice-1",
        status: "SENT",
        total_amount: new Decimal(-59.5),
      };

      (paymentService.createCreditNoteService as jest.Mock<any>).mockResolvedValue(mockCreditNote);
      (emailService.isConfigured as jest.Mock<any>).mockReturnValue(true);
      (emailService.sendCreditNoteEmail as jest.Mock<any>).mockResolvedValue({ success: true });

      await controller.createCreditNoteController(req, res, next);

      expect(paymentService.createCreditNoteService).toHaveBeenCalledWith(
        "invoice-1",
        {
          reason: "Partial refund for cancelled lessons",
          line_items: expect.any(Array),
        },
        {
          userId: "user-1",
          ipAddress: "127.0.0.1",
          userAgent: "test-user-agent",
        }
      );
      expect(emailService.sendCreditNoteEmail).toHaveBeenCalledWith("credit-note-1");
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.credit_note_created"),
        data: expect.objectContaining({
          creditNote: mockCreditNote,
          emailSent: true,
        }),
      });
    });

    it("should create credit note without email when email service is not configured", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
        body: {
          reason: "Full refund",
          line_items: [],
        },
        user: { id: "user-1" },
      });

      const mockCreditNote = {
        id: "credit-note-1",
        status: "SENT",
      };

      (paymentService.createCreditNoteService as jest.Mock<any>).mockResolvedValue(mockCreditNote);
      (emailService.isConfigured as jest.Mock<any>).mockReturnValue(false);

      await controller.createCreditNoteController(req, res, next);

      expect(emailService.sendCreditNoteEmail).not.toHaveBeenCalled();
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.credit_note_created"),
        data: expect.objectContaining({
          emailSent: false,
        }),
      });
    });

    it("should create credit note even if email sending fails", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
        body: {
          reason: "Refund",
          line_items: [],
        },
        user: { id: "user-1" },
      });

      const mockCreditNote = {
        id: "credit-note-1",
        status: "SENT",
      };

      (paymentService.createCreditNoteService as jest.Mock<any>).mockResolvedValue(mockCreditNote);
      (emailService.isConfigured as jest.Mock<any>).mockReturnValue(true);
      (emailService.sendCreditNoteEmail as jest.Mock<any>).mockRejectedValue(
        new Error("Email failed")
      );

      await controller.createCreditNoteController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.credit_note_created"),
        data: expect.objectContaining({
          emailSent: false,
        }),
      });
    });

    it("should handle null credit note result", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
        body: {
          reason: "Refund",
          line_items: [],
        },
        user: { id: "user-1" },
      });

      (paymentService.createCreditNoteService as jest.Mock<any>).mockResolvedValue(null);
      (emailService.isConfigured as jest.Mock<any>).mockReturnValue(true);

      await controller.createCreditNoteController(req, res, next);

      expect(emailService.sendCreditNoteEmail).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.credit_note_created"),
        data: expect.objectContaining({
          creditNote: null,
          emailSent: false,
        }),
      });
    });

    it("should call next on service error", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
        body: {
          reason: "Refund",
          line_items: [],
        },
        user: { id: "user-1" },
      });

      const error = new Error("Invoice not found");
      (paymentService.createCreditNoteService as jest.Mock<any>).mockRejectedValue(error);

      await controller.createCreditNoteController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should create credit note with multiple line items", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
        body: {
          reason: "Multiple refunds",
          line_items: [
            { description: "Refund 1", quantity: 1, unit_price: 50, tax_rate: 0.19 },
            { description: "Refund 2", quantity: 2, unit_price: 25, tax_rate: 0.19 },
          ],
        },
        user: { id: "user-1" },
      });

      const mockCreditNote = {
        id: "credit-note-1",
        total_amount: new Decimal(-119),
      };

      (paymentService.createCreditNoteService as jest.Mock<any>).mockResolvedValue(mockCreditNote);
      (emailService.isConfigured as jest.Mock<any>).mockReturnValue(false);

      await controller.createCreditNoteController(req, res, next);

      expect(paymentService.createCreditNoteService).toHaveBeenCalledWith(
        "invoice-1",
        expect.objectContaining({
          line_items: expect.arrayContaining([
            expect.objectContaining({ description: "Refund 1" }),
            expect.objectContaining({ description: "Refund 2" }),
          ]),
        }),
        expect.any(Object)
      );
    });
  });

  // ==========================================================================
  // Edge Cases and Integration Scenarios
  // ==========================================================================

  describe("Edge Cases", () => {
    it("should handle missing user ID gracefully in finalize", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
      });

      (paymentService.finalizeInvoiceService as jest.Mock<any>).mockResolvedValue(mockInvoice);
      (emailService.isConfigured as jest.Mock<any>).mockReturnValue(false);

      await controller.finalizeInvoiceController(req, res, next);

      expect(paymentService.finalizeInvoiceService).toHaveBeenCalledWith(
        "invoice-1",
        expect.objectContaining({
          userId: undefined,
        })
      );
    });

    it("should handle concurrent finalize attempts", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
        user: { id: "user-1" },
      });

      const error = new Error("Invoice is already being processed");
      (paymentService.finalizeInvoiceService as jest.Mock<any>).mockRejectedValue(error);

      await controller.finalizeInvoiceController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should handle voiding already voided invoice", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "invoice-1" },
        body: { reason: "Duplicate void" },
        user: { id: "user-1" },
      });

      const error = new Error("Invoice is already voided");
      (paymentService.voidInvoiceService as jest.Mock<any>).mockRejectedValue(error);

      await controller.voidInvoiceController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should handle credit note for draft invoice", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "draft-invoice" },
        body: { reason: "Refund", line_items: [] },
        user: { id: "user-1" },
      });

      const error = new Error("Cannot create credit note for draft invoice");
      (paymentService.createCreditNoteService as jest.Mock<any>).mockRejectedValue(error);

      await controller.createCreditNoteController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
