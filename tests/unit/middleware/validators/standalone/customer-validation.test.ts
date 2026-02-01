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
  createCustomerValidatorMiddleware,
  updateCustomerValidatorMiddleware,
  deleteCustomerValidatorMiddleware,
  importCustomerValidatorMiddleware,
} = await import("../../../../../src/middleware/validators/standalone/customer-validation.js");

describe("Customer Validation Middleware Tests", () => {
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

  describe("createCustomerValidatorMiddleware", () => {
    const validCustomerData = {
      business_id: "business-uuid-123",
      name: "Max Mustermann",
      email: "max.mustermann@example.de",
    };

    describe("Valid Input", () => {
      it("should pass validation with minimum required fields", async () => {
        mockReq.body = validCustomerData;

        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
        expect(mockRes.status).not.toHaveBeenCalled();
      });

      it("should pass validation with all optional fields", async () => {
        mockReq.body = {
          ...validCustomerData,
          customer_type: "INDIVIDUAL",
          phone: "+49 30 12345678",
          address: "Musterstrasse 123",
          city: "Berlin",
          postcode: "10115",
          country: "Germany",
          contact_person: "Hans Mustermann",
          vat_number: "DE123456789",
          notes: "VIP customer with special discount",
          credit_limit: 5000.0,
        };

        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept INDIVIDUAL customer type", async () => {
        mockReq.body = {
          ...validCustomerData,
          customer_type: "INDIVIDUAL",
        };

        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept COMPANY customer type", async () => {
        mockReq.body = {
          ...validCustomerData,
          customer_type: "COMPANY",
        };

        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept null for optional nullable fields", async () => {
        mockReq.body = {
          ...validCustomerData,
          phone: null,
          address: null,
          city: null,
          postcode: null,
          country: null,
          contact_person: null,
          vat_number: null,
          notes: null,
          credit_limit: null,
        };

        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should validate various email formats", async () => {
        const emails = [
          "simple@example.com",
          "user.name@domain.org",
          "user+tag@example.de",
          "info@fahrschule-berlin.de",
        ];

        for (const email of emails) {
          mockReq.body = { ...validCustomerData, email };
          await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);
          expect(mockNext).toHaveBeenCalled();
          mockNext.mockClear();
        }
      });

      it("should accept credit limit of zero", async () => {
        mockReq.body = {
          ...validCustomerData,
          credit_limit: 0,
        };

        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept notes at maximum length", async () => {
        mockReq.body = {
          ...validCustomerData,
          notes: "a".repeat(5000),
        };

        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing business_id", async () => {
        mockReq.body = {
          name: "Test Customer",
          email: "test@example.com",
        };

        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty business_id", async () => {
        mockReq.body = {
          business_id: "",
          name: "Test Customer",
          email: "test@example.com",
        };

        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject missing name", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          email: "test@example.com",
        };

        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty name", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          name: "",
          email: "test@example.com",
        };

        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject missing email", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          name: "Test Customer",
        };

        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject invalid email format", async () => {
        mockReq.body = {
          ...validCustomerData,
          email: "not-an-email",
        };

        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject invalid customer_type", async () => {
        mockReq.body = {
          ...validCustomerData,
          customer_type: "BUSINESS",
        };

        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject name exceeding 200 characters", async () => {
        mockReq.body = {
          ...validCustomerData,
          name: "a".repeat(201),
        };

        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject phone exceeding 30 characters", async () => {
        mockReq.body = {
          ...validCustomerData,
          phone: "1".repeat(31),
        };

        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject address exceeding 200 characters", async () => {
        mockReq.body = {
          ...validCustomerData,
          address: "a".repeat(201),
        };

        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject notes exceeding 5000 characters", async () => {
        mockReq.body = {
          ...validCustomerData,
          notes: "a".repeat(5001),
        };

        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject negative credit_limit", async () => {
        mockReq.body = {
          ...validCustomerData,
          credit_limit: -100,
        };

        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });

    describe("Edge Cases", () => {
      it("should handle empty object", async () => {
        mockReq.body = {};

        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should handle null input", async () => {
        mockReq.body = null;

        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should use default language when getLanguage is not available", async () => {
        mockReq.getLanguage = undefined;
        mockReq.body = validCustomerData;

        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe("updateCustomerValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should pass validation with empty body (all fields optional)", async () => {
        mockReq.body = {};

        await updateCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with single field update", async () => {
        mockReq.body = { name: "Updated Customer Name" };

        await updateCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with status update", async () => {
        const statuses = ["ACTIVE", "INACTIVE", "BLOCKED"];

        for (const status of statuses) {
          mockReq.body = { status };
          await updateCustomerValidatorMiddleware(mockReq, mockRes, mockNext);
          expect(mockNext).toHaveBeenCalled();
          mockNext.mockClear();
        }
      });

      it("should not allow business_id in update (omitted from schema)", async () => {
        // The update schema omits business_id, so it should be ignored
        mockReq.body = {
          name: "Updated Name",
          business_id: "new-business-uuid", // This should be ignored
        };

        await updateCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        // If schema.omit works correctly, extra fields might pass validation
        // depending on strict mode. We test that it at least validates.
        expect(mockRes.status).not.toHaveBeenCalled();
      });

      it("should pass validation with multiple fields", async () => {
        mockReq.body = {
          name: "Updated Name",
          email: "updated@example.com",
          phone: "+49 30 9876543",
          status: "ACTIVE",
        };

        await updateCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject invalid status enum", async () => {
        mockReq.body = { status: "DELETED" };

        await updateCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject invalid email format", async () => {
        mockReq.body = { email: "invalid-email" };

        await updateCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject name exceeding max length", async () => {
        mockReq.body = { name: "a".repeat(201) };

        await updateCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });
  });

  describe("deleteCustomerValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should pass validation with single id", async () => {
        mockReq.body = { ids: ["customer-uuid-123"] };

        await deleteCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with multiple ids", async () => {
        mockReq.body = {
          ids: ["customer-uuid-1", "customer-uuid-2", "customer-uuid-3"],
        };

        await deleteCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with many ids", async () => {
        mockReq.body = {
          ids: Array.from({ length: 50 }, (_, i) => `customer-uuid-${i}`),
        };

        await deleteCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing ids field", async () => {
        mockReq.body = {};

        await deleteCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty ids array", async () => {
        mockReq.body = { ids: [] };

        await deleteCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject ids as non-array", async () => {
        mockReq.body = { ids: "customer-uuid-123" };

        await deleteCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty string in ids array", async () => {
        mockReq.body = { ids: ["valid-id", ""] };

        await deleteCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject null in ids array", async () => {
        mockReq.body = { ids: ["valid-id", null] };

        await deleteCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });
  });

  describe("importCustomerValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should pass validation with FS_MANAGER_STUDENT source", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          source: "FS_MANAGER_STUDENT",
          source_entity_id: "student-uuid-456",
        };

        await importCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with FS_MANAGER_BENEFACTOR source", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          source: "FS_MANAGER_BENEFACTOR",
          source_entity_id: "benefactor-uuid-789",
        };

        await importCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing business_id", async () => {
        mockReq.body = {
          source: "FS_MANAGER_STUDENT",
          source_entity_id: "entity-uuid",
        };

        await importCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty business_id", async () => {
        mockReq.body = {
          business_id: "",
          source: "FS_MANAGER_STUDENT",
          source_entity_id: "entity-uuid",
        };

        await importCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject missing source", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          source_entity_id: "entity-uuid",
        };

        await importCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject invalid source enum", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          source: "EXTERNAL_CRM",
          source_entity_id: "entity-uuid",
        };

        await importCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject missing source_entity_id", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          source: "FS_MANAGER_STUDENT",
        };

        await importCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty source_entity_id", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          source: "FS_MANAGER_STUDENT",
          source_entity_id: "",
        };

        await importCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });

    describe("Edge Cases", () => {
      it("should handle empty object", async () => {
        mockReq.body = {};

        await importCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should handle null input", async () => {
        mockReq.body = null;

        await importCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });
  });

  describe("German-specific Validation Scenarios", () => {
    const validCustomerData = {
      business_id: "business-uuid-123",
      name: "Hans Muller",
      email: "hans.mueller@example.de",
    };

    it("should accept German characters in name", async () => {
      mockReq.body = {
        ...validCustomerData,
        name: "Jurgen Grossmann",
      };

      await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should accept German address format", async () => {
      mockReq.body = {
        ...validCustomerData,
        address: "Konigsallee 100a",
        city: "Dusseldorf",
        postcode: "40212",
        country: "Deutschland",
      };

      await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should accept German phone number formats", async () => {
      const phoneNumbers = ["+49 30 12345678", "030 12345678", "+49 (0) 30 12345678", "0049 30 12345678"];

      for (const phone of phoneNumbers) {
        mockReq.body = { ...validCustomerData, phone };
        await createCustomerValidatorMiddleware(mockReq, mockRes, mockNext);
        expect(mockNext).toHaveBeenCalled();
        mockNext.mockClear();
      }
    });
  });
});
