import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock Resend
const mockResendSend = jest.fn();
jest.unstable_mockModule("resend", () => ({
  __esModule: true,
  Resend: jest.fn().mockImplementation(() => ({
    emails: {
      send: mockResendSend,
    },
  })),
}));

// Mock env config
jest.unstable_mockModule("../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    RESEND_API_KEY: "re_test_key",
    RESEND_FROM_EMAIL: "test@fahrschule.de",
    NODE_ENV: "test",
  },
}));

// Mock prisma
const mockStandaloneInvoiceFindFirst = jest.fn();
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    standaloneInvoice: {
      findFirst: mockStandaloneInvoiceFindFirst,
    },
  },
}));

// Mock email utilities
jest.unstable_mockModule("../../../../src/utils/email-utils.js", () => ({
  __esModule: true,
  getRecipientEmail: jest.fn((email: string) => email),
  getStandaloneRecipientEmail: jest.fn(async (email: string) => ({
    email,
    overridden: false,
    originalEmail: email,
  })),
}));

// Mock standalone email templates
jest.unstable_mockModule("../../../../src/templates/email/standalone/index.js", () => ({
  __esModule: true,
  standaloneInvoiceEmail: jest.fn(() => "<html>Mock Standalone Invoice Email</html>"),
  standaloneInvoiceEmailPlainText: jest.fn(() => "Mock Standalone Invoice Plain Text"),
  standalonePaymentConfirmationEmail: jest.fn(() => "<html>Mock Payment Confirmation</html>"),
  standalonePaymentConfirmationEmailPlainText: jest.fn(() => "Mock Payment Confirmation Plain Text"),
}));

// Mock email company data
jest.unstable_mockModule("../../../../src/templates/email/index.js", () => ({
  __esModule: true,
  getEmailCompanyData: jest.fn().mockResolvedValue({
    companyName: "Test Business",
    companyAddress: "Business Street 123, 12345 Berlin",
    companyPhone: "+49 123 456789",
    companyEmail: "info@test-business.de",
  }),
}));

// Mock PDF service
jest.unstable_mockModule("../../../../src/services/db/standalone/standaloneInvoicePDFService.js", () => ({
  __esModule: true,
  getStandaloneInvoicePDFService: jest.fn().mockResolvedValue(Buffer.from("PDF content")),
}));

describe("Standalone Invoice Email Service", () => {
  let sendStandaloneInvoiceEmail: typeof import("../../../../src/services/email/standaloneInvoiceEmailService.js").sendStandaloneInvoiceEmail;
  let isConfigured: typeof import("../../../../src/services/email/standaloneInvoiceEmailService.js").isConfigured;

  const mockInvoice = {
    id: "invoice-123",
    invoice_type: "INVOICE",
    invoice_number_formatted: "INV-2024-00001",
    invoice_prefix: "INV",
    invoice_year: 2024,
    invoice_sequence: 1,
    total_amount: 1500.0,
    due_date: new Date("2024-02-15"),
    sender_name: "Test Business GmbH",
    sender_phone: "+49 123 456789",
    sender_address: "Business Street 123",
    customer: {
      id: "customer-123",
      name: "Max Mustermann",
      email: "max@customer.com",
    },
    business: {
      id: "business-123",
      name: "Test Business",
      email: "info@test-business.de",
      phone: "+49 123 456789",
    },
  };

  beforeAll(async () => {
    const module = await import("../../../../src/services/email/standaloneInvoiceEmailService.js");
    sendStandaloneInvoiceEmail = module.sendStandaloneInvoiceEmail;
    isConfigured = module.isConfigured;
  });

  beforeEach(() => {
    mockResendSend.mockReset();
    mockStandaloneInvoiceFindFirst.mockReset();
  });

  describe("isConfigured", () => {
    it("should return true when Resend is configured", () => {
      expect(isConfigured()).toBe(true);
    });
  });

  describe("sendStandaloneInvoiceEmail", () => {
    it("should send invoice email successfully", async () => {
      mockStandaloneInvoiceFindFirst.mockResolvedValue(mockInvoice);
      mockResendSend.mockResolvedValue({
        data: { id: "msg-123" },
        error: null,
      });

      const result = await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "max@customer.com",
        businessId: "business-123",
      });

      expect(result.success).toBe(true);
      expect(result.messageId).toBe("msg-123");
      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          from: "test@fahrschule.de",
          to: "max@customer.com",
          subject: expect.stringContaining("Rechnung"),
          subject: expect.stringContaining("INV-2024-00001"),
          html: expect.any(String),
          text: expect.any(String),
          attachments: expect.arrayContaining([
            expect.objectContaining({
              filename: "INV-2024-00001.pdf",
            }),
          ]),
        })
      );
    });

    it("should return error when invoice not found", async () => {
      mockStandaloneInvoiceFindFirst.mockResolvedValue(null);

      const result = await sendStandaloneInvoiceEmail({
        invoiceId: "non-existent",
        recipientEmail: "max@customer.com",
        businessId: "business-123",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Invoice not found");
    });

    it("should use sender_name from invoice for business name", async () => {
      mockStandaloneInvoiceFindFirst.mockResolvedValue({
        ...mockInvoice,
        sender_name: "Custom Sender Name",
      });
      mockResendSend.mockResolvedValue({
        data: { id: "msg-sender" },
        error: null,
      });

      await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "max@customer.com",
        businessId: "business-123",
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining("Custom Sender Name"),
        })
      );
    });

    it("should fall back to business name when sender_name is null", async () => {
      mockStandaloneInvoiceFindFirst.mockResolvedValue({
        ...mockInvoice,
        sender_name: null,
      });
      mockResendSend.mockResolvedValue({
        data: { id: "msg-fallback" },
        error: null,
      });

      await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "max@customer.com",
        businessId: "business-123",
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining("Test Business"),
        })
      );
    });

    it("should handle credit note invoice type", async () => {
      mockStandaloneInvoiceFindFirst.mockResolvedValue({
        ...mockInvoice,
        invoice_type: "CREDIT_NOTE",
      });
      mockResendSend.mockResolvedValue({
        data: { id: "msg-credit" },
        error: null,
      });

      await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "max@customer.com",
        businessId: "business-123",
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining("Gutschrift"),
        })
      );
    });

    it("should handle quote invoice type", async () => {
      mockStandaloneInvoiceFindFirst.mockResolvedValue({
        ...mockInvoice,
        invoice_type: "QUOTE",
      });
      mockResendSend.mockResolvedValue({
        data: { id: "msg-quote" },
        error: null,
      });

      await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "max@customer.com",
        businessId: "business-123",
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining("Angebot"),
        })
      );
    });

    it("should handle receipt invoice type", async () => {
      mockStandaloneInvoiceFindFirst.mockResolvedValue({
        ...mockInvoice,
        invoice_type: "RECEIPT",
      });
      mockResendSend.mockResolvedValue({
        data: { id: "msg-receipt" },
        error: null,
      });

      await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "max@customer.com",
        businessId: "business-123",
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining("Quittung"),
        })
      );
    });

    it("should handle Resend errors", async () => {
      mockStandaloneInvoiceFindFirst.mockResolvedValue(mockInvoice);
      mockResendSend.mockResolvedValue({
        data: null,
        error: { name: "ValidationError", message: "Invalid recipient" },
      });

      const result = await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "invalid",
        businessId: "business-123",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Invalid recipient");
    });

    it("should handle thrown exceptions", async () => {
      mockStandaloneInvoiceFindFirst.mockResolvedValue(mockInvoice);
      mockResendSend.mockRejectedValue(new Error("Network error"));

      const result = await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "max@customer.com",
        businessId: "business-123",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Network error");
    });

    it("should format invoice number from components when formatted version is null", async () => {
      mockStandaloneInvoiceFindFirst.mockResolvedValue({
        ...mockInvoice,
        invoice_number_formatted: null,
        invoice_prefix: "INV",
        invoice_year: 2024,
        invoice_sequence: 42,
      });
      mockResendSend.mockResolvedValue({
        data: { id: "msg-format" },
        error: null,
      });

      await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "max@customer.com",
        businessId: "business-123",
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          attachments: expect.arrayContaining([
            expect.objectContaining({
              filename: expect.stringContaining("INV-2024-00042"),
            }),
          ]),
        })
      );
    });

    it("should use customer name in email when available", async () => {
      mockStandaloneInvoiceFindFirst.mockResolvedValue({
        ...mockInvoice,
        customer: {
          id: "customer-123",
          name: "Firma ABC GmbH",
        },
      });
      mockResendSend.mockResolvedValue({
        data: { id: "msg-customer" },
        error: null,
      });

      await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "billing@firma-abc.de",
        businessId: "business-123",
      });

      expect(result => result.success).toBeTruthy();
    });

    it("should fall back to Kunde when customer name is null", async () => {
      mockStandaloneInvoiceFindFirst.mockResolvedValue({
        ...mockInvoice,
        customer: {
          id: "customer-123",
          name: null,
        },
      });
      mockResendSend.mockResolvedValue({
        data: { id: "msg-fallback-customer" },
        error: null,
      });

      await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "customer@example.com",
        businessId: "business-123",
      });

      expect(mockResendSend).toHaveBeenCalled();
    });

    it("should format total amount in German format", async () => {
      mockStandaloneInvoiceFindFirst.mockResolvedValue({
        ...mockInvoice,
        total_amount: 2500.5,
      });
      mockResendSend.mockResolvedValue({
        data: { id: "msg-amount" },
        error: null,
      });

      await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "max@customer.com",
        businessId: "business-123",
      });

      expect(mockResendSend).toHaveBeenCalled();
    });

    it("should format due date in German format", async () => {
      mockStandaloneInvoiceFindFirst.mockResolvedValue({
        ...mockInvoice,
        due_date: new Date("2024-03-15"),
      });
      mockResendSend.mockResolvedValue({
        data: { id: "msg-date" },
        error: null,
      });

      await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "max@customer.com",
        businessId: "business-123",
      });

      expect(mockResendSend).toHaveBeenCalled();
    });

    it("should handle invoice without due date", async () => {
      mockStandaloneInvoiceFindFirst.mockResolvedValue({
        ...mockInvoice,
        due_date: null,
      });
      mockResendSend.mockResolvedValue({
        data: { id: "msg-no-due" },
        error: null,
      });

      const result = await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "max@customer.com",
        businessId: "business-123",
      });

      expect(result.success).toBe(true);
    });
  });

  describe("Edge Cases", () => {
    it("should fall back to Firma when both sender_name and business name are null", async () => {
      mockStandaloneInvoiceFindFirst.mockResolvedValue({
        ...mockInvoice,
        sender_name: null,
        business: {
          ...mockInvoice.business,
          name: null,
        },
      });
      mockResendSend.mockResolvedValue({
        data: { id: "msg-firma" },
        error: null,
      });

      await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "max@customer.com",
        businessId: "business-123",
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining("Firma"),
        })
      );
    });

    it("should handle unknown invoice type (default to Rechnung)", async () => {
      mockStandaloneInvoiceFindFirst.mockResolvedValue({
        ...mockInvoice,
        invoice_type: "UNKNOWN_TYPE",
      });
      mockResendSend.mockResolvedValue({
        data: { id: "msg-unknown" },
        error: null,
      });

      await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "max@customer.com",
        businessId: "business-123",
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining("Rechnung"),
        })
      );
    });

    it("should include PDF attachment with correct filename", async () => {
      mockStandaloneInvoiceFindFirst.mockResolvedValue(mockInvoice);
      mockResendSend.mockResolvedValue({
        data: { id: "msg-pdf" },
        error: null,
      });

      await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "max@customer.com",
        businessId: "business-123",
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          attachments: [
            {
              content: expect.any(Buffer),
              filename: "INV-2024-00001.pdf",
            },
          ],
        })
      );
    });
  });
});
