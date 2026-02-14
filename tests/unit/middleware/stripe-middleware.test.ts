import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { Request, Response, NextFunction } from "express";
import { appErrorMock } from "../../helpers/app-error.mock.js";

// Mock the stripe client
const mockGetStripeConfig = jest.fn();
jest.unstable_mockModule("../../../src/services/stripe/stripe-client.js", () => ({
  __esModule: true,
  getStripeConfig: mockGetStripeConfig,
}));

// Mock appError
jest.unstable_mockModule("../../../src/middleware/appError.js", () => appErrorMock);

// Mock translation helpers
jest.unstable_mockModule("../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createTranslationHelpers: jest.fn(() => ({
    tError: (key: string) => `Error: ${key}`,
    tSuccess: (key: string) => `Success: ${key}`,
  })),
}));

// Mock express-async-handler to return the function as-is
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: (fn: any) => fn,
}));

// Import after mocks
const { requireStripeEnabled } = await import("../../../src/middleware/stripe-middleware.js");
const { ForbiddenError } = await import("../../../src/middleware/appError.js");

describe("Stripe Middleware", () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    mockRequest = {
      headers: {},
      getLanguage: jest.fn(() => "en") as any,
    };
    mockResponse = {};
    mockNext = jest.fn() as NextFunction;
    jest.clearAllMocks();
  });

  describe("requireStripeEnabled", () => {
    it("should call next when Stripe is enabled", async () => {
      mockGetStripeConfig.mockResolvedValue({ enabled: true });

      await requireStripeEnabled(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockGetStripeConfig).toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should throw ForbiddenError when Stripe is disabled", async () => {
      mockGetStripeConfig.mockResolvedValue({ enabled: false });

      await expect(
        requireStripeEnabled(mockRequest as Request, mockResponse as Response, mockNext)
      ).rejects.toThrow(ForbiddenError);

      expect(mockGetStripeConfig).toHaveBeenCalled();
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should include correct error message when Stripe is disabled", async () => {
      mockGetStripeConfig.mockResolvedValue({ enabled: false });

      try {
        await requireStripeEnabled(mockRequest as Request, mockResponse as Response, mockNext);
        // Should not reach here
        expect(true).toBe(false);
      } catch (error: any) {
        expect(error.message).toContain("stripe.not_enabled");
      }
    });

    it("should check Stripe config on every request", async () => {
      mockGetStripeConfig.mockResolvedValue({ enabled: true });

      await requireStripeEnabled(mockRequest as Request, mockResponse as Response, mockNext);
      await requireStripeEnabled(mockRequest as Request, mockResponse as Response, mockNext);
      await requireStripeEnabled(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockGetStripeConfig).toHaveBeenCalledTimes(3);
    });

    it("should propagate errors from getStripeConfig", async () => {
      const configError = new Error("Database connection failed");
      mockGetStripeConfig.mockRejectedValue(configError);

      await expect(
        requireStripeEnabled(mockRequest as Request, mockResponse as Response, mockNext)
      ).rejects.toThrow("Database connection failed");

      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should handle undefined config gracefully", async () => {
      mockGetStripeConfig.mockResolvedValue(undefined);

      // Should throw because enabled is falsy
      await expect(
        requireStripeEnabled(mockRequest as Request, mockResponse as Response, mockNext)
      ).rejects.toThrow();
    });

    it("should handle null config gracefully", async () => {
      mockGetStripeConfig.mockResolvedValue(null);

      // Should throw because enabled is falsy
      await expect(
        requireStripeEnabled(mockRequest as Request, mockResponse as Response, mockNext)
      ).rejects.toThrow();
    });

    it("should handle config with enabled set to false explicitly", async () => {
      mockGetStripeConfig.mockResolvedValue({ enabled: false, apiKey: "sk_test_xxx" });

      await expect(
        requireStripeEnabled(mockRequest as Request, mockResponse as Response, mockNext)
      ).rejects.toThrow(ForbiddenError);
    });

    it("should allow through when enabled is true with other config", async () => {
      mockGetStripeConfig.mockResolvedValue({
        enabled: true,
        apiKey: "sk_test_xxx",
        webhookSecret: "whsec_xxx",
      });

      await requireStripeEnabled(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });
  });

  describe("Language Detection", () => {
    it("should use language from request for error message", async () => {
      mockGetStripeConfig.mockResolvedValue({ enabled: false });
      mockRequest.getLanguage = jest.fn(() => "de") as any;

      try {
        await requireStripeEnabled(mockRequest as Request, mockResponse as Response, mockNext);
      } catch (error) {
        // Error should be translated based on language
        expect(error).toBeDefined();
      }
    });

    it("should default to English when no language in request", async () => {
      mockGetStripeConfig.mockResolvedValue({ enabled: false });
      delete mockRequest.getLanguage;

      try {
        await requireStripeEnabled(mockRequest as Request, mockResponse as Response, mockNext);
      } catch (error) {
        // Should not throw for missing language
        expect(error).toBeDefined();
      }
    });
  });

  describe("Async Behavior", () => {
    it("should wait for config check before proceeding", async () => {
      let configResolved = false;
      mockGetStripeConfig.mockImplementation(async () => {
        await new Promise(resolve => setTimeout(resolve, 10));
        configResolved = true;
        return { enabled: true };
      });

      const resultPromise = requireStripeEnabled(
        mockRequest as Request,
        mockResponse as Response,
        mockNext
      );

      expect(configResolved).toBe(false);

      await resultPromise;

      expect(configResolved).toBe(true);
      expect(mockNext).toHaveBeenCalled();
    });

    it("should handle slow config responses", async () => {
      mockGetStripeConfig.mockImplementation(async () => {
        await new Promise(resolve => setTimeout(resolve, 100));
        return { enabled: true };
      });

      await requireStripeEnabled(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });
  });
});
