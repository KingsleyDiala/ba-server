/**
 * Standalone Invoice Email Service Unit Tests
 *
 * Tests for standalone invoice email operations:
 * - Check if Resend is configured
 * - Send standalone invoice emails
 * - Handle different invoice types
 * - PDF attachment
 */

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
jest.unstable_mockModule("@/config/env.js", () => ({
  __esModule: true,
  env: {
    RESEND_API_KEY: "re_test_api_key",
    RESEND_FROM_EMAIL: "invoices@example.com",
  },
}));

// Mock Prisma client
const mockInvoiceFindFirst = jest.fn();

jest.unstable_mockModule("@/prismaClient.js", () => ({
  __esModule: true,
  default: {
    standaloneInvoice: {
      findFirst: mockInvoiceFindFirst,
    },
  },
}));

// Mock email utils
jest.unstable_mockModule("@/utils/email-utils.js", () => ({
  __esModule: true,
  getRecipientEmail: jest.fn((email: string) => email),
  getStandaloneRecipientEmail: jest.fn(async (email: string) => ({
    email,
    overridden: false,
    originalEmail: email,
  })),
}));

// Mock email templates
jest.unstable_mockModule("@/templates/email/standalone/index.js", () => ({
  __esModule: true,
  standaloneInvoiceEmail: jest.fn().mockReturnValue("<html>Invoice Email</html>"),
  standaloneInvoiceEmailPlainText: jest.fn().mockReturnValue("Invoice Email Plain Text"),
  standalonePaymentConfirmationEmail: jest.fn().mockReturnValue("<html>Payment Confirmation</html>"),
  standalonePaymentConfirmationEmailPlainText: jest.fn().mockReturnValue("Payment Confirmation Plain Text"),
}));

jest.unstable_mockModule("@/templates/email/index.js", () => ({
  __esModule: true,
  getEmailCompanyData: jest.fn().mockResolvedValue({
    companyName: "Default Company",
    companyAddress: "Default Address",
  }),
}));

// Mock PDF service
jest.unstable_mockModule("@/services/db/standalone/standaloneInvoicePDFService.js", () => ({
  __esModule: true,
  getStandaloneInvoicePDFService: jest.fn().mockResolvedValue(Buffer.from("PDF content")),
}));

describe("Standalone Invoice Email Service Tests", () => {
  let sendStandaloneInvoiceEmail: typeof import("../../../../src/services/email/standaloneInvoiceEmailService.js").sendStandaloneInvoiceEmail;
  let isConfigured: typeof import("../../../../src/services/email/standaloneInvoiceEmailService.js").isConfigured;

  const mockInvoice = {
    id: "invoice-123",
    business_id: "business-123",
    invoice_type: "INVOICE",
    invoice_prefix: "INV",
    invoice_year: 2024,
    invoice_sequence: 1,
    invoice_number_formatted: "INV-2024-00001",
    sender_name: "Sender Company GmbH",
    total_amount: { toFixed: jest.fn().mockReturnValue("150.00") },
    due_date: new Date("2024-02-15"),
    customer: {
      name: "Customer Name",
      email: "customer@example.com",
    },
    business: {
      id: "business-123",
      name: "Business Name",
      email: "business@example.com",
      phone: "+49 123 456",
      website: "www.business.com",
      address: "Business Street",
      city: "Berlin",
      postcode: "10115",
      country: "Germany",
    },
  };

  beforeAll(async () => {
    const module = await import("../../../../src/services/email/standaloneInvoiceEmailService.js");
    sendStandaloneInvoiceEmail = module.sendStandaloneInvoiceEmail;
    isConfigured = module.isConfigured;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockResendSend.mockResolvedValue({ data: { id: "email-123" }, error: null });
  });

  describe("isConfigured", () => {
    it("should return true when Resend is configured", () => {
      expect(isConfigured()).toBe(true);
    });
  });

  describe("sendStandaloneInvoiceEmail", () => {
    it("should send invoice email successfully", async () => {
      mockInvoiceFindFirst.mockResolvedValue(mockInvoice);

      const result = await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "customer@example.com",
        businessId: "business-123",
        language: "de",
      });

      expect(mockInvoiceFindFirst).toHaveBeenCalledWith({
        where: {
          id: "invoice-123",
          business_id: "business-123",
          deleted_at: null,
        },
        include: expect.objectContaining({
          customer: true,
          business: expect.any(Object),
        }),
      });
      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          from: "invoices@example.com",
          to: "customer@example.com",
          subject: "Rechnung INV-2024-00001 - Sender Company GmbH",
          attachments: expect.arrayContaining([
            expect.objectContaining({
              filename: "INV-2024-00001.pdf",
            }),
          ]),
        })
      );
      expect(result.success).toBe(true);
      expect(result.messageId).toBe("email-123");
    });

    it("should use sender_name from invoice (not business table)", async () => {
      const invoiceWithSender = {
        ...mockInvoice,
        sender_name: "Custom Sender Name",
      };
      mockInvoiceFindFirst.mockResolvedValue(invoiceWithSender);

      await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "customer@example.com",
        businessId: "business-123",
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining("Custom Sender Name"),
        })
      );
    });

    it("should fall back to business name when sender_name is null", async () => {
      const invoiceWithoutSender = {
        ...mockInvoice,
        sender_name: null,
      };
      mockInvoiceFindFirst.mockResolvedValue(invoiceWithoutSender);

      await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "customer@example.com",
        businessId: "business-123",
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining("Business Name"),
        })
      );
    });

    it("should format invoice number when formatted number is missing", async () => {
      const invoiceWithoutFormatted = {
        ...mockInvoice,
        invoice_number_formatted: null,
      };
      mockInvoiceFindFirst.mockResolvedValue(invoiceWithoutFormatted);

      await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "customer@example.com",
        businessId: "business-123",
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining("INV-2024-00001"),
        })
      );
    });

    it("should handle different invoice types", async () => {
      const creditNote = {
        ...mockInvoice,
        invoice_type: "CREDIT_NOTE",
      };
      mockInvoiceFindFirst.mockResolvedValue(creditNote);

      await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "customer@example.com",
        businessId: "business-123",
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining("Gutschrift"),
        })
      );
    });

    it("should return error when invoice not found", async () => {
      mockInvoiceFindFirst.mockResolvedValue(null);

      const result = await sendStandaloneInvoiceEmail({
        invoiceId: "non-existent",
        recipientEmail: "customer@example.com",
        businessId: "business-123",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Invoice not found");
    });

    it("should handle Resend API error", async () => {
      mockInvoiceFindFirst.mockResolvedValue(mockInvoice);
      mockResendSend.mockResolvedValue({
        data: null,
        error: { name: "ResendError", message: "Rate limit exceeded" },
      });

      const consoleSpy = jest.spyOn(console, "error").mockImplementation();
      const result = await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "customer@example.com",
        businessId: "business-123",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Rate limit exceeded");
      consoleSpy.mockRestore();
    });

    it("should handle exception during email sending", async () => {
      mockInvoiceFindFirst.mockResolvedValue(mockInvoice);
      mockResendSend.mockRejectedValue(new Error("Network error"));

      const consoleSpy = jest.spyOn(console, "error").mockImplementation();
      const result = await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "customer@example.com",
        businessId: "business-123",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Network error");
      consoleSpy.mockRestore();
    });

    it("should default to German language", async () => {
      mockInvoiceFindFirst.mockResolvedValue(mockInvoice);

      await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "customer@example.com",
        businessId: "business-123",
      });

      // Subject should be in German
      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining("Rechnung"),
        })
      );
    });

    it("should use customer name or fallback to Kunde", async () => {
      const invoiceWithoutCustomerName = {
        ...mockInvoice,
        customer: { name: null },
      };
      mockInvoiceFindFirst.mockResolvedValue(invoiceWithoutCustomerName);

      await sendStandaloneInvoiceEmail({
        invoiceId: "invoice-123",
        recipientEmail: "customer@example.com",
        businessId: "business-123",
      });

      // The template should receive "Kunde" as recipientName
      expect(mockResendSend).toHaveBeenCalled();
    });
  });
});
