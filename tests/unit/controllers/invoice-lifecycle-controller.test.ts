import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock payment service (for finalize, void, credit note)
jest.unstable_mockModule("../../../src/services/db/fahrschule/paymentService.js", () => ({
  __esModule: true,
  finalizeInvoiceService: jest.fn(),
  voidInvoiceService: jest.fn(),
  createCreditNoteService: jest.fn(),
}));

// Mock invoice service (for PDF generation)
jest.unstable_mockModule("../../../src/services/db/fahrschule/invoiceService.js", () => ({
  __esModule: true,
  getInvoicePDFService: jest.fn(),
}));

// Mock email service
jest.unstable_mockModule("../../../src/services/email/invoiceEmailService.js", () => ({
  __esModule: true,
  sendInvoiceEmail: jest.fn(),
  sendVoidNotificationEmail: jest.fn(),
  sendCreditNoteEmail: jest.fn(),
  isConfigured: jest.fn(),
}));

// Mock translation helpers
jest.unstable_mockModule("../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
}));

jest.unstable_mockModule("../../../src/utils/translate.js", () => ({
  __esModule: true,
  translateSuccess: jest.fn(
    (key: string, _lang: string, params?: Record<string, any>) =>
      `Success: ${key} ${params ? JSON.stringify(params) : ""}`
  ),
  translateError: jest.fn((key: string) => `Error: ${key}`),
}));

// Import mocked services
const paymentService = (await import(
  "../../../src/services/db/fahrschule/paymentService.js"
)) as any;
const invoiceService = (await import(
  "../../../src/services/db/fahrschule/invoiceService.js"
)) as any;
const emailService = (await import(
  "../../../src/services/email/invoiceEmailService.js"
)) as any;

// Import controller functions dynamically after all mocks
const {
  finalizeInvoiceController,
  voidInvoiceController,
  createCreditNoteController,
} = await import("../../../src/controllers/fahrschule/invoice-lifecycle-controller.js");

describe("Invoice Lifecycle Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  const mockInvoice = {
    id: "invoice-1",
    invoice_number: 1001,
    student_id: "student-1",
    status: "DRAFT",
    total_amount: new Decimal(150.0),
    tax_amount: new Decimal(28.5),
    subtotal: new Decimal(121.5),
    issue_date: new Date("2024-03-01"),
    due_date: new Date("2024-03-15"),
    student: {
      id: "student-1",
      first_name: "John",
      last_name: "Doe",
      email: "john@example.com",
    },
  };

  const mockCreditNote = {
    id: "credit-note-1",
    credit_note_number: "CN-1001",
    original_invoice_id: "invoice-1",
    total_amount: new Decimal(50.0),
    reason: "Partial refund",
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      user: { id: "user-1" },
      ip: "127.0.0.1",
      getLanguage: jest.fn().mockReturnValue("en"),
      get: jest.fn().mockImplementation((header: string) => {
        if (header === "user-agent") return "test-user-agent";
        return undefined;
      }),
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  // =============================================================================
  // Finalize Invoice Tests
  // =============================================================================

  describe("finalizeInvoiceController", () => {
    it("should finalize invoice successfully with email", async () => {
      mockReq.params = { id: "invoice-1" };

      const finalizedInvoice = { ...mockInvoice, status: "SENT" };
      paymentService.finalizeInvoiceService.mockResolvedValue(finalizedInvoice);
      emailService.isConfigured.mockReturnValue(true);
      invoiceService.getInvoicePDFService.mockResolvedValue(Buffer.from("pdf-content"));
      emailService.sendInvoiceEmail.mockResolvedValue({ success: true });

      await finalizeInvoiceController(mockReq, mockRes, mockNext);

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
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.finalized"),
        data: {
          ...finalizedInvoice,
          emailSent: true,
        },
      });
    });

    it("should finalize invoice successfully without email when not configured", async () => {
      mockReq.params = { id: "invoice-1" };

      const finalizedInvoice = { ...mockInvoice, status: "SENT" };
      paymentService.finalizeInvoiceService.mockResolvedValue(finalizedInvoice);
      emailService.isConfigured.mockReturnValue(false);

      await finalizeInvoiceController(mockReq, mockRes, mockNext);

      expect(paymentService.finalizeInvoiceService).toHaveBeenCalled();
      expect(invoiceService.getInvoicePDFService).not.toHaveBeenCalled();
      expect(emailService.sendInvoiceEmail).not.toHaveBeenCalled();
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.finalized"),
        data: {
          ...finalizedInvoice,
          emailSent: false,
        },
      });
    });

    it("should finalize invoice even if email fails", async () => {
      mockReq.params = { id: "invoice-1" };

      const finalizedInvoice = { ...mockInvoice, status: "SENT" };
      paymentService.finalizeInvoiceService.mockResolvedValue(finalizedInvoice);
      emailService.isConfigured.mockReturnValue(true);
      invoiceService.getInvoicePDFService.mockResolvedValue(Buffer.from("pdf-content"));
      emailService.sendInvoiceEmail.mockRejectedValue(new Error("Email service unavailable"));

      // Mock console.error to verify it's called
      const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => {});

      await finalizeInvoiceController(mockReq, mockRes, mockNext);

      expect(consoleSpy).toHaveBeenCalledWith(
        "Failed to send invoice email:",
        expect.any(Error)
      );
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.finalized"),
        data: {
          ...finalizedInvoice,
          emailSent: false,
        },
      });

      consoleSpy.mockRestore();
    });

    it("should finalize invoice even if PDF generation fails", async () => {
      mockReq.params = { id: "invoice-1" };

      const finalizedInvoice = { ...mockInvoice, status: "SENT" };
      paymentService.finalizeInvoiceService.mockResolvedValue(finalizedInvoice);
      emailService.isConfigured.mockReturnValue(true);
      invoiceService.getInvoicePDFService.mockRejectedValue(new Error("PDF generation failed"));

      const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => {});

      await finalizeInvoiceController(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.finalized"),
        data: {
          ...finalizedInvoice,
          emailSent: false,
        },
      });

      consoleSpy.mockRestore();
    });

    it("should call next on finalization error", async () => {
      mockReq.params = { id: "invoice-1" };
      const error = new Error("Invoice already finalized");
      paymentService.finalizeInvoiceService.mockRejectedValue(error);

      await finalizeInvoiceController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });

    it("should handle missing user ID", async () => {
      mockReq.params = { id: "invoice-1" };
      mockReq.user = {};

      const finalizedInvoice = { ...mockInvoice, status: "SENT" };
      paymentService.finalizeInvoiceService.mockResolvedValue(finalizedInvoice);
      emailService.isConfigured.mockReturnValue(false);

      await finalizeInvoiceController(mockReq, mockRes, mockNext);

      expect(paymentService.finalizeInvoiceService).toHaveBeenCalledWith("invoice-1", {
        userId: undefined,
        ipAddress: "127.0.0.1",
        userAgent: "test-user-agent",
      });
    });
  });

  // =============================================================================
  // Void Invoice Tests
  // =============================================================================

  describe("voidInvoiceController", () => {
    it("should void invoice successfully with email notification", async () => {
      mockReq.params = { id: "invoice-1" };
      mockReq.body = { reason: "Customer requested cancellation" };

      const voidedInvoice = { ...mockInvoice, status: "VOIDED" };
      paymentService.voidInvoiceService.mockResolvedValue(voidedInvoice);
      emailService.isConfigured.mockReturnValue(true);
      emailService.sendVoidNotificationEmail.mockResolvedValue({ success: true });

      await voidInvoiceController(mockReq, mockRes, mockNext);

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
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.voided"),
        data: {
          invoice: voidedInvoice,
          emailSent: true,
        },
      });
    });

    it("should void invoice without reason", async () => {
      mockReq.params = { id: "invoice-1" };
      mockReq.body = {};

      const voidedInvoice = { ...mockInvoice, status: "VOIDED" };
      paymentService.voidInvoiceService.mockResolvedValue(voidedInvoice);
      emailService.isConfigured.mockReturnValue(false);

      await voidInvoiceController(mockReq, mockRes, mockNext);

      expect(paymentService.voidInvoiceService).toHaveBeenCalledWith(
        "invoice-1",
        undefined,
        expect.any(Object)
      );
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.voided"),
        data: {
          invoice: voidedInvoice,
          emailSent: false,
        },
      });
    });

    it("should void invoice without email when not configured", async () => {
      mockReq.params = { id: "invoice-1" };
      mockReq.body = { reason: "Error in invoice" };

      const voidedInvoice = { ...mockInvoice, status: "VOIDED" };
      paymentService.voidInvoiceService.mockResolvedValue(voidedInvoice);
      emailService.isConfigured.mockReturnValue(false);

      await voidInvoiceController(mockReq, mockRes, mockNext);

      expect(emailService.sendVoidNotificationEmail).not.toHaveBeenCalled();
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.voided"),
        data: {
          invoice: voidedInvoice,
          emailSent: false,
        },
      });
    });

    it("should void invoice even if email notification fails", async () => {
      mockReq.params = { id: "invoice-1" };
      mockReq.body = { reason: "Duplicate invoice" };

      const voidedInvoice = { ...mockInvoice, status: "VOIDED" };
      paymentService.voidInvoiceService.mockResolvedValue(voidedInvoice);
      emailService.isConfigured.mockReturnValue(true);
      emailService.sendVoidNotificationEmail.mockRejectedValue(new Error("Email failed"));

      const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => {});

      await voidInvoiceController(mockReq, mockRes, mockNext);

      expect(consoleSpy).toHaveBeenCalledWith(
        "Failed to send void notification:",
        expect.any(Error)
      );
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.voided"),
        data: {
          invoice: voidedInvoice,
          emailSent: false,
        },
      });

      consoleSpy.mockRestore();
    });

    it("should call next on void error", async () => {
      mockReq.params = { id: "invoice-1" };
      mockReq.body = { reason: "Test" };
      const error = new Error("Cannot void paid invoice");
      paymentService.voidInvoiceService.mockRejectedValue(error);

      await voidInvoiceController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });

    it("should handle draft invoice void", async () => {
      mockReq.params = { id: "invoice-1" };
      mockReq.body = { reason: "Not needed" };

      const voidedInvoice = { ...mockInvoice, status: "VOIDED" };
      paymentService.voidInvoiceService.mockResolvedValue(voidedInvoice);
      emailService.isConfigured.mockReturnValue(true);
      emailService.sendVoidNotificationEmail.mockResolvedValue({ success: true });

      await voidInvoiceController(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.voided"),
        data: {
          invoice: voidedInvoice,
          emailSent: true,
        },
      });
    });
  });

  // =============================================================================
  // Create Credit Note Tests
  // =============================================================================

  describe("createCreditNoteController", () => {
    it("should create credit note successfully with email", async () => {
      mockReq.params = { id: "invoice-1" };
      mockReq.body = {
        reason: "Partial refund for cancelled lesson",
        line_items: [
          {
            description: "Cancelled Driving Lesson",
            quantity: 1,
            unit_price: 50,
          },
        ],
      };

      paymentService.createCreditNoteService.mockResolvedValue(mockCreditNote);
      emailService.isConfigured.mockReturnValue(true);
      emailService.sendCreditNoteEmail.mockResolvedValue({ success: true });

      await createCreditNoteController(mockReq, mockRes, mockNext);

      expect(paymentService.createCreditNoteService).toHaveBeenCalledWith(
        "invoice-1",
        {
          reason: "Partial refund for cancelled lesson",
          line_items: [
            {
              description: "Cancelled Driving Lesson",
              quantity: 1,
              unit_price: 50,
            },
          ],
        },
        {
          userId: "user-1",
          ipAddress: "127.0.0.1",
          userAgent: "test-user-agent",
        }
      );
      expect(emailService.sendCreditNoteEmail).toHaveBeenCalledWith("credit-note-1");
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.credit_note_created"),
        data: {
          creditNote: mockCreditNote,
          emailSent: true,
        },
      });
    });

    it("should create credit note without email when not configured", async () => {
      mockReq.params = { id: "invoice-1" };
      mockReq.body = {
        reason: "Service not provided",
        line_items: [],
      };

      paymentService.createCreditNoteService.mockResolvedValue(mockCreditNote);
      emailService.isConfigured.mockReturnValue(false);

      await createCreditNoteController(mockReq, mockRes, mockNext);

      expect(emailService.sendCreditNoteEmail).not.toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.credit_note_created"),
        data: {
          creditNote: mockCreditNote,
          emailSent: false,
        },
      });
    });

    it("should create credit note even if email fails", async () => {
      mockReq.params = { id: "invoice-1" };
      mockReq.body = {
        reason: "Refund",
        line_items: [],
      };

      paymentService.createCreditNoteService.mockResolvedValue(mockCreditNote);
      emailService.isConfigured.mockReturnValue(true);
      emailService.sendCreditNoteEmail.mockRejectedValue(new Error("Email failed"));

      const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => {});

      await createCreditNoteController(mockReq, mockRes, mockNext);

      expect(consoleSpy).toHaveBeenCalledWith(
        "Failed to send credit note email:",
        expect.any(Error)
      );
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.credit_note_created"),
        data: {
          creditNote: mockCreditNote,
          emailSent: false,
        },
      });

      consoleSpy.mockRestore();
    });

    it("should handle null credit note response (no email)", async () => {
      mockReq.params = { id: "invoice-1" };
      mockReq.body = {
        reason: "Test",
        line_items: [],
      };

      paymentService.createCreditNoteService.mockResolvedValue(null);
      emailService.isConfigured.mockReturnValue(true);

      await createCreditNoteController(mockReq, mockRes, mockNext);

      expect(emailService.sendCreditNoteEmail).not.toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.credit_note_created"),
        data: {
          creditNote: null,
          emailSent: false,
        },
      });
    });

    it("should call next on creation error", async () => {
      mockReq.params = { id: "invoice-1" };
      mockReq.body = {
        reason: "Refund",
        line_items: [],
      };
      const error = new Error("Invoice not found");
      paymentService.createCreditNoteService.mockRejectedValue(error);

      await createCreditNoteController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });

    it("should create credit note without line items", async () => {
      mockReq.params = { id: "invoice-1" };
      mockReq.body = {
        reason: "Full refund",
      };

      paymentService.createCreditNoteService.mockResolvedValue(mockCreditNote);
      emailService.isConfigured.mockReturnValue(false);

      await createCreditNoteController(mockReq, mockRes, mockNext);

      expect(paymentService.createCreditNoteService).toHaveBeenCalledWith(
        "invoice-1",
        {
          reason: "Full refund",
          line_items: undefined,
        },
        expect.any(Object)
      );
    });

    it("should create credit note with multiple line items", async () => {
      mockReq.params = { id: "invoice-1" };
      mockReq.body = {
        reason: "Multiple refunds",
        line_items: [
          { description: "Item 1", quantity: 1, unit_price: 25 },
          { description: "Item 2", quantity: 2, unit_price: 30 },
          { description: "Item 3", quantity: 1, unit_price: 15 },
        ],
      };

      const creditNoteWithMultipleItems = {
        ...mockCreditNote,
        total_amount: new Decimal(100),
      };
      paymentService.createCreditNoteService.mockResolvedValue(creditNoteWithMultipleItems);
      emailService.isConfigured.mockReturnValue(false);

      await createCreditNoteController(mockReq, mockRes, mockNext);

      expect(paymentService.createCreditNoteService).toHaveBeenCalledWith(
        "invoice-1",
        expect.objectContaining({
          line_items: expect.arrayContaining([
            expect.objectContaining({ description: "Item 1" }),
            expect.objectContaining({ description: "Item 2" }),
            expect.objectContaining({ description: "Item 3" }),
          ]),
        }),
        expect.any(Object)
      );
    });

    it("should handle validation error for credit note", async () => {
      mockReq.params = { id: "invoice-1" };
      mockReq.body = {
        reason: "",
        line_items: [],
      };
      const error = new Error("Reason is required");
      paymentService.createCreditNoteService.mockRejectedValue(error);

      await createCreditNoteController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });

    it("should handle exceeding original invoice amount", async () => {
      mockReq.params = { id: "invoice-1" };
      mockReq.body = {
        reason: "Excessive refund",
        line_items: [
          { description: "Big refund", quantity: 100, unit_price: 100 },
        ],
      };
      const error = new Error("Credit note amount exceeds original invoice");
      paymentService.createCreditNoteService.mockRejectedValue(error);

      await createCreditNoteController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });
});
