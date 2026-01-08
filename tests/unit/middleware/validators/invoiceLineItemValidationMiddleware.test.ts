/**
 * Invoice Line Item Validation Middleware Tests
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
      positiveNumber: (field: string) => `${field} must be positive`,
      validationFailed: () => "Validation failed",
    },
    payment: {
      amountPositive: () => "Amount must be non-negative",
    },
  })),
}));

describe("Invoice Line Item Validation Middleware", () => {
  let createLineItemValidatorMiddleware: any;
  let updateLineItemValidatorMiddleware: any;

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
      "../../../../src/middleware/validators/fahrschule/invoice-line-item-validation-middleware.js"
    );
    createLineItemValidatorMiddleware = middleware.createLineItemValidatorMiddleware;
    updateLineItemValidatorMiddleware = middleware.updateLineItemValidatorMiddleware;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockStatus.mockReturnValue({ json: mockJson });
  });

  // =============================================================================
  // Create Line Item Validator
  // =============================================================================
  describe("createLineItemValidatorMiddleware", () => {
    const validLineItemData = {
      description: "Fahrstunde B - 45 Minuten",
      quantity: 2,
      unit_price: 50,
    };

    describe("Valid Input", () => {
      it("should call next() for valid line item with required fields", async () => {
        const req = createMockRequest(validLineItemData);
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for valid line item with all fields", async () => {
        const req = createMockRequest({
          ...validLineItemData,
          tax_rate: 19,
          category: "PRACTICE",
          price_list_item_id: "item-123",
          lesson_attendance_id: "attendance-123",
          benefactor_coverage: 50,
          benefactor_id: "benefactor-123",
        });
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept description at maximum length (500 chars)", async () => {
        const req = createMockRequest({
          ...validLineItemData,
          description: "D".repeat(500),
        });
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept quantity of 1", async () => {
        const req = createMockRequest({
          ...validLineItemData,
          quantity: 1,
        });
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept unit_price of 0", async () => {
        const req = createMockRequest({
          ...validLineItemData,
          unit_price: 0,
        });
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept tax_rate of 0", async () => {
        const req = createMockRequest({
          ...validLineItemData,
          tax_rate: 0,
        });
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept tax_rate of 100", async () => {
        const req = createMockRequest({
          ...validLineItemData,
          tax_rate: 100,
        });
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept benefactor_coverage of 0", async () => {
        const req = createMockRequest({
          ...validLineItemData,
          benefactor_coverage: 0,
        });
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept all valid coverage categories", async () => {
        const categories = ["THEORY", "PRACTICE", "SPECIAL_TRIP", "FEE", "EXAM", "MATERIAL", "ALL"];
        for (const category of categories) {
          const req = createMockRequest({
            ...validLineItemData,
            category,
          });
          const res = createMockResponse();
          jest.clearAllMocks();
          mockStatus.mockReturnValue({ json: mockJson });

          await createLineItemValidatorMiddleware(req, res, mockNext);

          expect(mockNext).toHaveBeenCalled();
        }
      });

      it("should accept large quantity values", async () => {
        const req = createMockRequest({
          ...validLineItemData,
          quantity: 100,
        });
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept decimal unit_price", async () => {
        const req = createMockRequest({
          ...validLineItemData,
          unit_price: 49.99,
        });
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });
    });

    describe("Invalid Input - Required Fields", () => {
      it("should return 400 for missing description", async () => {
        const { description, ...dataWithoutDescription } = validLineItemData;
        const req = createMockRequest(dataWithoutDescription);
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockJson).toHaveBeenCalledWith(
          expect.objectContaining({
            success: false,
          })
        );
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for empty description", async () => {
        const req = createMockRequest({
          ...validLineItemData,
          description: "",
        });
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for missing quantity", async () => {
        const { quantity, ...dataWithoutQuantity } = validLineItemData;
        const req = createMockRequest(dataWithoutQuantity);
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for missing unit_price", async () => {
        const { unit_price, ...dataWithoutPrice } = validLineItemData;
        const req = createMockRequest(dataWithoutPrice);
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Invalid Input - Field Validation", () => {
      it("should return 400 for description exceeding 500 characters", async () => {
        const req = createMockRequest({
          ...validLineItemData,
          description: "D".repeat(501),
        });
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for non-integer quantity", async () => {
        const req = createMockRequest({
          ...validLineItemData,
          quantity: 1.5,
        });
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for zero quantity", async () => {
        const req = createMockRequest({
          ...validLineItemData,
          quantity: 0,
        });
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for negative quantity", async () => {
        const req = createMockRequest({
          ...validLineItemData,
          quantity: -1,
        });
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for negative unit_price", async () => {
        const req = createMockRequest({
          ...validLineItemData,
          unit_price: -50,
        });
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for tax_rate below 0", async () => {
        const req = createMockRequest({
          ...validLineItemData,
          tax_rate: -5,
        });
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for tax_rate above 100", async () => {
        const req = createMockRequest({
          ...validLineItemData,
          tax_rate: 101,
        });
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for invalid category", async () => {
        const req = createMockRequest({
          ...validLineItemData,
          category: "INVALID_CATEGORY",
        });
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for negative benefactor_coverage", async () => {
        const req = createMockRequest({
          ...validLineItemData,
          benefactor_coverage: -10,
        });
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Strict Mode - Extra Fields", () => {
      it("should return 400 for extra fields in strict mode", async () => {
        const req = createMockRequest({
          ...validLineItemData,
          extra_field: "not_allowed",
        });
        const res = createMockResponse();

        await createLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });
  });

  // =============================================================================
  // Update Line Item Validator
  // =============================================================================
  describe("updateLineItemValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should call next() for empty body (all fields optional)", async () => {
        const req = createMockRequest({});
        const res = createMockResponse();

        await updateLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for partial update with description only", async () => {
        const req = createMockRequest({ description: "Updated description" });
        const res = createMockResponse();

        await updateLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for partial update with quantity only", async () => {
        const req = createMockRequest({ quantity: 3 });
        const res = createMockResponse();

        await updateLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for partial update with unit_price only", async () => {
        const req = createMockRequest({ unit_price: 55 });
        const res = createMockResponse();

        await updateLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for partial update with category only", async () => {
        const req = createMockRequest({ category: "THEORY" });
        const res = createMockResponse();

        await updateLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for partial update with tax_rate only", async () => {
        const req = createMockRequest({ tax_rate: 7 });
        const res = createMockResponse();

        await updateLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });
    });

    describe("Invalid Input", () => {
      it("should return 400 for description exceeding 500 characters", async () => {
        const req = createMockRequest({ description: "D".repeat(501) });
        const res = createMockResponse();

        await updateLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for negative quantity", async () => {
        const req = createMockRequest({ quantity: -2 });
        const res = createMockResponse();

        await updateLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for invalid category", async () => {
        const req = createMockRequest({ category: "INVALID" });
        const res = createMockResponse();

        await updateLineItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for extra fields in strict mode", async () => {
        const req = createMockRequest({ unknown_field: "value" });
        const res = createMockResponse();

        await updateLineItemValidatorMiddleware(req, res, mockNext);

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
        body: { quantity: -1 }, // Invalid
        getLanguage: () => "de",
      };
      const res = createMockResponse();

      await createLineItemValidatorMiddleware(req, res, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(400);
    });

    it("should default to English when no language function", async () => {
      const req = {
        body: { quantity: -1 }, // Invalid
      };
      const res = createMockResponse();

      await createLineItemValidatorMiddleware(req, res, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(400);
    });
  });
});
