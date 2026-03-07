/**
 * Standalone Invoice Service - Send Flow Tests
 *
 * Tests the sendInvoiceService() Stripe payment link integration:
 * - Creates Stripe link when Stripe is configured
 * - Sends invoice without link when Stripe is not configured
 * - Handles Stripe link creation failure gracefully (doesn't block sending)
 */

import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { appErrorMock } from "../../../../helpers/app-error.mock.js";

// Mock app errors
jest.unstable_mockModule("@/middleware/appError.js", () => appErrorMock);

// Mock logger
jest.unstable_mockModule("@/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  },
}));

// Mock service translation helper
jest.unstable_mockModule("@/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      recordNotFound: (name: string) => `${name} not found`,
    },
    custom: (key: string) => key,
  },
  createServiceMessages: jest.fn().mockReturnValue({
    validation: {
      recordNotFound: (name: string) => `${name} not found`,
    },
    custom: (key: string) => key,
  }),
}));

// Mock PDF service
jest.unstable_mockModule(
  "@/services/db/standalone/standaloneInvoicePDFService.js",
  () => ({
    generateAndUploadStandaloneInvoicePDF: jest.fn(),
  })
);

// --- Prisma mock ---
const mockInvoiceFindFirst = jest.fn();
const mockInvoiceUpdate = jest.fn();
const mockPaymentSettingsFindUnique = jest.fn();

jest.unstable_mockModule("@/prismaClient.js", () => ({
  __esModule: true,
  default: {
    standaloneInvoice: {
      findFirst: mockInvoiceFindFirst,
      update: mockInvoiceUpdate,
    },
    businessPaymentSettings: {
      findUnique: mockPaymentSettingsFindUnique,
    },
  },
}));

// --- Dynamic import mocks ---
const mockCreateStripePaymentLink = jest.fn();
jest.unstable_mockModule(
  "@/services/db/standalone/standalonePaymentService.js",
  () => ({
    createStripePaymentLink: mockCreateStripePaymentLink,
    recordPaymentService: jest.fn(),
  })
);

jest.unstable_mockModule("@/config/env.js", () => ({
  env: { CLIENT_URL: "https://app.example.com" },
}));

const mockSendStandaloneInvoiceEmail = jest.fn();
jest.unstable_mockModule(
  "@/services/email/standaloneInvoiceEmailService.js",
  () => ({
    sendStandaloneInvoiceEmail: mockSendStandaloneInvoiceEmail,
  })
);

// --- Import service under test ---
const { sendInvoiceService } = await import(
  "@/services/db/standalone/standaloneInvoiceService.js"
);

// --- Test data ---
const BUSINESS_ID = "biz_123";
const INVOICE_ID = "inv_456";

const baseInvoice = {
  id: INVOICE_ID,
  business_id: BUSINESS_ID,
  status: "DRAFT",
  invoice_number_formatted: "INV-2026-001",
  deleted_at: null,
  customer: {
    id: "cust_789",
    email: "kunde@example.com",
    name: "Max Mustermann",
  },
};

describe("sendInvoiceService — Stripe payment link integration", () => {
  beforeEach(() => {
    jest.clearAllMocks();

    // Default: invoice exists
    mockInvoiceFindFirst.mockResolvedValue({ ...baseInvoice });
    mockInvoiceUpdate.mockResolvedValue({ ...baseInvoice, status: "SENT" });

    // Default: email sends successfully
    mockSendStandaloneInvoiceEmail.mockResolvedValue({ success: true });

    // Default: getInvoiceService returns updated invoice (reuses findFirst)
    // The service calls getInvoiceService at the end which calls findFirst again
    mockInvoiceFindFirst.mockResolvedValue({ ...baseInvoice, status: "SENT" });
  });

  it("should create Stripe link and pass paymentUrl to email when Stripe is configured", async () => {
    mockPaymentSettingsFindUnique.mockResolvedValue({
      business_id: BUSINESS_ID,
      stripe_enabled: true,
      stripe_secret_key_encrypted: "encrypted_sk_test_123",
    });

    mockCreateStripePaymentLink.mockResolvedValue({
      url: "https://checkout.stripe.com/pay/cs_test_abc",
      sessionId: "cs_test_abc",
      expiresAt: new Date(),
    });

    await sendInvoiceService(INVOICE_ID, BUSINESS_ID);

    // Verify Stripe link was created with correct params
    expect(mockCreateStripePaymentLink).toHaveBeenCalledWith({
      invoiceId: INVOICE_ID,
      businessId: BUSINESS_ID,
      successUrl: "https://app.example.com/invoice/pay/success",
      cancelUrl: "https://app.example.com/invoice/pay/cancel",
    });

    // Verify email was sent WITH paymentUrl
    expect(mockSendStandaloneInvoiceEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        paymentUrl: "https://checkout.stripe.com/pay/cs_test_abc",
        invoiceId: INVOICE_ID,
        recipientEmail: "kunde@example.com",
        businessId: BUSINESS_ID,
      })
    );
  });

  it("should send invoice without payment link when Stripe is NOT configured", async () => {
    mockPaymentSettingsFindUnique.mockResolvedValue(null);

    await sendInvoiceService(INVOICE_ID, BUSINESS_ID);

    // Stripe link should NOT be created
    expect(mockCreateStripePaymentLink).not.toHaveBeenCalled();

    // Email should still be sent, without paymentUrl
    expect(mockSendStandaloneInvoiceEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        invoiceId: INVOICE_ID,
        recipientEmail: "kunde@example.com",
      })
    );
    expect(mockSendStandaloneInvoiceEmail).toHaveBeenCalledWith(
      expect.not.objectContaining({
        paymentUrl: expect.anything(),
      })
    );
  });

  it("should send invoice without payment link when Stripe is disabled", async () => {
    mockPaymentSettingsFindUnique.mockResolvedValue({
      business_id: BUSINESS_ID,
      stripe_enabled: false,
      stripe_secret_key_encrypted: "encrypted_sk_test_123",
    });

    await sendInvoiceService(INVOICE_ID, BUSINESS_ID);

    expect(mockCreateStripePaymentLink).not.toHaveBeenCalled();
    expect(mockSendStandaloneInvoiceEmail).toHaveBeenCalled();
  });

  it("should send invoice without payment link when Stripe key is missing", async () => {
    mockPaymentSettingsFindUnique.mockResolvedValue({
      business_id: BUSINESS_ID,
      stripe_enabled: true,
      stripe_secret_key_encrypted: null,
    });

    await sendInvoiceService(INVOICE_ID, BUSINESS_ID);

    expect(mockCreateStripePaymentLink).not.toHaveBeenCalled();
    expect(mockSendStandaloneInvoiceEmail).toHaveBeenCalled();
  });

  it("should send invoice successfully even when Stripe link creation fails", async () => {
    mockPaymentSettingsFindUnique.mockResolvedValue({
      business_id: BUSINESS_ID,
      stripe_enabled: true,
      stripe_secret_key_encrypted: "encrypted_sk_test_123",
    });

    mockCreateStripePaymentLink.mockRejectedValue(
      new Error("Stripe API error: invalid key")
    );

    // Spy on console.warn to verify the warning is logged
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});

    // Should NOT throw — email should still send
    await sendInvoiceService(INVOICE_ID, BUSINESS_ID);

    // Verify warning was logged
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("Failed to create Stripe payment link"),
      expect.any(Error)
    );

    // Email should still be sent, without paymentUrl
    expect(mockSendStandaloneInvoiceEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        invoiceId: INVOICE_ID,
        recipientEmail: "kunde@example.com",
      })
    );

    warnSpy.mockRestore();
  });

  it("should skip Stripe link for already PAID invoices", async () => {
    mockInvoiceFindFirst.mockResolvedValue({
      ...baseInvoice,
      status: "PAID",
    });

    // PAID is not in allowed statuses for sending, so it should throw
    await expect(
      sendInvoiceService(INVOICE_ID, BUSINESS_ID)
    ).rejects.toThrow();

    expect(mockCreateStripePaymentLink).not.toHaveBeenCalled();
    expect(mockSendStandaloneInvoiceEmail).not.toHaveBeenCalled();
  });

  it("should use custom recipient email when provided", async () => {
    mockPaymentSettingsFindUnique.mockResolvedValue(null);

    await sendInvoiceService(
      INVOICE_ID,
      BUSINESS_ID,
      undefined,
      "custom@example.com"
    );

    expect(mockSendStandaloneInvoiceEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientEmail: "custom@example.com",
      })
    );
  });
});
