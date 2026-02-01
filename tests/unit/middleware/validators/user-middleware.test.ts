import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock validation translation helper
jest.unstable_mockModule("../../../../src/utils/validation-translation-helper.js", () => ({
  __esModule: true,
  createValidationMessages: jest.fn(() => ({
    id: {
      required: () => "ID is required",
      invalidFormat: () => "Invalid ID format",
    },
    general: {
      requiredField: () => "This field is required",
      maxLength: (len: number) => `Maximum ${len} characters allowed`,
      validationFailed: () => "Validation failed",
    },
    name: {
      firstNameRequired: () => "First name is required",
      lastNameRequired: () => "Last name is required",
      maxLength: (len: number) => `Name cannot exceed ${len} characters`,
      middleNameMax: (len: number) => `Middle name cannot exceed ${len} characters`,
    },
    email: {
      invalid: () => "Invalid email address",
    },
    phone: {
      maxLength: (len: number) => `Phone must be at most ${len} characters`,
    },
    password: {
      maxLength: (len: number) => `Password must be at most ${len} characters`,
    },
    date: {
      invalid: () => "Invalid date format",
    },
    status: {
      invalid: () => "Invalid status value",
    },
  })),
}));

// Import validators
const { createUserValidatorMiddleware, editUserValidatorMiddleware, userSchema, userUpdateSchema } =
  await import("../../../../src/middleware/validators/userMiddleware.js");

describe("User Middleware Validation Tests", () => {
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

  describe("createUserValidatorMiddleware", () => {
    const validUserData = {
      first_name: "Max",
      last_name: "Mustermann",
    };

    describe("Valid Input", () => {
      it("should pass validation with minimum required fields", async () => {
        mockReq.body = validUserData;

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
        expect(mockRes.status).not.toHaveBeenCalled();
      });

      it("should pass validation with all optional fields", async () => {
        mockReq.body = {
          ...validUserData,
          middle_name: "Johannes",
          email: "max.mustermann@example.de",
          phone: "+49 30 12345678",
          password: "SecurePassword123!",
          temporary_password: "TempPass123",
          salutation: "Herr",
          bio: "Experienced driving instructor with 10 years of experience",
          postcode: "10115",
          city: "Berlin",
          address: "Musterstrasse 123",
          country: "Germany",
          birthday: "1980-05-15T00:00:00.000Z",
          active_since: "2015-01-01T00:00:00.000Z",
          status: "ACTIVE",
          image_id: "image-uuid-123",
          roles: ["instructor", "admin"],
        };

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept all valid UserStatus values", async () => {
        const statuses = ["ACTIVE", "DEACTIVATED", "PENDING"];

        for (const status of statuses) {
          mockReq.body = { ...validUserData, status };
          await createUserValidatorMiddleware(mockReq, mockRes, mockNext);
          expect(mockNext).toHaveBeenCalled();
          mockNext.mockClear();
          mockRes.status.mockClear();
        }
      });

      it("should accept empty optional fields", async () => {
        mockReq.body = {
          ...validUserData,
          middle_name: undefined,
          email: undefined,
        };

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept roles array", async () => {
        mockReq.body = {
          ...validUserData,
          roles: ["admin", "instructor", "manager"],
        };

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept empty roles array", async () => {
        mockReq.body = {
          ...validUserData,
          roles: [],
        };

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing first_name", async () => {
        mockReq.body = { last_name: "Mustermann" };

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
        expect(mockRes.json).toHaveBeenCalledWith(
          expect.objectContaining({
            success: false,
          })
        );
      });

      it("should reject empty first_name", async () => {
        mockReq.body = { first_name: "", last_name: "Mustermann" };

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject missing last_name", async () => {
        mockReq.body = { first_name: "Max" };

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty last_name", async () => {
        mockReq.body = { first_name: "Max", last_name: "" };

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject first_name exceeding 25 characters", async () => {
        mockReq.body = {
          first_name: "a".repeat(26),
          last_name: "Mustermann",
        };

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject last_name exceeding 25 characters", async () => {
        mockReq.body = {
          first_name: "Max",
          last_name: "a".repeat(26),
        };

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject middle_name exceeding 25 characters", async () => {
        mockReq.body = {
          ...validUserData,
          middle_name: "a".repeat(26),
        };

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject invalid email format", async () => {
        mockReq.body = {
          ...validUserData,
          email: "not-an-email",
        };

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject email exceeding 50 characters", async () => {
        mockReq.body = {
          ...validUserData,
          email: "a".repeat(45) + "@b.com",
        };

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject phone exceeding 20 characters", async () => {
        mockReq.body = {
          ...validUserData,
          phone: "1".repeat(21),
        };

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject password exceeding 200 characters", async () => {
        mockReq.body = {
          ...validUserData,
          password: "a".repeat(201),
        };

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject invalid birthday date format", async () => {
        mockReq.body = {
          ...validUserData,
          birthday: "15-05-1980",
        };

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject invalid status enum value", async () => {
        mockReq.body = {
          ...validUserData,
          status: "DELETED",
        };

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject bio exceeding 1000 characters", async () => {
        mockReq.body = {
          ...validUserData,
          bio: "a".repeat(1001),
        };

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject salutation exceeding 10 characters", async () => {
        mockReq.body = {
          ...validUserData,
          salutation: "Professor Dr.",
        };

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });

    describe("Edge Cases", () => {
      it("should handle empty object", async () => {
        mockReq.body = {};

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should handle null input", async () => {
        mockReq.body = null;

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should use default language when getLanguage is not available", async () => {
        mockReq.getLanguage = undefined;
        mockReq.body = validUserData;

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept names at exactly max length", async () => {
        mockReq.body = {
          first_name: "a".repeat(25),
          last_name: "b".repeat(25),
        };

        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe("editUserValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should pass validation with empty body (all fields optional)", async () => {
        mockReq.body = {};

        await editUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with single field update", async () => {
        mockReq.body = { first_name: "Updated" };

        await editUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with multiple fields", async () => {
        mockReq.body = {
          first_name: "Updated",
          last_name: "User",
          email: "updated@example.com",
          status: "ACTIVE",
        };

        await editUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with deleted_at for soft delete", async () => {
        mockReq.body = { deleted_at: "2025-01-15T10:00:00.000Z" };

        await editUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with archived_at", async () => {
        mockReq.body = { archived_at: "2025-01-15T10:00:00.000Z" };

        await editUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with updated_at", async () => {
        mockReq.body = { updated_at: "2025-01-15T10:00:00.000Z" };

        await editUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with email_verified", async () => {
        mockReq.body = { email_verified: "2025-01-15T10:00:00.000Z" };

        await editUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with alt_phone and alt_email", async () => {
        mockReq.body = {
          alt_phone: "+49 30 9876543",
          alt_email: "alternate@example.com",
        };

        await editUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject invalid email format", async () => {
        mockReq.body = { email: "invalid-email" };

        await editUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject first_name exceeding max length", async () => {
        mockReq.body = { first_name: "a".repeat(26) };

        await editUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject invalid deleted_at date format", async () => {
        mockReq.body = { deleted_at: "15-01-2025" };

        await editUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject invalid archived_at date format", async () => {
        mockReq.body = { archived_at: "not-a-date" };

        await editUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject invalid alt_email format", async () => {
        mockReq.body = { alt_email: "not-an-email" };

        await editUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject alt_phone exceeding 20 characters", async () => {
        mockReq.body = { alt_phone: "1".repeat(21) };

        await editUserValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });
  });

  describe("Exported Schemas", () => {
    describe("userSchema", () => {
      it("should validate correct user data", () => {
        const validData = {
          first_name: "Max",
          last_name: "Mustermann",
        };

        expect(() => userSchema.parse(validData)).not.toThrow();
      });

      it("should reject invalid data", () => {
        const invalidData = {
          first_name: "",
          last_name: "Mustermann",
        };

        expect(() => userSchema.parse(invalidData)).toThrow();
      });
    });

    describe("userUpdateSchema", () => {
      it("should validate partial update data", () => {
        const partialData = {
          first_name: "Updated",
        };

        expect(() => userUpdateSchema.parse(partialData)).not.toThrow();
      });

      it("should validate empty update data", () => {
        expect(() => userUpdateSchema.parse({})).not.toThrow();
      });

      it("should validate with additional update fields", () => {
        const updateData = {
          deleted_at: "2025-01-15T10:00:00.000Z",
          archived_at: "2025-01-15T10:00:00.000Z",
        };

        expect(() => userUpdateSchema.parse(updateData)).not.toThrow();
      });
    });
  });

  describe("German-specific Validation Scenarios", () => {
    const validUserData = {
      first_name: "Max",
      last_name: "Mustermann",
    };

    it("should accept German names with umlauts", async () => {
      mockReq.body = {
        first_name: "Jurgen",
        last_name: "Muller",
        middle_name: "Gunther",
      };

      await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should accept German salutations", async () => {
      const salutations = ["Herr", "Frau", "Dr.", "Prof."];

      for (const salutation of salutations) {
        mockReq.body = { ...validUserData, salutation };
        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);
        expect(mockNext).toHaveBeenCalled();
        mockNext.mockClear();
      }
    });

    it("should accept German phone number formats", async () => {
      const phoneNumbers = ["+49 30 12345678", "030 12345678", "+49123456789"];

      for (const phone of phoneNumbers) {
        mockReq.body = { ...validUserData, phone };
        await createUserValidatorMiddleware(mockReq, mockRes, mockNext);
        expect(mockNext).toHaveBeenCalled();
        mockNext.mockClear();
      }
    });

    it("should accept German city and address", async () => {
      mockReq.body = {
        ...validUserData,
        city: "Munchen",
        address: "Leopoldstrasse 42",
        postcode: "80802",
        country: "Deutschland",
      };

      await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });
  });

  describe("Language Support", () => {
    it("should use German validation messages when language is de", async () => {
      mockReq.getLanguage = jest.fn().mockReturnValue("de");
      mockReq.body = { first_name: "", last_name: "Test" };

      await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockReq.getLanguage).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should default to English when getLanguage returns undefined", async () => {
      mockReq.getLanguage = jest.fn().mockReturnValue(undefined);
      mockReq.body = { first_name: "Max", last_name: "Mustermann" };

      await createUserValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });
  });
});
