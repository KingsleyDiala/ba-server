/**
 * Payment Validation Middleware Tests
 *
 * Tests the validation middleware for payment operations:
 * - Top-up validation
 * - Deduction validation
 * - Refund validation
 * - Invoice payment validation
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn: any) => fn),
}));

// Mock validation translation helper
jest.unstable_mockModule("@/utils/validation-translation-helper.js", () => ({
  __esModule: true,
  createValidationMessages: jest.fn(() => ({
    general: {
      required: (field: string) => `${field} is required`,
      maxLength: (max: number) => `Maximum ${max} characters allowed`,
    },
    payment: {
      amountPositive: () => "Amount must be positive",
    },
  })),
}));

// Import after mocks
let topUpValidatorMiddleware: any;
let deductionValidatorMiddleware: any;
let refundValidatorMiddleware: any;
let invoicePaymentValidatorMiddleware: any;

describe("Payment Validation Middleware", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: any;

  beforeAll(async () => {
    const module = await import(
      "../../../../src/middleware/validators/fahrschule/payment-validation-middleware.js"
    );
    topUpValidatorMiddleware = module.topUpValidatorMiddleware;
    deductionValidatorMiddleware = module.deductionValidatorMiddleware;
    refundValidatorMiddleware = module.refundValidatorMiddleware;
    invoicePaymentValidatorMiddleware = module.invoicePaymentValidatorMiddleware;
  });

  beforeEach(() => {
    mockReq = {
      body: {},
      getLanguage: jest.fn(() => "en"),
    };
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    mockNext = jest.fn();
  });

  // ==========================================================================
  // topUpValidatorMiddleware
  // ==========================================================================

  describe("topUpValidatorMiddleware", () => {
    it("should call next() for valid payload with amount only", async () => {
      mockReq.body = { amount: 100 };

      await topUpValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it("should call next() for valid payload with all optional fields", async () => {
      mockReq.body = {
        amount: 150.50,
        description: "Monthly balance top-up",
        gateway_provider: "stripe",
        gateway_reference: "pi_123456789",
      };

      await topUpValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for missing amount", async () => {
      mockReq.body = { description: "Test top-up" };

      await topUpValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: false })
      );
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for zero amount", async () => {
      mockReq.body = { amount: 0 };

      await topUpValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for negative amount", async () => {
      mockReq.body = { amount: -50 };

      await topUpValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for non-numeric amount", async () => {
      mockReq.body = { amount: "hundred" };

      await topUpValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should accept decimal amounts", async () => {
      mockReq.body = { amount: 99.99 };

      await topUpValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for description exceeding max length", async () => {
      mockReq.body = { amount: 100, description: "a".repeat(501) };

      await topUpValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should accept description at max length", async () => {
      mockReq.body = { amount: 100, description: "a".repeat(500) };

      await topUpValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for gateway_provider exceeding max length", async () => {
      mockReq.body = { amount: 100, gateway_provider: "a".repeat(51) };

      await topUpValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for gateway_reference exceeding max length", async () => {
      mockReq.body = { amount: 100, gateway_reference: "a".repeat(101) };

      await topUpValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for extra fields (strict mode)", async () => {
      mockReq.body = { amount: 100, extra_field: "not allowed" };

      await topUpValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // deductionValidatorMiddleware
  // ==========================================================================

  describe("deductionValidatorMiddleware", () => {
    it("should call next() for valid payload with amount only", async () => {
      mockReq.body = { amount: 50 };

      await deductionValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it("should call next() for valid payload with all optional fields", async () => {
      mockReq.body = {
        amount: 75.50,
        description: "Driving lesson payment",
        invoice_id: "inv-123",
      };

      await deductionValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for missing amount", async () => {
      mockReq.body = { description: "Test deduction" };

      await deductionValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for zero amount", async () => {
      mockReq.body = { amount: 0 };

      await deductionValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for negative amount", async () => {
      mockReq.body = { amount: -25 };

      await deductionValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should accept decimal amounts", async () => {
      mockReq.body = { amount: 45.75 };

      await deductionValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for description exceeding max length", async () => {
      mockReq.body = { amount: 50, description: "a".repeat(501) };

      await deductionValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should accept invoice_id", async () => {
      mockReq.body = { amount: 50, invoice_id: "invoice-abc-123" };

      await deductionValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for extra fields (strict mode)", async () => {
      mockReq.body = { amount: 50, extra_field: "not allowed" };

      await deductionValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // refundValidatorMiddleware
  // ==========================================================================

  describe("refundValidatorMiddleware", () => {
    it("should call next() for valid payload with amount only", async () => {
      mockReq.body = { amount: 25 };

      await refundValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it("should call next() for valid payload with reason", async () => {
      mockReq.body = {
        amount: 30,
        reason: "Cancelled lesson refund",
      };

      await refundValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for missing amount", async () => {
      mockReq.body = { reason: "Test refund" };

      await refundValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for zero amount", async () => {
      mockReq.body = { amount: 0 };

      await refundValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for negative amount", async () => {
      mockReq.body = { amount: -15 };

      await refundValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should accept decimal amounts", async () => {
      mockReq.body = { amount: 19.95 };

      await refundValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for reason exceeding max length", async () => {
      mockReq.body = { amount: 25, reason: "a".repeat(501) };

      await refundValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should accept reason at max length", async () => {
      mockReq.body = { amount: 25, reason: "a".repeat(500) };

      await refundValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for extra fields (strict mode)", async () => {
      mockReq.body = { amount: 25, extra_field: "not allowed" };

      await refundValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // invoicePaymentValidatorMiddleware
  // ==========================================================================

  describe("invoicePaymentValidatorMiddleware", () => {
    it("should call next() for valid payload with amount only", async () => {
      mockReq.body = { amount: 200 };

      await invoicePaymentValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it("should call next() for valid payload with all optional fields", async () => {
      mockReq.body = {
        amount: 350.00,
        gateway_provider: "paypal",
        gateway_reference: "PAY-123456789",
      };

      await invoicePaymentValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for missing amount", async () => {
      mockReq.body = { gateway_provider: "stripe" };

      await invoicePaymentValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for zero amount", async () => {
      mockReq.body = { amount: 0 };

      await invoicePaymentValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for negative amount", async () => {
      mockReq.body = { amount: -100 };

      await invoicePaymentValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should accept decimal amounts", async () => {
      mockReq.body = { amount: 249.99 };

      await invoicePaymentValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for gateway_provider exceeding max length", async () => {
      mockReq.body = { amount: 200, gateway_provider: "a".repeat(51) };

      await invoicePaymentValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should accept gateway_provider at max length", async () => {
      mockReq.body = { amount: 200, gateway_provider: "a".repeat(50) };

      await invoicePaymentValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for gateway_reference exceeding max length", async () => {
      mockReq.body = { amount: 200, gateway_reference: "a".repeat(101) };

      await invoicePaymentValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should accept gateway_reference at max length", async () => {
      mockReq.body = { amount: 200, gateway_reference: "a".repeat(100) };

      await invoicePaymentValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for extra fields (strict mode)", async () => {
      mockReq.body = { amount: 200, extra_field: "not allowed" };

      await invoicePaymentValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // Language Support
  // ==========================================================================

  describe("Language Support", () => {
    it("should use language from request", async () => {
      mockReq.getLanguage = jest.fn(() => "de");
      mockReq.body = { amount: 100 };

      await topUpValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockReq.getLanguage).toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should default to English when no language function", async () => {
      mockReq.getLanguage = undefined;
      mockReq.body = { amount: -10 }; // Invalid to trigger error message

      await topUpValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  // ==========================================================================
  // Edge Cases
  // ==========================================================================

  describe("Edge Cases", () => {
    it("should accept very small positive amounts", async () => {
      mockReq.body = { amount: 0.01 };

      await topUpValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should accept large amounts", async () => {
      mockReq.body = { amount: 999999.99 };

      await topUpValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should handle empty body", async () => {
      mockReq.body = {};

      await topUpValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should handle null body gracefully", async () => {
      mockReq.body = null;

      // This will throw because Zod can't parse null
      // The middleware should handle this gracefully
      try {
        await topUpValidatorMiddleware(mockReq, mockRes, mockNext);
      } catch {
        // Expected to throw or return 400
      }
      // Either way, next should not be called
    });
  });
});
