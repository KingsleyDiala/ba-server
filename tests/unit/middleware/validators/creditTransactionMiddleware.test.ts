import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import type { Request, Response, NextFunction } from "express";

// Silence console output during tests
const originalWarn = console.warn;
const originalError = console.error;
beforeAll(() => {
  console.warn = jest.fn();
  console.error = jest.fn();
});
afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
});

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn: any) => fn),
}));

// Mock validation translation helper
jest.unstable_mockModule("../../../../src/utils/validation-translation-helper.js", () => ({
  __esModule: true,
  createValidationMessages: jest.fn().mockReturnValue({
    general: {
      requiredField: () => "This field is required",
      numericRequired: () => "Must be a positive number",
      validationFailed: () => "Validation failed",
    },
    description: {
      maxLength: (max: number) => `Description must be at most ${max} characters`,
    },
    payment: {
      paymentMethodRequired: () => "Payment method is required",
    },
    date: {
      invalid: () => "Invalid date format",
    },
    id: {
      required: () => "ID is required",
      arrayRequired: () => "At least one ID is required",
    },
  }),
}));

// Helper to create mock request/response
function createMockReqRes(body: Record<string, any> = {}) {
  const req = {
    body,
    getLanguage: jest.fn().mockReturnValue("en"),
  } as unknown as Request;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

describe("Credit Transaction Validation Middleware", () => {
  let middleware: any;

  beforeAll(async () => {
    middleware = await import(
      "../../../../src/middleware/validators/fahrschule/creditTransactionMiddleware.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ==========================================================================
  // CREATE CREDIT TRANSACTION VALIDATION
  // ==========================================================================

  describe("createCreditTransactionValidatorMiddleware", () => {
    const validPayload = {
      student_id: "student-1",
      amount: 100,
      type: "TOP_UP",
      description: "Balance top up",
      payment_method_id: "pm-1",
      email_invoice: true,
      date: "2025-01-15T10:00:00.000Z",
    };

    it("should call next() for valid payload", async () => {
      const { req, res, next } = createMockReqRes(validPayload);

      await middleware.createCreditTransactionValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(next).toHaveBeenCalledWith();
      expect(res.status).not.toHaveBeenCalled();
    });

    it("should return 400 for missing amount", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        amount: undefined,
      });

      await middleware.createCreditTransactionValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    it("should return 400 for negative amount", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        amount: -50,
      });

      await middleware.createCreditTransactionValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
        })
      );
    });

    it("should return 400 for zero amount", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        amount: 0,
      });

      await middleware.createCreditTransactionValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for missing description", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        description: undefined,
      });

      await middleware.createCreditTransactionValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for empty description", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        description: "",
      });

      await middleware.createCreditTransactionValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for description exceeding max length", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        description: "a".repeat(501),
      });

      await middleware.createCreditTransactionValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for missing payment_method_id", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        payment_method_id: undefined,
      });

      await middleware.createCreditTransactionValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for empty payment_method_id", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        payment_method_id: "",
      });

      await middleware.createCreditTransactionValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for invalid transaction type", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        type: "INVALID_TYPE",
      });

      await middleware.createCreditTransactionValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for invalid date format", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        date: "not-a-date",
      });

      await middleware.createCreditTransactionValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for missing email_invoice", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        email_invoice: undefined,
      });

      await middleware.createCreditTransactionValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should accept valid payload with benefactor_id instead of student_id", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        student_id: undefined,
        benefactor_id: "benefactor-1",
      });

      await middleware.createCreditTransactionValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });

    it("should accept valid payload with optional fields", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        appointment_id: "appointment-1",
        invoice_id: "invoice-1",
      });

      await middleware.createCreditTransactionValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });

    it("should include validation errors in response", async () => {
      const { req, res, next } = createMockReqRes({
        amount: -10,
        type: "INVALID",
      });

      await middleware.createCreditTransactionValidatorMiddleware(req, res, next);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          errors: expect.any(Array),
        })
      );
    });
  });

  // ==========================================================================
  // UPDATE CREDIT TRANSACTION VALIDATION
  // ==========================================================================

  describe("updateCreditTransactionValidatorMiddleware", () => {
    it("should call next() for valid partial update", async () => {
      const { req, res, next } = createMockReqRes({
        amount: 150,
      });

      await middleware.updateCreditTransactionValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });

    it("should call next() for empty body (no updates)", async () => {
      const { req, res, next } = createMockReqRes({});

      await middleware.updateCreditTransactionValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });

    it("should return 400 for negative amount in update", async () => {
      const { req, res, next } = createMockReqRes({
        amount: -50,
      });

      await middleware.updateCreditTransactionValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should accept valid archived_at date", async () => {
      const { req, res, next } = createMockReqRes({
        archived_at: "2025-01-15T10:00:00.000Z",
      });

      await middleware.updateCreditTransactionValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });

    it("should accept valid deleted_at date", async () => {
      const { req, res, next } = createMockReqRes({
        deleted_at: "2025-01-15T10:00:00.000Z",
      });

      await middleware.updateCreditTransactionValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });

    it("should return 400 for invalid archived_at format", async () => {
      const { req, res, next } = createMockReqRes({
        archived_at: "invalid-date",
      });

      await middleware.updateCreditTransactionValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for description exceeding max length in update", async () => {
      const { req, res, next } = createMockReqRes({
        description: "a".repeat(501),
      });

      await middleware.updateCreditTransactionValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });
  });

  // ==========================================================================
  // DELETE CREDIT TRANSACTION VALIDATION
  // ==========================================================================

  describe("deleteCreditTransactionValidatorMiddleware", () => {
    it("should call next() for valid ids array", async () => {
      const { req, res, next } = createMockReqRes({
        ids: ["txn-1", "txn-2"],
      });

      await middleware.deleteCreditTransactionValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });

    it("should call next() for single id in array", async () => {
      const { req, res, next } = createMockReqRes({
        ids: ["txn-1"],
      });

      await middleware.deleteCreditTransactionValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });

    it("should return 400 for missing ids", async () => {
      const { req, res, next } = createMockReqRes({});

      await middleware.deleteCreditTransactionValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for empty ids array", async () => {
      const { req, res, next } = createMockReqRes({
        ids: [],
      });

      await middleware.deleteCreditTransactionValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for ids not being an array", async () => {
      const { req, res, next } = createMockReqRes({
        ids: "txn-1",
      });

      await middleware.deleteCreditTransactionValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for empty string in ids array", async () => {
      const { req, res, next } = createMockReqRes({
        ids: ["txn-1", ""],
      });

      await middleware.deleteCreditTransactionValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });
  });
});
