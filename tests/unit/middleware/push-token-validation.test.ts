import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { Request, Response, NextFunction } from "express";

describe("Push Token Validation Middleware", () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    mockRequest = {
      body: {},
      getLanguage: jest.fn().mockReturnValue("en") as any,
    };
    mockResponse = {
      status: jest.fn().mockReturnThis() as any,
      json: jest.fn().mockReturnThis() as any,
    };
    mockNext = jest.fn() as NextFunction;
    jest.clearAllMocks();
  });

  describe("validatePushToken", () => {
    it("should pass validation with valid push token", async () => {
      const { validatePushToken } = await import(
        "../../../src/middleware/validators/account-validation.js"
      );

      mockRequest.body = {
        push_token: "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]",
        platform: "ios",
      };

      await validatePushToken(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockResponse.status).not.toHaveBeenCalled();
    });

    it("should pass validation with null push token (for removal)", async () => {
      const { validatePushToken } = await import(
        "../../../src/middleware/validators/account-validation.js"
      );

      mockRequest.body = {
        push_token: null,
      };

      await validatePushToken(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockResponse.status).not.toHaveBeenCalled();
    });

    it("should pass validation with android platform", async () => {
      const { validatePushToken } = await import(
        "../../../src/middleware/validators/account-validation.js"
      );

      mockRequest.body = {
        push_token: "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]",
        platform: "android",
      };

      await validatePushToken(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it("should fail validation when push_token provided without platform", async () => {
      const { validatePushToken } = await import(
        "../../../src/middleware/validators/account-validation.js"
      );

      mockRequest.body = {
        push_token: "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]",
        // platform is required when push_token is provided
      };

      await validatePushToken(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(400);
      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
        })
      );
    });

    it("should fail validation with invalid platform", async () => {
      const { validatePushToken } = await import(
        "../../../src/middleware/validators/account-validation.js"
      );

      mockRequest.body = {
        push_token: "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]",
        platform: "windows", // Invalid platform
      };

      await validatePushToken(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(400);
      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
        })
      );
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should fail validation with push token exceeding max length", async () => {
      const { validatePushToken } = await import(
        "../../../src/middleware/validators/account-validation.js"
      );

      mockRequest.body = {
        push_token: "a".repeat(250), // Exceeds 200 char limit
        platform: "ios",
      };

      await validatePushToken(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe("Push Token Schema", () => {
    it("should validate correct schema structure", async () => {
      const { createAccountValidationSchemas } = await import(
        "../../../src/middleware/validators/account-validation.js"
      );

      const schemas = createAccountValidationSchemas("en");

      expect(schemas.pushTokenSchema).toBeDefined();

      // Valid token
      const validResult = schemas.pushTokenSchema.safeParse({
        push_token: "ExponentPushToken[test123]",
        platform: "ios",
      });
      expect(validResult.success).toBe(true);

      // Valid null token
      const nullResult = schemas.pushTokenSchema.safeParse({
        push_token: null,
      });
      expect(nullResult.success).toBe(true);

      // Invalid platform
      const invalidPlatformResult = schemas.pushTokenSchema.safeParse({
        push_token: "test",
        platform: "web",
      });
      expect(invalidPlatformResult.success).toBe(false);
    });
  });
});
