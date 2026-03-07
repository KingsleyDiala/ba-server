import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock Prisma client
const mockPrismaStandaloneInvoice = {
  findUnique: jest.fn(),
  update: jest.fn(),
};

const mockPrismaStripeCustomerStandalone = {
  findUnique: jest.fn(),
  create: jest.fn(),
};

const mockPrismaCustomer = {
  findUnique: jest.fn(),
};

const mockPrismaBusinessPaymentSettings = {
  findUnique: jest.fn(),
};

const mockPrismaStandaloneInvoiceAuditLog = {
  create: jest.fn(),
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  default: {
    standaloneInvoice: mockPrismaStandaloneInvoice,
    stripeCustomerStandalone: mockPrismaStripeCustomerStandalone,
    customer: mockPrismaCustomer,
    businessPaymentSettings: mockPrismaBusinessPaymentSettings,
    standaloneInvoiceAuditLog: mockPrismaStandaloneInvoiceAuditLog,
  },
}));

// Mock crypto-utils
const mockDecrypt = jest.fn().mockReturnValue("sk_test_mock_secret_key");

jest.unstable_mockModule("../../../../src/utils/crypto-utils.js", () => ({
  decrypt: mockDecrypt,
}));

// Mock logger
const mockLogger = {
  info: jest.fn(),
  error: jest.fn(),
  warn: jest.fn(),
};

jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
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

class MockStripe {
  customers = mockStripeInstance.customers;
  checkout = mockStripeInstance.checkout;
}

jest.unstable_mockModule("stripe", () => ({
  default: MockStripe,
}));

describe("Standalone Payment Service Tests", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    // Reset decrypt mock
    mockDecrypt.mockReturnValue("sk_test_mock_secret_key");
  });

  // ================================================================
  // getOrCreateStripeCustomer Tests
  // ================================================================
  describe("getOrCreateStripeCustomer", () => {
    it("should return existing Stripe customer if already linked", async () => {
      const { getOrCreateStripeCustomer } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      const existingStripeCustomer = {
        id: "stripe-cust-link-1",
        customer_id: "cust-1",
        stripe_customer_id: "cus_existing123",
      };

      mockPrismaStripeCustomerStandalone.findUnique.mockResolvedValueOnce(existingStripeCustomer);

      const result = await getOrCreateStripeCustomer("cust-1", "biz-1");

      expect(result).toEqual({
        id: "stripe-cust-link-1",
        stripeCustomerId: "cus_existing123",
      });
      expect(mockPrismaStripeCustomerStandalone.findUnique).toHaveBeenCalledWith({
        where: { customer_id: "cust-1" },
      });
      expect(mockStripeCustomersCreate).not.toHaveBeenCalled();
    });

    it("should create new Stripe customer if not linked", async () => {
      const { getOrCreateStripeCustomer } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStripeCustomerStandalone.findUnique.mockResolvedValueOnce(null);

      const mockCustomer = {
        id: "cust-1",
        name: "John Doe",
        email: "john@example.com",
        phone: "+49123456789",
      };

      mockPrismaCustomer.findUnique.mockResolvedValueOnce(mockCustomer);

      const mockPaymentSettings = {
        stripe_enabled: true,
        stripe_secret_key_encrypted: "encrypted_key",
      };

      mockPrismaBusinessPaymentSettings.findUnique.mockResolvedValueOnce(mockPaymentSettings);

      mockStripeCustomersCreate.mockResolvedValueOnce({
        id: "cus_new123",
      });

      const newStripeCustomerLink = {
        id: "stripe-cust-link-new",
        customer_id: "cust-1",
        stripe_customer_id: "cus_new123",
        email: "john@example.com",
        name: "John Doe",
      };

      mockPrismaStripeCustomerStandalone.create.mockResolvedValueOnce(newStripeCustomerLink);

      const result = await getOrCreateStripeCustomer("cust-1", "biz-1");

      expect(result).toEqual({
        id: "stripe-cust-link-new",
        stripeCustomerId: "cus_new123",
      });
      expect(mockStripeCustomersCreate).toHaveBeenCalledWith({
        email: "john@example.com",
        name: "John Doe",
        phone: "+49123456789",
        metadata: {
          customer_id: "cust-1",
          business_id: "biz-1",
          source: "babm_standalone",
        },
      });
      expect(mockPrismaStripeCustomerStandalone.create).toHaveBeenCalledWith({
        data: {
          customer_id: "cust-1",
          stripe_customer_id: "cus_new123",
          email: "john@example.com",
          name: "John Doe",
        },
      });
    });

    it("should throw NotFoundError if customer does not exist", async () => {
      const { getOrCreateStripeCustomer } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStripeCustomerStandalone.findUnique.mockResolvedValueOnce(null);
      mockPrismaCustomer.findUnique.mockResolvedValueOnce(null);

      await expect(
        getOrCreateStripeCustomer("non-existent", "biz-1")
      ).rejects.toThrow(/not found/i);
    });

    it("should throw error if Stripe is not configured", async () => {
      const { getOrCreateStripeCustomer } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStripeCustomerStandalone.findUnique.mockResolvedValueOnce(null);

      const mockCustomer = {
        id: "cust-1",
        name: "John Doe",
        email: "john@example.com",
        phone: null,
      };

      mockPrismaCustomer.findUnique.mockResolvedValueOnce(mockCustomer);
      mockPrismaBusinessPaymentSettings.findUnique.mockResolvedValueOnce(null);

      await expect(
        getOrCreateStripeCustomer("cust-1", "biz-1")
      ).rejects.toThrow(/stripe.*not configured/i);
    });

    it("should throw error if Stripe is disabled", async () => {
      const { getOrCreateStripeCustomer } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStripeCustomerStandalone.findUnique.mockResolvedValueOnce(null);

      const mockCustomer = {
        id: "cust-1",
        name: "John Doe",
        email: "john@example.com",
        phone: null,
      };

      mockPrismaCustomer.findUnique.mockResolvedValueOnce(mockCustomer);
      mockPrismaBusinessPaymentSettings.findUnique.mockResolvedValueOnce({
        stripe_enabled: false,
        stripe_secret_key_encrypted: "encrypted_key",
      });

      await expect(
        getOrCreateStripeCustomer("cust-1", "biz-1")
      ).rejects.toThrow(/stripe.*not configured/i);
    });

    it("should handle customer without email or phone", async () => {
      const { getOrCreateStripeCustomer } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStripeCustomerStandalone.findUnique.mockResolvedValueOnce(null);

      const mockCustomer = {
        id: "cust-1",
        name: "John Doe",
        email: null,
        phone: null,
      };

      mockPrismaCustomer.findUnique.mockResolvedValueOnce(mockCustomer);

      mockPrismaBusinessPaymentSettings.findUnique.mockResolvedValueOnce({
        stripe_enabled: true,
        stripe_secret_key_encrypted: "encrypted_key",
      });

      mockStripeCustomersCreate.mockResolvedValueOnce({
        id: "cus_new456",
      });

      mockPrismaStripeCustomerStandalone.create.mockResolvedValueOnce({
        id: "stripe-cust-link-new",
        customer_id: "cust-1",
        stripe_customer_id: "cus_new456",
        email: null,
        name: "John Doe",
      });

      const result = await getOrCreateStripeCustomer("cust-1", "biz-1");

      expect(result.stripeCustomerId).toBe("cus_new456");
      expect(mockStripeCustomersCreate).toHaveBeenCalledWith({
        email: undefined,
        name: "John Doe",
        phone: undefined,
        metadata: expect.any(Object),
      });
    });
  });

  // ================================================================
  // createStripePaymentLink Tests
  // ================================================================
  describe("createStripePaymentLink", () => {
    const mockInvoice = {
      id: "inv-1",
      business_id: "biz-1",
      customer_id: "cust-1",
      status: "SENT",
      total_amount: new Decimal(100),
      balance_due: new Decimal(100),
      currency: "EUR",
      invoice_number_formatted: "INV-2025-00001",
      invoice_prefix: "INV",
      invoice_year: 2025,
      invoice_sequence: 1,
      customer: {
        id: "cust-1",
        name: "John Doe",
        email: "john@example.com",
      },
      business: {
        name: "Test Business",
        payment_settings: {
          stripe_enabled: true,
          stripe_secret_key_encrypted: "encrypted_key",
          payment_link_expiry_hours: 72,
        },
      },
    };

    it("should create a Stripe payment link successfully", async () => {
      const { createStripePaymentLink } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce(mockInvoice);
      mockPrismaStripeCustomerStandalone.findUnique.mockResolvedValueOnce({
        id: "stripe-link-1",
        stripe_customer_id: "cus_123",
      });

      const mockSession = {
        id: "cs_test_123",
        url: "https://checkout.stripe.com/pay/cs_test_123",
      };

      mockStripeCheckoutSessionsCreate.mockResolvedValueOnce(mockSession);
      mockPrismaStandaloneInvoice.update.mockResolvedValueOnce({});

      const result = await createStripePaymentLink({
        invoiceId: "inv-1",
        businessId: "biz-1",
        successUrl: "https://example.com/success",
        cancelUrl: "https://example.com/cancel",
      });

      expect(result.id).toBe("cs_test_123");
      expect(result.url).toBe("https://checkout.stripe.com/pay/cs_test_123");
      expect(result.amount).toBe(100);
      expect(result.paymentProvider).toBe("stripe");
      expect(result.expiresAt).toBeInstanceOf(Date);

      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: "payment",
          customer: "cus_123",
          line_items: expect.arrayContaining([
            expect.objectContaining({
              price_data: expect.objectContaining({
                currency: "eur",
                unit_amount: 10000, // 100 * 100 cents
              }),
            }),
          ]),
          success_url: "https://example.com/success?session_id={CHECKOUT_SESSION_ID}",
          cancel_url: "https://example.com/cancel",
        })
      );
    });

    it("should throw NotFoundError if invoice does not exist", async () => {
      const { createStripePaymentLink } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce(null);

      await expect(
        createStripePaymentLink({
          invoiceId: "non-existent",
          businessId: "biz-1",
          successUrl: "https://example.com/success",
          cancelUrl: "https://example.com/cancel",
        })
      ).rejects.toThrow(/not found/i);
    });

    it("should throw error if invoice is already paid", async () => {
      const { createStripePaymentLink } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        ...mockInvoice,
        status: "PAID",
      });

      await expect(
        createStripePaymentLink({
          invoiceId: "inv-1",
          businessId: "biz-1",
          successUrl: "https://example.com/success",
          cancelUrl: "https://example.com/cancel",
        })
      ).rejects.toThrow(/already paid/i);
    });

    it("should throw error if invoice is voided", async () => {
      const { createStripePaymentLink } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        ...mockInvoice,
        status: "VOID",
      });

      await expect(
        createStripePaymentLink({
          invoiceId: "inv-1",
          businessId: "biz-1",
          successUrl: "https://example.com/success",
          cancelUrl: "https://example.com/cancel",
        })
      ).rejects.toThrow(/voided/i);
    });

    it("should throw error if Stripe is not configured", async () => {
      const { createStripePaymentLink } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        ...mockInvoice,
        business: {
          ...mockInvoice.business,
          payment_settings: null,
        },
      });

      await expect(
        createStripePaymentLink({
          invoiceId: "inv-1",
          businessId: "biz-1",
          successUrl: "https://example.com/success",
          cancelUrl: "https://example.com/cancel",
        })
      ).rejects.toThrow(/stripe.*not configured/i);
    });

    it("should throw error if invoice has no balance due", async () => {
      const { createStripePaymentLink } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        ...mockInvoice,
        balance_due: new Decimal(0),
        total_amount: new Decimal(100),
        amount_paid: new Decimal(100),
      });

      // Mock for getOrCreateStripeCustomer
      mockPrismaStripeCustomerStandalone.findUnique.mockResolvedValueOnce({
        id: "stripe-link-1",
        stripe_customer_id: "cus_123",
      });

      await expect(
        createStripePaymentLink({
          invoiceId: "inv-1",
          businessId: "biz-1",
          successUrl: "https://example.com/success",
          cancelUrl: "https://example.com/cancel",
        })
      ).rejects.toThrow(/no balance due/i);
    });

    it("should throw error if Stripe session creation fails", async () => {
      const { createStripePaymentLink } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce(mockInvoice);
      mockPrismaStripeCustomerStandalone.findUnique.mockResolvedValueOnce({
        id: "stripe-link-1",
        stripe_customer_id: "cus_123",
      });

      // Session with no URL
      mockStripeCheckoutSessionsCreate.mockResolvedValueOnce({
        id: "cs_test_123",
        url: null,
      });

      await expect(
        createStripePaymentLink({
          invoiceId: "inv-1",
          businessId: "biz-1",
          successUrl: "https://example.com/success",
          cancelUrl: "https://example.com/cancel",
        })
      ).rejects.toThrow(/failed to generate/i);
    });

    it("should use custom expiry hours if provided", async () => {
      const { createStripePaymentLink } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce(mockInvoice);
      mockPrismaStripeCustomerStandalone.findUnique.mockResolvedValueOnce({
        id: "stripe-link-1",
        stripe_customer_id: "cus_123",
      });

      mockStripeCheckoutSessionsCreate.mockResolvedValueOnce({
        id: "cs_test_123",
        url: "https://checkout.stripe.com/pay/cs_test_123",
      });
      mockPrismaStandaloneInvoice.update.mockResolvedValueOnce({});

      const result = await createStripePaymentLink({
        invoiceId: "inv-1",
        businessId: "biz-1",
        successUrl: "https://example.com/success",
        cancelUrl: "https://example.com/cancel",
        expiresInHours: 24,
      });

      // Check that expires_at in session.create call reflects 24 hours
      const sessionCall = mockStripeCheckoutSessionsCreate.mock.calls[0][0];
      const now = Date.now();
      const expectedExpiresAtMin = Math.floor((now + 23 * 60 * 60 * 1000) / 1000);
      const expectedExpiresAtMax = Math.floor((now + 25 * 60 * 60 * 1000) / 1000);

      expect(sessionCall.expires_at).toBeGreaterThanOrEqual(expectedExpiresAtMin);
      expect(sessionCall.expires_at).toBeLessThanOrEqual(expectedExpiresAtMax);
    });

    it("should use balance_due when total_amount differs", async () => {
      const { createStripePaymentLink } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      // Partial payment scenario - total is 100, but only 50 is due
      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        ...mockInvoice,
        total_amount: new Decimal(100),
        balance_due: new Decimal(50),
        amount_paid: new Decimal(50),
        status: "PARTIAL",
      });

      mockPrismaStripeCustomerStandalone.findUnique.mockResolvedValueOnce({
        id: "stripe-link-1",
        stripe_customer_id: "cus_123",
      });

      mockStripeCheckoutSessionsCreate.mockResolvedValueOnce({
        id: "cs_test_123",
        url: "https://checkout.stripe.com/pay/cs_test_123",
      });
      mockPrismaStandaloneInvoice.update.mockResolvedValueOnce({});

      const result = await createStripePaymentLink({
        invoiceId: "inv-1",
        businessId: "biz-1",
        successUrl: "https://example.com/success",
        cancelUrl: "https://example.com/cancel",
      });

      expect(result.amount).toBe(50);
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          line_items: expect.arrayContaining([
            expect.objectContaining({
              price_data: expect.objectContaining({
                unit_amount: 5000, // 50 * 100 cents
              }),
            }),
          ]),
        })
      );
    });
  });

  // ================================================================
  // recordPaymentService Tests
  // ================================================================
  describe("recordPaymentService", () => {
    const mockInvoice = {
      id: "inv-1",
      business_id: "biz-1",
      customer_id: "cust-1",
      status: "SENT",
      total_amount: new Decimal(100),
      amount_paid: new Decimal(0),
      balance_due: new Decimal(100),
    };

    it("should record a full payment successfully", async () => {
      const { recordPaymentService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce(mockInvoice);

      const updatedInvoice = {
        ...mockInvoice,
        status: "PAID",
        amount_paid: new Decimal(100),
        balance_due: new Decimal(0),
        paid_at: new Date(),
        payment_method: "credit_card",
        payment_reference: "ref-123",
      };

      mockPrismaStandaloneInvoice.update.mockResolvedValueOnce(updatedInvoice);
      mockPrismaStandaloneInvoiceAuditLog.create.mockResolvedValueOnce({});

      const result = await recordPaymentService({
        invoiceId: "inv-1",
        businessId: "biz-1",
        amount: 100,
        paymentMethod: "credit_card",
        paymentReference: "ref-123",
        paymentProvider: "stripe",
        externalPaymentId: "pi_123",
      });

      expect(result.invoice.status).toBe("PAID");
      expect(result.amountPaid).toBe(100);

      expect(mockPrismaStandaloneInvoice.update).toHaveBeenCalledWith({
        where: { id: "inv-1" },
        data: expect.objectContaining({
          status: "PAID",
          amount_paid: expect.any(Decimal),
          balance_due: expect.any(Decimal),
          paid_at: expect.any(Date),
          payment_method: "credit_card",
          payment_reference: "ref-123",
        }),
      });

      expect(mockPrismaStandaloneInvoiceAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          invoice_id: "inv-1",
          action: "PAYMENT_RECORDED",
          old_values: expect.objectContaining({
            status: "SENT",
            amount_paid: 0,
          }),
          new_values: expect.objectContaining({
            amount: 100,
            payment_method: "credit_card",
            payment_provider: "stripe",
            status: "PAID",
          }),
        }),
      });
    });

    it("should record a partial payment successfully", async () => {
      const { recordPaymentService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce(mockInvoice);

      const updatedInvoice = {
        ...mockInvoice,
        status: "PARTIAL",
        amount_paid: new Decimal(50),
        balance_due: new Decimal(50),
        paid_at: null,
        payment_method: "bank_transfer",
      };

      mockPrismaStandaloneInvoice.update.mockResolvedValueOnce(updatedInvoice);
      mockPrismaStandaloneInvoiceAuditLog.create.mockResolvedValueOnce({});

      const result = await recordPaymentService({
        invoiceId: "inv-1",
        businessId: "biz-1",
        amount: 50,
        paymentMethod: "bank_transfer",
        paymentProvider: "bank_transfer",
      });

      expect(result.invoice.status).toBe("PARTIAL");
      expect(result.amountPaid).toBe(50);

      expect(mockPrismaStandaloneInvoice.update).toHaveBeenCalledWith({
        where: { id: "inv-1" },
        data: expect.objectContaining({
          status: "PARTIAL",
          paid_at: null,
        }),
      });
    });

    it("should handle payment exceeding balance (cap at balance due)", async () => {
      const { recordPaymentService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        ...mockInvoice,
        balance_due: new Decimal(50),
        amount_paid: new Decimal(50),
      });

      const updatedInvoice = {
        ...mockInvoice,
        status: "PAID",
        amount_paid: new Decimal(100),
        balance_due: new Decimal(0),
      };

      mockPrismaStandaloneInvoice.update.mockResolvedValueOnce(updatedInvoice);
      mockPrismaStandaloneInvoiceAuditLog.create.mockResolvedValueOnce({});

      // Try to pay 100, but only 50 is due
      const result = await recordPaymentService({
        invoiceId: "inv-1",
        businessId: "biz-1",
        amount: 100,
        paymentMethod: "cash",
      });

      // Amount paid should be capped at 50 (balance due)
      expect(result.amountPaid).toBe(50);
    });

    it("should throw NotFoundError if invoice does not exist", async () => {
      const { recordPaymentService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce(null);

      await expect(
        recordPaymentService({
          invoiceId: "non-existent",
          businessId: "biz-1",
          amount: 100,
          paymentMethod: "cash",
        })
      ).rejects.toThrow(/not found/i);
    });

    it("should throw error if invoice is voided", async () => {
      const { recordPaymentService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        ...mockInvoice,
        status: "VOID",
      });

      await expect(
        recordPaymentService({
          invoiceId: "inv-1",
          businessId: "biz-1",
          amount: 100,
          paymentMethod: "cash",
        })
      ).rejects.toThrow(/voided/i);
    });

    it("should throw error if invoice has no balance due", async () => {
      const { recordPaymentService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        ...mockInvoice,
        status: "PAID",
        amount_paid: new Decimal(100),
        balance_due: new Decimal(0),
      });

      await expect(
        recordPaymentService({
          invoiceId: "inv-1",
          businessId: "biz-1",
          amount: 100,
          paymentMethod: "cash",
        })
      ).rejects.toThrow(/no balance due/i);
    });

    it("should use balance_due as default amount when amount is 0", async () => {
      const { recordPaymentService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce(mockInvoice);

      const updatedInvoice = {
        ...mockInvoice,
        status: "PAID",
        amount_paid: new Decimal(100),
        balance_due: new Decimal(0),
      };

      mockPrismaStandaloneInvoice.update.mockResolvedValueOnce(updatedInvoice);
      mockPrismaStandaloneInvoiceAuditLog.create.mockResolvedValueOnce({});

      const result = await recordPaymentService({
        invoiceId: "inv-1",
        businessId: "biz-1",
        amount: 0, // Will use balance_due instead
        paymentMethod: "cash",
      });

      expect(result.amountPaid).toBe(100);
    });

    it("should handle adding payment to partially paid invoice", async () => {
      const { recordPaymentService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      // Invoice already has 30 paid
      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        ...mockInvoice,
        status: "PARTIAL",
        amount_paid: new Decimal(30),
        balance_due: new Decimal(70),
      });

      const updatedInvoice = {
        ...mockInvoice,
        status: "PAID",
        amount_paid: new Decimal(100),
        balance_due: new Decimal(0),
      };

      mockPrismaStandaloneInvoice.update.mockResolvedValueOnce(updatedInvoice);
      mockPrismaStandaloneInvoiceAuditLog.create.mockResolvedValueOnce({});

      const result = await recordPaymentService({
        invoiceId: "inv-1",
        businessId: "biz-1",
        amount: 70, // Pay remaining balance
        paymentMethod: "credit_card",
      });

      expect(result.amountPaid).toBe(70);
      expect(result.invoice.status).toBe("PAID");
    });

    it("should create audit log with payment details", async () => {
      const { recordPaymentService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce(mockInvoice);

      const updatedInvoice = {
        ...mockInvoice,
        status: "PAID",
        amount_paid: new Decimal(100),
        balance_due: new Decimal(0),
      };

      mockPrismaStandaloneInvoice.update.mockResolvedValueOnce(updatedInvoice);
      mockPrismaStandaloneInvoiceAuditLog.create.mockResolvedValueOnce({});

      await recordPaymentService({
        invoiceId: "inv-1",
        businessId: "biz-1",
        amount: 100,
        paymentMethod: "credit_card",
        paymentReference: "ref-456",
        paymentProvider: "stripe",
        externalPaymentId: "pi_789",
      });

      expect(mockPrismaStandaloneInvoiceAuditLog.create).toHaveBeenCalledWith({
        data: {
          invoice_id: "inv-1",
          action: "PAYMENT_RECORDED",
          old_values: {
            status: "SENT",
            amount_paid: 0,
            balance_due: 100,
          },
          new_values: {
            amount: 100,
            payment_method: "credit_card",
            payment_reference: "ref-456",
            payment_provider: "stripe",
            external_payment_id: "pi_789",
            status: "PAID",
            amount_paid: 100,
            balance_due: 0,
          },
        },
      });
    });

    it("should handle small rounding differences for full payment", async () => {
      const { recordPaymentService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      // Invoice with tiny balance left (less than 0.01)
      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        ...mockInvoice,
        total_amount: new Decimal(100),
        amount_paid: new Decimal(99.995),
        balance_due: new Decimal(0.005), // Small rounding difference
      });

      const updatedInvoice = {
        ...mockInvoice,
        status: "PAID",
        amount_paid: new Decimal(100),
        balance_due: new Decimal(0),
      };

      mockPrismaStandaloneInvoice.update.mockResolvedValueOnce(updatedInvoice);
      mockPrismaStandaloneInvoiceAuditLog.create.mockResolvedValueOnce({});

      const result = await recordPaymentService({
        invoiceId: "inv-1",
        businessId: "biz-1",
        amount: 0.005,
        paymentMethod: "cash",
      });

      // Should be marked as PAID despite tiny remaining balance
      expect(result.invoice.status).toBe("PAID");
    });
  });

  // ================================================================
  // getPaymentStatusService Tests
  // ================================================================
  describe("getPaymentStatusService", () => {
    it("should return payment status for unpaid invoice", async () => {
      const { getPaymentStatusService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        id: "inv-1",
        status: "SENT",
        total_amount: new Decimal(100),
        amount_paid: new Decimal(0),
        balance_due: new Decimal(100),
        payment_method: null,
        payment_reference: null,
        paid_at: null,
      });

      const result = await getPaymentStatusService("inv-1", "biz-1");

      expect(result).toEqual({
        invoiceId: "inv-1",
        status: "SENT",
        totalAmount: 100,
        amountPaid: 0,
        balanceDue: 100,
        isPaid: false,
        paymentMethod: null,
        paymentReference: null,
        paidAt: null,
      });
    });

    it("should return payment status for fully paid invoice", async () => {
      const { getPaymentStatusService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      const paidAt = new Date();

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        id: "inv-1",
        status: "PAID",
        total_amount: new Decimal(100),
        amount_paid: new Decimal(100),
        balance_due: new Decimal(0),
        payment_method: "credit_card",
        payment_reference: "ref-123",
        paid_at: paidAt,
      });

      const result = await getPaymentStatusService("inv-1", "biz-1");

      expect(result).toEqual({
        invoiceId: "inv-1",
        status: "PAID",
        totalAmount: 100,
        amountPaid: 100,
        balanceDue: 0,
        isPaid: true,
        paymentMethod: "credit_card",
        paymentReference: "ref-123",
        paidAt: paidAt,
      });
    });

    it("should return payment status for partially paid invoice", async () => {
      const { getPaymentStatusService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        id: "inv-1",
        status: "PARTIAL",
        total_amount: new Decimal(100),
        amount_paid: new Decimal(50),
        balance_due: new Decimal(50),
        payment_method: "bank_transfer",
        payment_reference: null,
        paid_at: null,
      });

      const result = await getPaymentStatusService("inv-1", "biz-1");

      expect(result).toEqual({
        invoiceId: "inv-1",
        status: "PARTIAL",
        totalAmount: 100,
        amountPaid: 50,
        balanceDue: 50,
        isPaid: false,
        paymentMethod: "bank_transfer",
        paymentReference: null,
        paidAt: null,
      });
    });

    it("should throw NotFoundError if invoice does not exist", async () => {
      const { getPaymentStatusService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce(null);

      await expect(
        getPaymentStatusService("non-existent", "biz-1")
      ).rejects.toThrow(/not found/i);
    });

    it("should calculate balance_due from total and paid when null", async () => {
      const { getPaymentStatusService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        id: "inv-1",
        status: "SENT",
        total_amount: new Decimal(100),
        amount_paid: new Decimal(30),
        balance_due: null, // Not set
        payment_method: null,
        payment_reference: null,
        paid_at: null,
      });

      const result = await getPaymentStatusService("inv-1", "biz-1");

      expect(result.balanceDue).toBe(70); // 100 - 30
    });

    it("should handle null total_amount and amount_paid", async () => {
      const { getPaymentStatusService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        id: "inv-1",
        status: "DRAFT",
        total_amount: null,
        amount_paid: null,
        balance_due: null,
        payment_method: null,
        payment_reference: null,
        paid_at: null,
      });

      const result = await getPaymentStatusService("inv-1", "biz-1");

      expect(result.totalAmount).toBe(0);
      expect(result.amountPaid).toBe(0);
      expect(result.balanceDue).toBe(0);
    });
  });

  // ================================================================
  // getPaymentLinkService Tests
  // ================================================================
  describe("getPaymentLinkService", () => {
    it("should return active payment link", async () => {
      const { getPaymentLinkService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours from now

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        payment_link_url: "https://checkout.stripe.com/pay/cs_test_123",
        payment_link_expires_at: futureDate,
        status: "SENT",
      });

      const result = await getPaymentLinkService("inv-1", "biz-1");

      expect(result).toEqual({
        hasActiveLink: true,
        url: "https://checkout.stripe.com/pay/cs_test_123",
        expiresAt: futureDate,
      });
    });

    it("should return no active link if expired", async () => {
      const { getPaymentLinkService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000); // 24 hours ago

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        payment_link_url: "https://checkout.stripe.com/pay/cs_test_123",
        payment_link_expires_at: pastDate,
        status: "SENT",
      });

      const result = await getPaymentLinkService("inv-1", "biz-1");

      expect(result).toEqual({
        hasActiveLink: false,
        url: null,
        expiresAt: null,
      });
    });

    it("should return no active link if invoice is paid", async () => {
      const { getPaymentLinkService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        payment_link_url: "https://checkout.stripe.com/pay/cs_test_123",
        payment_link_expires_at: futureDate,
        status: "PAID",
      });

      const result = await getPaymentLinkService("inv-1", "biz-1");

      expect(result).toEqual({
        hasActiveLink: false,
        url: null,
        expiresAt: null,
      });
    });

    it("should return no active link if invoice is voided", async () => {
      const { getPaymentLinkService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        payment_link_url: "https://checkout.stripe.com/pay/cs_test_123",
        payment_link_expires_at: futureDate,
        status: "VOID",
      });

      const result = await getPaymentLinkService("inv-1", "biz-1");

      expect(result).toEqual({
        hasActiveLink: false,
        url: null,
        expiresAt: null,
      });
    });

    it("should return no active link if URL is null", async () => {
      const { getPaymentLinkService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        payment_link_url: null,
        payment_link_expires_at: futureDate,
        status: "SENT",
      });

      const result = await getPaymentLinkService("inv-1", "biz-1");

      expect(result).toEqual({
        hasActiveLink: false,
        url: null,
        expiresAt: null,
      });
    });

    it("should return no active link if expires_at is null", async () => {
      const { getPaymentLinkService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        payment_link_url: "https://checkout.stripe.com/pay/cs_test_123",
        payment_link_expires_at: null,
        status: "SENT",
      });

      const result = await getPaymentLinkService("inv-1", "biz-1");

      expect(result).toEqual({
        hasActiveLink: false,
        url: null,
        expiresAt: null,
      });
    });

    it("should throw NotFoundError if invoice does not exist", async () => {
      const { getPaymentLinkService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce(null);

      await expect(
        getPaymentLinkService("non-existent", "biz-1")
      ).rejects.toThrow(/not found/i);
    });

    it("should return active link for PARTIAL status invoice", async () => {
      const { getPaymentLinkService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        payment_link_url: "https://checkout.stripe.com/pay/cs_test_123",
        payment_link_expires_at: futureDate,
        status: "PARTIAL",
      });

      const result = await getPaymentLinkService("inv-1", "biz-1");

      expect(result).toEqual({
        hasActiveLink: true,
        url: "https://checkout.stripe.com/pay/cs_test_123",
        expiresAt: futureDate,
      });
    });

    it("should return active link for DRAFT status invoice", async () => {
      const { getPaymentLinkService } = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);

      mockPrismaStandaloneInvoice.findUnique.mockResolvedValueOnce({
        payment_link_url: "https://checkout.stripe.com/pay/cs_test_123",
        payment_link_expires_at: futureDate,
        status: "DRAFT",
      });

      const result = await getPaymentLinkService("inv-1", "biz-1");

      expect(result).toEqual({
        hasActiveLink: true,
        url: "https://checkout.stripe.com/pay/cs_test_123",
        expiresAt: futureDate,
      });
    });
  });

  // ================================================================
  // Default Export Tests
  // ================================================================
  describe("default export", () => {
    it("should export all functions", async () => {
      const standalonePaymentService = await import(
        "../../../../src/services/db/standalone/standalonePaymentService.js"
      );

      expect(standalonePaymentService.default).toBeDefined();
      expect(standalonePaymentService.default.getOrCreateStripeCustomer).toBeDefined();
      expect(standalonePaymentService.default.createStripePaymentLink).toBeDefined();
      expect(standalonePaymentService.default.recordPaymentService).toBeDefined();
      expect(standalonePaymentService.default.getPaymentStatusService).toBeDefined();
      expect(standalonePaymentService.default.getPaymentLinkService).toBeDefined();
    });
  });
});
