import { jest } from "@jest/globals";
import { Request, Response, NextFunction } from "express";

// Mock the token service
jest.unstable_mockModule("../../../src/services/db/auth/token-service.js", () => ({
  __esModule: true,
  verifyAccessToken: jest.fn(),
  extractTokensFromRequest: jest.fn(),
}));

// Mock the role service
jest.unstable_mockModule("../../../src/services/db/auth/role-service.js", () => ({
  __esModule: true,
  hasAccountRoles: jest.fn(),
  hasAccountPermissions: jest.fn(),
}));

// Mock the user service
jest.unstable_mockModule("../../../src/services/db/auth/userService.js", () => ({
  __esModule: true,
  getUserService: jest.fn(),
}));

// Mock the environment
jest.unstable_mockModule("../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    JWT_SECRET: "test-secret",
  },
}));

// Mock jwt
jest.unstable_mockModule("jsonwebtoken", () => ({
  __esModule: true,
  default: {
    verify: jest.fn(),
  },
}));

// Mock the AppError and express-async-handler
jest.unstable_mockModule("../../../src/middleware/appError.js", () => ({
  __esModule: true,
  UnauthorizedError: class UnauthorizedError extends Error {
    statusCode = 401;
    constructor(message: string) {
      super(message);
      this.name = "UnauthorizedError";
    }
  },
  ForbiddenError: class ForbiddenError extends Error {
    statusCode = 403;
    constructor(message: string) {
      super(message);
      this.name = "ForbiddenError";
    }
  },
}));

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: (fn: any) => fn, // Return function as-is for testing
}));

// Mock the response translation helper
jest.unstable_mockModule("../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({
    error: {
      auth: {
        authenticationRequired: () => "Not authorized. No Access Token.",
        invalidToken: () => "Not authorized. Invalid Access Token.",
        accessDenied: () => "Access denied",
        accountNotFound: () => "Account not found or inactive.",
      },
    },
  })),
}));

// Import after mocks
const tokenService = await import("../../../src/services/db/auth/token-service.js");
const roleService = await import("../../../src/services/db/auth/role-service.js");
const userService = await import("../../../src/services/db/auth/userService.js");
const jwt = (await import("jsonwebtoken")).default;
const { UnauthorizedError, ForbiddenError } = await import("../../../src/middleware/appError.js");

const {
  authenticateAccount,
  requireRoles,
  requirePermissions,
  requireAdmin,
  requireSuperAdmin,
  ensureDeviceId,
} = await import("../../../src/middleware/account-auth-middleware.js");

// Extended Request interface for testing
interface TestRequest extends Request {
  user?: any;
  account?: any;
  session?: any;
  token?: string;
  isNextAuthRequest?: boolean;
  userAccount?: any;
}

describe("Account Authentication Middleware Tests", () => {
  let mockRequest: Partial<TestRequest>;
  let mockResponse: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    mockRequest = {
      headers: {},
      cookies: {},
      ip: "127.0.0.1",
      get: jest.fn(() => "Mozilla/5.0") as any,
    };
    mockResponse = {};
    mockNext = jest.fn() as NextFunction;
    jest.clearAllMocks();
  });

  describe("authenticateAccount", () => {
    it("should authenticate with valid access token from cookies", async () => {
      const mockPayload = {
        account_id: "account-1",
        email: "test@example.com",
        entity_type: "USER",
        entity_id: "user-1",
      };
      const mockSession = { id: "session-1" };
      const mockAccount = { id: "account-1", email: "test@example.com" };

      mockRequest.cookies = { accessToken: "valid-token" };

      (tokenService.extractTokensFromRequest as jest.MockedFunction<any>).mockReturnValue({
        accessToken: "valid-token",
        refreshToken: undefined,
      });

      (tokenService.verifyAccessToken as jest.MockedFunction<any>).mockResolvedValue({
        payload: mockPayload,
        session: mockSession,
        account: mockAccount,
      });

      await authenticateAccount(mockRequest as any, mockResponse as Response, mockNext);

      expect(tokenService.extractTokensFromRequest).toHaveBeenCalledWith(mockRequest);
      expect(tokenService.verifyAccessToken).toHaveBeenCalledWith("valid-token");
      expect(mockRequest.user).toEqual({
        id: "account-1",
        email: "test@example.com",
        entity_type: "USER",
        entity_id: "user-1",
      });
      expect(mockRequest.account).toBe(mockAccount);
      expect(mockRequest.session).toBe(mockSession);
      expect(mockRequest.token).toBe("valid-token");
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should authenticate with valid access token from Authorization header", async () => {
      const mockPayload = {
        account_id: "account-1",
        email: "test@example.com",
        entity_type: "USER",
        entity_id: "user-1",
      };
      const mockSession = { id: "session-1" };
      const mockAccount = { id: "account-1", email: "test@example.com" };

      mockRequest.headers = { authorization: "Bearer valid-token" };

      (tokenService.extractTokensFromRequest as jest.MockedFunction<any>).mockReturnValue({
        accessToken: "valid-token",
        refreshToken: undefined,
      });

      (tokenService.verifyAccessToken as jest.MockedFunction<any>).mockResolvedValue({
        payload: mockPayload,
        session: mockSession,
        account: mockAccount,
      });

      await authenticateAccount(mockRequest as any, mockResponse as Response, mockNext);

      expect(tokenService.extractTokensFromRequest).toHaveBeenCalledWith(mockRequest);
      expect(tokenService.verifyAccessToken).toHaveBeenCalledWith("valid-token");
      expect(mockRequest.user).toEqual({
        id: "account-1",
        email: "test@example.com",
        entity_type: "USER",
        entity_id: "user-1",
      });
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should handle NextAuth.js session tokens", async () => {
      // Simulate NextAuth middleware having already processed the session
      mockRequest.isNextAuthRequest = true;
      mockRequest.userAccount = {
        id: "user-1",
        email: "test@example.com",
        name: "Test User",
      };
      mockRequest.cookies = { "next-auth.session-token": "nextauth-token" };

      (tokenService.extractTokensFromRequest as jest.MockedFunction<any>).mockReturnValue({
        accessToken: undefined,
        refreshToken: undefined,
      });

      await authenticateAccount(mockRequest as any, mockResponse as Response, mockNext);

      expect(mockRequest.user).toEqual({
        id: "user-1",
        email: "test@example.com",
        entity_type: "USER",
        entity_id: "user-1",
      });
      expect(mockRequest.token).toBe("nextauth-token");
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should handle NextAuth.js session tokens with production cookie name", async () => {
      // Simulate NextAuth middleware having already processed the session with production cookie
      mockRequest.isNextAuthRequest = true;
      mockRequest.userAccount = {
        id: "user-1",
        email: "test@example.com",
        name: "Test User",
      };
      mockRequest.cookies = { "__Secure-next-auth.session-token": "nextauth-production-token" };

      (tokenService.extractTokensFromRequest as jest.MockedFunction<any>).mockReturnValue({
        accessToken: undefined,
        refreshToken: undefined,
      });

      await authenticateAccount(mockRequest as any, mockResponse as Response, mockNext);

      expect(mockRequest.user).toEqual({
        id: "user-1",
        email: "test@example.com",
        entity_type: "USER",
        entity_id: "user-1",
      });
      expect(mockRequest.token).toBe("nextauth-production-token");
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should not call next when no token is provided", async () => {
      mockRequest.cookies = {};
      mockRequest.headers = {};

      (tokenService.extractTokensFromRequest as jest.MockedFunction<any>).mockReturnValue({
        accessToken: undefined,
        refreshToken: undefined,
      });

      try {
        await authenticateAccount(mockRequest as any, mockResponse as Response, mockNext);
      } catch (error) {
        expect(error).toBeInstanceOf(UnauthorizedError);
        expect((error as any).message).toBe("Not authorized. No Access Token.");
      }

      expect(tokenService.extractTokensFromRequest).toHaveBeenCalledWith(mockRequest);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should not call next when token verification fails", async () => {
      mockRequest.cookies = { accessToken: "invalid-token" };

      (tokenService.extractTokensFromRequest as jest.MockedFunction<any>).mockReturnValue({
        accessToken: "invalid-token",
        refreshToken: undefined,
      });

      (tokenService.verifyAccessToken as jest.MockedFunction<any>).mockRejectedValue(
        new Error("Invalid token")
      );

      try {
        await authenticateAccount(mockRequest as any, mockResponse as Response, mockNext);
      } catch (error) {
        expect(error).toBeInstanceOf(UnauthorizedError);
        expect((error as any).message).toBe("Not authorized. Invalid Access Token.");
      }

      expect(tokenService.extractTokensFromRequest).toHaveBeenCalledWith(mockRequest);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe("requireRoles", () => {
    beforeEach(() => {
      mockRequest.account = { id: "account-1" };
    });

    it("should pass when user has required roles (array format)", async () => {
      const rolesMiddleware = requireRoles(["ADMIN", "USER"]);

      (roleService.hasAccountRoles as jest.MockedFunction<any>).mockResolvedValue(true);

      await rolesMiddleware(mockRequest as any, mockResponse as Response, mockNext);

      expect(roleService.hasAccountRoles).toHaveBeenCalledWith("account-1", ["ADMIN", "USER"]);
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass when user has required roles (individual arguments)", async () => {
      const rolesMiddleware = requireRoles("ADMIN", "USER");

      (roleService.hasAccountRoles as jest.MockedFunction<any>).mockResolvedValue(true);

      await rolesMiddleware(mockRequest as any, mockResponse as Response, mockNext);

      expect(roleService.hasAccountRoles).toHaveBeenCalledWith("account-1", ["ADMIN", "USER"]);
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should not call next when user lacks required roles", async () => {
      const rolesMiddleware = requireRoles(["ADMIN"]);

      (roleService.hasAccountRoles as jest.MockedFunction<any>).mockResolvedValue(false);

      try {
        await rolesMiddleware(mockRequest as any, mockResponse as Response, mockNext);
      } catch (error) {
        expect(error).toBeInstanceOf(ForbiddenError);
        expect((error as any).message).toBe("Access denied");
      }

      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should not call next when account is not found", async () => {
      mockRequest.account = undefined;
      const rolesMiddleware = requireRoles(["ADMIN"]);

      try {
        await rolesMiddleware(mockRequest as any, mockResponse as Response, mockNext);
      } catch (error) {
        expect(error).toBeInstanceOf(UnauthorizedError);
        expect((error as any).message).toBe("Account not found in request");
      }

      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe("requirePermissions", () => {
    beforeEach(() => {
      mockRequest.account = { id: "account-1" };
    });

    it("should pass when user has required permissions (array format)", async () => {
      const permissionsMiddleware = requirePermissions(["READ_USERS", "WRITE_USERS"]);

      (roleService.hasAccountPermissions as jest.MockedFunction<any>).mockResolvedValue(true);

      await permissionsMiddleware(mockRequest as any, mockResponse as Response, mockNext);

      expect(roleService.hasAccountPermissions).toHaveBeenCalledWith("account-1", [
        "READ_USERS",
        "WRITE_USERS",
      ]);
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass when user has required permissions (individual arguments)", async () => {
      const permissionsMiddleware = requirePermissions("READ_USERS", "WRITE_USERS");

      (roleService.hasAccountPermissions as jest.MockedFunction<any>).mockResolvedValue(true);

      await permissionsMiddleware(mockRequest as any, mockResponse as Response, mockNext);

      expect(roleService.hasAccountPermissions).toHaveBeenCalledWith("account-1", [
        "READ_USERS",
        "WRITE_USERS",
      ]);
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should not call next when user lacks required permissions", async () => {
      const permissionsMiddleware = requirePermissions(["ADMIN_ACCESS"]);

      (roleService.hasAccountPermissions as jest.MockedFunction<any>).mockResolvedValue(false);

      try {
        await permissionsMiddleware(mockRequest as any, mockResponse as Response, mockNext);
      } catch (error) {
        expect(error).toBeInstanceOf(ForbiddenError);
        expect((error as any).message).toBe("Access denied");
      }

      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe("requireAdmin", () => {
    beforeEach(() => {
      mockRequest.account = { id: "account-1" };
    });

    it("should pass when user has ADMIN role", async () => {
      (roleService.hasAccountRoles as jest.MockedFunction<any>).mockResolvedValue(true);

      await requireAdmin(mockRequest as any, mockResponse as Response, mockNext);

      expect(roleService.hasAccountRoles).toHaveBeenCalledWith("account-1", ["ADMIN"]);
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should not call next when user is not admin", async () => {
      (roleService.hasAccountRoles as jest.MockedFunction<any>).mockResolvedValue(false);

      try {
        await requireAdmin(mockRequest as any, mockResponse as Response, mockNext);
      } catch (error) {
        expect(error).toBeInstanceOf(ForbiddenError);
        expect((error as any).message).toBe("Access denied");
      }

      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe("ensureDeviceId", () => {
    it("should not modify request if device ID is already present", async () => {
      mockRequest.headers = { "x-device-id": "existing-device-id" };

      await ensureDeviceId(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockRequest.headers["x-device-id"]).toBe("existing-device-id");
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should generate device ID based on User-Agent and IP", async () => {
      mockRequest.headers = {};
      (mockRequest as any).ip = "192.168.1.1";
      (mockRequest.get as jest.MockedFunction<any>).mockReturnValue("Mozilla/5.0");

      await ensureDeviceId(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockRequest.headers["x-device-id"]).toBeDefined();
      expect(typeof mockRequest.headers["x-device-id"]).toBe("string");
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should handle missing User-Agent and IP", async () => {
      mockRequest.headers = {};
      (mockRequest as any).ip = undefined;
      (mockRequest.get as jest.MockedFunction<any>).mockReturnValue(undefined);

      await ensureDeviceId(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockRequest.headers["x-device-id"]).toBeDefined();
      expect(typeof mockRequest.headers["x-device-id"]).toBe("string");
      expect(mockNext).toHaveBeenCalledTimes(1);
    });
  });
});

describe("Middleware Integration Tests", () => {
  let mockRequest: Partial<TestRequest>;
  let mockResponse: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    mockRequest = {
      headers: { authorization: "Bearer valid-token" },
      cookies: {},
      ip: "127.0.0.1",
      get: jest.fn(() => "Mozilla/5.0") as any,
    };
    mockResponse = {};
    mockNext = jest.fn() as NextFunction;
    jest.clearAllMocks();
  });

  it("should work with authentication and authorization middleware chain", async () => {
    const mockPayload = {
      account_id: "account-1",
      email: "test@example.com",
      entity_type: "USER",
      entity_id: "user-1",
    };
    const mockSession = { id: "session-1" };
    const mockAccount = { id: "account-1", email: "test@example.com" };

    (tokenService.verifyAccessToken as jest.MockedFunction<any>).mockResolvedValue({
      payload: mockPayload,
      session: mockSession,
      account: mockAccount,
    });

    (roleService.hasAccountRoles as jest.MockedFunction<any>).mockResolvedValue(true);

    // First authenticate
    await authenticateAccount(mockRequest as any, mockResponse as Response, mockNext);
    expect(mockRequest.account).toBe(mockAccount);

    // Reset next for the next middleware
    mockNext = jest.fn() as NextFunction;

    // Then check authorization
    await requireAdmin(mockRequest as any, mockResponse as Response, mockNext);
    expect(mockNext).toHaveBeenCalledTimes(1);
  });

  it("should handle authentication failure followed by authorization attempt", async () => {
    (tokenService.verifyAccessToken as jest.MockedFunction<any>).mockRejectedValue(
      new Error("Invalid token")
    );

    try {
      await authenticateAccount(mockRequest as any, mockResponse as Response, mockNext);
    } catch (error) {
      expect(error).toBeInstanceOf(UnauthorizedError);
    }

    expect(mockRequest.account).toBeUndefined();
    expect(mockNext).not.toHaveBeenCalled();

    // Authorization should fail without account
    mockNext = jest.fn() as NextFunction;
    try {
      await requireAdmin(mockRequest as any, mockResponse as Response, mockNext);
    } catch (error) {
      expect(error).toBeInstanceOf(UnauthorizedError);
      expect((error as any).message).toBe("Account not found in request");
    }
  });
});
