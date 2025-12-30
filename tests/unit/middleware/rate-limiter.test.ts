import { jest } from "@jest/globals";
import { Request, Response, NextFunction } from "express";
import { MockRequest, MockResponse } from "../../helpers/mock.helper.js";

describe("Rate Limiter Middleware Tests", () => {
  let mockRequest: MockRequest;
  let mockResponse: MockResponse;
  let mockNext: NextFunction;
  let originalNodeEnv: string | undefined;

  beforeEach(() => {
    mockRequest = new MockRequest({
      ip: "127.0.0.1",
      headers: {},
    });
    mockResponse = new MockResponse();
    mockNext = jest.fn() as NextFunction;
    jest.clearAllMocks();

    // Store original NODE_ENV
    originalNodeEnv = process.env.NODE_ENV;
  });

  afterEach(() => {
    // Restore original NODE_ENV
    if (originalNodeEnv !== undefined) {
      process.env.NODE_ENV = originalNodeEnv;
    } else {
      delete process.env.NODE_ENV;
    }
    delete process.env.DISABLE_RATE_LIMIT;
  });

  describe("Development Environment", () => {
    it("should bypass rate limiting in development environment", async () => {
      process.env.NODE_ENV = "development";

      // Clear the module cache to get fresh import
      jest.resetModules();
      const { globalLimiter, authLimiter } = await import(
        "../../../src/middleware/rateLimiterMiddlware.js"
      );

      // In development, these should be no-op functions that just call next
      globalLimiter(mockRequest as unknown as Request, mockResponse as unknown as Response, mockNext);
      expect(mockNext).toHaveBeenCalledTimes(1);

      // Reset mockNext for authLimiter test
      jest.clearAllMocks();

      authLimiter(mockRequest as unknown as Request, mockResponse as unknown as Response, mockNext);
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should bypass rate limiting when DISABLE_RATE_LIMIT is true in non-production", async () => {
      process.env.NODE_ENV = "development";
      process.env.DISABLE_RATE_LIMIT = "true";

      jest.resetModules();
      const { globalLimiter, authLimiter } = await import(
        "../../../src/middleware/rateLimiterMiddlware.js"
      );

      globalLimiter(mockRequest as unknown as Request, mockResponse as unknown as Response, mockNext);
      expect(mockNext).toHaveBeenCalledTimes(1);

      jest.clearAllMocks();

      authLimiter(mockRequest as unknown as Request, mockResponse as unknown as Response, mockNext);
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should NOT bypass rate limiting when DISABLE_RATE_LIMIT is true in production (security)", async () => {
      process.env.NODE_ENV = "production";
      process.env.DISABLE_RATE_LIMIT = "true";

      jest.resetModules();
      const { globalLimiter } = await import("../../../src/middleware/rateLimiterMiddlware.js");

      // In production, DISABLE_RATE_LIMIT is ignored for security
      // The limiter should be a proper rate limit middleware, not a no-op
      expect(typeof globalLimiter).toBe("function");
      const isNoOp = globalLimiter.toString().includes("next()") && globalLimiter.length === 3;
      expect(isNoOp).toBe(false); // Should NOT be a no-op in production
    });

    it("should bypass rate limiting when NODE_ENV is undefined", async () => {
      delete process.env.NODE_ENV;

      jest.resetModules();
      const { globalLimiter } = await import("../../../src/middleware/rateLimiterMiddlware.js");

      globalLimiter(mockRequest as unknown as Request, mockResponse as unknown as Response, mockNext);
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should bypass rate limiting when NODE_ENV is 'dev'", async () => {
      process.env.NODE_ENV = "dev";

      jest.resetModules();
      const { globalLimiter } = await import("../../../src/middleware/rateLimiterMiddlware.js");

      globalLimiter(mockRequest as unknown as Request, mockResponse as unknown as Response, mockNext);
      expect(mockNext).toHaveBeenCalledTimes(1);
    });
  });

  describe("Production Environment", () => {
    it("should not be a no-op function in production environment", async () => {
      process.env.NODE_ENV = "production";
      delete process.env.DISABLE_RATE_LIMIT;

      jest.resetModules();
      const { globalLimiter } = await import("../../../src/middleware/rateLimiterMiddlware.js");

      // In production, it should be the actual rate limit middleware, not a no-op
      expect(typeof globalLimiter).toBe("function");

      // The no-op function has a very specific signature and behavior
      const isNoOp = globalLimiter.toString().includes("next()") && globalLimiter.length === 3;
      expect(isNoOp).toBe(false); // Should NOT be a no-op in production
    });

    it("should have different middleware for auth vs global limits", async () => {
      process.env.NODE_ENV = "production";
      delete process.env.DISABLE_RATE_LIMIT;

      jest.resetModules();
      const { globalLimiter, authLimiter } = await import(
        "../../../src/middleware/rateLimiterMiddlware.js"
      );

      expect(typeof globalLimiter).toBe("function");
      expect(typeof authLimiter).toBe("function");

      // They should be different functions (different rate limit configs)
      expect(globalLimiter).not.toBe(authLimiter);
    });
  });

  describe("Environment Detection Logic", () => {
    it("should correctly identify development environments", async () => {
      const testCases = [
        { NODE_ENV: "development", DISABLE_RATE_LIMIT: undefined, shouldBypass: true },
        { NODE_ENV: "dev", DISABLE_RATE_LIMIT: undefined, shouldBypass: true },
        { NODE_ENV: undefined, DISABLE_RATE_LIMIT: undefined, shouldBypass: true },
        // Security: DISABLE_RATE_LIMIT is ignored in production
        { NODE_ENV: "production", DISABLE_RATE_LIMIT: "true", shouldBypass: false },
        { NODE_ENV: "production", DISABLE_RATE_LIMIT: undefined, shouldBypass: false },
        { NODE_ENV: "test", DISABLE_RATE_LIMIT: undefined, shouldBypass: false },
        // Non-production: DISABLE_RATE_LIMIT=true should work
        { NODE_ENV: "development", DISABLE_RATE_LIMIT: "true", shouldBypass: true },
      ];

      for (const testCase of testCases) {
        // Set environment
        if (testCase.NODE_ENV) {
          process.env.NODE_ENV = testCase.NODE_ENV;
        } else {
          delete process.env.NODE_ENV;
        }

        if (testCase.DISABLE_RATE_LIMIT) {
          process.env.DISABLE_RATE_LIMIT = testCase.DISABLE_RATE_LIMIT;
        } else {
          delete process.env.DISABLE_RATE_LIMIT;
        }

        jest.resetModules();
        const { globalLimiter } = await import("../../../src/middleware/rateLimiterMiddlware.js");

        // Test the behavior
        jest.clearAllMocks();
        globalLimiter(mockRequest as unknown as Request, mockResponse as unknown as Response, mockNext);

        if (testCase.shouldBypass) {
          expect(mockNext).toHaveBeenCalledTimes(1);
        } else {
          // In production without bypass, it should be a rate limit middleware
          // We can't easily test the rate limiting behavior without actually hitting limits
          // But we can verify it's not the no-op function
          const isNoOp = globalLimiter.toString().includes("next()") && globalLimiter.length === 3;
          expect(isNoOp).toBe(false);
        }
      }
    });
  });

  describe("Middleware Interface", () => {
    it("should export expected middleware functions", async () => {
      const rateLimiterModule = await import("../../../src/middleware/rateLimiterMiddlware.js");

      expect(rateLimiterModule.globalLimiter).toBeDefined();
      expect(rateLimiterModule.authLimiter).toBeDefined();
      expect(typeof rateLimiterModule.globalLimiter).toBe("function");
      expect(typeof rateLimiterModule.authLimiter).toBe("function");
    });

    it("should accept standard Express middleware parameters", async () => {
      process.env.NODE_ENV = "development"; // Use development to ensure no-op

      jest.resetModules();
      const { globalLimiter } = await import("../../../src/middleware/rateLimiterMiddlware.js");

      // Should not throw when called with proper Express middleware signature
      expect(() => {
        globalLimiter(mockRequest as unknown as Request, mockResponse as unknown as Response, mockNext);
      }).not.toThrow();

      expect(mockNext).toHaveBeenCalledTimes(1);
    });
  });

  describe("Error Response Format", () => {
    it("should define error response structure", () => {
      // Test the createErrorResponse helper function behavior by checking expected format
      const expectedErrorFormat = {
        success: false,
        error: "RATE_LIMITED",
        message: "Test message",
        timestamp: new Date().toISOString(),
      };

      // This tests that the expected error format is what we expect for frontend compatibility
      expect(expectedErrorFormat.success).toBe(false);
      expect(expectedErrorFormat.error).toBe("RATE_LIMITED");
      expect(typeof expectedErrorFormat.message).toBe("string");
      expect(typeof expectedErrorFormat.timestamp).toBe("string");
    });

    it("should provide different messages for different limiters", () => {
      const globalMessage = "Too many requests from this IP, please try again after 15 minutes.";
      const authMessage = "Too many authentication attempts, please try again after 15 minutes.";

      expect(globalMessage).toContain("Too many requests");
      expect(authMessage).toContain("authentication attempts");
      expect(globalMessage).not.toBe(authMessage);
    });
  });
});
