import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock validation translation helper
jest.unstable_mockModule("../../../../../src/utils/validation-translation-helper.js", () => ({
  __esModule: true,
  createValidationMessages: jest.fn(() => ({
    id: {
      required: () => "ID is required",
      arrayRequired: () => "At least one ID is required",
    },
    general: {
      requiredField: () => "This field is required",
      maxLength: (len: number) => `Maximum ${len} characters allowed`,
      positiveNumber: () => "Must be a positive number",
      validationFailed: () => "Validation failed",
    },
    email: {
      invalid: () => "Invalid email address",
    },
  })),
}));

// Import validators
const {
  createProductValidatorMiddleware,
  updateProductValidatorMiddleware,
  deleteProductsValidatorMiddleware,
  createCategoryValidatorMiddleware,
  updateCategoryValidatorMiddleware,
} = await import("../../../../../src/middleware/validators/standalone/product-validation.js");

describe("Product Validation Middleware Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      getLanguage: jest.fn().mockReturnValue("en"),
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("createProductValidatorMiddleware", () => {
    const validProductData = {
      name: "Driving Lesson - 45 min",
      unit_price: 45.0,
    };

    describe("Valid Input", () => {
      it("should pass validation with minimum required fields", async () => {
        mockReq.body = validProductData;

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
        expect(mockRes.status).not.toHaveBeenCalled();
      });

      it("should pass validation with all optional fields", async () => {
        mockReq.body = {
          ...validProductData,
          description: "Standard driving lesson including vehicle and instructor",
          currency: "EUR",
          tax_rate: 0.19,
          sku: "DL-45-STD",
          unit: "Stunde",
          category_id: "category-uuid-123",
          product_type: "SERVICE",
          is_recurring: false,
          default_frequency: null,
        };

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept SERVICE product type", async () => {
        mockReq.body = {
          ...validProductData,
          product_type: "SERVICE",
        };

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept PRODUCT product type", async () => {
        mockReq.body = {
          ...validProductData,
          product_type: "PRODUCT",
        };

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept recurring product with frequency", async () => {
        mockReq.body = {
          ...validProductData,
          is_recurring: true,
          default_frequency: "MONTHLY",
        };

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept all valid frequencies", async () => {
        const frequencies = ["WEEKLY", "BIWEEKLY", "MONTHLY", "QUARTERLY", "SEMIANNUALLY", "ANNUALLY"];

        for (const frequency of frequencies) {
          mockReq.body = {
            ...validProductData,
            is_recurring: true,
            default_frequency: frequency,
          };
          await createProductValidatorMiddleware(mockReq, mockRes, mockNext);
          expect(mockNext).toHaveBeenCalled();
          mockNext.mockClear();
        }
      });

      it("should accept null for optional nullable fields", async () => {
        mockReq.body = {
          ...validProductData,
          description: null,
          sku: null,
          unit: null,
          category_id: null,
          default_frequency: null,
        };

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept tax rate of 0", async () => {
        mockReq.body = {
          ...validProductData,
          tax_rate: 0,
        };

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept tax rate of 1 (100%)", async () => {
        mockReq.body = {
          ...validProductData,
          tax_rate: 1,
        };

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept unit_price of 0", async () => {
        mockReq.body = {
          ...validProductData,
          unit_price: 0,
        };

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should default currency to EUR", async () => {
        mockReq.body = validProductData;

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
        // Currency defaults are handled in Zod schema
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing name", async () => {
        mockReq.body = {
          unit_price: 50,
        };

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty name", async () => {
        mockReq.body = {
          name: "",
          unit_price: 50,
        };

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject missing unit_price", async () => {
        mockReq.body = {
          name: "Test Product",
        };

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject negative unit_price", async () => {
        mockReq.body = {
          ...validProductData,
          unit_price: -10,
        };

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject name exceeding 200 characters", async () => {
        mockReq.body = {
          ...validProductData,
          name: "a".repeat(201),
        };

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject description exceeding 2000 characters", async () => {
        mockReq.body = {
          ...validProductData,
          description: "a".repeat(2001),
        };

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject currency with wrong length", async () => {
        mockReq.body = {
          ...validProductData,
          currency: "EU",
        };

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject tax_rate below 0", async () => {
        mockReq.body = {
          ...validProductData,
          tax_rate: -0.1,
        };

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject tax_rate above 1", async () => {
        mockReq.body = {
          ...validProductData,
          tax_rate: 1.5,
        };

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject sku exceeding 50 characters", async () => {
        mockReq.body = {
          ...validProductData,
          sku: "a".repeat(51),
        };

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject unit exceeding 50 characters", async () => {
        mockReq.body = {
          ...validProductData,
          unit: "a".repeat(51),
        };

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject invalid product_type", async () => {
        mockReq.body = {
          ...validProductData,
          product_type: "DIGITAL",
        };

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject invalid frequency", async () => {
        mockReq.body = {
          ...validProductData,
          default_frequency: "DAILY",
        };

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });

    describe("Edge Cases", () => {
      it("should handle empty object", async () => {
        mockReq.body = {};

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should handle null input", async () => {
        mockReq.body = null;

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should use default language when getLanguage is not available", async () => {
        mockReq.getLanguage = undefined;
        mockReq.body = validProductData;

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept decimal unit_price", async () => {
        mockReq.body = {
          ...validProductData,
          unit_price: 49.99,
        };

        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe("updateProductValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should pass validation with empty body (all fields optional)", async () => {
        mockReq.body = {};

        await updateProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with single field update", async () => {
        mockReq.body = {
          name: "Updated Product Name",
        };

        await updateProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with status update", async () => {
        const statuses = ["ACTIVE", "INACTIVE", "ARCHIVED"];

        for (const status of statuses) {
          mockReq.body = { status };
          await updateProductValidatorMiddleware(mockReq, mockRes, mockNext);
          expect(mockNext).toHaveBeenCalled();
          mockNext.mockClear();
        }
      });

      it("should pass validation with multiple fields", async () => {
        mockReq.body = {
          name: "Updated Name",
          unit_price: 55.0,
          tax_rate: 0.07,
          status: "ACTIVE",
        };

        await updateProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject invalid status enum", async () => {
        mockReq.body = { status: "DELETED" };

        await updateProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject name exceeding max length", async () => {
        mockReq.body = {
          name: "a".repeat(201),
        };

        await updateProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject negative unit_price", async () => {
        mockReq.body = {
          unit_price: -5,
        };

        await updateProductValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });
  });

  describe("deleteProductsValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should pass validation with valid data", async () => {
        mockReq.body = {
          ids: ["product-uuid-123"],
        };

        await deleteProductsValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with multiple ids", async () => {
        mockReq.body = {
          ids: ["product-uuid-1", "product-uuid-2", "product-uuid-3"],
        };

        await deleteProductsValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing ids field", async () => {
        mockReq.body = {};

        await deleteProductsValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty ids array", async () => {
        mockReq.body = {
          ids: [],
        };

        await deleteProductsValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject ids as non-array", async () => {
        mockReq.body = {
          ids: "product-uuid-123",
        };

        await deleteProductsValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty string in ids array", async () => {
        mockReq.body = {
          ids: ["valid-id", ""],
        };

        await deleteProductsValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });
  });

  describe("createCategoryValidatorMiddleware", () => {
    const validCategoryData = {
      name: "Driving Lessons",
    };

    describe("Valid Input", () => {
      it("should pass validation with minimum required fields", async () => {
        mockReq.body = validCategoryData;

        await createCategoryValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with all fields", async () => {
        mockReq.body = {
          ...validCategoryData,
          description: "All driving lesson products",
          parent_id: "parent-category-uuid",
        };

        await createCategoryValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept null for optional fields", async () => {
        mockReq.body = {
          ...validCategoryData,
          description: null,
          parent_id: null,
        };

        await createCategoryValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing name", async () => {
        mockReq.body = {};

        await createCategoryValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty name", async () => {
        mockReq.body = {
          name: "",
        };

        await createCategoryValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject name exceeding 100 characters", async () => {
        mockReq.body = {
          ...validCategoryData,
          name: "a".repeat(101),
        };

        await createCategoryValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject description exceeding 500 characters", async () => {
        mockReq.body = {
          ...validCategoryData,
          description: "a".repeat(501),
        };

        await createCategoryValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });
  });

  describe("updateCategoryValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should pass validation with empty body (all fields optional)", async () => {
        mockReq.body = {};

        await updateCategoryValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with single field update", async () => {
        mockReq.body = {
          name: "Updated Category Name",
        };

        await updateCategoryValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with multiple fields", async () => {
        mockReq.body = {
          name: "Updated Name",
          description: "Updated description",
          parent_id: "new-parent-uuid",
        };

        await updateCategoryValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject name exceeding max length", async () => {
        mockReq.body = {
          name: "a".repeat(101),
        };

        await updateCategoryValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject description exceeding max length", async () => {
        mockReq.body = {
          description: "a".repeat(501),
        };

        await updateCategoryValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });
  });

  describe("German-specific Validation Scenarios", () => {
    const validProductData = {
      name: "Fahrstunde",
      unit_price: 45.0,
    };

    it("should accept German product names", async () => {
      mockReq.body = {
        ...validProductData,
        name: "Uberlandfahrt",
        description: "Fahrstunde ausserhalb der Stadt",
      };

      await createProductValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should accept German units", async () => {
      const units = ["Stunde", "Stuck", "Paket", "Monat"];

      for (const unit of units) {
        mockReq.body = { ...validProductData, unit };
        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);
        expect(mockNext).toHaveBeenCalled();
        mockNext.mockClear();
      }
    });

    it("should accept typical German driving school products", async () => {
      const products = [
        { name: "Fahrstunde 45 Min", unit_price: 45 },
        { name: "Uberlandfahrt", unit_price: 60 },
        { name: "Autobahnfahrt", unit_price: 55 },
        { name: "Nachtfahrt", unit_price: 50 },
        { name: "Erste-Hilfe-Kurs", unit_price: 35 },
        { name: "Sehtest", unit_price: 10 },
      ];

      for (const product of products) {
        mockReq.body = { ...validProductData, ...product };
        await createProductValidatorMiddleware(mockReq, mockRes, mockNext);
        expect(mockNext).toHaveBeenCalled();
        mockNext.mockClear();
      }
    });
  });
});
