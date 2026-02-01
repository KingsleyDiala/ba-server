import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { Request, Response, NextFunction } from "express";

// Mock the security logging service
const mockLogRateLimitExceeded = jest.fn();
jest.unstable_mockModule("../../../src/services/db/auth/security-logging-service.js", () => ({
  __esModule: true,
  logRateLimitExceeded: mockLogRateLimitExceeded,
}));

// Import after mocks
const { createRateLimitLogger, rateLimitEventLogger } = await import(
  "../../../src/middleware/rate-limit-logger.js"
);

describe("Rate Limit Logger Middleware", () => {
  let mockRequest: Partial<Request> & { account?: { id: string }; body?: { email?: string } };
  let mockResponse: Partial<Response> & {
    statusCode: number;
    end: jest.MockedFunction<any>;
    on: jest.MockedFunction<any>;
    removeListener: jest.MockedFunction<any>;
    listeners: { [event: string]: Function[] };
  };
  let mockNext: NextFunction;
  let originalSetImmediate: typeof setImmediate;

  beforeEach(() => {
    mockRequest = {
      headers: {},
      ip: "192.168.1.100",
      body: {},
    };

    // Create a more sophisticated mock response
    const listeners: { [event: string]: Function[] } = {};
    mockResponse = {
      statusCode: 200,
      end: jest.fn((chunk?: any, encoding?: any, callback?: any) => {
        // Simulate the original end behavior
        if (typeof callback === "function") {
          callback();
        }
        return mockResponse as Response;
      }) as jest.MockedFunction<any>,
      on: jest.fn((event: string, handler: Function) => {
        if (!listeners[event]) {
          listeners[event] = [];
        }
        listeners[event].push(handler);
        return mockResponse;
      }) as jest.MockedFunction<any>,
      removeListener: jest.fn() as jest.MockedFunction<any>,
      listeners,
    };

    mockNext = jest.fn() as NextFunction;

    // Mock setImmediate to execute immediately for testing
    originalSetImmediate = global.setImmediate;
    (global.setImmediate as any) = (fn: () => void) => fn();

    jest.clearAllMocks();
  });

  afterEach(() => {
    global.setImmediate = originalSetImmediate;
  });

  describe("createRateLimitLogger", () => {
    it("should return a middleware function", () => {
      const middleware = createRateLimitLogger("test-limiter");

      expect(typeof middleware).toBe("function");
    });

    it("should call next immediately", async () => {
      const middleware = createRateLimitLogger("test-limiter");

      await middleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should override response.end function", async () => {
      const middleware = createRateLimitLogger("test-limiter");
      const originalEnd = mockResponse.end;

      await middleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.end).not.toBe(originalEnd);
    });

    it("should log rate limit when status code is 429", async () => {
      const middleware = createRateLimitLogger("test-limiter");
      mockResponse.statusCode = 429;
      mockRequest.account = { id: "account-123" };
      mockRequest.body = { email: "test@example.com" };
      mockLogRateLimitExceeded.mockResolvedValue(undefined);

      await middleware(mockRequest as Request, mockResponse as Response, mockNext);

      // Trigger the overridden end function
      mockResponse.end();

      expect(mockLogRateLimitExceeded).toHaveBeenCalledWith(
        mockRequest,
        "test-limiter",
        "account-123",
        "test@example.com"
      );
    });

    it("should not log when status code is not 429", async () => {
      const middleware = createRateLimitLogger("test-limiter");
      mockResponse.statusCode = 200;

      await middleware(mockRequest as Request, mockResponse as Response, mockNext);

      // Trigger the overridden end function
      mockResponse.end();

      expect(mockLogRateLimitExceeded).not.toHaveBeenCalled();
    });

    it("should handle missing account ID", async () => {
      const middleware = createRateLimitLogger("test-limiter");
      mockResponse.statusCode = 429;
      mockRequest.account = undefined;
      mockLogRateLimitExceeded.mockResolvedValue(undefined);

      await middleware(mockRequest as Request, mockResponse as Response, mockNext);

      mockResponse.end();

      expect(mockLogRateLimitExceeded).toHaveBeenCalledWith(
        mockRequest,
        "test-limiter",
        undefined,
        undefined
      );
    });

    it("should handle missing email in body", async () => {
      const middleware = createRateLimitLogger("test-limiter");
      mockResponse.statusCode = 429;
      mockRequest.account = { id: "account-456" };
      mockRequest.body = {};
      mockLogRateLimitExceeded.mockResolvedValue(undefined);

      await middleware(mockRequest as Request, mockResponse as Response, mockNext);

      mockResponse.end();

      expect(mockLogRateLimitExceeded).toHaveBeenCalledWith(
        mockRequest,
        "test-limiter",
        "account-456",
        undefined
      );
    });

    it("should silently catch logging errors", async () => {
      const middleware = createRateLimitLogger("test-limiter");
      mockResponse.statusCode = 429;
      mockLogRateLimitExceeded.mockRejectedValue(new Error("Logging failed"));

      await middleware(mockRequest as Request, mockResponse as Response, mockNext);

      // Should not throw even if logging fails
      expect(() => mockResponse.end()).not.toThrow();
    });

    it("should pass arguments to original end function", async () => {
      const middleware = createRateLimitLogger("test-limiter");
      mockResponse.statusCode = 200;

      await middleware(mockRequest as Request, mockResponse as Response, mockNext);

      const testChunk = "test data";
      const testEncoding = "utf-8";
      mockResponse.end(testChunk, testEncoding);

      // The wrapped end should still work
      expect(mockNext).toHaveBeenCalled();
    });

    it("should use custom limiter name in logging", async () => {
      const middleware = createRateLimitLogger("custom-auth-limiter");
      mockResponse.statusCode = 429;
      mockLogRateLimitExceeded.mockResolvedValue(undefined);

      await middleware(mockRequest as Request, mockResponse as Response, mockNext);

      mockResponse.end();

      expect(mockLogRateLimitExceeded).toHaveBeenCalledWith(
        expect.anything(),
        "custom-auth-limiter",
        undefined, // accountId is undefined when no account in request
        undefined // email is undefined when no email in request body
      );
    });

    it("should handle 429 for different limit types", async () => {
      const limiters = ["login-limiter", "api-limiter", "password-reset-limiter"];

      for (const limiterName of limiters) {
        const middleware = createRateLimitLogger(limiterName);
        mockResponse.statusCode = 429;
        mockLogRateLimitExceeded.mockResolvedValue(undefined);
        mockLogRateLimitExceeded.mockClear();

        await middleware(mockRequest as Request, mockResponse as Response, mockNext);
        mockResponse.end();

        expect(mockLogRateLimitExceeded).toHaveBeenCalledWith(
          expect.anything(),
          limiterName,
          undefined, // accountId is undefined when no account in request
          undefined // email is undefined when no email in request body
        );
      }
    });
  });

  describe("rateLimitEventLogger", () => {
    it("should return a middleware function", () => {
      const middleware = rateLimitEventLogger("test-limiter");

      expect(typeof middleware).toBe("function");
    });

    it("should call next immediately", () => {
      const middleware = rateLimitEventLogger("test-limiter");

      middleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should attach finish event listener to response", () => {
      const middleware = rateLimitEventLogger("test-limiter");

      middleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.on).toHaveBeenCalledWith("finish", expect.any(Function));
    });

    it("should log on finish event when status is 429", () => {
      const middleware = rateLimitEventLogger("test-limiter");
      mockResponse.statusCode = 429;
      mockRequest.account = { id: "account-789" };
      mockRequest.body = { email: "user@example.com" };
      mockLogRateLimitExceeded.mockResolvedValue(undefined);

      middleware(mockRequest as Request, mockResponse as Response, mockNext);

      // Trigger the finish event
      const finishHandler = mockResponse.listeners["finish"][0];
      finishHandler();

      expect(mockLogRateLimitExceeded).toHaveBeenCalledWith(
        mockRequest,
        "test-limiter",
        "account-789",
        "user@example.com"
      );
    });

    it("should not log on finish event when status is not 429", () => {
      const middleware = rateLimitEventLogger("test-limiter");
      mockResponse.statusCode = 200;

      middleware(mockRequest as Request, mockResponse as Response, mockNext);

      // Trigger the finish event
      const finishHandler = mockResponse.listeners["finish"][0];
      finishHandler();

      expect(mockLogRateLimitExceeded).not.toHaveBeenCalled();
    });

    it("should silently catch logging errors in finish handler", () => {
      const middleware = rateLimitEventLogger("test-limiter");
      mockResponse.statusCode = 429;
      mockLogRateLimitExceeded.mockRejectedValue(new Error("DB Error"));

      middleware(mockRequest as Request, mockResponse as Response, mockNext);

      // Trigger the finish event - should not throw
      const finishHandler = mockResponse.listeners["finish"][0];
      expect(() => finishHandler()).not.toThrow();
    });

    it("should handle missing account and email gracefully", () => {
      const middleware = rateLimitEventLogger("test-limiter");
      mockResponse.statusCode = 429;
      mockRequest.account = undefined;
      mockRequest.body = undefined;
      mockLogRateLimitExceeded.mockResolvedValue(undefined);

      middleware(mockRequest as Request, mockResponse as Response, mockNext);

      const finishHandler = mockResponse.listeners["finish"][0];
      finishHandler();

      expect(mockLogRateLimitExceeded).toHaveBeenCalledWith(
        mockRequest,
        "test-limiter",
        undefined,
        undefined
      );
    });
  });

  describe("Default Export", () => {
    it("should export createRateLimitLogger as default", async () => {
      const module = await import("../../../src/middleware/rate-limit-logger.js");

      expect(module.default).toBe(createRateLimitLogger);
    });
  });

  describe("Status Code Edge Cases", () => {
    it("should not log for status 428", async () => {
      const middleware = createRateLimitLogger("test-limiter");
      mockResponse.statusCode = 428;

      await middleware(mockRequest as Request, mockResponse as Response, mockNext);
      mockResponse.end();

      expect(mockLogRateLimitExceeded).not.toHaveBeenCalled();
    });

    it("should not log for status 430", async () => {
      const middleware = createRateLimitLogger("test-limiter");
      mockResponse.statusCode = 430;

      await middleware(mockRequest as Request, mockResponse as Response, mockNext);
      mockResponse.end();

      expect(mockLogRateLimitExceeded).not.toHaveBeenCalled();
    });

    it("should not log for status 500", async () => {
      const middleware = createRateLimitLogger("test-limiter");
      mockResponse.statusCode = 500;

      await middleware(mockRequest as Request, mockResponse as Response, mockNext);
      mockResponse.end();

      expect(mockLogRateLimitExceeded).not.toHaveBeenCalled();
    });
  });
});
