/**
 * Standalone Payment Service Tests
 *
 * Tests for standalone invoice payment processing with Stripe integration.
 * Covers payment link creation, payment recording, payment status retrieval,
 * and various edge cases for partial payments and voided invoices.
 */

import { jest, describe, beforeAll, beforeEach, it, expect } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";
import type { StandaloneInvoiceStatus } from "@prisma/client";

// ============================================================
// Mock Setup
// ============================================================

const mockPrismaClient = {
  standaloneInvoice: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  stripeCustomerStandalone: {
    findUnique: jest.fn(),
    create: jest.fn(),
  },
  customer: {
    findUnique: jest.fn(),
  },
  businessPaymentSettings: {
    findUnique: jest.fn(),
  },
  standaloneInvoiceAuditLog: {
    create: jest.fn(),
  },
};

jest.unstable_mockModule("@/prismaClient.js", () => ({
  default: mockPrismaClient,
}));

// Mock crypto-utils
const mockDecrypt = jest.fn().mockReturnValue("sk_test_mock_stripe_key");
jest.unstable_mockModule("@/utils/crypto-utils.js", () => ({
  decrypt: mockDecrypt,
}));

// Mock logger
const mockLogger = {
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
};
jest.unstable_mockModule("@/utils/logger.js", () => ({
  logger: mockLogger,
}));

// Mock Stripe
const mockStripeCustomersCreate = jest.fn();
const mockStripeCheckoutSessionsCreate = jest.fn();
const mockStripeInstance = {
  customers: {
    create: mockStripeCustomersCreate,
  },
  checkout: {
    sessions: {
      create: mockStripeCheckoutSessionsCreate,
    },
  },
};

jest.unstable_mockModule("stripe", () => ({
  default: jest.fn().mockImplementation(() => mockStripeInstance),
}));

// Import service after mocks
let standalonePaymentService: typeof import("@/services/db/standalone/standalonePaymentService.js");

// ============================================================
// Test Data Factories
// ============================================================

interface StandaloneInvoice {
  id: string;
  business_id: string;
  customer_id: string;
  invoice_number_formatted: string;
  invoice_prefix: string;
  invoice_year: number;
  invoice_sequence: number;
  status: StandaloneInvoiceStatus;
  total_amount: Decimal;
  amount_paid: Decimal;
  balance_due: Decimal;
  currency: string;
  payment_link_url: string | null;
  payment_link_expires_at: Date | null;
  payment_method: string | null;
  payment_reference: string | null;
  paid_at: Date | null;
  deleted_at: Date | null;
  customer?: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
  };
  business?: {
    id: string;
    name: string;
    payment_settings: {
      stripe_enabled: boolean;
      stripe_secret_key_encrypted: string | null;
      payment_link_expiry_hours: number;
    } | null;
  };
}

function createMockStandaloneInvoice(overrides: Partial<StandaloneInvoice> = {}): StandaloneInvoice {
  return {
    id: "invoice-1",
    business_id: "business-1",
    customer_id: "customer-1",
    invoice_number_formatted: "INV-2024-00001",
    invoice_prefix: "INV",
    invoice_year: 2024,
    invoice_sequence: 1,
    status: "SENT" as StandaloneInvoiceStatus,
    total_amount: new Decimal("100.00"),
    amount_paid: new Decimal("0.00"),
    balance_due: new Decimal("100.00"),
    currency: "EUR",
    payment_link_url: null,
    payment_link_expires_at: null,
    payment_method: null,
    payment_reference: null,
    paid_at: null,
    deleted_at: null,
    ...overrides,
  };
}

function createMockCustomer(overrides = {}) {
  return {
    id: "customer-1",
    name: "Max Mustermann",
    email: "max@example.com",
    phone: "+49123456789",
    ...overrides,
  };
}

function createMockPaymentSettings(overrides = {}) {
  return {
    stripe_enabled: true,
    stripe_secret_key_encrypted: "encrypted_key",
    payment_link_expiry_hours: 72,
    ...overrides,
  };
}

function createMockBusiness(overrides = {}) {
  return {
    id: "business-1",
    name: "Test Business GmbH",
    payment_settings: createMockPaymentSettings(),
    ...overrides,
  };
}

// ============================================================
// Test Suite
// ============================================================

describe("Standalone Payment Service", () => {
  beforeAll(async () => {
    standalonePaymentService = await import(
      "@/services/db/standalone/standalonePaymentService.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockDecrypt.mockReturnValue("sk_test_mock_stripe_key");
  });

  // ============================================================
  // getOrCreateStripeCustomer Tests
  // ============================================================

  describe("getOrCreateStripeCustomer", () => {
    it("should return existing Stripe customer if already linked", async () => {
      const existingStripeCustomer = {
        id: "stripe-link-1",
        customer_id: "customer-1",
        stripe_customer_id: "cus_existing123",
        email: "max@example.com",
        name: "Max Mustermann",
      };

      mockPrismaClient.stripeCustomerStandalone.findUnique.mockResolvedValue(existingStripeCustomer);

      const result = await standalonePaymentService.getOrCreateStripeCustomer(
        "customer-1",
        "business-1"
      );

      expect(result.stripeCustomerId).toBe("cus_existing123");
      expect(mockStripeCustomersCreate).not.toHaveBeenCalled();
    });

    it("should create new Stripe customer if not linked", async () => {
      mockPrismaClient.stripeCustomerStandalone.findUnique.mockResolvedValue(null);
      mockPrismaClient.customer.findUnique.mockResolvedValue(createMockCustomer());
      mockPrismaClient.businessPaymentSettings.findUnique.mockResolvedValue(
        createMockPaymentSettings()
      );

      mockStripeCustomersCreate.mockResolvedValue({
        id: "cus_new123",
      });

      mockPrismaClient.stripeCustomerStandalone.create.mockResolvedValue({
        id: "stripe-link-new",
        customer_id: "customer-1",
        stripe_customer_id: "cus_new123",
        email: "max@example.com",
        name: "Max Mustermann",
      });

      const result = await standalonePaymentService.getOrCreateStripeCustomer(
        "customer-1",
        "business-1"
      );

      expect(result.stripeCustomerId).toBe("cus_new123");
      expect(mockStripeCustomersCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          email: "max@example.com",
          name: "Max Mustermann",
          phone: "+49123456789",
          metadata: expect.objectContaining({
            customer_id: "customer-1",
            business_id: "business-1",
            source: "babm_standalone",
          }),
        })
      );
    });

    it("should throw NotFoundError if customer does not exist", async () => {
      mockPrismaClient.stripeCustomerStandalone.findUnique.mockResolvedValue(null);
      mockPrismaClient.customer.findUnique.mockResolvedValue(null);

      await expect(
        standalonePaymentService.getOrCreateStripeCustomer("non-existent", "business-1")
      ).rejects.toThrow("Customer not found");
    });

    it("should throw AppError if Stripe is not configured", async () => {
      mockPrismaClient.stripeCustomerStandalone.findUnique.mockResolvedValue(null);
      mockPrismaClient.customer.findUnique.mockResolvedValue(createMockCustomer());
      mockPrismaClient.businessPaymentSettings.findUnique.mockResolvedValue({
        stripe_enabled: false,
        stripe_secret_key_encrypted: null,
      });

      await expect(
        standalonePaymentService.getOrCreateStripeCustomer("customer-1", "business-1")
      ).rejects.toThrow("Stripe is not configured for this business");
    });

    it("should throw AppError if Stripe secret key is missing", async () => {
      mockPrismaClient.stripeCustomerStandalone.findUnique.mockResolvedValue(null);
      mockPrismaClient.customer.findUnique.mockResolvedValue(createMockCustomer());
      mockPrismaClient.businessPaymentSettings.findUnique.mockResolvedValue({
        stripe_enabled: true,
        stripe_secret_key_encrypted: null,
      });

      await expect(
        standalonePaymentService.getOrCreateStripeCustomer("customer-1", "business-1")
      ).rejects.toThrow("Stripe is not configured for this business");
    });

    it("should handle customer without email", async () => {
      mockPrismaClient.stripeCustomerStandalone.findUnique.mockResolvedValue(null);
      mockPrismaClient.customer.findUnique.mockResolvedValue(
        createMockCustomer({ email: null })
      );
      mockPrismaClient.businessPaymentSettings.findUnique.mockResolvedValue(
        createMockPaymentSettings()
      );

      mockStripeCustomersCreate.mockResolvedValue({ id: "cus_noemail123" });
      mockPrismaClient.stripeCustomerStandalone.create.mockResolvedValue({
        id: "stripe-link-1",
        stripe_customer_id: "cus_noemail123",
      });

      const result = await standalonePaymentService.getOrCreateStripeCustomer(
        "customer-1",
        "business-1"
      );

      expect(mockStripeCustomersCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          email: undefined, // undefined instead of null for Stripe
          name: "Max Mustermann",
        })
      );
      expect(result.stripeCustomerId).toBe("cus_noemail123");
    });

    it("should handle customer without phone", async () => {
      mockPrismaClient.stripeCustomerStandalone.findUnique.mockResolvedValue(null);
      mockPrismaClient.customer.findUnique.mockResolvedValue(
        createMockCustomer({ phone: null })
      );
      mockPrismaClient.businessPaymentSettings.findUnique.mockResolvedValue(
        createMockPaymentSettings()
      );

      mockStripeCustomersCreate.mockResolvedValue({ id: "cus_nophone123" });
      mockPrismaClient.stripeCustomerStandalone.create.mockResolvedValue({
        id: "stripe-link-1",
        stripe_customer_id: "cus_nophone123",
      });

      const result = await standalonePaymentService.getOrCreateStripeCustomer(
        "customer-1",
        "business-1"
      );

      expect(mockStripeCustomersCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          phone: undefined,
        })
      );
      expect(result.stripeCustomerId).toBe("cus_nophone123");
    });
  });

  // ============================================================
  // createStripePaymentLink Tests
  // ============================================================

  describe("createStripePaymentLink", () => {
    const mockInput = {
      invoiceId: "invoice-1",
      businessId: "business-1",
      successUrl: "https://example.com/success",
      cancelUrl: "https://example.com/cancel",
    };

    it("should create a payment link for unpaid invoice", async () => {
      const mockInvoice = createMockStandaloneInvoice({
        customer: createMockCustomer(),
        business: createMockBusiness(),
      });

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockPrismaClient.stripeCustomerStandalone.findUnique.mockResolvedValue({
        id: "stripe-link-1",
        stripe_customer_id: "cus_test123",
      });

      mockStripeCheckoutSessionsCreate.mockResolvedValue({
        id: "cs_test123",
        url: "https://checkout.stripe.com/pay/cs_test123",
      });

      mockPrismaClient.standaloneInvoice.update.mockResolvedValue({
        ...mockInvoice,
        payment_link_url: "https://checkout.stripe.com/pay/cs_test123",
      });

      const result = await standalonePaymentService.createStripePaymentLink(mockInput);

      expect(result.url).toBe("https://checkout.stripe.com/pay/cs_test123");
      expect(result.paymentProvider).toBe("stripe");
      expect(result.amount).toBe(100);
    });

    it("should throw NotFoundError if invoice not found", async () => {
      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(null);

      await expect(
        standalonePaymentService.createStripePaymentLink(mockInput)
      ).rejects.toThrow("Invoice not found");
    });

    it("should throw AppError if invoice is already paid", async () => {
      const paidInvoice = createMockStandaloneInvoice({
        status: "PAID" as StandaloneInvoiceStatus,
        customer: createMockCustomer(),
        business: createMockBusiness(),
      });

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(paidInvoice);

      await expect(
        standalonePaymentService.createStripePaymentLink(mockInput)
      ).rejects.toThrow("Invoice is already paid");
    });

    it("should throw AppError if invoice is voided", async () => {
      const voidedInvoice = createMockStandaloneInvoice({
        status: "VOID" as StandaloneInvoiceStatus,
        customer: createMockCustomer(),
        business: createMockBusiness(),
      });

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(voidedInvoice);

      await expect(
        standalonePaymentService.createStripePaymentLink(mockInput)
      ).rejects.toThrow("Invoice is voided");
    });

    it("should throw AppError if Stripe not configured", async () => {
      const mockInvoice = createMockStandaloneInvoice({
        customer: createMockCustomer(),
        business: createMockBusiness({
          payment_settings: { stripe_enabled: false, stripe_secret_key_encrypted: null },
        }),
      });

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);

      await expect(
        standalonePaymentService.createStripePaymentLink(mockInput)
      ).rejects.toThrow("Stripe is not configured for this business");
    });

    it("should throw AppError if invoice has no balance due", async () => {
      const mockInvoice = createMockStandaloneInvoice({
        balance_due: new Decimal("0.00"),
        customer: createMockCustomer(),
        business: createMockBusiness(),
      });

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockPrismaClient.stripeCustomerStandalone.findUnique.mockResolvedValue({
        id: "stripe-link-1",
        stripe_customer_id: "cus_test123",
      });

      await expect(
        standalonePaymentService.createStripePaymentLink(mockInput)
      ).rejects.toThrow("Invoice has no balance due");
    });

    it("should use custom expiry hours if provided", async () => {
      const mockInvoice = createMockStandaloneInvoice({
        customer: createMockCustomer(),
        business: createMockBusiness(),
      });

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockPrismaClient.stripeCustomerStandalone.findUnique.mockResolvedValue({
        id: "stripe-link-1",
        stripe_customer_id: "cus_test123",
      });

      mockStripeCheckoutSessionsCreate.mockResolvedValue({
        id: "cs_test123",
        url: "https://checkout.stripe.com/pay/cs_test123",
      });

      mockPrismaClient.standaloneInvoice.update.mockResolvedValue(mockInvoice);

      const result = await standalonePaymentService.createStripePaymentLink({
        ...mockInput,
        expiresInHours: 24,
      });

      // Verify expires_at is approximately 24 hours from now
      const expectedExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      expect(result.expiresAt.getTime()).toBeCloseTo(expectedExpiresAt.getTime(), -4); // Within 10 seconds
    });

    it("should use payment settings default expiry if not provided", async () => {
      const mockInvoice = createMockStandaloneInvoice({
        customer: createMockCustomer(),
        business: createMockBusiness({
          payment_settings: createMockPaymentSettings({ payment_link_expiry_hours: 48 }),
        }),
      });

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockPrismaClient.stripeCustomerStandalone.findUnique.mockResolvedValue({
        id: "stripe-link-1",
        stripe_customer_id: "cus_test123",
      });

      mockStripeCheckoutSessionsCreate.mockResolvedValue({
        id: "cs_test123",
        url: "https://checkout.stripe.com/pay/cs_test123",
      });

      mockPrismaClient.standaloneInvoice.update.mockResolvedValue(mockInvoice);

      const result = await standalonePaymentService.createStripePaymentLink(mockInput);

      // Stripe caps checkout session expiry at 24 hours, even if settings say 48
      const expectedExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      expect(result.expiresAt.getTime()).toBeCloseTo(expectedExpiresAt.getTime(), -4);
    });

    it("should handle partial payment (balance_due less than total)", async () => {
      const mockInvoice = createMockStandaloneInvoice({
        total_amount: new Decimal("100.00"),
        amount_paid: new Decimal("50.00"),
        balance_due: new Decimal("50.00"),
        status: "PARTIAL" as StandaloneInvoiceStatus,
        customer: createMockCustomer(),
        business: createMockBusiness(),
      });

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockPrismaClient.stripeCustomerStandalone.findUnique.mockResolvedValue({
        id: "stripe-link-1",
        stripe_customer_id: "cus_test123",
      });

      mockStripeCheckoutSessionsCreate.mockResolvedValue({
        id: "cs_test123",
        url: "https://checkout.stripe.com/pay/cs_test123",
      });

      mockPrismaClient.standaloneInvoice.update.mockResolvedValue(mockInvoice);

      const result = await standalonePaymentService.createStripePaymentLink(mockInput);

      expect(result.amount).toBe(50); // Only the balance due
    });

    it("should convert amount to cents correctly", async () => {
      const mockInvoice = createMockStandaloneInvoice({
        balance_due: new Decimal("99.99"),
        customer: createMockCustomer(),
        business: createMockBusiness(),
      });

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockPrismaClient.stripeCustomerStandalone.findUnique.mockResolvedValue({
        id: "stripe-link-1",
        stripe_customer_id: "cus_test123",
      });

      mockStripeCheckoutSessionsCreate.mockResolvedValue({
        id: "cs_test123",
        url: "https://checkout.stripe.com/pay/cs_test123",
      });

      mockPrismaClient.standaloneInvoice.update.mockResolvedValue(mockInvoice);

      await standalonePaymentService.createStripePaymentLink(mockInput);

      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          line_items: [
            expect.objectContaining({
              price_data: expect.objectContaining({
                unit_amount: 9999, // 99.99 * 100 = 9999 cents
              }),
            }),
          ],
        })
      );
    });

    it("should throw AppError if Stripe fails to generate URL", async () => {
      const mockInvoice = createMockStandaloneInvoice({
        customer: createMockCustomer(),
        business: createMockBusiness(),
      });

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockPrismaClient.stripeCustomerStandalone.findUnique.mockResolvedValue({
        id: "stripe-link-1",
        stripe_customer_id: "cus_test123",
      });

      mockStripeCheckoutSessionsCreate.mockResolvedValue({
        id: "cs_test123",
        url: null, // Stripe failed to generate URL
      });

      await expect(
        standalonePaymentService.createStripePaymentLink(mockInput)
      ).rejects.toThrow("Failed to generate payment link");
    });

    it("should use correct currency from invoice", async () => {
      const mockInvoice = createMockStandaloneInvoice({
        currency: "USD",
        customer: createMockCustomer(),
        business: createMockBusiness(),
      });

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockPrismaClient.stripeCustomerStandalone.findUnique.mockResolvedValue({
        id: "stripe-link-1",
        stripe_customer_id: "cus_test123",
      });

      mockStripeCheckoutSessionsCreate.mockResolvedValue({
        id: "cs_test123",
        url: "https://checkout.stripe.com/pay/cs_test123",
      });

      mockPrismaClient.standaloneInvoice.update.mockResolvedValue(mockInvoice);

      await standalonePaymentService.createStripePaymentLink(mockInput);

      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          line_items: [
            expect.objectContaining({
              price_data: expect.objectContaining({
                currency: "usd", // lowercase
              }),
            }),
          ],
        })
      );
    });

    it("should include correct metadata in Stripe session", async () => {
      const mockInvoice = createMockStandaloneInvoice({
        id: "inv-specific-123",
        customer_id: "cust-456",
        invoice_number_formatted: "INV-2024-00789",
        customer: createMockCustomer({ id: "cust-456" }),
        business: createMockBusiness({ id: "biz-789" }),
      });

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockPrismaClient.stripeCustomerStandalone.findUnique.mockResolvedValue({
        id: "stripe-link-1",
        stripe_customer_id: "cus_test123",
      });

      mockStripeCheckoutSessionsCreate.mockResolvedValue({
        id: "cs_test123",
        url: "https://checkout.stripe.com/pay/cs_test123",
      });

      mockPrismaClient.standaloneInvoice.update.mockResolvedValue(mockInvoice);

      await standalonePaymentService.createStripePaymentLink({
        ...mockInput,
        invoiceId: "inv-specific-123",
        businessId: "biz-789",
      });

      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            invoice_id: "inv-specific-123",
            business_id: "biz-789",
            customer_id: "cust-456",
            invoice_number: "INV-2024-00789",
            source: "babm_standalone",
          }),
        })
      );
    });
  });

  // ============================================================
  // recordPaymentService Tests
  // ============================================================

  describe("recordPaymentService", () => {
    const mockInput = {
      invoiceId: "invoice-1",
      businessId: "business-1",
      amount: 100,
      paymentMethod: "credit_card",
      paymentReference: "PI_test123",
      paymentProvider: "stripe" as const,
      externalPaymentId: "pi_external123",
    };

    it("should record full payment and mark invoice as PAID", async () => {
      const mockInvoice = createMockStandaloneInvoice({
        status: "SENT" as StandaloneInvoiceStatus,
        total_amount: new Decimal("100.00"),
        amount_paid: new Decimal("0.00"),
        balance_due: new Decimal("100.00"),
      });

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);

      const updatedInvoice = {
        ...mockInvoice,
        status: "PAID" as StandaloneInvoiceStatus,
        amount_paid: new Decimal("100.00"),
        balance_due: new Decimal("0.00"),
        paid_at: new Date(),
        payment_method: "credit_card",
        payment_reference: "PI_test123",
      };

      mockPrismaClient.standaloneInvoice.update.mockResolvedValue(updatedInvoice);
      mockPrismaClient.standaloneInvoiceAuditLog.create.mockResolvedValue({});

      const result = await standalonePaymentService.recordPaymentService(mockInput);

      expect(result.amountPaid).toBe(100);
      expect(mockPrismaClient.standaloneInvoice.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "PAID",
          }),
        })
      );
    });

    it("should record partial payment and mark invoice as PARTIAL", async () => {
      const mockInvoice = createMockStandaloneInvoice({
        status: "SENT" as StandaloneInvoiceStatus,
        total_amount: new Decimal("100.00"),
        amount_paid: new Decimal("0.00"),
        balance_due: new Decimal("100.00"),
      });

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);

      const updatedInvoice = {
        ...mockInvoice,
        status: "PARTIAL" as StandaloneInvoiceStatus,
        amount_paid: new Decimal("50.00"),
        balance_due: new Decimal("50.00"),
      };

      mockPrismaClient.standaloneInvoice.update.mockResolvedValue(updatedInvoice);
      mockPrismaClient.standaloneInvoiceAuditLog.create.mockResolvedValue({});

      const result = await standalonePaymentService.recordPaymentService({
        ...mockInput,
        amount: 50,
      });

      expect(result.amountPaid).toBe(50);
      expect(mockPrismaClient.standaloneInvoice.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "PARTIAL",
          }),
        })
      );
    });

    it("should throw NotFoundError if invoice not found", async () => {
      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(null);

      await expect(
        standalonePaymentService.recordPaymentService(mockInput)
      ).rejects.toThrow("Invoice not found");
    });

    it("should throw AppError if invoice is voided", async () => {
      const voidedInvoice = createMockStandaloneInvoice({
        status: "VOID" as StandaloneInvoiceStatus,
      });

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(voidedInvoice);

      await expect(
        standalonePaymentService.recordPaymentService(mockInput)
      ).rejects.toThrow("Cannot record payment for voided invoice");
    });

    it("should throw AppError if invoice has no balance due", async () => {
      const paidInvoice = createMockStandaloneInvoice({
        status: "PAID" as StandaloneInvoiceStatus,
        total_amount: new Decimal("100.00"),
        amount_paid: new Decimal("100.00"),
        balance_due: new Decimal("0.00"),
      });

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(paidInvoice);

      await expect(
        standalonePaymentService.recordPaymentService(mockInput)
      ).rejects.toThrow("Invoice has no balance due");
    });

    it("should cap payment amount to balance due (overpayment protection)", async () => {
      const mockInvoice = createMockStandaloneInvoice({
        total_amount: new Decimal("100.00"),
        amount_paid: new Decimal("0.00"),
        balance_due: new Decimal("100.00"),
      });

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);

      const updatedInvoice = {
        ...mockInvoice,
        status: "PAID" as StandaloneInvoiceStatus,
        amount_paid: new Decimal("100.00"),
        balance_due: new Decimal("0.00"),
      };

      mockPrismaClient.standaloneInvoice.update.mockResolvedValue(updatedInvoice);
      mockPrismaClient.standaloneInvoiceAuditLog.create.mockResolvedValue({});

      const result = await standalonePaymentService.recordPaymentService({
        ...mockInput,
        amount: 150, // Trying to pay more than balance
      });

      expect(result.amountPaid).toBe(100); // Capped to balance due
    });

    it("should create audit log entry", async () => {
      const mockInvoice = createMockStandaloneInvoice({
        status: "SENT" as StandaloneInvoiceStatus,
        total_amount: new Decimal("100.00"),
        amount_paid: new Decimal("0.00"),
        balance_due: new Decimal("100.00"),
      });

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockPrismaClient.standaloneInvoice.update.mockResolvedValue({
        ...mockInvoice,
        status: "PAID" as StandaloneInvoiceStatus,
      });
      mockPrismaClient.standaloneInvoiceAuditLog.create.mockResolvedValue({});

      await standalonePaymentService.recordPaymentService(mockInput);

      expect(mockPrismaClient.standaloneInvoiceAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          invoice_id: "invoice-1",
          action: "PAYMENT_RECORDED",
          old_values: expect.objectContaining({
            status: "SENT",
            amount_paid: 0,
            balance_due: 100,
          }),
          new_values: expect.objectContaining({
            amount: 100,
            payment_method: "credit_card",
            payment_reference: "PI_test123",
            payment_provider: "stripe",
            external_payment_id: "pi_external123",
          }),
        }),
      });
    });

    it("should handle small rounding differences for full payment", async () => {
      const mockInvoice = createMockStandaloneInvoice({
        total_amount: new Decimal("100.00"),
        amount_paid: new Decimal("0.00"),
        balance_due: new Decimal("100.00"),
      });

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);

      const updatedInvoice = {
        ...mockInvoice,
        status: "PAID" as StandaloneInvoiceStatus,
        amount_paid: new Decimal("99.995"),
        balance_due: new Decimal("0.005"), // Tiny rounding difference
      };

      mockPrismaClient.standaloneInvoice.update.mockResolvedValue(updatedInvoice);
      mockPrismaClient.standaloneInvoiceAuditLog.create.mockResolvedValue({});

      const result = await standalonePaymentService.recordPaymentService({
        ...mockInput,
        amount: 99.995,
      });

      // Should still be considered fully paid (balance <= 0.01)
      expect(mockPrismaClient.standaloneInvoice.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "PAID",
          }),
        })
      );
    });

    it("should use balance_due as amount if amount not provided", async () => {
      const mockInvoice = createMockStandaloneInvoice({
        total_amount: new Decimal("100.00"),
        amount_paid: new Decimal("30.00"),
        balance_due: new Decimal("70.00"),
      });

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockPrismaClient.standaloneInvoice.update.mockResolvedValue({
        ...mockInvoice,
        status: "PAID" as StandaloneInvoiceStatus,
        amount_paid: new Decimal("100.00"),
        balance_due: new Decimal("0.00"),
      });
      mockPrismaClient.standaloneInvoiceAuditLog.create.mockResolvedValue({});

      const result = await standalonePaymentService.recordPaymentService({
        invoiceId: "invoice-1",
        businessId: "business-1",
        amount: 0, // Zero triggers use of balance_due
        paymentMethod: "bank_transfer",
      });

      expect(result.amountPaid).toBe(70); // Used balance_due
    });

    it("should handle multiple payment providers", async () => {
      const mockInvoice = createMockStandaloneInvoice();

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockPrismaClient.standaloneInvoice.update.mockResolvedValue({
        ...mockInvoice,
        status: "PAID" as StandaloneInvoiceStatus,
      });
      mockPrismaClient.standaloneInvoiceAuditLog.create.mockResolvedValue({});

      // Test each provider
      for (const provider of ["stripe", "paypal", "bank_transfer", "cash"] as const) {
        await standalonePaymentService.recordPaymentService({
          ...mockInput,
          paymentProvider: provider,
        });

        expect(mockPrismaClient.standaloneInvoiceAuditLog.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              new_values: expect.objectContaining({
                payment_provider: provider,
              }),
            }),
          })
        );
      }
    });

    it("should log payment recording", async () => {
      const mockInvoice = createMockStandaloneInvoice();

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockPrismaClient.standaloneInvoice.update.mockResolvedValue({
        ...mockInvoice,
        status: "PAID" as StandaloneInvoiceStatus,
      });
      mockPrismaClient.standaloneInvoiceAuditLog.create.mockResolvedValue({});

      await standalonePaymentService.recordPaymentService(mockInput);

      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.stringContaining("Payment recorded"),
        expect.objectContaining({
          invoiceId: "invoice-1",
          amount: 100,
          newStatus: "PAID",
          paymentProvider: "stripe",
        })
      );
    });
  });

  // ============================================================
  // getPaymentStatusService Tests
  // ============================================================

  describe("getPaymentStatusService", () => {
    it("should return payment status for unpaid invoice", async () => {
      const mockInvoice = {
        id: "invoice-1",
        status: "SENT" as StandaloneInvoiceStatus,
        total_amount: new Decimal("100.00"),
        amount_paid: new Decimal("0.00"),
        balance_due: new Decimal("100.00"),
        payment_method: null,
        payment_reference: null,
        paid_at: null,
      };

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);

      const result = await standalonePaymentService.getPaymentStatusService(
        "invoice-1",
        "business-1"
      );

      expect(result.invoiceId).toBe("invoice-1");
      expect(result.status).toBe("SENT");
      expect(result.totalAmount).toBe(100);
      expect(result.amountPaid).toBe(0);
      expect(result.balanceDue).toBe(100);
      expect(result.isPaid).toBe(false);
      expect(result.paymentMethod).toBeNull();
      expect(result.paidAt).toBeNull();
    });

    it("should return payment status for paid invoice", async () => {
      const paidAt = new Date("2024-01-20");
      const mockInvoice = {
        id: "invoice-1",
        status: "PAID" as StandaloneInvoiceStatus,
        total_amount: new Decimal("100.00"),
        amount_paid: new Decimal("100.00"),
        balance_due: new Decimal("0.00"),
        payment_method: "credit_card",
        payment_reference: "PI_test123",
        paid_at: paidAt,
      };

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);

      const result = await standalonePaymentService.getPaymentStatusService(
        "invoice-1",
        "business-1"
      );

      expect(result.status).toBe("PAID");
      expect(result.totalAmount).toBe(100);
      expect(result.amountPaid).toBe(100);
      expect(result.balanceDue).toBe(0);
      expect(result.isPaid).toBe(true);
      expect(result.paymentMethod).toBe("credit_card");
      expect(result.paymentReference).toBe("PI_test123");
      expect(result.paidAt).toEqual(paidAt);
    });

    it("should return payment status for partially paid invoice", async () => {
      const mockInvoice = {
        id: "invoice-1",
        status: "PARTIAL" as StandaloneInvoiceStatus,
        total_amount: new Decimal("100.00"),
        amount_paid: new Decimal("50.00"),
        balance_due: new Decimal("50.00"),
        payment_method: "bank_transfer",
        payment_reference: "TXN_partial",
        paid_at: null,
      };

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);

      const result = await standalonePaymentService.getPaymentStatusService(
        "invoice-1",
        "business-1"
      );

      expect(result.status).toBe("PARTIAL");
      expect(result.amountPaid).toBe(50);
      expect(result.balanceDue).toBe(50);
      expect(result.isPaid).toBe(false);
    });

    it("should throw NotFoundError if invoice not found", async () => {
      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(null);

      await expect(
        standalonePaymentService.getPaymentStatusService("non-existent", "business-1")
      ).rejects.toThrow("Invoice not found");
    });

    it("should calculate balance_due if not stored", async () => {
      const mockInvoice = {
        id: "invoice-1",
        status: "SENT" as StandaloneInvoiceStatus,
        total_amount: new Decimal("100.00"),
        amount_paid: new Decimal("25.00"),
        balance_due: null, // Not stored
        payment_method: null,
        payment_reference: null,
        paid_at: null,
      };

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);

      const result = await standalonePaymentService.getPaymentStatusService(
        "invoice-1",
        "business-1"
      );

      expect(result.balanceDue).toBe(75); // 100 - 25
    });
  });

  // ============================================================
  // getPaymentLinkService Tests
  // ============================================================

  describe("getPaymentLinkService", () => {
    it("should return active payment link", async () => {
      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours from now
      const mockInvoice = {
        payment_link_url: "https://checkout.stripe.com/pay/cs_test123",
        payment_link_expires_at: futureDate,
        status: "SENT" as StandaloneInvoiceStatus,
      };

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);

      const result = await standalonePaymentService.getPaymentLinkService(
        "invoice-1",
        "business-1"
      );

      expect(result.hasActiveLink).toBe(true);
      expect(result.url).toBe("https://checkout.stripe.com/pay/cs_test123");
      expect(result.expiresAt).toEqual(futureDate);
    });

    it("should return no active link if link expired", async () => {
      const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000); // 24 hours ago
      const mockInvoice = {
        payment_link_url: "https://checkout.stripe.com/pay/cs_test123",
        payment_link_expires_at: pastDate,
        status: "SENT" as StandaloneInvoiceStatus,
      };

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);

      const result = await standalonePaymentService.getPaymentLinkService(
        "invoice-1",
        "business-1"
      );

      expect(result.hasActiveLink).toBe(false);
      expect(result.url).toBeNull();
      expect(result.expiresAt).toBeNull();
    });

    it("should return no active link if invoice is paid", async () => {
      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const mockInvoice = {
        payment_link_url: "https://checkout.stripe.com/pay/cs_test123",
        payment_link_expires_at: futureDate,
        status: "PAID" as StandaloneInvoiceStatus,
      };

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);

      const result = await standalonePaymentService.getPaymentLinkService(
        "invoice-1",
        "business-1"
      );

      expect(result.hasActiveLink).toBe(false);
      expect(result.url).toBeNull();
    });

    it("should return no active link if invoice is voided", async () => {
      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const mockInvoice = {
        payment_link_url: "https://checkout.stripe.com/pay/cs_test123",
        payment_link_expires_at: futureDate,
        status: "VOID" as StandaloneInvoiceStatus,
      };

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);

      const result = await standalonePaymentService.getPaymentLinkService(
        "invoice-1",
        "business-1"
      );

      expect(result.hasActiveLink).toBe(false);
    });

    it("should return no active link if no URL stored", async () => {
      const mockInvoice = {
        payment_link_url: null,
        payment_link_expires_at: null,
        status: "SENT" as StandaloneInvoiceStatus,
      };

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);

      const result = await standalonePaymentService.getPaymentLinkService(
        "invoice-1",
        "business-1"
      );

      expect(result.hasActiveLink).toBe(false);
      expect(result.url).toBeNull();
    });

    it("should throw NotFoundError if invoice not found", async () => {
      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(null);

      await expect(
        standalonePaymentService.getPaymentLinkService("non-existent", "business-1")
      ).rejects.toThrow("Invoice not found");
    });

    it("should handle PARTIAL status with active link", async () => {
      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const mockInvoice = {
        payment_link_url: "https://checkout.stripe.com/pay/cs_test123",
        payment_link_expires_at: futureDate,
        status: "PARTIAL" as StandaloneInvoiceStatus,
      };

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);

      const result = await standalonePaymentService.getPaymentLinkService(
        "invoice-1",
        "business-1"
      );

      expect(result.hasActiveLink).toBe(true);
      expect(result.url).toBe("https://checkout.stripe.com/pay/cs_test123");
    });

    it("should handle DRAFT status (no payment link expected)", async () => {
      const mockInvoice = {
        payment_link_url: null,
        payment_link_expires_at: null,
        status: "DRAFT" as StandaloneInvoiceStatus,
      };

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);

      const result = await standalonePaymentService.getPaymentLinkService(
        "invoice-1",
        "business-1"
      );

      expect(result.hasActiveLink).toBe(false);
    });
  });

  // ============================================================
  // Edge Cases and Error Handling
  // ============================================================

  describe("Edge Cases", () => {
    it("should handle Decimal conversion for amounts", async () => {
      const mockInvoice = createMockStandaloneInvoice({
        total_amount: new Decimal("99.99"),
        amount_paid: new Decimal("33.33"),
        balance_due: new Decimal("66.66"),
      });

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockPrismaClient.standaloneInvoice.update.mockResolvedValue({
        ...mockInvoice,
        status: "PAID" as StandaloneInvoiceStatus,
        amount_paid: new Decimal("99.99"),
        balance_due: new Decimal("0.00"),
      });
      mockPrismaClient.standaloneInvoiceAuditLog.create.mockResolvedValue({});

      const result = await standalonePaymentService.recordPaymentService({
        invoiceId: "invoice-1",
        businessId: "business-1",
        amount: 66.66,
        paymentMethod: "credit_card",
      });

      expect(result.amountPaid).toBeCloseTo(66.66, 2);
    });

    it("should handle zero total_amount invoice", async () => {
      const mockInvoice = {
        id: "invoice-1",
        status: "SENT" as StandaloneInvoiceStatus,
        total_amount: new Decimal("0.00"),
        amount_paid: new Decimal("0.00"),
        balance_due: new Decimal("0.00"),
        payment_method: null,
        payment_reference: null,
        paid_at: null,
      };

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);

      const result = await standalonePaymentService.getPaymentStatusService(
        "invoice-1",
        "business-1"
      );

      expect(result.totalAmount).toBe(0);
      expect(result.balanceDue).toBe(0);
    });

    it("should handle very large amounts", async () => {
      const mockInvoice = createMockStandaloneInvoice({
        total_amount: new Decimal("999999.99"),
        amount_paid: new Decimal("0.00"),
        balance_due: new Decimal("999999.99"),
        customer: createMockCustomer(),
        business: createMockBusiness(),
      });

      mockPrismaClient.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockPrismaClient.stripeCustomerStandalone.findUnique.mockResolvedValue({
        id: "stripe-link-1",
        stripe_customer_id: "cus_test123",
      });

      mockStripeCheckoutSessionsCreate.mockResolvedValue({
        id: "cs_test123",
        url: "https://checkout.stripe.com/pay/cs_test123",
      });

      mockPrismaClient.standaloneInvoice.update.mockResolvedValue(mockInvoice);

      const result = await standalonePaymentService.createStripePaymentLink({
        invoiceId: "invoice-1",
        businessId: "business-1",
        successUrl: "https://example.com/success",
        cancelUrl: "https://example.com/cancel",
      });

      expect(result.amount).toBe(999999.99);
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          line_items: [
            expect.objectContaining({
              price_data: expect.objectContaining({
                unit_amount: 99999999, // 999999.99 * 100
              }),
            }),
          ],
        })
      );
    });

    it("should handle concurrent payment attempts gracefully", async () => {
      // First call finds invoice with balance
      const mockInvoice = createMockStandaloneInvoice({
        total_amount: new Decimal("100.00"),
        amount_paid: new Decimal("0.00"),
        balance_due: new Decimal("100.00"),
      });

      // Second call simulates concurrent payment
      const alreadyPaidInvoice = createMockStandaloneInvoice({
        status: "PAID" as StandaloneInvoiceStatus,
        total_amount: new Decimal("100.00"),
        amount_paid: new Decimal("100.00"),
        balance_due: new Decimal("0.00"),
      });

      mockPrismaClient.standaloneInvoice.findUnique
        .mockResolvedValueOnce(mockInvoice)
        .mockResolvedValueOnce(alreadyPaidInvoice);

      mockPrismaClient.standaloneInvoice.update.mockResolvedValue({
        ...mockInvoice,
        status: "PAID" as StandaloneInvoiceStatus,
      });
      mockPrismaClient.standaloneInvoiceAuditLog.create.mockResolvedValue({});

      // First payment succeeds
      const result1 = await standalonePaymentService.recordPaymentService({
        invoiceId: "invoice-1",
        businessId: "business-1",
        amount: 100,
        paymentMethod: "credit_card",
      });

      expect(result1.amountPaid).toBe(100);

      // Second payment should fail
      await expect(
        standalonePaymentService.recordPaymentService({
          invoiceId: "invoice-1",
          businessId: "business-1",
          amount: 100,
          paymentMethod: "paypal",
        })
      ).rejects.toThrow("Invoice has no balance due");
    });
  });
});
