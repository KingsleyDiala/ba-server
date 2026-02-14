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
    phone: {
      maxLength: (len: number) => `Phone must be at most ${len} characters`,
    },
  })),
}));

// Import validators
const {
  createBusinessValidatorMiddleware,
  updateBusinessValidatorMiddleware,
  deleteBusinessValidatorMiddleware,
} = await import("../../../../../src/middleware/validators/standalone/business-validation.js");

describe("Business Validation Middleware Tests", () => {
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

  describe("createBusinessValidatorMiddleware", () => {
    const validBusinessData = {
      name: "Test Driving School",
      email: "info@driving-school.de",
    };

    describe("Valid Input", () => {
      it("should pass validation with minimum required fields", async () => {
        mockReq.body = validBusinessData;

        await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
        expect(mockRes.status).not.toHaveBeenCalled();
      });

      it("should pass validation with all optional fields", async () => {
        mockReq.body = {
          ...validBusinessData,
          legal_name: "Test GmbH",
          phone: "+49 30 12345678",
          website: "https://driving-school.de",
          address: "Musterstrasse 123",
          city: "Berlin",
          postcode: "10115",
          country: "DE",
          tax_id: "DE123456789",
          vat_number: "DE987654321",
          registration_number: "HRB 12345",
          registration_court: "Amtsgericht Berlin-Charlottenburg",
          managing_directors: "Max Mustermann",
          bank_name: "Deutsche Bank",
          bank_iban: "DE89370400440532013000",
          bank_bic: "COBADEFFXXX",
          bank_account_holder: "Test GmbH",
          default_tax_rate: 0.19,
          invoice_payment_terms_days: 30,
          invoice_prefix: "INV-",
          default_customer_notes: "Thank you for your business",
          default_payment_terms: "Payment due within 30 days",
        };

        await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept null for optional nullable fields", async () => {
        mockReq.body = {
          ...validBusinessData,
          legal_name: null,
          phone: null,
          website: null,
          address: null,
          city: null,
          postcode: null,
          country: null,
        };

        await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should validate different email formats", async () => {
        const emails = [
          "simple@example.com",
          "user.name@domain.org",
          "user+tag@example.de",
          "info@fahrschule-test.de",
        ];

        for (const email of emails) {
          mockReq.body = { ...validBusinessData, email };
          await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);
          expect(mockNext).toHaveBeenCalled();
          mockNext.mockClear();
        }
      });

      it("should accept tax rate between 0 and 1", async () => {
        const taxRates = [0, 0.07, 0.19, 1];

        for (const default_tax_rate of taxRates) {
          mockReq.body = { ...validBusinessData, default_tax_rate };
          await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);
          expect(mockNext).toHaveBeenCalled();
          mockNext.mockClear();
        }
      });

      it("should accept invoice_payment_terms_days between 1 and 365", async () => {
        const terms = [1, 14, 30, 60, 365];

        for (const invoice_payment_terms_days of terms) {
          mockReq.body = { ...validBusinessData, invoice_payment_terms_days };
          await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);
          expect(mockNext).toHaveBeenCalled();
          mockNext.mockClear();
        }
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing name", async () => {
        mockReq.body = { email: "test@example.com" };

        await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
        expect(mockRes.json).toHaveBeenCalledWith(
          expect.objectContaining({
            success: false,
          })
        );
      });

      it("should reject missing email", async () => {
        mockReq.body = { name: "Test Business" };

        await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject invalid email format", async () => {
        mockReq.body = {
          name: "Test Business",
          email: "not-an-email",
        };

        await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty name", async () => {
        mockReq.body = {
          name: "",
          email: "test@example.com",
        };

        await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject name exceeding 200 characters", async () => {
        mockReq.body = {
          name: "a".repeat(201),
          email: "test@example.com",
        };

        await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject phone exceeding 30 characters", async () => {
        mockReq.body = {
          ...validBusinessData,
          phone: "1".repeat(31),
        };

        await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject country exceeding 3 characters", async () => {
        mockReq.body = {
          ...validBusinessData,
          country: "GERMANY",
        };

        await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject bank_iban exceeding 34 characters", async () => {
        mockReq.body = {
          ...validBusinessData,
          bank_iban: "A".repeat(35),
        };

        await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject bank_bic exceeding 11 characters", async () => {
        mockReq.body = {
          ...validBusinessData,
          bank_bic: "COBADEFFXXXX",
        };

        await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject tax rate below 0", async () => {
        mockReq.body = {
          ...validBusinessData,
          default_tax_rate: -0.1,
        };

        await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject tax rate above 1", async () => {
        mockReq.body = {
          ...validBusinessData,
          default_tax_rate: 1.1,
        };

        await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject invoice_payment_terms_days below 1", async () => {
        mockReq.body = {
          ...validBusinessData,
          invoice_payment_terms_days: 0,
        };

        await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject invoice_payment_terms_days above 365", async () => {
        mockReq.body = {
          ...validBusinessData,
          invoice_payment_terms_days: 400,
        };

        await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject invoice_prefix exceeding 10 characters", async () => {
        mockReq.body = {
          ...validBusinessData,
          invoice_prefix: "INVOICE-PRE",
        };

        await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });

    describe("Edge Cases", () => {
      it("should handle empty object", async () => {
        mockReq.body = {};

        await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should handle null input", async () => {
        mockReq.body = null;

        await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should use English as default language", async () => {
        mockReq.getLanguage = undefined;
        mockReq.body = { name: "" };

        await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });
  });

  describe("updateBusinessValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should pass validation with empty body (all fields optional)", async () => {
        mockReq.body = {};

        await updateBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with single field update", async () => {
        mockReq.body = { name: "Updated Name" };

        await updateBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with status update", async () => {
        const statuses = ["ACTIVE", "INACTIVE", "SUSPENDED"];

        for (const status of statuses) {
          mockReq.body = { status };
          await updateBusinessValidatorMiddleware(mockReq, mockRes, mockNext);
          expect(mockNext).toHaveBeenCalled();
          mockNext.mockClear();
        }
      });

      it("should pass validation with multiple fields", async () => {
        mockReq.body = {
          name: "Updated Name",
          email: "updated@example.com",
          phone: "+49 30 9876543",
          status: "ACTIVE",
        };

        await updateBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should allow updating email to valid value", async () => {
        mockReq.body = { email: "new-email@company.de" };

        await updateBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject invalid status enum", async () => {
        mockReq.body = { status: "DELETED" };

        await updateBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject invalid email format", async () => {
        mockReq.body = { email: "invalid-email" };

        await updateBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject name exceeding max length", async () => {
        mockReq.body = { name: "a".repeat(201) };

        await updateBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });
  });

  describe("deleteBusinessValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should pass validation with single id", async () => {
        mockReq.body = { ids: ["business-uuid-123"] };

        await deleteBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with multiple ids", async () => {
        mockReq.body = {
          ids: ["business-uuid-1", "business-uuid-2", "business-uuid-3"],
        };

        await deleteBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing ids field", async () => {
        mockReq.body = {};

        await deleteBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty ids array", async () => {
        mockReq.body = { ids: [] };

        await deleteBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject ids as non-array", async () => {
        mockReq.body = { ids: "business-uuid-123" };

        await deleteBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty string in ids array", async () => {
        mockReq.body = { ids: ["valid-id", ""] };

        await deleteBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });
  });

  describe("Language Support", () => {
    it("should use German validation messages when language is de", async () => {
      mockReq.getLanguage = jest.fn().mockReturnValue("de");
      mockReq.body = { name: "", email: "test@example.com" };

      await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockReq.getLanguage).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should default to English when getLanguage is not available", async () => {
      mockReq.getLanguage = undefined;
      mockReq.body = { name: "Test", email: "test@example.com" };

      await createBusinessValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });
  });
});
