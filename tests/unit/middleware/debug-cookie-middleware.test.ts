import { jest } from "@jest/globals";
import { Request, Response, NextFunction } from "express";

// Mock logger
const mockLogger = {
  debug: jest.fn(),
  warn: jest.fn(),
  info: jest.fn(),
  error: jest.fn(),
};

jest.unstable_mockModule("../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: mockLogger,
}));

// Import middleware after mocking
const { debugCookieMiddleware, verifyCorsForCookies } = await import(
  "../../../src/middleware/debug-cookie-middleware.js"
);

describe("Debug Cookie Middleware Tests", () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockNext: jest.Mock;
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv };

    mockReq = {
      method: "GET",
      path: "/api/test",
      headers: {
        origin: "https://example.com",
        referer: "https://example.com/page",
      },
      cookies: {},
    };

    mockRes = {
      setHeader: jest.fn().mockReturnThis(),
      getHeader: jest.fn(),
      on: jest.fn(),
      statusCode: 200,
    };

    mockNext = jest.fn();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe("debugCookieMiddleware", () => {
    it("should skip logging when DEBUG_COOKIES is not enabled", () => {
      process.env.DEBUG_COOKIES = "false";

      debugCookieMiddleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockLogger.debug).not.toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should log request details when DEBUG_COOKIES is enabled", () => {
      process.env.DEBUG_COOKIES = "true";

      debugCookieMiddleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockLogger.debug).toHaveBeenCalledWith("Cookie Debug - Request", {
        method: "GET",
        path: "/api/test",
        origin: "https://example.com",
        referer: "https://example.com/page",
      });
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should log cookie status when DEBUG_COOKIES is enabled", () => {
      process.env.DEBUG_COOKIES = "true";
      mockReq.cookies = {
        accessToken: "token123",
        refreshToken: "refresh456",
        deviceId: "device789",
      };

      debugCookieMiddleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockLogger.debug).toHaveBeenCalledWith(
        "Cookie Debug - Cookies received",
        {
          accessToken: "present",
          refreshToken: "present",
          deviceId: "present",
          all: "accessToken, refreshToken, deviceId",
        }
      );
    });

    it("should indicate missing cookies", () => {
      process.env.DEBUG_COOKIES = "true";
      mockReq.cookies = {};

      debugCookieMiddleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockLogger.debug).toHaveBeenCalledWith(
        "Cookie Debug - Cookies received",
        {
          accessToken: "missing",
          refreshToken: "missing",
          deviceId: "missing",
          all: "none",
        }
      );
    });

    it("should handle missing headers gracefully", () => {
      process.env.DEBUG_COOKIES = "true";
      mockReq.headers = {};

      debugCookieMiddleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockLogger.debug).toHaveBeenCalledWith("Cookie Debug - Request", {
        method: "GET",
        path: "/api/test",
        origin: "none",
        referer: "none",
      });
    });

    it("should intercept and log Set-Cookie headers", () => {
      process.env.DEBUG_COOKIES = "true";
      let interceptedSetHeader: any;

      mockRes.setHeader = jest.fn().mockImplementation((name, value) => {
        interceptedSetHeader = { name, value };
        return mockRes;
      });

      debugCookieMiddleware(mockReq as Request, mockRes as Response, mockNext);

      // Simulate setting a cookie
      (mockRes.setHeader as any)("set-cookie", ["accessToken=test; HttpOnly"]);

      expect(mockLogger.debug).toHaveBeenCalledWith(
        "Cookie Debug - Set-Cookie headers",
        {
          cookies: ["accessToken=test; HttpOnly"],
        }
      );
    });

    it("should log response details on finish", () => {
      process.env.DEBUG_COOKIES = "true";
      let finishCallback: () => void;

      (mockRes.on as jest.Mock).mockImplementation((event, callback) => {
        if (event === "finish") {
          finishCallback = callback;
        }
      });

      (mockRes.getHeader as jest.Mock).mockImplementation((name) => {
        if (name === "Access-Control-Allow-Origin") return "https://example.com";
        if (name === "Access-Control-Allow-Credentials") return "true";
        if (name === "Access-Control-Expose-Headers") return "X-Custom-Header";
        return undefined;
      });

      debugCookieMiddleware(mockReq as Request, mockRes as Response, mockNext);

      // Simulate response finish
      finishCallback!();

      expect(mockLogger.debug).toHaveBeenCalledWith("Cookie Debug - Response", {
        status: 200,
        corsOrigin: "https://example.com",
        corsCredentials: "true",
        corsExposedHeaders: "X-Custom-Header",
      });
    });
  });

  describe("verifyCorsForCookies", () => {
    it("should pass through when not in production", () => {
      process.env.NODE_ENV = "development";
      mockReq.headers = { origin: "https://example.com" };

      verifyCorsForCookies(mockReq as Request, mockRes as Response, mockNext);

      expect(mockLogger.warn).not.toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass through when no origin header", () => {
      process.env.NODE_ENV = "production";
      mockReq.headers = {};

      verifyCorsForCookies(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should warn about unauthorized origin in production", () => {
      process.env.NODE_ENV = "production";
      process.env.CORS_ORIGINS = "https://allowed.com";
      mockReq.headers = { origin: "https://unauthorized.com" };

      verifyCorsForCookies(mockReq as Request, mockRes as Response, mockNext);

      expect(mockLogger.warn).toHaveBeenCalledWith(
        "Request from unauthorized origin",
        expect.objectContaining({
          origin: "https://unauthorized.com",
        })
      );
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should not warn for allowed origin in production", () => {
      process.env.NODE_ENV = "production";
      process.env.CORS_ORIGINS = "https://allowed.com,https://also-allowed.com";
      mockReq.headers = { origin: "https://allowed.com" };
      (mockRes.getHeader as jest.Mock).mockReturnValue("true");

      verifyCorsForCookies(mockReq as Request, mockRes as Response, mockNext);

      expect(mockLogger.warn).not.toHaveBeenCalledWith(
        "Request from unauthorized origin",
        expect.anything()
      );
    });

    it("should support wildcard subdomain matching", () => {
      process.env.NODE_ENV = "production";
      process.env.CORS_ORIGINS = "*.example.com";
      mockReq.headers = { origin: "https://sub.example.com" };
      (mockRes.getHeader as jest.Mock).mockReturnValue("true");

      verifyCorsForCookies(mockReq as Request, mockRes as Response, mockNext);

      expect(mockLogger.warn).not.toHaveBeenCalledWith(
        "Request from unauthorized origin",
        expect.anything()
      );
    });

    it("should warn when Access-Control-Allow-Credentials header is missing", () => {
      process.env.NODE_ENV = "production";
      process.env.CORS_ORIGINS = "https://example.com";
      mockReq.headers = { origin: "https://example.com" };
      (mockRes.getHeader as jest.Mock).mockReturnValue(undefined);

      verifyCorsForCookies(mockReq as Request, mockRes as Response, mockNext);

      expect(mockLogger.warn).toHaveBeenCalledWith(
        "Missing Access-Control-Allow-Credentials header"
      );
    });

    it("should warn when Access-Control-Allow-Origin header is missing", () => {
      process.env.NODE_ENV = "production";
      process.env.CORS_ORIGINS = "https://example.com";
      mockReq.headers = { origin: "https://example.com" };
      (mockRes.getHeader as jest.Mock).mockImplementation((name) => {
        if (name === "Access-Control-Allow-Credentials") return "true";
        return undefined;
      });

      verifyCorsForCookies(mockReq as Request, mockRes as Response, mockNext);

      expect(mockLogger.warn).toHaveBeenCalledWith(
        "Missing Access-Control-Allow-Origin header"
      );
    });
  });
});
