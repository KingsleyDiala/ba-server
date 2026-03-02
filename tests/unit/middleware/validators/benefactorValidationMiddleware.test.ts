/**
 * Benefactor Validation Middleware Tests
 *
 * Tests the validation middleware for benefactor operations:
 * - Create benefactor validation
 * - Update benefactor validation
 * - Delete benefactor validation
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
      requiredField: () => "This field is required",
      maxLength: (max: number) => `Maximum ${max} characters allowed`,
      positiveNumber: () => "Value must be positive",
      validationFailed: () => "Validation failed",
    },
    name: {
      maxLength: (max: number) => `Name cannot exceed ${max} characters`,
    },
    email: {
      invalid: () => "Invalid email address",
    },
    phone: {
      required: () => "Phone number is required",
      maxLength: (max: number) => `Phone cannot exceed ${max} characters`,
    },
    payment: {
      paymentMethodRequired: () => "Payment method is required",
    },
    id: {
      required: () => "ID is required",
      arrayRequired: () => "At least one item is required",
    },
    date: {
      invalid: () => "Invalid date format",
    },
    status: {
      maxLength: (max: number) => `Status cannot exceed ${max} characters`,
    },
  })),
}));

// Import after mocks
let createBenefactorValidatorMiddleware: any;
let updateBenefactorValidatorMiddleware: any;
let deleteBenefactorValidatorMiddleware: any;

describe("Benefactor Validation Middleware", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: any;

  beforeAll(async () => {
    const module = await import(
      "../../../../src/middleware/validators/fahrschule/benefactorValidationMiddleware.js"
    );
    createBenefactorValidatorMiddleware = module.createBenefactorValidatorMiddleware;
    updateBenefactorValidatorMiddleware = module.updateBenefactorValidatorMiddleware;
    deleteBenefactorValidatorMiddleware = module.deleteBenefactorValidatorMiddleware;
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
  // createBenefactorValidatorMiddleware
  // ==========================================================================

  describe("createBenefactorValidatorMiddleware", () => {
    const validPayload = {
      name: "Max Mustermann",
      email: "max@example.com",
      telephone: "+49 123 456789",
      payment_method_ids: ["pm-1"],
      branch_ids: ["branch-1"],
      address: "Musterstraße 1",
      city: "Berlin",
      postcode: "12345",
      students: ["student-1"],
    };

    it("should call next() for valid payload", async () => {
      mockReq.body = { ...validPayload };

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it("should call next() for valid payload with all optional fields", async () => {
      mockReq.body = {
        ...validPayload,
        telephone_office: "+49 987 654321",
        additional_address: "Apartment 5",
        info: "Important benefactor notes",
      };

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should call next() for valid payload with multiple students", async () => {
      mockReq.body = {
        ...validPayload,
        students: ["student-1", "student-2", "student-3"],
      };

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    // Required field tests
    it("should return 400 for missing name", async () => {
      const { name, ...payloadWithoutName } = validPayload;
      mockReq.body = payloadWithoutName;

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: false })
      );
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for empty name", async () => {
      mockReq.body = { ...validPayload, name: "" };

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for name exceeding max length", async () => {
      mockReq.body = { ...validPayload, name: "a".repeat(51) };

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for missing email", async () => {
      const { email, ...payloadWithoutEmail } = validPayload;
      mockReq.body = payloadWithoutEmail;

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for invalid email format", async () => {
      mockReq.body = { ...validPayload, email: "not-an-email" };

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for missing telephone", async () => {
      const { telephone, ...payloadWithoutTelephone } = validPayload;
      mockReq.body = payloadWithoutTelephone;

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for empty telephone", async () => {
      mockReq.body = { ...validPayload, telephone: "" };

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for telephone exceeding max length", async () => {
      mockReq.body = { ...validPayload, telephone: "1".repeat(21) };

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for telephone_office exceeding max length", async () => {
      mockReq.body = { ...validPayload, telephone_office: "1".repeat(21) };

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for missing payment_method_ids", async () => {
      const { payment_method_ids, ...payloadWithoutPaymentMethod } = validPayload;
      mockReq.body = payloadWithoutPaymentMethod;

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for empty payment_method_ids array", async () => {
      mockReq.body = { ...validPayload, payment_method_ids: [] };

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for missing branch_ids", async () => {
      const { branch_ids, ...payloadWithoutBranchIds } = validPayload;
      mockReq.body = payloadWithoutBranchIds;

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for missing address", async () => {
      const { address, ...payloadWithoutAddress } = validPayload;
      mockReq.body = payloadWithoutAddress;

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for address exceeding max length", async () => {
      mockReq.body = { ...validPayload, address: "a".repeat(81) };

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for additional_address exceeding max length", async () => {
      mockReq.body = { ...validPayload, additional_address: "a".repeat(81) };

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for missing city", async () => {
      const { city, ...payloadWithoutCity } = validPayload;
      mockReq.body = payloadWithoutCity;

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for city exceeding max length", async () => {
      mockReq.body = { ...validPayload, city: "a".repeat(31) };

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for missing postcode", async () => {
      const { postcode, ...payloadWithoutPostcode } = validPayload;
      mockReq.body = payloadWithoutPostcode;

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for postcode exceeding max length", async () => {
      mockReq.body = { ...validPayload, postcode: "12345678" };

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for info exceeding max length", async () => {
      mockReq.body = { ...validPayload, info: "a".repeat(501) };

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should call next() when students array is missing (students is optional)", async () => {
      const { students, ...payloadWithoutStudents } = validPayload;
      mockReq.body = payloadWithoutStudents;

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it("should call next() for empty students array (students is optional)", async () => {
      mockReq.body = { ...validPayload, students: [] };

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it("should return 400 for students array with empty string", async () => {
      mockReq.body = { ...validPayload, students: ["student-1", ""] };

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // updateBenefactorValidatorMiddleware
  // ==========================================================================

  describe("updateBenefactorValidatorMiddleware", () => {
    it("should call next() for empty body (all fields optional)", async () => {
      mockReq.body = {};

      await updateBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it("should call next() for valid update with single field", async () => {
      mockReq.body = { name: "Updated Name" };

      await updateBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should call next() for valid update with multiple fields", async () => {
      mockReq.body = {
        name: "Updated Name",
        email: "updated@example.com",
        telephone: "+49 999 888777",
      };

      await updateBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should call next() for valid update with deleted_at", async () => {
      mockReq.body = { deleted_at: "2025-01-15T10:00:00.000Z" };

      await updateBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should call next() for valid update with archived_at", async () => {
      mockReq.body = { archived_at: "2025-01-15T10:00:00.000Z" };

      await updateBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should call next() for valid update with status", async () => {
      mockReq.body = { status: "ACTIVE" };

      await updateBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should call next() for valid update with credit_limit", async () => {
      mockReq.body = { credit_limit: 500 };

      await updateBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should call next() for null credit_limit", async () => {
      mockReq.body = { credit_limit: null };

      await updateBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should call next() for zero credit_limit", async () => {
      mockReq.body = { credit_limit: 0 };

      await updateBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for invalid deleted_at format", async () => {
      mockReq.body = { deleted_at: "not-a-date" };

      await updateBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for invalid archived_at format", async () => {
      mockReq.body = { archived_at: "invalid-date" };

      await updateBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for status exceeding max length", async () => {
      mockReq.body = { status: "a".repeat(16) };

      await updateBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for negative credit_limit", async () => {
      mockReq.body = { credit_limit: -100 };

      await updateBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for credit_limit exceeding max value", async () => {
      mockReq.body = { credit_limit: 1000000 };

      await updateBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should accept credit_limit at max value", async () => {
      mockReq.body = { credit_limit: 999999.99 };

      await updateBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for invalid email in update", async () => {
      mockReq.body = { email: "invalid-email" };

      await updateBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for name exceeding max length in update", async () => {
      mockReq.body = { name: "a".repeat(51) };

      await updateBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // deleteBenefactorValidatorMiddleware
  // ==========================================================================

  describe("deleteBenefactorValidatorMiddleware", () => {
    it("should call next() for valid delete payload with single id", async () => {
      mockReq.body = { ids: ["benefactor-1"] };

      await deleteBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it("should call next() for valid delete payload with multiple ids", async () => {
      mockReq.body = { ids: ["benefactor-1", "benefactor-2", "benefactor-3"] };

      await deleteBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for missing ids", async () => {
      mockReq.body = {};

      await deleteBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: false })
      );
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for ids not being an array", async () => {
      mockReq.body = { ids: "benefactor-1" };

      await deleteBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for empty ids array", async () => {
      mockReq.body = { ids: [] };

      await deleteBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for ids array with empty string", async () => {
      mockReq.body = { ids: ["benefactor-1", ""] };

      await deleteBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // Language Support
  // ==========================================================================

  describe("Language Support", () => {
    it("should use language from request for create", async () => {
      mockReq.getLanguage = jest.fn(() => "de");
      mockReq.body = {
        name: "Test",
        email: "test@example.com",
        telephone: "123456",
        payment_method_ids: ["pm-1"],
        branch_ids: ["branch-1"],
        address: "Test Address",
        city: "Berlin",
        postcode: "12345",
        students: ["student-1"],
      };

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockReq.getLanguage).toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should use language from request for update", async () => {
      mockReq.getLanguage = jest.fn(() => "de");
      mockReq.body = { name: "Updated" };

      await updateBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockReq.getLanguage).toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should use language from request for delete", async () => {
      mockReq.getLanguage = jest.fn(() => "de");
      mockReq.body = { ids: ["benefactor-1"] };

      await deleteBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockReq.getLanguage).toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should default to English when no language function", async () => {
      mockReq.getLanguage = undefined;
      mockReq.body = { name: "" }; // Invalid to trigger error

      await createBenefactorValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });
});
