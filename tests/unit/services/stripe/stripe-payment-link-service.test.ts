import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { Prisma, StripePaymentType } from "@prisma/client";

// ============================================================================
// Stripe Payment Link Service Tests
// Tests for Pay Now link creation and management
// ============================================================================

// Mock Prisma client
const mockStripePaymentIntent = {
  create: jest.fn(),
  findFirst: jest.fn(),
  update: jest.fn(),
};
const mockCompanySettings = {
  findFirst: jest.fn(),
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    stripePaymentIntent: mockStripePaymentIntent,
    companySettings: mockCompanySettings,
  },
}));

// Mock Stripe client service
const mockValidateStripeEnabled = jest.fn();
const mockGetStripeClient = jest.fn();

jest.unstable_mockModule("../../../../src/services/stripe/stripe-client.js", () => ({
  __esModule: true,
  validateStripeEnabled: mockValidateStripeEnabled,
  getStripeClient: mockGetStripeClient,
}));

// Mock customer service
const mockGetOrCreateCustomerForStudent = jest.fn();
const mockGetOrCreateCustomerForBenefactor = jest.fn();

jest.unstable_mockModule("../../../../src/services/stripe/stripe-customer-service.js", () => ({
  __esModule: true,
  getOrCreateCustomerForStudent: mockGetOrCreateCustomerForStudent,
  getOrCreateCustomerForBenefactor: mockGetOrCreateCustomerForBenefactor,
}));

// Mock logger
jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  },
}));

// Mock AppError
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  AppError: class AppError extends Error {
    constructor(
      message: string,
      public statusCode: number
    ) {
      super(message);
      this.name = "AppError";
    }
  },
}));

describe("Stripe Payment Link Service", () => {
  let paymentLinkService: typeof import("../../../../src/services/stripe/stripe-payment-link-service.js");
  let mockStripe: {
    checkout: {
      sessions: {
        create: jest.Mock<any>;
        retrieve: jest.Mock<any>;
        expire: jest.Mock<any>;
      };
    };
    prices: {
      create: jest.Mock<any>;
    };
    paymentLinks: {
      create: jest.Mock<any>;
      update: jest.Mock<any>;
    };
  };

  const mockStudentCustomer = {
    id: "cust-internal-1",
    stripe_customer_id: "cus_student123",
    student_id: "student-1",
  };

  const mockBenefactorCustomer = {
    id: "cust-internal-2",
    stripe_customer_id: "cus_benefactor123",
    benefactor_id: "benefactor-1",
  };

  beforeAll(async () => {
    paymentLinkService = await import(
      "../../../../src/services/stripe/stripe-payment-link-service.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();

    // Setup mock Stripe client
    mockStripe = {
      checkout: {
        sessions: {
          create: jest.fn(),
          retrieve: jest.fn(),
          expire: jest.fn(),
        },
      },
      prices: {
        create: jest.fn(),
      },
      paymentLinks: {
        create: jest.fn(),
        update: jest.fn(),
      },
    };
    mockGetStripeClient.mockResolvedValue(mockStripe);
    mockValidateStripeEnabled.mockResolvedValue(undefined);
    mockGetOrCreateCustomerForStudent.mockResolvedValue(mockStudentCustomer);
    mockGetOrCreateCustomerForBenefactor.mockResolvedValue(mockBenefactorCustomer);
  });

  // ==========================================================================
  // createPayNowLink Tests
  // ==========================================================================

  describe("createPayNowLink", () => {
    it("should create a pay now link for student", async () => {
      const mockSessionUrl = "https://checkout.stripe.com/pay/cs_test_123";
      mockStripe.checkout.sessions.create.mockResolvedValueOnce({
        id: "cs_test_123",
        url: mockSessionUrl,
      });
      mockStripePaymentIntent.create.mockResolvedValueOnce({
        id: "local-pi-1",
      });

      const result = await paymentLinkService.createPayNowLink({
        amount: 100,
        description: "Test payment",
        studentId: "student-1",
        successUrl: "https://example.com/success",
        cancelUrl: "https://example.com/cancel",
      });

      expect(result.url).toBe(mockSessionUrl);
      expect(result.amount).toBe(100);
      expect(result.id).toBe("local-pi-1");
      expect(result.expiresAt).toBeInstanceOf(Date);
      expect(mockValidateStripeEnabled).toHaveBeenCalled();
      expect(mockGetOrCreateCustomerForStudent).toHaveBeenCalledWith("student-1");
      expect(mockStripe.checkout.sessions.create).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: "payment",
          customer: "cus_student123",
          success_url: "https://example.com/success",
          cancel_url: "https://example.com/cancel",
        })
      );
    });

    it("should create a pay now link for benefactor", async () => {
      mockStripe.checkout.sessions.create.mockResolvedValueOnce({
        id: "cs_test_456",
        url: "https://checkout.stripe.com/pay/cs_test_456",
      });
      mockStripePaymentIntent.create.mockResolvedValueOnce({
        id: "local-pi-2",
      });

      await paymentLinkService.createPayNowLink({
        amount: 200,
        description: "Benefactor payment",
        benefactorId: "benefactor-1",
        successUrl: "https://example.com/success",
        cancelUrl: "https://example.com/cancel",
      });

      expect(mockGetOrCreateCustomerForBenefactor).toHaveBeenCalledWith("benefactor-1");
      expect(mockStripe.checkout.sessions.create).toHaveBeenCalledWith(
        expect.objectContaining({
          customer: "cus_benefactor123",
        })
      );
    });

    it("should create pay now link without customer when no studentId or benefactorId", async () => {
      mockStripe.checkout.sessions.create.mockResolvedValueOnce({
        id: "cs_test_789",
        url: "https://checkout.stripe.com/pay/cs_test_789",
      });
      mockStripePaymentIntent.create.mockResolvedValueOnce({
        id: "local-pi-3",
      });

      await paymentLinkService.createPayNowLink({
        amount: 50,
        description: "Anonymous payment",
        successUrl: "https://example.com/success",
        cancelUrl: "https://example.com/cancel",
      });

      expect(mockGetOrCreateCustomerForStudent).not.toHaveBeenCalled();
      expect(mockGetOrCreateCustomerForBenefactor).not.toHaveBeenCalled();
      expect(mockStripe.checkout.sessions.create).toHaveBeenCalledWith(
        expect.objectContaining({
          customer: undefined,
          customer_creation: "always",
        })
      );
    });

    it("should throw error for non-positive amount", async () => {
      await expect(
        paymentLinkService.createPayNowLink({
          amount: 0,
          description: "Zero payment",
          successUrl: "https://example.com/success",
          cancelUrl: "https://example.com/cancel",
        })
      ).rejects.toThrow("Payment amount must be positive");

      await expect(
        paymentLinkService.createPayNowLink({
          amount: -50,
          description: "Negative payment",
          successUrl: "https://example.com/success",
          cancelUrl: "https://example.com/cancel",
        })
      ).rejects.toThrow("Payment amount must be positive");
    });

    it("should convert amount to cents correctly", async () => {
      mockStripe.checkout.sessions.create.mockResolvedValueOnce({
        id: "cs_test_cents",
        url: "https://checkout.stripe.com/pay/cs_test_cents",
      });
      mockStripePaymentIntent.create.mockResolvedValueOnce({ id: "local" });

      await paymentLinkService.createPayNowLink({
        amount: 99.99,
        description: "Decimal payment",
        successUrl: "https://example.com/success",
        cancelUrl: "https://example.com/cancel",
      });

      expect(mockStripe.checkout.sessions.create).toHaveBeenCalledWith(
        expect.objectContaining({
          line_items: [
            expect.objectContaining({
              price_data: expect.objectContaining({
                unit_amount: 9999, // 99.99 EUR * 100 = 9999 cents
              }),
            }),
          ],
        })
      );
    });

    it("should include invoice IDs in metadata", async () => {
      mockStripe.checkout.sessions.create.mockResolvedValueOnce({
        id: "cs_test_inv",
        url: "https://checkout.stripe.com/pay/cs_test_inv",
      });
      mockStripePaymentIntent.create.mockResolvedValueOnce({ id: "local" });

      await paymentLinkService.createPayNowLink({
        amount: 100,
        description: "Invoice payment",
        studentId: "student-1",
        invoiceIds: ["inv-1", "inv-2", "inv-3"],
        successUrl: "https://example.com/success",
        cancelUrl: "https://example.com/cancel",
      });

      expect(mockStripe.checkout.sessions.create).toHaveBeenCalledWith(
        expect.objectContaining({
          payment_intent_data: expect.objectContaining({
            metadata: expect.objectContaining({
              invoice_ids: "inv-1,inv-2,inv-3",
            }),
          }),
          metadata: expect.objectContaining({
            invoice_ids: "inv-1,inv-2,inv-3",
          }),
        })
      );
    });

    it("should use custom expiration time when provided", async () => {
      mockStripe.checkout.sessions.create.mockResolvedValueOnce({
        id: "cs_test_exp",
        url: "https://checkout.stripe.com/pay/cs_test_exp",
      });
      mockStripePaymentIntent.create.mockResolvedValueOnce({ id: "local" });

      const beforeCall = Date.now();
      const result = await paymentLinkService.createPayNowLink({
        amount: 100,
        description: "Short expiry payment",
        successUrl: "https://example.com/success",
        cancelUrl: "https://example.com/cancel",
        expiresInHours: 24,
      });

      const expectedExpiresAt = new Date(beforeCall + 24 * 60 * 60 * 1000);
      // Allow 1 second tolerance
      expect(Math.abs(result.expiresAt.getTime() - expectedExpiresAt.getTime())).toBeLessThan(1000);
    });

    it("should use default 72 hour expiration when not specified", async () => {
      mockStripe.checkout.sessions.create.mockResolvedValueOnce({
        id: "cs_test_default_exp",
        url: "https://checkout.stripe.com/pay/cs_test_default_exp",
      });
      mockStripePaymentIntent.create.mockResolvedValueOnce({ id: "local" });

      const beforeCall = Date.now();
      const result = await paymentLinkService.createPayNowLink({
        amount: 100,
        description: "Default expiry payment",
        successUrl: "https://example.com/success",
        cancelUrl: "https://example.com/cancel",
      });

      const expectedExpiresAt = new Date(beforeCall + 72 * 60 * 60 * 1000);
      // Allow 1 second tolerance
      expect(Math.abs(result.expiresAt.getTime() - expectedExpiresAt.getTime())).toBeLessThan(1000);
    });

    it("should throw error when session URL is not returned", async () => {
      mockStripe.checkout.sessions.create.mockResolvedValueOnce({
        id: "cs_test_no_url",
        url: null,
      });

      // The inner "Failed to generate payment link" error gets caught by try/catch
      // and re-thrown as "Failed to create payment link"
      await expect(
        paymentLinkService.createPayNowLink({
          amount: 100,
          description: "No URL payment",
          successUrl: "https://example.com/success",
          cancelUrl: "https://example.com/cancel",
        })
      ).rejects.toThrow("Failed to create payment link");
    });

    it("should throw error when Stripe API fails", async () => {
      mockStripe.checkout.sessions.create.mockRejectedValueOnce({
        message: "Stripe API error",
      });

      await expect(
        paymentLinkService.createPayNowLink({
          amount: 100,
          description: "Failed payment",
          successUrl: "https://example.com/success",
          cancelUrl: "https://example.com/cancel",
        })
      ).rejects.toThrow("Failed to create payment link");
    });

    it("should save payment intent record with correct data", async () => {
      mockStripe.checkout.sessions.create.mockResolvedValueOnce({
        id: "cs_test_save",
        url: "https://checkout.stripe.com/pay/cs_test_save",
      });
      mockStripePaymentIntent.create.mockResolvedValueOnce({ id: "local-save" });

      await paymentLinkService.createPayNowLink({
        amount: 150.5,
        description: "Test description",
        studentId: "student-1",
        invoiceIds: ["inv-1"],
        successUrl: "https://example.com/success",
        cancelUrl: "https://example.com/cancel",
      });

      expect(mockStripePaymentIntent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          stripe_payment_intent_id: "checkout_cs_test_save",
          stripe_customer_id: "cust-internal-1",
          amount: expect.any(Object), // Prisma.Decimal
          currency: "eur",
          status: "PENDING",
          payment_type: StripePaymentType.PAY_NOW_LINK,
          invoice_ids: ["inv-1"],
          description: "Test description",
        }),
      });
    });

    it("should include payment type metadata", async () => {
      mockStripe.checkout.sessions.create.mockResolvedValueOnce({
        id: "cs_test_meta",
        url: "https://checkout.stripe.com/pay/cs_test_meta",
      });
      mockStripePaymentIntent.create.mockResolvedValueOnce({ id: "local" });

      await paymentLinkService.createPayNowLink({
        amount: 100,
        description: "Metadata test",
        studentId: "student-1",
        successUrl: "https://example.com/success",
        cancelUrl: "https://example.com/cancel",
      });

      expect(mockStripe.checkout.sessions.create).toHaveBeenCalledWith(
        expect.objectContaining({
          payment_intent_data: expect.objectContaining({
            metadata: expect.objectContaining({
              payment_type: StripePaymentType.PAY_NOW_LINK,
              source: "babm",
            }),
          }),
        })
      );
    });

    it("should use default description when none provided", async () => {
      mockStripe.checkout.sessions.create.mockResolvedValueOnce({
        id: "cs_test_desc",
        url: "https://checkout.stripe.com/pay/cs_test_desc",
      });
      mockStripePaymentIntent.create.mockResolvedValueOnce({ id: "local" });

      await paymentLinkService.createPayNowLink({
        amount: 100,
        description: "",
        successUrl: "https://example.com/success",
        cancelUrl: "https://example.com/cancel",
      });

      expect(mockStripe.checkout.sessions.create).toHaveBeenCalledWith(
        expect.objectContaining({
          line_items: [
            expect.objectContaining({
              price_data: expect.objectContaining({
                product_data: expect.objectContaining({
                  name: "BABM Driving School Payment",
                }),
              }),
            }),
          ],
        })
      );
    });
  });

  // ==========================================================================
  // createReusablePaymentLink Tests
  // ==========================================================================

  describe("createReusablePaymentLink", () => {
    it("should create a reusable payment link with redirect URL", async () => {
      mockStripe.prices.create.mockResolvedValueOnce({
        id: "price_123",
      });
      mockStripe.paymentLinks.create.mockResolvedValueOnce({
        id: "plink_123",
        url: "https://pay.stripe.com/plink_123",
      });

      const result = await paymentLinkService.createReusablePaymentLink({
        amount: 200,
        description: "Exam Fee",
        afterCompletionRedirectUrl: "https://example.com/thank-you",
      });

      expect(result.id).toBe("plink_123");
      expect(result.url).toBe("https://pay.stripe.com/plink_123");
      expect(mockValidateStripeEnabled).toHaveBeenCalled();
      expect(mockStripe.prices.create).toHaveBeenCalledWith({
        currency: "eur",
        unit_amount: 20000, // 200 EUR * 100 cents
        product_data: {
          name: "Exam Fee",
        },
      });
      expect(mockStripe.paymentLinks.create).toHaveBeenCalledWith(
        expect.objectContaining({
          line_items: [{ price: "price_123", quantity: 1 }],
          after_completion: {
            type: "redirect",
            redirect: {
              url: "https://example.com/thank-you",
            },
          },
        })
      );
    });

    it("should create a reusable payment link with hosted confirmation when no redirect URL", async () => {
      mockStripe.prices.create.mockResolvedValueOnce({
        id: "price_456",
      });
      mockStripe.paymentLinks.create.mockResolvedValueOnce({
        id: "plink_456",
        url: "https://pay.stripe.com/plink_456",
      });

      await paymentLinkService.createReusablePaymentLink({
        amount: 100,
        description: "Registration Fee",
      });

      expect(mockStripe.paymentLinks.create).toHaveBeenCalledWith(
        expect.objectContaining({
          after_completion: {
            type: "hosted_confirmation",
            hosted_confirmation: {
              custom_message:
                "Thank you for your payment! Your transaction has been completed successfully.",
            },
          },
        })
      );
    });

    it("should throw error for non-positive amount", async () => {
      await expect(
        paymentLinkService.createReusablePaymentLink({
          amount: 0,
          description: "Zero fee",
        })
      ).rejects.toThrow("Payment amount must be positive");

      await expect(
        paymentLinkService.createReusablePaymentLink({
          amount: -100,
          description: "Negative fee",
        })
      ).rejects.toThrow("Payment amount must be positive");
    });

    it("should convert amount to cents correctly", async () => {
      mockStripe.prices.create.mockResolvedValueOnce({ id: "price_cents" });
      mockStripe.paymentLinks.create.mockResolvedValueOnce({
        id: "plink_cents",
        url: "https://pay.stripe.com/plink_cents",
      });

      await paymentLinkService.createReusablePaymentLink({
        amount: 49.99,
        description: "Decimal amount",
      });

      expect(mockStripe.prices.create).toHaveBeenCalledWith(
        expect.objectContaining({
          unit_amount: 4999, // 49.99 EUR * 100 = 4999 cents
        })
      );
    });

    it("should include payment metadata", async () => {
      mockStripe.prices.create.mockResolvedValueOnce({ id: "price_meta" });
      mockStripe.paymentLinks.create.mockResolvedValueOnce({
        id: "plink_meta",
        url: "https://pay.stripe.com/plink_meta",
      });

      await paymentLinkService.createReusablePaymentLink({
        amount: 100,
        description: "Test Description",
      });

      expect(mockStripe.paymentLinks.create).toHaveBeenCalledWith(
        expect.objectContaining({
          payment_intent_data: expect.objectContaining({
            metadata: expect.objectContaining({
              payment_type: StripePaymentType.PAY_NOW_LINK,
              source: "babm",
              reusable: "true",
            }),
          }),
          metadata: expect.objectContaining({
            source: "babm",
            description: "Test Description",
          }),
        })
      );
    });

    it("should throw error when Stripe API fails for price creation", async () => {
      mockStripe.prices.create.mockRejectedValueOnce({
        message: "Price creation failed",
      });

      await expect(
        paymentLinkService.createReusablePaymentLink({
          amount: 100,
          description: "Failed price",
        })
      ).rejects.toThrow("Failed to create payment link");
    });

    it("should throw error when Stripe API fails for payment link creation", async () => {
      mockStripe.prices.create.mockResolvedValueOnce({ id: "price_ok" });
      mockStripe.paymentLinks.create.mockRejectedValueOnce({
        message: "Payment link creation failed",
      });

      await expect(
        paymentLinkService.createReusablePaymentLink({
          amount: 100,
          description: "Failed link",
        })
      ).rejects.toThrow("Failed to create payment link");
    });
  });

  // ==========================================================================
  // getCheckoutSession Tests
  // ==========================================================================

  describe("getCheckoutSession", () => {
    it("should retrieve checkout session with all details", async () => {
      mockStripe.checkout.sessions.retrieve.mockResolvedValueOnce({
        status: "complete",
        payment_status: "paid",
        payment_intent: "pi_123",
        amount_total: 10000,
        customer_details: {
          email: "test@example.com",
        },
      });

      const result = await paymentLinkService.getCheckoutSession("cs_test_123");

      expect(result.status).toBe("complete");
      expect(result.paymentStatus).toBe("paid");
      expect(result.paymentIntentId).toBe("pi_123");
      expect(result.amountTotal).toBe(100); // 10000 cents / 100
      expect(result.customerEmail).toBe("test@example.com");
      expect(mockStripe.checkout.sessions.retrieve).toHaveBeenCalledWith("cs_test_123");
    });

    it("should handle payment intent as object", async () => {
      mockStripe.checkout.sessions.retrieve.mockResolvedValueOnce({
        status: "complete",
        payment_status: "paid",
        payment_intent: { id: "pi_object_123" },
        amount_total: 5000,
        customer_details: null,
      });

      const result = await paymentLinkService.getCheckoutSession("cs_test_obj");

      expect(result.paymentIntentId).toBe("pi_object_123");
      expect(result.customerEmail).toBeNull();
    });

    it("should handle null payment intent", async () => {
      mockStripe.checkout.sessions.retrieve.mockResolvedValueOnce({
        status: "open",
        payment_status: "unpaid",
        payment_intent: null,
        amount_total: null,
        customer_details: null,
      });

      const result = await paymentLinkService.getCheckoutSession("cs_test_null");

      expect(result.paymentIntentId).toBeNull();
      expect(result.amountTotal).toBeNull();
    });

    it("should handle missing status", async () => {
      mockStripe.checkout.sessions.retrieve.mockResolvedValueOnce({
        status: null,
        payment_status: "unpaid",
        payment_intent: null,
        amount_total: null,
        customer_details: null,
      });

      const result = await paymentLinkService.getCheckoutSession("cs_test_no_status");

      expect(result.status).toBe("unknown");
    });

    it("should throw error when checkout session not found", async () => {
      mockStripe.checkout.sessions.retrieve.mockRejectedValueOnce({
        message: "No such checkout session",
      });

      await expect(paymentLinkService.getCheckoutSession("cs_nonexistent")).rejects.toThrow(
        "Checkout session not found"
      );
    });
  });

  // ==========================================================================
  // linkCheckoutToPaymentIntent Tests
  // ==========================================================================

  describe("linkCheckoutToPaymentIntent", () => {
    it("should link checkout session to payment intent when found", async () => {
      mockStripePaymentIntent.findFirst.mockResolvedValueOnce({
        id: "local-pi-1",
        stripe_payment_intent_id: "checkout_cs_test_123",
      });
      mockStripePaymentIntent.update.mockResolvedValueOnce({});

      await paymentLinkService.linkCheckoutToPaymentIntent("cs_test_123", "pi_real_123");

      expect(mockStripePaymentIntent.findFirst).toHaveBeenCalledWith({
        where: {
          stripe_payment_intent_id: "checkout_cs_test_123",
        },
      });
      expect(mockStripePaymentIntent.update).toHaveBeenCalledWith({
        where: { id: "local-pi-1" },
        data: {
          stripe_payment_intent_id: "pi_real_123",
        },
      });
    });

    it("should do nothing when checkout session record not found", async () => {
      mockStripePaymentIntent.findFirst.mockResolvedValueOnce(null);

      await paymentLinkService.linkCheckoutToPaymentIntent("cs_unknown", "pi_123");

      expect(mockStripePaymentIntent.update).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // expireCheckoutSession Tests
  // ==========================================================================

  describe("expireCheckoutSession", () => {
    it("should expire checkout session successfully", async () => {
      mockStripe.checkout.sessions.expire.mockResolvedValueOnce({});

      await paymentLinkService.expireCheckoutSession("cs_test_expire");

      expect(mockValidateStripeEnabled).toHaveBeenCalled();
      expect(mockStripe.checkout.sessions.expire).toHaveBeenCalledWith("cs_test_expire");
    });

    it("should ignore resource_missing error (already expired or deleted)", async () => {
      mockStripe.checkout.sessions.expire.mockRejectedValueOnce({
        code: "resource_missing",
        message: "No such checkout session",
      });

      // Should not throw
      await expect(
        paymentLinkService.expireCheckoutSession("cs_already_expired")
      ).resolves.toBeUndefined();
    });

    it("should ignore checkout_session_invalid_state error (already completed)", async () => {
      mockStripe.checkout.sessions.expire.mockRejectedValueOnce({
        code: "checkout_session_invalid_state",
        message: "Checkout session is already completed",
      });

      // Should not throw
      await expect(
        paymentLinkService.expireCheckoutSession("cs_already_completed")
      ).resolves.toBeUndefined();
    });

    it("should throw error for other Stripe errors", async () => {
      mockStripe.checkout.sessions.expire.mockRejectedValueOnce({
        code: "some_other_error",
        message: "Something went wrong",
      });

      await expect(paymentLinkService.expireCheckoutSession("cs_test_fail")).rejects.toThrow(
        "Failed to cancel payment link"
      );
    });
  });

  // ==========================================================================
  // deactivatePaymentLink Tests
  // ==========================================================================

  describe("deactivatePaymentLink", () => {
    it("should deactivate payment link successfully", async () => {
      mockStripe.paymentLinks.update.mockResolvedValueOnce({});

      await paymentLinkService.deactivatePaymentLink("plink_123");

      expect(mockValidateStripeEnabled).toHaveBeenCalled();
      expect(mockStripe.paymentLinks.update).toHaveBeenCalledWith("plink_123", { active: false });
    });

    it("should throw error when Stripe API fails", async () => {
      mockStripe.paymentLinks.update.mockRejectedValueOnce({
        message: "No such payment link",
      });

      await expect(paymentLinkService.deactivatePaymentLink("plink_nonexistent")).rejects.toThrow(
        "Failed to deactivate payment link"
      );
    });
  });

  // ==========================================================================
  // Default Export Tests
  // ==========================================================================

  describe("default export", () => {
    it("should export all functions via default export", () => {
      const defaultExport = paymentLinkService.default;

      expect(defaultExport.createPayNowLink).toBeDefined();
      expect(defaultExport.createReusablePaymentLink).toBeDefined();
      expect(defaultExport.getCheckoutSession).toBeDefined();
      expect(defaultExport.linkCheckoutToPaymentIntent).toBeDefined();
      expect(defaultExport.expireCheckoutSession).toBeDefined();
      expect(defaultExport.deactivatePaymentLink).toBeDefined();
    });
  });
});
