import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { appErrorMock } from "../../../helpers/app-error.mock.js";

// Mock dependencies
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => appErrorMock);

jest.unstable_mockModule("../../../../src/utils/validation-translation-helper.js", () => ({
  __esModule: true,
  createValidationMessages: jest.fn(() => ({
    password: {
      required: () => "Password is required",
    },
  })),
}));

jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
}));

// Import modules after mocking
const { BadRequestError } = await import("../../../../src/middleware/appError.js");
const { validateTotpCode, validateBackupCode, validateDisableTwoFactor, createTwoFactorValidationSchemas } =
  await import("../../../../src/middleware/validators/two-factor-validation.js");

describe("Two-Factor Validation Middleware", () => {
  let mockRequest: Partial<Request> & {
    body?: Record<string, any>;
    getLanguage?: () => string;
  };
  let mockResponse: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    mockRequest = {
      body: {},
      headers: {},
      getLanguage: jest.fn(() => "en") as any,
    };
    mockResponse = {};
    mockNext = jest.fn() as NextFunction;
    jest.clearAllMocks();
  });

  describe("validateTotpCode", () => {
    it("should pass with valid 6-digit TOTP code", () => {
      mockRequest.body = { code: "123456" };

      expect(() =>
        validateTotpCode(mockRequest as Request, mockResponse as Response, mockNext)
      ).not.toThrow();

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass with code containing all zeros", () => {
      mockRequest.body = { code: "000000" };

      expect(() =>
        validateTotpCode(mockRequest as Request, mockResponse as Response, mockNext)
      ).not.toThrow();

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass with code containing all nines", () => {
      mockRequest.body = { code: "999999" };

      expect(() =>
        validateTotpCode(mockRequest as Request, mockResponse as Response, mockNext)
      ).not.toThrow();

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should throw BadRequestError with missing code", () => {
      mockRequest.body = {};

      expect(() =>
        validateTotpCode(mockRequest as Request, mockResponse as Response, mockNext)
      ).toThrow(BadRequestError);

      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should throw BadRequestError with code shorter than 6 digits", () => {
      mockRequest.body = { code: "12345" };

      expect(() =>
        validateTotpCode(mockRequest as Request, mockResponse as Response, mockNext)
      ).toThrow(BadRequestError);
    });

    it("should throw BadRequestError with code longer than 6 digits", () => {
      mockRequest.body = { code: "1234567" };

      expect(() =>
        validateTotpCode(mockRequest as Request, mockResponse as Response, mockNext)
      ).toThrow(BadRequestError);
    });

    it("should throw BadRequestError with non-numeric code", () => {
      const invalidCodes = ["12345a", "abcdef", "12-456", "12.456", "12 456"];

      for (const code of invalidCodes) {
        mockRequest.body = { code };
        mockNext = jest.fn() as NextFunction;

        expect(() =>
          validateTotpCode(mockRequest as Request, mockResponse as Response, mockNext)
        ).toThrow(BadRequestError);
      }
    });

    it("should throw BadRequestError with null code", () => {
      mockRequest.body = { code: null };

      expect(() =>
        validateTotpCode(mockRequest as Request, mockResponse as Response, mockNext)
      ).toThrow(BadRequestError);
    });

    it("should throw BadRequestError with empty string code", () => {
      mockRequest.body = { code: "" };

      expect(() =>
        validateTotpCode(mockRequest as Request, mockResponse as Response, mockNext)
      ).toThrow(BadRequestError);
    });
  });

  describe("validateBackupCode", () => {
    it("should pass with valid 8-character backup code", () => {
      mockRequest.body = { code: "ABCD1234" };

      expect(() =>
        validateBackupCode(mockRequest as Request, mockResponse as Response, mockNext)
      ).not.toThrow();

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass with backup code containing only letters", () => {
      mockRequest.body = { code: "ABCDEFGH" };

      expect(() =>
        validateBackupCode(mockRequest as Request, mockResponse as Response, mockNext)
      ).not.toThrow();

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass with backup code containing only numbers", () => {
      mockRequest.body = { code: "12345678" };

      expect(() =>
        validateBackupCode(mockRequest as Request, mockResponse as Response, mockNext)
      ).not.toThrow();

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass with lowercase backup code", () => {
      mockRequest.body = { code: "abcd1234" };

      expect(() =>
        validateBackupCode(mockRequest as Request, mockResponse as Response, mockNext)
      ).not.toThrow();

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass with mixed case backup code", () => {
      mockRequest.body = { code: "AbCd1234" };

      expect(() =>
        validateBackupCode(mockRequest as Request, mockResponse as Response, mockNext)
      ).not.toThrow();

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass with backup code containing spaces", () => {
      mockRequest.body = { code: "ABCD 1234" };

      expect(() =>
        validateBackupCode(mockRequest as Request, mockResponse as Response, mockNext)
      ).not.toThrow();

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass with longer backup code", () => {
      mockRequest.body = { code: "ABCD1234EFGH5678" };

      expect(() =>
        validateBackupCode(mockRequest as Request, mockResponse as Response, mockNext)
      ).not.toThrow();

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should throw BadRequestError with missing code", () => {
      mockRequest.body = {};

      expect(() =>
        validateBackupCode(mockRequest as Request, mockResponse as Response, mockNext)
      ).toThrow(BadRequestError);

      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should throw BadRequestError with code shorter than 8 characters", () => {
      mockRequest.body = { code: "ABCD123" };

      expect(() =>
        validateBackupCode(mockRequest as Request, mockResponse as Response, mockNext)
      ).toThrow(BadRequestError);
    });

    it("should throw BadRequestError with invalid characters", () => {
      const invalidCodes = ["ABCD-123", "ABCD!@#$", "ABCD/1234"];

      for (const code of invalidCodes) {
        mockRequest.body = { code };
        mockNext = jest.fn() as NextFunction;

        expect(() =>
          validateBackupCode(mockRequest as Request, mockResponse as Response, mockNext)
        ).toThrow(BadRequestError);
      }
    });
  });

  describe("validateDisableTwoFactor", () => {
    it("should pass with valid password and code", () => {
      mockRequest.body = {
        password: "MySecurePassword123!",
        code: "123456",
      };

      expect(() =>
        validateDisableTwoFactor(mockRequest as Request, mockResponse as Response, mockNext)
      ).not.toThrow();

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should throw BadRequestError with missing password", () => {
      mockRequest.body = {
        code: "123456",
      };

      expect(() =>
        validateDisableTwoFactor(mockRequest as Request, mockResponse as Response, mockNext)
      ).toThrow(BadRequestError);

      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should throw BadRequestError with missing code", () => {
      mockRequest.body = {
        password: "MySecurePassword123!",
      };

      expect(() =>
        validateDisableTwoFactor(mockRequest as Request, mockResponse as Response, mockNext)
      ).toThrow(BadRequestError);

      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should throw BadRequestError with empty password", () => {
      mockRequest.body = {
        password: "",
        code: "123456",
      };

      expect(() =>
        validateDisableTwoFactor(mockRequest as Request, mockResponse as Response, mockNext)
      ).toThrow(BadRequestError);
    });

    it("should throw BadRequestError with invalid code format", () => {
      mockRequest.body = {
        password: "MySecurePassword123!",
        code: "12345", // Too short
      };

      expect(() =>
        validateDisableTwoFactor(mockRequest as Request, mockResponse as Response, mockNext)
      ).toThrow(BadRequestError);
    });

    it("should throw BadRequestError with both missing", () => {
      mockRequest.body = {};

      expect(() =>
        validateDisableTwoFactor(mockRequest as Request, mockResponse as Response, mockNext)
      ).toThrow(BadRequestError);
    });
  });

  describe("createTwoFactorValidationSchemas", () => {
    it("should create schemas with default English language", () => {
      const schemas = createTwoFactorValidationSchemas();

      expect(schemas.verifyCodeSchema).toBeDefined();
      expect(schemas.verifyBackupSchema).toBeDefined();
      expect(schemas.disableTwoFactorSchema).toBeDefined();
    });

    it("should create schemas with specified language", () => {
      const schemas = createTwoFactorValidationSchemas("de");

      expect(schemas.verifyCodeSchema).toBeDefined();
      expect(schemas.verifyBackupSchema).toBeDefined();
      expect(schemas.disableTwoFactorSchema).toBeDefined();
    });

    describe("verifyCodeSchema", () => {
      it("should validate valid TOTP codes", () => {
        const schemas = createTwoFactorValidationSchemas();
        const validCodes = ["000000", "123456", "999999", "456789"];

        for (const code of validCodes) {
          expect(() => schemas.verifyCodeSchema.parse({ code })).not.toThrow();
        }
      });

      it("should reject invalid TOTP codes", () => {
        const schemas = createTwoFactorValidationSchemas();
        const invalidCodes = ["12345", "1234567", "abcdef", "12 345"];

        for (const code of invalidCodes) {
          expect(() => schemas.verifyCodeSchema.parse({ code })).toThrow();
        }
      });
    });

    describe("verifyBackupSchema", () => {
      it("should validate valid backup codes", () => {
        const schemas = createTwoFactorValidationSchemas();
        const validCodes = ["ABCD1234", "12345678", "ABCDEFGH", "abcd1234"];

        for (const code of validCodes) {
          expect(() => schemas.verifyBackupSchema.parse({ code })).not.toThrow();
        }
      });

      it("should reject backup codes that are too short", () => {
        const schemas = createTwoFactorValidationSchemas();

        expect(() => schemas.verifyBackupSchema.parse({ code: "ABCD123" })).toThrow();
      });
    });

    describe("disableTwoFactorSchema", () => {
      it("should validate valid disable request", () => {
        const schemas = createTwoFactorValidationSchemas();
        const data = {
          password: "MyPassword123!",
          code: "123456",
        };

        expect(() => schemas.disableTwoFactorSchema.parse(data)).not.toThrow();
      });

      it("should reject missing password", () => {
        const schemas = createTwoFactorValidationSchemas();

        expect(() => schemas.disableTwoFactorSchema.parse({ code: "123456" })).toThrow();
      });

      it("should reject missing code", () => {
        const schemas = createTwoFactorValidationSchemas();

        expect(() =>
          schemas.disableTwoFactorSchema.parse({ password: "MyPassword123!" })
        ).toThrow();
      });
    });
  });

  describe("Edge Cases", () => {
    it("should handle undefined body gracefully", () => {
      mockRequest.body = undefined;

      expect(() =>
        validateTotpCode(mockRequest as Request, mockResponse as Response, mockNext)
      ).toThrow(BadRequestError);
    });

    it("should handle null body gracefully", () => {
      mockRequest.body = null as any;

      expect(() =>
        validateTotpCode(mockRequest as Request, mockResponse as Response, mockNext)
      ).toThrow(BadRequestError);
    });

    it("should handle code as number (should fail)", () => {
      mockRequest.body = { code: 123456 };

      // Zod should reject number type for string field
      expect(() =>
        validateTotpCode(mockRequest as Request, mockResponse as Response, mockNext)
      ).toThrow(BadRequestError);
    });

    it("should handle code with leading/trailing whitespace", () => {
      mockRequest.body = { code: " 123456 " };

      // Depends on schema - may pass or fail
      // The current schema doesn't trim, so this should fail
      expect(() =>
        validateTotpCode(mockRequest as Request, mockResponse as Response, mockNext)
      ).toThrow(BadRequestError);
    });
  });
});
