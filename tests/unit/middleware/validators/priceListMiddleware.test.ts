/**
 * Price List Validation Middleware Tests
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
      validationFailed: () => "Validation failed",
      required: (field: string) => `${field} is required`,
      minLength: (min: number) => `Minimum ${min} characters required`,
      maxLength: (max: number) => `Maximum ${max} characters allowed`,
    },
    name: {
      maxLength: (max: number) => `Name must be at most ${max} characters`,
    },
    description: {
      maxLength: (max: number) => `Description must be at most ${max} characters`,
    },
    status: {
      maxLength: (max: number) => `Status must be at most ${max} characters`,
    },
  })),
}));

describe("Price List Validation Middleware", () => {
  let createPriceListValidatorMiddleware: any;
  let updatePriceListValidatorMiddleware: any;
  let createPriceListItemValidatorMiddleware: any;
  let updatePriceListItemValidatorMiddleware: any;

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
      "../../../../src/middleware/validators/fahrschule/priceListMiddleware.js"
    );
    createPriceListValidatorMiddleware = middleware.createPriceListValidatorMiddleware;
    updatePriceListValidatorMiddleware = middleware.updatePriceListValidatorMiddleware;
    createPriceListItemValidatorMiddleware = middleware.createPriceListItemValidatorMiddleware;
    updatePriceListItemValidatorMiddleware = middleware.updatePriceListItemValidatorMiddleware;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockStatus.mockReturnValue({ json: mockJson });
  });

  // =============================================================================
  // Create Price List Validator
  // =============================================================================
  describe("createPriceListValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should call next() for valid price list with name only", async () => {
        const req = createMockRequest({ name: "Standard Prices" });
        const res = createMockResponse();

        await createPriceListValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for valid price list with all fields", async () => {
        const req = createMockRequest({
          name: "Premium Prices",
          is_standard: true,
          archived_at: null,
          deleted_at: null,
        });
        const res = createMockResponse();

        await createPriceListValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept name at maximum length (25 chars)", async () => {
        const req = createMockRequest({ name: "A".repeat(25) });
        const res = createMockResponse();

        await createPriceListValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should convert is_standard string 'true' to boolean", async () => {
        const req = createMockRequest({
          name: "Standard List",
          is_standard: "true",
        });
        const res = createMockResponse();

        await createPriceListValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(req.body.is_standard).toBe(true);
      });

      it("should convert is_standard string 'false' to boolean false", async () => {
        const req = createMockRequest({
          name: "Non-Standard List",
          is_standard: "false",
        });
        const res = createMockResponse();

        await createPriceListValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(req.body.is_standard).toBe(false);
      });

      it("should accept is_standard as boolean true", async () => {
        const req = createMockRequest({
          name: "Standard List",
          is_standard: true,
        });
        const res = createMockResponse();

        await createPriceListValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(req.body.is_standard).toBe(true);
      });

      it("should accept valid ISO datetime for archived_at", async () => {
        const req = createMockRequest({
          name: "Archived List",
          archived_at: "2024-01-15T10:30:00.000Z",
        });
        const res = createMockResponse();

        await createPriceListValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept valid ISO datetime for deleted_at", async () => {
        const req = createMockRequest({
          name: "Deleted List",
          deleted_at: "2024-01-15T10:30:00.000Z",
        });
        const res = createMockResponse();

        await createPriceListValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });
    });

    describe("Invalid Input", () => {
      it("should return 400 for name exceeding 25 characters", async () => {
        const req = createMockRequest({ name: "A".repeat(26) });
        const res = createMockResponse();

        await createPriceListValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockJson).toHaveBeenCalledWith(
          expect.objectContaining({
            success: false,
          })
        );
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for invalid archived_at datetime format", async () => {
        const req = createMockRequest({
          name: "Test List",
          archived_at: "invalid-date",
        });
        const res = createMockResponse();

        await createPriceListValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for invalid deleted_at datetime format", async () => {
        const req = createMockRequest({
          name: "Test List",
          deleted_at: "2024-01-15",
        });
        const res = createMockResponse();

        await createPriceListValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should convert non-true values to false for is_standard", async () => {
        const req = createMockRequest({
          name: "Test List",
          is_standard: 123,
        });
        const res = createMockResponse();

        await createPriceListValidatorMiddleware(req, res, mockNext);

        // Middleware converts any non-"true"/non-true value to false
        expect(mockNext).toHaveBeenCalled();
        expect(req.body.is_standard).toBe(false);
      });
    });
  });

  // =============================================================================
  // Update Price List Validator
  // =============================================================================
  describe("updatePriceListValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should call next() for empty body (all fields optional)", async () => {
        const req = createMockRequest({});
        const res = createMockResponse();

        await updatePriceListValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for partial update with name only", async () => {
        const req = createMockRequest({ name: "Updated Name" });
        const res = createMockResponse();

        await updatePriceListValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for partial update with is_standard only", async () => {
        const req = createMockRequest({ is_standard: true });
        const res = createMockResponse();

        await updatePriceListValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should convert is_standard string to boolean in update", async () => {
        const req = createMockRequest({ is_standard: "true" });
        const res = createMockResponse();

        await updatePriceListValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(req.body.is_standard).toBe(true);
      });
    });

    describe("Invalid Input", () => {
      it("should return 400 for name exceeding 25 characters", async () => {
        const req = createMockRequest({ name: "A".repeat(26) });
        const res = createMockResponse();

        await updatePriceListValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });
  });

  // =============================================================================
  // Create Price List Item Validator
  // =============================================================================
  describe("createPriceListItemValidatorMiddleware", () => {
    const validItemData = {
      description: "Fahrstunde B",
      main_class_price: 50,
      price_list_id: "price-list-123",
      tax_rate_id: "tax-rate-123",
      entry_type_id: "entry-type-123",
      class_id: "class-123",
    };

    describe("Valid Input", () => {
      it("should call next() for valid item with required fields", async () => {
        const req = createMockRequest(validItemData);
        const res = createMockResponse();

        await createPriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for valid item with all fields", async () => {
        const req = createMockRequest({
          ...validItemData,
          id: "item-123",
          additional_class_price: 40,
          upgrade_price: 30,
          status: "ACTIVE",
          archived_at: null,
          deleted_at: null,
          print_contract: true,
        });
        const res = createMockResponse();

        await createPriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept description at maximum length (200 chars)", async () => {
        const req = createMockRequest({
          ...validItemData,
          description: "D".repeat(200),
        });
        const res = createMockResponse();

        await createPriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept status at maximum length (15 chars)", async () => {
        const req = createMockRequest({
          ...validItemData,
          status: "S".repeat(15),
        });
        const res = createMockResponse();

        await createPriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should convert main_class_price string to number", async () => {
        const req = createMockRequest({
          ...validItemData,
          main_class_price: "50.99",
        });
        const res = createMockResponse();

        await createPriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(req.body.main_class_price).toBe(50.99);
      });

      it("should convert additional_class_price string to number", async () => {
        const req = createMockRequest({
          ...validItemData,
          additional_class_price: "40",
        });
        const res = createMockResponse();

        await createPriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(req.body.additional_class_price).toBe(40);
      });

      it("should convert upgrade_price string to number", async () => {
        const req = createMockRequest({
          ...validItemData,
          upgrade_price: "25.50",
        });
        const res = createMockResponse();

        await createPriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(req.body.upgrade_price).toBe(25.5);
      });

      it("should convert print_contract string 'true' to boolean", async () => {
        const req = createMockRequest({
          ...validItemData,
          print_contract: "true",
        });
        const res = createMockResponse();

        await createPriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(req.body.print_contract).toBe(true);
      });

      it("should convert print_contract string 'false' to boolean false", async () => {
        const req = createMockRequest({
          ...validItemData,
          print_contract: "false",
        });
        const res = createMockResponse();

        await createPriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(req.body.print_contract).toBe(false);
      });

      it("should accept zero for main_class_price", async () => {
        const req = createMockRequest({
          ...validItemData,
          main_class_price: 0,
        });
        const res = createMockResponse();

        await createPriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept negative price (for discounts)", async () => {
        const req = createMockRequest({
          ...validItemData,
          main_class_price: -10,
        });
        const res = createMockResponse();

        await createPriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });
    });

    describe("Invalid Input", () => {
      it("should return 400 for missing description", async () => {
        const { description, ...dataWithoutDescription } = validItemData;
        const req = createMockRequest(dataWithoutDescription);
        const res = createMockResponse();

        await createPriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for missing main_class_price", async () => {
        const { main_class_price, ...dataWithoutPrice } = validItemData;
        const req = createMockRequest(dataWithoutPrice);
        const res = createMockResponse();

        await createPriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for missing price_list_id", async () => {
        const { price_list_id, ...dataWithoutPriceListId } = validItemData;
        const req = createMockRequest(dataWithoutPriceListId);
        const res = createMockResponse();

        await createPriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for missing tax_rate_id", async () => {
        const { tax_rate_id, ...dataWithoutTaxRateId } = validItemData;
        const req = createMockRequest(dataWithoutTaxRateId);
        const res = createMockResponse();

        await createPriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for missing entry_type_id", async () => {
        const { entry_type_id, ...dataWithoutEntryTypeId } = validItemData;
        const req = createMockRequest(dataWithoutEntryTypeId);
        const res = createMockResponse();

        await createPriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for missing class_id", async () => {
        const { class_id, ...dataWithoutClassId } = validItemData;
        const req = createMockRequest(dataWithoutClassId);
        const res = createMockResponse();

        await createPriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for description exceeding 200 characters", async () => {
        const req = createMockRequest({
          ...validItemData,
          description: "D".repeat(201),
        });
        const res = createMockResponse();

        await createPriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for status exceeding 15 characters", async () => {
        const req = createMockRequest({
          ...validItemData,
          status: "S".repeat(16),
        });
        const res = createMockResponse();

        await createPriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for non-numeric main_class_price", async () => {
        const req = createMockRequest({
          ...validItemData,
          main_class_price: "not-a-number",
        });
        const res = createMockResponse();

        await createPriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });
  });

  // =============================================================================
  // Update Price List Item Validator
  // =============================================================================
  describe("updatePriceListItemValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should call next() for empty body (all fields optional)", async () => {
        const req = createMockRequest({});
        const res = createMockResponse();

        await updatePriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for partial update with description only", async () => {
        const req = createMockRequest({ description: "Updated Description" });
        const res = createMockResponse();

        await updatePriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for partial update with main_class_price only", async () => {
        const req = createMockRequest({ main_class_price: 55 });
        const res = createMockResponse();

        await updatePriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should convert string prices to numbers in update", async () => {
        const req = createMockRequest({
          main_class_price: "60",
          additional_class_price: "45",
          upgrade_price: "35",
        });
        const res = createMockResponse();

        await updatePriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(req.body.main_class_price).toBe(60);
        expect(req.body.additional_class_price).toBe(45);
        expect(req.body.upgrade_price).toBe(35);
      });

      it("should convert print_contract string to boolean in update", async () => {
        const req = createMockRequest({ print_contract: "true" });
        const res = createMockResponse();

        await updatePriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(req.body.print_contract).toBe(true);
      });
    });

    describe("Invalid Input", () => {
      it("should return 400 for description exceeding 200 characters", async () => {
        const req = createMockRequest({ description: "D".repeat(201) });
        const res = createMockResponse();

        await updatePriceListItemValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });
  });

  // =============================================================================
  // Language Support
  // =============================================================================
  describe("Language Support", () => {
    it("should use language from request when available", async () => {
      const req = {
        body: { name: "A".repeat(26) }, // Invalid
        getLanguage: () => "de",
      };
      const res = createMockResponse();

      await createPriceListValidatorMiddleware(req, res, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(400);
    });

    it("should default to English when no language function", async () => {
      const req = {
        body: { name: "A".repeat(26) }, // Invalid
      };
      const res = createMockResponse();

      await createPriceListValidatorMiddleware(req, res, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(400);
    });
  });
});
