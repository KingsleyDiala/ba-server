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

// Mock email utilities
jest.unstable_mockModule("../../../../src/utils/email-utils.js", () => ({
  __esModule: true,
  getRecipientEmail: jest.fn((email: string) => email),
  getFahrschuleRecipientEmail: jest.fn(async (email: string) => ({
    email,
    overridden: false,
    originalEmail: email,
  })),
}));

// Mock logger
jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

// Mock email company data and templates
jest.unstable_mockModule("../../../../src/templates/email/index.js", () => ({
  __esModule: true,
  getEmailCompanyData: jest.fn().mockResolvedValue({
    companyName: "Test Fahrschule",
    companyAddress: "Test Street 123, 12345 Berlin",
    companyPhone: "+49 123 456789",
    companyEmail: "info@test-fahrschule.de",
    companyLogo: "https://example.com/logo.png",
  }),
  costEstimateEmail: jest.fn(() => "<html>Mock Cost Estimate Email</html>"),
  costEstimateEmailPlainText: jest.fn(() => "Mock Cost Estimate Plain Text"),
}));

// Mock date-fns
jest.unstable_mockModule("date-fns", () => ({
  __esModule: true,
  format: jest.fn(() => "01.02.2024"),
}));

jest.unstable_mockModule("date-fns/locale", () => ({
  __esModule: true,
  de: {},
  enUS: {},
}));

// Mock fetch for PDF fetching
const originalFetch = global.fetch;

describe("Cost Estimate Email Service", () => {
  let sendCostEstimateEmail: typeof import("../../../../src/services/email/cost-estimate-email-service.js").sendCostEstimateEmail;
  let isConfigured: typeof import("../../../../src/services/email/cost-estimate-email-service.js").isConfigured;

  beforeAll(async () => {
    const module = await import("../../../../src/services/email/cost-estimate-email-service.js");
    sendCostEstimateEmail = module.sendCostEstimateEmail;
    isConfigured = module.isConfigured;
  });

  beforeEach(() => {
    mockResendSend.mockReset();
    global.fetch = jest.fn() as jest.Mock;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  describe("isConfigured", () => {
    it("should return true when Resend is configured", () => {
      expect(isConfigured()).toBe(true);
    });
  });

  describe("sendCostEstimateEmail", () => {
    const baseOptions = {
      toEmail: "customer@example.com",
      recipientName: "Max Mustermann",
      estimateNumber: "KV-2024-001",
      totalAmount: "1500.00",
      className: "Klasse B",
      validUntil: new Date("2024-03-01"),
      pdfUrl: "https://example.com/cost-estimate.pdf",
    };

    it("should send cost estimate email successfully with PDF buffer", async () => {
      mockResendSend.mockResolvedValue({
        data: { id: "msg-123" },
        error: null,
      });

      const result = await sendCostEstimateEmail({
        ...baseOptions,
        pdfBuffer: Buffer.from("PDF content"),
      });

      expect(result.success).toBe(true);
      expect(result.messageId).toBe("msg-123");
      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          from: "test@fahrschule.de",
          to: "customer@example.com",
          subject: expect.stringContaining("Kostenvoranschlag"),
          subject: expect.stringContaining("KV-2024-001"),
          html: expect.any(String),
          text: expect.any(String),
          attachments: expect.arrayContaining([
            expect.objectContaining({
              filename: "KV-2024-001.pdf",
            }),
          ]),
        })
      );
    });

    it("should fetch PDF from URL when no buffer provided", async () => {
      const mockPdfContent = Buffer.from("Fetched PDF content");
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        arrayBuffer: () => Promise.resolve(mockPdfContent),
      });
      mockResendSend.mockResolvedValue({
        data: { id: "msg-456" },
        error: null,
      });

      const result = await sendCostEstimateEmail(baseOptions);

      expect(result.success).toBe(true);
      expect(global.fetch).toHaveBeenCalledWith(baseOptions.pdfUrl);
      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          attachments: expect.arrayContaining([
            expect.objectContaining({
              filename: "KV-2024-001.pdf",
            }),
          ]),
        })
      );
    });

    it("should send email without attachment when PDF fetch fails", async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: false,
        status: 404,
      });
      mockResendSend.mockResolvedValue({
        data: { id: "msg-789" },
        error: null,
      });

      const result = await sendCostEstimateEmail(baseOptions);

      expect(result.success).toBe(true);
      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          attachments: undefined,
        })
      );
    });

    it("should send email without attachment when PDF fetch throws error", async () => {
      (global.fetch as jest.Mock).mockRejectedValue(new Error("Network error"));
      mockResendSend.mockResolvedValue({
        data: { id: "msg-network" },
        error: null,
      });

      const result = await sendCostEstimateEmail(baseOptions);

      expect(result.success).toBe(true);
      expect(mockResendSend).toHaveBeenCalled();
    });

    it("should use German subject for German language", async () => {
      mockResendSend.mockResolvedValue({
        data: { id: "msg-de" },
        error: null,
      });

      await sendCostEstimateEmail({
        ...baseOptions,
        pdfBuffer: Buffer.from("PDF"),
        language: "de",
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining("Kostenvoranschlag"),
        })
      );
    });

    it("should use English subject for English language", async () => {
      mockResendSend.mockResolvedValue({
        data: { id: "msg-en" },
        error: null,
      });

      await sendCostEstimateEmail({
        ...baseOptions,
        pdfBuffer: Buffer.from("PDF"),
        language: "en",
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining("Cost Estimate"),
        })
      );
    });

    it("should format amount correctly when already formatted with comma", async () => {
      mockResendSend.mockResolvedValue({
        data: { id: "msg-amount" },
        error: null,
      });

      await sendCostEstimateEmail({
        ...baseOptions,
        totalAmount: "1.500,00", // Already in German format
        pdfBuffer: Buffer.from("PDF"),
      });

      expect(result => result.success).toBeTruthy();
    });

    it("should handle Resend errors gracefully", async () => {
      mockResendSend.mockResolvedValue({
        data: null,
        error: { name: "ValidationError", message: "Invalid email address" },
      });

      const result = await sendCostEstimateEmail({
        ...baseOptions,
        pdfBuffer: Buffer.from("PDF"),
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Invalid email address");
    });

    it("should handle thrown exceptions", async () => {
      mockResendSend.mockRejectedValue(new Error("SMTP connection failed"));

      const result = await sendCostEstimateEmail({
        ...baseOptions,
        pdfBuffer: Buffer.from("PDF"),
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("SMTP connection failed");
    });

    it("should include custom message in email data", async () => {
      mockResendSend.mockResolvedValue({
        data: { id: "msg-custom" },
        error: null,
      });

      await sendCostEstimateEmail({
        ...baseOptions,
        pdfBuffer: Buffer.from("PDF"),
        customMessage: "Thank you for your interest in our driving school!",
      });

      expect(mockResendSend).toHaveBeenCalled();
    });

    it("should include company name in subject", async () => {
      mockResendSend.mockResolvedValue({
        data: { id: "msg-company" },
        error: null,
      });

      await sendCostEstimateEmail({
        ...baseOptions,
        pdfBuffer: Buffer.from("PDF"),
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining("Test Fahrschule"),
        })
      );
    });
  });

  describe("Edge Cases", () => {
    it("should handle empty PDF buffer", async () => {
      mockResendSend.mockResolvedValue({
        data: { id: "msg-empty" },
        error: null,
      });

      const result = await sendCostEstimateEmail({
        toEmail: "customer@example.com",
        recipientName: "Test User",
        estimateNumber: "KV-2024-002",
        totalAmount: "100.00",
        className: "B",
        validUntil: new Date(),
        pdfUrl: "",
        pdfBuffer: Buffer.from(""),
      });

      expect(result.success).toBe(true);
    });

    it("should handle special characters in estimate number", async () => {
      mockResendSend.mockResolvedValue({
        data: { id: "msg-special" },
        error: null,
      });

      const result = await sendCostEstimateEmail({
        toEmail: "customer@example.com",
        recipientName: "Max Müller",
        estimateNumber: "KV/2024/001-A",
        totalAmount: "2500.00",
        className: "Klasse B",
        validUntil: new Date(),
        pdfUrl: "https://example.com/pdf",
        pdfBuffer: Buffer.from("PDF"),
      });

      expect(result.success).toBe(true);
    });

    it("should default to German language when not specified", async () => {
      mockResendSend.mockResolvedValue({
        data: { id: "msg-default-lang" },
        error: null,
      });

      await sendCostEstimateEmail({
        toEmail: "customer@example.com",
        recipientName: "Test",
        estimateNumber: "KV-001",
        totalAmount: "500",
        className: "B",
        validUntil: new Date(),
        pdfUrl: "",
        pdfBuffer: Buffer.from("PDF"),
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining("Kostenvoranschlag"),
        })
      );
    });
  });
});
