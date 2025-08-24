import { jest } from "@jest/globals";
import { Request, Response, NextFunction } from "express";

// Mock the translate utilities
jest.unstable_mockModule("../../../src/utils/translate.js", () => ({
  __esModule: true,
  getLanguageFromRequest: jest.fn((req: Request) => "en"),
  translateError: jest.fn((key: string, language: string, options?: any) => {
    // Mock implementation for testing
    if (key === "server.not_found") {
      return "Resource not found";
    }
    if (key === "server.internal_error") {
      return "Internal Server Error";
    }
    return key;
  }),
  translateValidation: jest.fn((key: string) => key),
  translateSuccess: jest.fn((key: string) => key),
  translateCommon: jest.fn((key: string) => key),
  createTranslationHelpers: jest.fn(() => ({
    language: "en",
    tError: jest.fn((key: string) => key),
    tValidation: jest.fn((key: string) => key),
    tSuccess: jest.fn((key: string) => key),
    tCommon: jest.fn((key: string) => key),
  })),
}));

// Mock the AppError
jest.unstable_mockModule("../../../src/middleware/appError.js", () => ({
  __esModule: true,
  AppError: class AppError extends Error {
    statusCode: number;
    details: Record<string, any>;
    constructor(message: string, statusCode: number = 500, details: Record<string, any> = {}) {
      super(message);
      this.statusCode = statusCode;
      this.details = details;
      this.name = "AppError";
    }
  },
}));

// Mock the AppError
jest.unstable_mockModule("../../../src/middleware/appError.js", () => ({
  __esModule: true,
  AppError: class AppError extends Error {
    statusCode: number;
    details: Record<string, any>;
    constructor(message: string, statusCode: number = 500, details: Record<string, any> = {}) {
      super(message);
      this.statusCode = statusCode;
      this.details = details;
      this.name = "AppError";
    }
  },
}));

// Import after mocks
const { AppError } = await import("../../../src/middleware/appError.js");
const { notFound, errorHandler } = await import("../../../src/middleware/errorMiddleware.js");

describe("Error Middleware Tests", () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    mockRequest = {
      originalUrl: "/api/v1/test",
    };
    mockResponse = {
      status: jest.fn().mockReturnThis() as any,
      json: jest.fn().mockReturnThis() as any,
    };
    mockNext = jest.fn() as NextFunction;
    jest.clearAllMocks();
  });

  describe("notFound", () => {
    it("should create a 404 AppError and pass it to next", () => {
      notFound(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      const error = (mockNext as jest.MockedFunction<NextFunction>).mock.calls[0][0] as any;
      expect(error).toBeInstanceOf(AppError);
      expect(error.message).toBe("Resource not found");
      expect(error.statusCode).toBe(404);
    });

    it("should handle requests with different URLs", () => {
      mockRequest.originalUrl = "/api/v1/users/123";

      notFound(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      const error = (mockNext as jest.MockedFunction<NextFunction>).mock.calls[0][0] as any;
      expect(error.message).toBe("Resource not found");
    });
  });

  describe("errorHandler", () => {
    beforeEach(() => {
      // Reset NODE_ENV to avoid interference from environment
      (process.env as any).NODE_ENV = "test";
    });

    it("should handle AppError with custom status and message", () => {
      const customError = new AppError("Custom error message", 400, { field: "invalid" });

      errorHandler(customError, mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(400);
      expect(mockResponse.json).toHaveBeenCalledWith({
        success: false,
        details: { field: "invalid" },
        message: "Custom error message",
        stack: customError.stack,
      });
    });

    it("should default to 500 status for errors without statusCode", () => {
      const error = new Error("Generic error") as any;

      errorHandler(error, mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(500);
      expect(mockResponse.json).toHaveBeenCalledWith({
        success: false,
        details: {},
        message: "Generic error",
        stack: error.stack,
      });
    });

    it("should default message for errors without message", () => {
      const error = { statusCode: 422 } as any;

      errorHandler(error, mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(422);
      expect(mockResponse.json).toHaveBeenCalledWith({
        success: false,
        details: {},
        message: "Internal Server Error",
        stack: error.stack,
      });
    });

    it("should hide stack trace in production", () => {
      (process.env as any).NODE_ENV = "production";
      const error = new AppError("Production error", 400);

      errorHandler(error, mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.json).toHaveBeenCalledWith({
        success: false,
        details: {},
        message: "Production error",
        stack: null,
      });
    });

    it("should show stack trace in development", () => {
      (process.env as any).NODE_ENV = "development";
      const error = new AppError("Development error", 400);

      errorHandler(error, mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.json).toHaveBeenCalledWith({
        success: false,
        details: {},
        message: "Development error",
        stack: error.stack,
      });
    });

    it("should handle errors with empty details", () => {
      const error = new AppError("Error without details", 400);

      errorHandler(error, mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.json).toHaveBeenCalledWith({
        success: false,
        details: {},
        message: "Error without details",
        stack: error.stack,
      });
    });

    it("should handle errors with complex details", () => {
      const complexDetails = {
        validation: {
          email: "Invalid email format",
          password: "Password too weak",
        },
        timestamp: "2024-01-01T00:00:00Z",
      };
      const error = new AppError("Validation failed", 422, complexDetails);

      errorHandler(error, mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.json).toHaveBeenCalledWith({
        success: false,
        details: complexDetails,
        message: "Validation failed",
        stack: error.stack,
      });
    });
  });
});
