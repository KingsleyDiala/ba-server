/**
 * Coupon Validation Middleware Tests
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
      minLength: (min: number) => `Minimum ${min} characters required`,
      maxLength: (max: number) => `Maximum ${max} characters allowed`,
      validationFailed: () => "Validation failed",
    },
    payment: {
      amountPositive: () => "Amount must be positive",
    },
  })),
}));

describe("Coupon Validation Middleware", () => {
  let createCouponValidatorMiddleware: any;
  let updateCouponValidatorMiddleware: any;
  let validateCouponValidatorMiddleware: any;
  let redeemCouponValidatorMiddleware: any;

  const mockNext = jest.fn();
  const mockJson = jest.fn();
  const mockStatus = jest.fn(() => ({ json: mockJson }));

  const createMockRequest = (body: any = {}) => ({
    body,
    getLanguage: () => "en",
  });

  const createMockResponse = () => ({
    status: mockStatus,
    json: mockJson,
  });

  beforeAll(async () => {
    const middleware = await import(
      "../../../../src/middleware/validators/fahrschule/coupon-validation-middleware.js"
    );
    createCouponValidatorMiddleware = middleware.createCouponValidatorMiddleware;
    updateCouponValidatorMiddleware = middleware.updateCouponValidatorMiddleware;
    validateCouponValidatorMiddleware = middleware.validateCouponValidatorMiddleware;
    redeemCouponValidatorMiddleware = middleware.redeemCouponValidatorMiddleware;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockStatus.mockReturnValue({ json: mockJson });
  });

  // =============================================================================
  // Create Coupon Validator
  // =============================================================================
  describe("createCouponValidatorMiddleware", () => {
    const validCouponData = {
      code: "SUMMER2024",
      name: "Summer Sale Coupon",
      discount_type: "PERCENTAGE",
      discount_value: 10,
    };

    describe("Valid Input", () => {
      it("should call next() for valid coupon with required fields only", async () => {
        const req = createMockRequest(validCouponData);
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for valid coupon with all fields", async () => {
        const req = createMockRequest({
          ...validCouponData,
          description: "Get 10% off this summer",
          max_discount_amount: 50,
          min_purchase_amount: 100,
          valid_from: "2024-06-01T00:00:00.000Z",
          valid_until: "2024-08-31T23:59:59.000Z",
          max_uses: 100,
          max_uses_per_student: 1,
          applicable_categories: ["THEORY", "PRACTICE"],
          is_active: true,
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for FIXED_AMOUNT discount type", async () => {
        const req = createMockRequest({
          ...validCouponData,
          discount_type: "FIXED_AMOUNT",
          discount_value: 25,
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept code at minimum length (3 chars)", async () => {
        const req = createMockRequest({
          ...validCouponData,
          code: "ABC",
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept code at maximum length (50 chars)", async () => {
        const req = createMockRequest({
          ...validCouponData,
          code: "C".repeat(50),
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept name at maximum length (100 chars)", async () => {
        const req = createMockRequest({
          ...validCouponData,
          name: "N".repeat(100),
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept description at maximum length (500 chars)", async () => {
        const req = createMockRequest({
          ...validCouponData,
          description: "D".repeat(500),
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept all valid coverage categories", async () => {
        const req = createMockRequest({
          ...validCouponData,
          applicable_categories: [
            "THEORY",
            "PRACTICE",
            "SPECIAL_TRIP",
            "FEE",
            "EXAM",
            "MATERIAL",
            "ALL",
          ],
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept is_active as false", async () => {
        const req = createMockRequest({
          ...validCouponData,
          is_active: false,
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept min_purchase_amount of 0", async () => {
        const req = createMockRequest({
          ...validCouponData,
          min_purchase_amount: 0,
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });
    });

    describe("Invalid Input - Required Fields", () => {
      it("should return 400 for missing code", async () => {
        const { code, ...dataWithoutCode } = validCouponData;
        const req = createMockRequest(dataWithoutCode);
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockJson).toHaveBeenCalledWith(
          expect.objectContaining({
            success: false,
          })
        );
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for missing name", async () => {
        const { name, ...dataWithoutName } = validCouponData;
        const req = createMockRequest(dataWithoutName);
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for missing discount_type", async () => {
        const { discount_type, ...dataWithoutType } = validCouponData;
        const req = createMockRequest(dataWithoutType);
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for missing discount_value", async () => {
        const { discount_value, ...dataWithoutValue } = validCouponData;
        const req = createMockRequest(dataWithoutValue);
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for empty name", async () => {
        const req = createMockRequest({
          ...validCouponData,
          name: "",
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Invalid Input - Field Validation", () => {
      it("should return 400 for code less than 3 characters", async () => {
        const req = createMockRequest({
          ...validCouponData,
          code: "AB",
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for code exceeding 50 characters", async () => {
        const req = createMockRequest({
          ...validCouponData,
          code: "C".repeat(51),
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for name exceeding 100 characters", async () => {
        const req = createMockRequest({
          ...validCouponData,
          name: "N".repeat(101),
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for description exceeding 500 characters", async () => {
        const req = createMockRequest({
          ...validCouponData,
          description: "D".repeat(501),
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for invalid discount_type", async () => {
        const req = createMockRequest({
          ...validCouponData,
          discount_type: "INVALID_TYPE",
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for negative discount_value", async () => {
        const req = createMockRequest({
          ...validCouponData,
          discount_value: -10,
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for zero discount_value", async () => {
        const req = createMockRequest({
          ...validCouponData,
          discount_value: 0,
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for negative max_discount_amount", async () => {
        const req = createMockRequest({
          ...validCouponData,
          max_discount_amount: -50,
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for negative min_purchase_amount", async () => {
        const req = createMockRequest({
          ...validCouponData,
          min_purchase_amount: -100,
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for invalid datetime format in valid_from", async () => {
        const req = createMockRequest({
          ...validCouponData,
          valid_from: "2024-06-01",
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for invalid coverage category", async () => {
        const req = createMockRequest({
          ...validCouponData,
          applicable_categories: ["INVALID_CATEGORY"],
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for non-integer max_uses", async () => {
        const req = createMockRequest({
          ...validCouponData,
          max_uses: 10.5,
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for zero max_uses", async () => {
        const req = createMockRequest({
          ...validCouponData,
          max_uses: 0,
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Strict Mode - Extra Fields", () => {
      it("should return 400 for extra fields in strict mode", async () => {
        const req = createMockRequest({
          ...validCouponData,
          extra_field: "should_not_be_allowed",
        });
        const res = createMockResponse();

        await createCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });
  });

  // =============================================================================
  // Update Coupon Validator
  // =============================================================================
  describe("updateCouponValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should call next() for empty body (all fields optional)", async () => {
        const req = createMockRequest({});
        const res = createMockResponse();

        await updateCouponValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for partial update with code only", async () => {
        const req = createMockRequest({ code: "WINTER2024" });
        const res = createMockResponse();

        await updateCouponValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for partial update with name only", async () => {
        const req = createMockRequest({ name: "Updated Coupon Name" });
        const res = createMockResponse();

        await updateCouponValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for partial update with discount_value only", async () => {
        const req = createMockRequest({ discount_value: 15 });
        const res = createMockResponse();

        await updateCouponValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for deactivating coupon", async () => {
        const req = createMockRequest({ is_active: false });
        const res = createMockResponse();

        await updateCouponValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });
    });

    describe("Invalid Input", () => {
      it("should return 400 for code less than 3 characters", async () => {
        const req = createMockRequest({ code: "AB" });
        const res = createMockResponse();

        await updateCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for invalid discount_type", async () => {
        const req = createMockRequest({ discount_type: "INVALID" });
        const res = createMockResponse();

        await updateCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for extra fields in strict mode", async () => {
        const req = createMockRequest({ unknown_field: "value" });
        const res = createMockResponse();

        await updateCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });
  });

  // =============================================================================
  // Validate Coupon Validator
  // =============================================================================
  describe("validateCouponValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should call next() for valid validation request with required fields", async () => {
        const req = createMockRequest({
          code: "SUMMER2024",
          student_id: "student-123",
        });
        const res = createMockResponse();

        await validateCouponValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for validation request with optional fields", async () => {
        const req = createMockRequest({
          code: "SUMMER2024",
          student_id: "student-123",
          purchase_amount: 150,
          category: "THEORY",
        });
        const res = createMockResponse();

        await validateCouponValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept purchase_amount of 0", async () => {
        const req = createMockRequest({
          code: "SUMMER2024",
          student_id: "student-123",
          purchase_amount: 0,
        });
        const res = createMockResponse();

        await validateCouponValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept all valid categories", async () => {
        const categories = ["THEORY", "PRACTICE", "SPECIAL_TRIP", "FEE", "EXAM", "MATERIAL", "ALL"];
        for (const category of categories) {
          const req = createMockRequest({
            code: "TEST",
            student_id: "student-123",
            category,
          });
          const res = createMockResponse();
          jest.clearAllMocks();
          mockStatus.mockReturnValue({ json: mockJson });

          await validateCouponValidatorMiddleware(req, res, mockNext);

          expect(mockNext).toHaveBeenCalled();
        }
      });
    });

    describe("Invalid Input", () => {
      it("should return 400 for missing code", async () => {
        const req = createMockRequest({ student_id: "student-123" });
        const res = createMockResponse();

        await validateCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for missing student_id", async () => {
        const req = createMockRequest({ code: "SUMMER2024" });
        const res = createMockResponse();

        await validateCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for negative purchase_amount", async () => {
        const req = createMockRequest({
          code: "SUMMER2024",
          student_id: "student-123",
          purchase_amount: -50,
        });
        const res = createMockResponse();

        await validateCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for invalid category", async () => {
        const req = createMockRequest({
          code: "SUMMER2024",
          student_id: "student-123",
          category: "INVALID_CATEGORY",
        });
        const res = createMockResponse();

        await validateCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });
  });

  // =============================================================================
  // Redeem Coupon Validator
  // =============================================================================
  describe("redeemCouponValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should call next() for valid redeem request", async () => {
        const req = createMockRequest({
          coupon_id: "coupon-123",
          student_id: "student-123",
          transaction_id: "transaction-123",
          discount_applied: 10,
        });
        const res = createMockResponse();

        await redeemCouponValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept discount_applied of 0", async () => {
        const req = createMockRequest({
          coupon_id: "coupon-123",
          student_id: "student-123",
          transaction_id: "transaction-123",
          discount_applied: 0,
        });
        const res = createMockResponse();

        await redeemCouponValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });
    });

    describe("Invalid Input", () => {
      it("should return 400 for missing coupon_id", async () => {
        const req = createMockRequest({
          student_id: "student-123",
          transaction_id: "transaction-123",
          discount_applied: 10,
        });
        const res = createMockResponse();

        await redeemCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for missing student_id", async () => {
        const req = createMockRequest({
          coupon_id: "coupon-123",
          transaction_id: "transaction-123",
          discount_applied: 10,
        });
        const res = createMockResponse();

        await redeemCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for missing transaction_id", async () => {
        const req = createMockRequest({
          coupon_id: "coupon-123",
          student_id: "student-123",
          discount_applied: 10,
        });
        const res = createMockResponse();

        await redeemCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for missing discount_applied", async () => {
        const req = createMockRequest({
          coupon_id: "coupon-123",
          student_id: "student-123",
          transaction_id: "transaction-123",
        });
        const res = createMockResponse();

        await redeemCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for negative discount_applied", async () => {
        const req = createMockRequest({
          coupon_id: "coupon-123",
          student_id: "student-123",
          transaction_id: "transaction-123",
          discount_applied: -10,
        });
        const res = createMockResponse();

        await redeemCouponValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });
  });

  // =============================================================================
  // Language Support
  // =============================================================================
  describe("Language Support", () => {
    it("should use language from request", async () => {
      const req = {
        body: { code: "AB" }, // Invalid - too short
        getLanguage: () => "de",
      };
      const res = createMockResponse();

      await createCouponValidatorMiddleware(req, res, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(400);
    });

    it("should default to English when no language function", async () => {
      const req = {
        body: { code: "AB" }, // Invalid - too short
      };
      const res = createMockResponse();

      await createCouponValidatorMiddleware(req, res, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(400);
    });
  });
});
