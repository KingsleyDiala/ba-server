import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";

// ============================================================================
// Stripe Client Service Tests
// Tests for Stripe configuration, fee calculations, and client initialization
// ============================================================================

// Mock Prisma client
const mockFindFirst = jest.fn();
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    companySettings: {
      findFirst: mockFindFirst,
    },
  },
}));

// Mock crypto utils
jest.unstable_mockModule("../../../../src/utils/crypto-utils.js", () => ({
  __esModule: true,
  decrypt: jest.fn((encrypted: string) => {
    // Simulate decryption - return test key format
    if (encrypted === "encrypted_test_key") return "sk_test_12345";
    if (encrypted === "encrypted_live_key") return "sk_live_12345";
    if (encrypted === "invalid_encrypted") return "invalid_key_format";
    throw new Error("Decryption failed");
  }),
}));

// Mock Stripe SDK
const mockStripeInstance = {
  paymentIntents: { create: jest.fn(), retrieve: jest.fn() },
  customers: { create: jest.fn(), update: jest.fn() },
};
jest.unstable_mockModule("stripe", () => ({
  __esModule: true,
  default: jest.fn(() => mockStripeInstance),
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

describe("Stripe Client Service", () => {
  let stripeClientService: typeof import("../../../../src/services/stripe/stripe-client.js");

  const mockCompanySettings = {
    stripe_enabled: true,
    stripe_test_mode: true,
    stripe_publishable_key: "pk_test_12345",
    stripe_secret_key: "encrypted_test_key",
    stripe_terminal_location_id: "tml_123",
    stripe_fee_absorbed_by: "company",
    stripe_apple_pay_enabled: true,
    stripe_google_pay_enabled: true,
    stripe_card_enabled: true,
    stripe_sepa_enabled: true,
    stripe_klarna_enabled: true,
    stripe_paypal_enabled: true,
  };

  beforeAll(async () => {
    stripeClientService = await import("../../../../src/services/stripe/stripe-client.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Clear cache before each test
    stripeClientService.clearStripeClientCache();
    mockFindFirst.mockResolvedValue(mockCompanySettings);
  });

  // ==========================================================================
  // calculateStripeFee Tests
  // ==========================================================================

  describe("calculateStripeFee", () => {
    it("should calculate card fee correctly (1.5% + €0.25)", () => {
      // €100.00 = 10000 cents
      // 1.5% of 10000 = 150 cents
      // Plus fixed 25 cents = 175 cents
      const fee = stripeClientService.calculateStripeFee(10000, "card");
      expect(fee).toBe(175);
    });

    it("should calculate SEPA fee correctly (€0.35 flat)", () => {
      // SEPA is flat €0.35 = 35 cents regardless of amount
      const fee = stripeClientService.calculateStripeFee(10000, "sepa");
      expect(fee).toBe(35);
    });

    it("should calculate card fee for small amounts", () => {
      // €10.00 = 1000 cents
      // 1.5% of 1000 = 15 cents
      // Plus fixed 25 cents = 40 cents
      const fee = stripeClientService.calculateStripeFee(1000, "card");
      expect(fee).toBe(40);
    });

    it("should calculate card fee for large amounts", () => {
      // €500.00 = 50000 cents
      // 1.5% of 50000 = 750 cents
      // Plus fixed 25 cents = 775 cents
      const fee = stripeClientService.calculateStripeFee(50000, "card");
      expect(fee).toBe(775);
    });

    it("should default to card fee when no method specified", () => {
      const fee = stripeClientService.calculateStripeFee(10000);
      expect(fee).toBe(175);
    });

    it("should handle zero amount", () => {
      const fee = stripeClientService.calculateStripeFee(0, "card");
      expect(fee).toBe(25); // Only fixed fee
    });
  });

  // ==========================================================================
  // calculatePaymentAmounts Tests
  // ==========================================================================

  describe("calculatePaymentAmounts", () => {
    it("should return invoice amount only when company absorbs fees", () => {
      const result = stripeClientService.calculatePaymentAmounts(10000, "card", "company");

      expect(result.invoiceAmount).toBe(10000);
      expect(result.fee).toBe(0);
      expect(result.totalAmount).toBe(10000);
    });

    it("should add fee to total when student absorbs fees", () => {
      const result = stripeClientService.calculatePaymentAmounts(10000, "card", "student");

      expect(result.invoiceAmount).toBe(10000);
      expect(result.fee).toBe(175); // 1.5% + €0.25
      expect(result.totalAmount).toBe(10175);
    });

    it("should calculate SEPA amounts when student absorbs fees", () => {
      const result = stripeClientService.calculatePaymentAmounts(10000, "sepa", "student");

      expect(result.invoiceAmount).toBe(10000);
      expect(result.fee).toBe(35); // €0.35 flat
      expect(result.totalAmount).toBe(10035);
    });

    it("should default to company absorbs fees", () => {
      const result = stripeClientService.calculatePaymentAmounts(10000);

      expect(result.fee).toBe(0);
      expect(result.totalAmount).toBe(10000);
    });
  });

  // ==========================================================================
  // getStripeConfig Tests
  // ==========================================================================

  describe("getStripeConfig", () => {
    it("should return config from database", async () => {
      const config = await stripeClientService.getStripeConfig();

      expect(config.enabled).toBe(true);
      expect(config.testMode).toBe(true);
      expect(config.publishableKey).toBe("pk_test_12345");
      expect(config.feeAbsorbedBy).toBe("company");
      expect(config.applePayEnabled).toBe(true);
      expect(config.googlePayEnabled).toBe(true);
      expect(config.cardEnabled).toBe(true);
      expect(config.sepaEnabled).toBe(true);
    });

    it("should return disabled config when no settings found", async () => {
      mockFindFirst.mockResolvedValueOnce(null);

      const config = await stripeClientService.getStripeConfig();

      expect(config.enabled).toBe(false);
      expect(config.testMode).toBe(true);
      expect(config.publishableKey).toBe(null);
    });

    it("should default feeAbsorbedBy to company for invalid values", async () => {
      mockFindFirst.mockResolvedValueOnce({
        ...mockCompanySettings,
        stripe_fee_absorbed_by: "invalid",
      });

      const config = await stripeClientService.getStripeConfig();

      expect(config.feeAbsorbedBy).toBe("company");
    });

    it("should return student for feeAbsorbedBy when set", async () => {
      mockFindFirst.mockResolvedValueOnce({
        ...mockCompanySettings,
        stripe_fee_absorbed_by: "student",
      });

      const config = await stripeClientService.getStripeConfig();

      expect(config.feeAbsorbedBy).toBe("student");
    });

    it("should cache config and return cached value on subsequent calls", async () => {
      await stripeClientService.getStripeConfig();
      await stripeClientService.getStripeConfig();

      // Should only query database once due to caching
      expect(mockFindFirst).toHaveBeenCalledTimes(1);
    });
  });

  // ==========================================================================
  // getStripeClient Tests
  // ==========================================================================

  describe("getStripeClient", () => {
    it("should throw error when company settings not found", async () => {
      mockFindFirst.mockResolvedValueOnce(null);

      await expect(stripeClientService.getStripeClient()).rejects.toThrow(
        "Company settings not found"
      );
    });

    it("should throw error when Stripe is disabled", async () => {
      mockFindFirst.mockResolvedValueOnce({
        ...mockCompanySettings,
        stripe_enabled: false,
      });

      await expect(stripeClientService.getStripeClient()).rejects.toThrow(
        "Stripe payments are not enabled"
      );
    });

    it("should throw error when secret key is not configured", async () => {
      mockFindFirst.mockResolvedValueOnce({
        ...mockCompanySettings,
        stripe_secret_key: null,
      });

      await expect(stripeClientService.getStripeClient()).rejects.toThrow(
        "Stripe API key not configured"
      );
    });

    it("should throw error when secret key mode does not match config", async () => {
      // Test mode but live key
      mockFindFirst.mockResolvedValueOnce({
        ...mockCompanySettings,
        stripe_test_mode: true,
        stripe_secret_key: "encrypted_live_key",
      });

      await expect(stripeClientService.getStripeClient()).rejects.toThrow(
        "Stripe secret key does not match configured mode"
      );
    });

    it("should throw error when decryption fails", async () => {
      mockFindFirst.mockResolvedValueOnce({
        ...mockCompanySettings,
        stripe_secret_key: "bad_encrypted_data",
      });

      await expect(stripeClientService.getStripeClient()).rejects.toThrow(
        "Failed to decrypt Stripe configuration"
      );
    });
  });

  // ==========================================================================
  // validateStripeEnabled Tests
  // ==========================================================================

  describe("validateStripeEnabled", () => {
    it("should not throw when Stripe is properly configured", async () => {
      await expect(stripeClientService.validateStripeEnabled()).resolves.not.toThrow();
    });

    it("should throw when Stripe is disabled", async () => {
      mockFindFirst.mockResolvedValueOnce({
        ...mockCompanySettings,
        stripe_enabled: false,
      });

      await expect(stripeClientService.validateStripeEnabled()).rejects.toThrow(
        "Stripe payments are not enabled"
      );
    });

    it("should throw when publishable key is missing", async () => {
      mockFindFirst.mockResolvedValueOnce({
        ...mockCompanySettings,
        stripe_publishable_key: null,
      });

      await expect(stripeClientService.validateStripeEnabled()).rejects.toThrow(
        "Stripe is not fully configured"
      );
    });
  });

  // ==========================================================================
  // getPublishableKey Tests
  // ==========================================================================

  describe("getPublishableKey", () => {
    it("should return publishable key when configured", async () => {
      const key = await stripeClientService.getPublishableKey();
      expect(key).toBe("pk_test_12345");
    });

    it("should throw when Stripe is disabled", async () => {
      mockFindFirst.mockResolvedValueOnce({
        ...mockCompanySettings,
        stripe_enabled: false,
      });

      await expect(stripeClientService.getPublishableKey()).rejects.toThrow(
        "Stripe payments are not enabled"
      );
    });

    it("should throw when publishable key is missing", async () => {
      mockFindFirst.mockResolvedValueOnce({
        ...mockCompanySettings,
        stripe_publishable_key: null,
      });

      await expect(stripeClientService.getPublishableKey()).rejects.toThrow(
        "Stripe publishable key not configured"
      );
    });
  });

  // ==========================================================================
  // isTestMode Tests
  // ==========================================================================

  describe("isTestMode", () => {
    it("should return true when in test mode", async () => {
      const isTest = await stripeClientService.isTestMode();
      expect(isTest).toBe(true);
    });

    it("should return false when in live mode", async () => {
      mockFindFirst.mockResolvedValueOnce({
        ...mockCompanySettings,
        stripe_test_mode: false,
      });

      const isTest = await stripeClientService.isTestMode();
      expect(isTest).toBe(false);
    });
  });

  // ==========================================================================
  // clearStripeClientCache Tests
  // ==========================================================================

  describe("clearStripeClientCache", () => {
    it("should clear cached config requiring fresh database query", async () => {
      // First call - caches config
      await stripeClientService.getStripeConfig();
      expect(mockFindFirst).toHaveBeenCalledTimes(1);

      // Second call - uses cache
      await stripeClientService.getStripeConfig();
      expect(mockFindFirst).toHaveBeenCalledTimes(1);

      // Clear cache
      stripeClientService.clearStripeClientCache();

      // Third call - should query database again
      await stripeClientService.getStripeConfig();
      expect(mockFindFirst).toHaveBeenCalledTimes(2);
    });
  });

  // ==========================================================================
  // STRIPE_FEE_RATES Constant Tests
  // ==========================================================================

  describe("STRIPE_FEE_RATES", () => {
    it("should have correct card fee rates", () => {
      expect(stripeClientService.STRIPE_FEE_RATES.card.percentage).toBe(1.5);
      expect(stripeClientService.STRIPE_FEE_RATES.card.fixed).toBe(25);
    });

    it("should have correct SEPA fee rates", () => {
      expect(stripeClientService.STRIPE_FEE_RATES.sepa.percentage).toBe(0);
      expect(stripeClientService.STRIPE_FEE_RATES.sepa.fixed).toBe(35);
    });
  });
});
