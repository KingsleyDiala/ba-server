import { jest } from "@jest/globals";

// Mock JWT
jest.unstable_mockModule("jsonwebtoken", () => ({
  __esModule: true,
  default: {
    sign: jest.fn(),
    verify: jest.fn(),
    JsonWebTokenError: class JsonWebTokenError extends Error {},
    TokenExpiredError: class TokenExpiredError extends Error {
      constructor(message: string, expiredAt: Date) {
        super(message);
        this.expiredAt = expiredAt;
      }
      expiredAt: Date;
    },
  },
}));

// Mock crypto
jest.unstable_mockModule("crypto", () => ({
  __esModule: true,
  default: {
    randomUUID: jest.fn(),
  },
}));

// Mock env config
jest.unstable_mockModule("../../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    JWT_SECRET: "test-jwt-secret",
  },
}));

// Mock Prisma client
jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    account: {
      findFirst: jest.fn(),
    },
    refreshToken: {
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
      findMany: jest.fn(),
    },
    session: {
      findFirst: jest.fn(),
    },
  },
}));

// Import modules after mocking
const jwt = (await import("jsonwebtoken")).default as any;
const crypto = (await import("crypto")).default as any;
const prisma = (await import("../../../../../src/prismaClient.js")).default as any;

const {
  generateTokenPair,
  verifyAccessToken,
  refreshTokens,
  revokeTokenFamily,
  revokeSessionTokens,
  revokeAccountTokens,
  setTokenCookies,
  clearTokenCookies,
  extractTokensFromRequest,
  getActiveRefreshTokens,
  cleanupExpiredTokens,
} = await import("../../../../../src/services/db/auth/token-service.js");

const { UnauthorizedError, NotFoundError } = await import(
  "../../../../../src/middleware/appError.js"
);

describe("Token Service Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();

    // Reset environment variables
    Object.defineProperty(process.env, "NODE_ENV", {
      value: "development",
      writable: true,
      configurable: true,
    });
  });

  describe("generateTokenPair", () => {
    const mockAccount = {
      id: "account-1",
      email: "test@example.com",
      entity_type: "USER",
      entity_id: "user-1",
      deleted_at: null,
      is_active: true,
    };

    const mockRefreshToken = {
      id: "refresh-token-1",
      token: "refresh-token",
      account_id: "account-1",
      session_id: "session-1",
      token_family: "token-family-1",
      expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      is_revoked: false,
    };

    beforeEach(() => {
      prisma.account.findFirst.mockResolvedValue(mockAccount);
      prisma.refreshToken.create.mockResolvedValue(mockRefreshToken);
      jwt.sign
        .mockReturnValueOnce("access-token") // First call for access token
        .mockReturnValueOnce("refresh-token"); // Second call for refresh token
      crypto.randomUUID.mockReturnValue("token-family-1");
    });

    it("should throw NotFoundError if account is not found or inactive", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      await expect(generateTokenPair("nonexistent", "session-1")).rejects.toThrow(NotFoundError);
      await expect(generateTokenPair("nonexistent", "session-1")).rejects.toThrow(
        "Account not found or inactive"
      );
    });

    it("should generate token pair with new token family", async () => {
      const result = await generateTokenPair("account-1", "session-1");

      expect(crypto.randomUUID).toHaveBeenCalled();

      expect(jwt.sign).toHaveBeenNthCalledWith(
        1,
        {
          account_id: "account-1",
          entity_type: "USER",
          entity_id: "user-1",
          email: "test@example.com",
          session_id: "session-1",
          type: "access",
        },
        "test-jwt-secret",
        {
          expiresIn: "15m",
        }
      );

      expect(jwt.sign).toHaveBeenNthCalledWith(
        2,
        {
          account_id: "account-1",
          session_id: "session-1",
          token_family: "token-family-1",
          type: "refresh",
        },
        "test-jwt-secret_REFRESH",
        {
          expiresIn: "6h",
        }
      );

      expect(prisma.refreshToken.create).toHaveBeenCalledWith({
        data: {
          token: "refresh-token",
          account_id: "account-1",
          session_id: "session-1",
          token_family: "token-family-1",
          expires_at: expect.any(Date),
          is_revoked: false,
        },
      });

      expect(result).toEqual({
        accessToken: "access-token",
        refreshToken: "refresh-token",
        accessTokenExpiresAt: expect.any(Date),
        refreshTokenExpiresAt: expect.any(Date),
      });
    });

    it("should generate token pair with existing token family", async () => {
      const existingTokenFamily = "existing-family";

      const result = await generateTokenPair("account-1", "session-1", existingTokenFamily);

      expect(crypto.randomUUID).not.toHaveBeenCalled();

      expect(jwt.sign).toHaveBeenNthCalledWith(
        2,
        {
          account_id: "account-1",
          session_id: "session-1",
          token_family: existingTokenFamily,
          type: "refresh",
        },
        "test-jwt-secret_REFRESH",
        {
          expiresIn: "6h",
        }
      );

      expect(result.accessToken).toBe("access-token");
      expect(result.refreshToken).toBe("refresh-token");
    });
  });

  describe("verifyAccessToken", () => {
    const mockPayload = {
      account_id: "account-1",
      entity_type: "USER",
      entity_id: "user-1",
      email: "test@example.com",
      session_id: "session-1",
      type: "access" as const,
    };

    const mockSession = {
      id: "session-1",
      account_id: "account-1",
      is_revoked: false,
      expires_at: new Date(Date.now() + 1000 * 60 * 60),
    };

    const mockAccount = {
      id: "account-1",
      email: "test@example.com",
      deleted_at: null,
      is_active: true,
    };

    beforeEach(() => {
      jwt.verify.mockReturnValue(mockPayload);
      prisma.session.findFirst.mockResolvedValue(mockSession);
      prisma.account.findFirst.mockResolvedValue(mockAccount);
    });

    it("should throw UnauthorizedError for invalid token", async () => {
      jwt.verify.mockImplementation(() => {
        throw new jwt.JsonWebTokenError("Invalid token");
      });

      await expect(verifyAccessToken("invalid-token")).rejects.toThrow(UnauthorizedError);
      await expect(verifyAccessToken("invalid-token")).rejects.toThrow("Invalid access token");
    });

    it("should throw UnauthorizedError for expired token", async () => {
      jwt.verify.mockImplementation(() => {
        throw new jwt.TokenExpiredError("Token expired", new Date());
      });

      await expect(verifyAccessToken("expired-token")).rejects.toThrow(UnauthorizedError);
      await expect(verifyAccessToken("expired-token")).rejects.toThrow("Access token expired");
    });

    it("should throw UnauthorizedError for wrong token type", async () => {
      jwt.verify.mockReturnValue({
        ...mockPayload,
        type: "refresh",
      });

      await expect(verifyAccessToken("refresh-token")).rejects.toThrow(UnauthorizedError);
      await expect(verifyAccessToken("refresh-token")).rejects.toThrow("Invalid token type");
    });

    it("should throw UnauthorizedError if session not found or expired", async () => {
      prisma.session.findFirst.mockResolvedValue(null);

      await expect(verifyAccessToken("valid-token")).rejects.toThrow(UnauthorizedError);
      await expect(verifyAccessToken("valid-token")).rejects.toThrow(
        "Session not found or expired"
      );
    });

    it("should throw UnauthorizedError if account not found or inactive", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      await expect(verifyAccessToken("valid-token")).rejects.toThrow(UnauthorizedError);
      await expect(verifyAccessToken("valid-token")).rejects.toThrow(
        "Account not found or inactive"
      );
    });

    it("should verify access token successfully", async () => {
      const result = await verifyAccessToken("valid-token");

      expect(jwt.verify).toHaveBeenCalledWith("valid-token", "test-jwt-secret");
      expect(result).toEqual({
        payload: mockPayload,
        session: mockSession,
        account: mockAccount,
      });
    });
  });

  describe("refreshTokens", () => {
    const mockRefreshPayload = {
      account_id: "account-1",
      session_id: "session-1",
      token_family: "token-family-1",
      type: "refresh" as const,
    };

    const mockRefreshTokenRecord = {
      id: "refresh-token-1",
      token: "refresh-token",
      account_id: "account-1",
      session_id: "session-1",
      token_family: "token-family-1",
      is_revoked: false,
      expires_at: new Date(Date.now() + 1000 * 60 * 60),
    };

    const mockSession = {
      id: "session-1",
      account_id: "account-1",
      is_revoked: false,
      expires_at: new Date(Date.now() + 1000 * 60 * 60),
    };

    const mockAccount = {
      id: "account-1",
      email: "test@example.com",
      entity_type: "USER",
      entity_id: "user-1",
      deleted_at: null,
      is_active: true,
    };

    beforeEach(() => {
      jwt.verify.mockReturnValue(mockRefreshPayload);
      prisma.refreshToken.findFirst.mockResolvedValue(mockRefreshTokenRecord);
      prisma.session.findFirst.mockResolvedValue(mockSession);
      prisma.account.findFirst.mockResolvedValue(mockAccount);
      prisma.refreshToken.update.mockResolvedValue({
        ...mockRefreshTokenRecord,
        is_revoked: true,
      });
      prisma.refreshToken.create.mockResolvedValue(mockRefreshTokenRecord);
      jwt.sign.mockReturnValueOnce("new-access-token").mockReturnValueOnce("new-refresh-token");
    });

    it("should throw UnauthorizedError for invalid refresh token", async () => {
      jwt.verify.mockImplementation(() => {
        throw new jwt.JsonWebTokenError("Invalid token");
      });

      await expect(refreshTokens("invalid-token")).rejects.toThrow(UnauthorizedError);
      await expect(refreshTokens("invalid-token")).rejects.toThrow("Invalid refresh token");
    });

    it("should throw UnauthorizedError for expired refresh token", async () => {
      jwt.verify.mockImplementation(() => {
        throw new jwt.TokenExpiredError("Token expired", new Date());
      });

      await expect(refreshTokens("expired-token")).rejects.toThrow(UnauthorizedError);
      await expect(refreshTokens("expired-token")).rejects.toThrow("Refresh token expired");
    });

    it("should throw UnauthorizedError for wrong token type", async () => {
      jwt.verify.mockReturnValue({
        ...mockRefreshPayload,
        type: "access",
      });

      await expect(refreshTokens("access-token")).rejects.toThrow(UnauthorizedError);
      await expect(refreshTokens("access-token")).rejects.toThrow("Invalid token type");
    });

    it("should throw UnauthorizedError if refresh token not found", async () => {
      prisma.refreshToken.findFirst.mockResolvedValue(null);
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });

      await expect(refreshTokens("valid-refresh-token")).rejects.toThrow(UnauthorizedError);
      await expect(refreshTokens("valid-refresh-token")).rejects.toThrow(
        "Refresh token not found or expired"
      );

      // Should revoke token family on reuse detection
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { token_family: "token-family-1" },
        data: { is_revoked: true },
      });
    });

    it("should throw UnauthorizedError if session invalid and revoke token family", async () => {
      prisma.session.findFirst.mockResolvedValue(null);
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });

      await expect(refreshTokens("valid-refresh-token")).rejects.toThrow(UnauthorizedError);
      await expect(refreshTokens("valid-refresh-token")).rejects.toThrow(
        "Session not found or expired"
      );

      // Should revoke token family
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { token_family: "token-family-1" },
        data: { is_revoked: true },
      });
    });

    it("should refresh tokens successfully", async () => {
      // Reset and set up JWT mock for this specific test
      jwt.sign.mockReset();
      jwt.sign.mockReturnValueOnce("new-access-token").mockReturnValueOnce("new-refresh-token");

      const result = await refreshTokens("valid-refresh-token");

      // Should revoke current refresh token
      expect(prisma.refreshToken.update).toHaveBeenCalledWith({
        where: { id: "refresh-token-1" },
        data: { is_revoked: true },
      });

      expect(result).toEqual({
        accessToken: "new-access-token",
        refreshToken: "new-refresh-token",
        accessTokenExpiresAt: expect.any(Date),
        refreshTokenExpiresAt: expect.any(Date),
      });
    });
  });

  describe("revokeTokenFamily", () => {
    it("should revoke all tokens in family", async () => {
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 3 });

      await revokeTokenFamily("token-family-1");

      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { token_family: "token-family-1" },
        data: { is_revoked: true },
      });
    });
  });

  describe("revokeSessionTokens", () => {
    it("should revoke all tokens for session", async () => {
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 2 });

      await revokeSessionTokens("session-1");

      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { session_id: "session-1" },
        data: { is_revoked: true },
      });
    });
  });

  describe("revokeAccountTokens", () => {
    it("should revoke all tokens for account", async () => {
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 5 });

      await revokeAccountTokens("account-1");

      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { account_id: "account-1" },
        data: { is_revoked: true },
      });
    });
  });

  describe("setTokenCookies", () => {
    const mockResponse = {
      cookie: jest.fn(),
    } as any;

    const mockTokens = {
      accessToken: "access-token",
      refreshToken: "refresh-token",
      accessTokenExpiresAt: new Date(),
      refreshTokenExpiresAt: new Date(),
    };

    beforeEach(() => {
      mockResponse.cookie.mockClear();
    });

    it("should set cookies in development environment", () => {
      Object.defineProperty(process.env, "NODE_ENV", {
        value: "development",
        writable: true,
        configurable: true,
      });

      setTokenCookies(mockResponse, mockTokens, "test-device-id");

      expect(mockResponse.cookie).toHaveBeenCalledWith("accessToken", "access-token", {
        httpOnly: true,
        secure: false,
        sameSite: "strict",
        maxAge: 15 * 60 * 1000, // 15 minutes
        path: "/",
      });

      expect(mockResponse.cookie).toHaveBeenCalledWith("refreshToken", "refresh-token", {
        httpOnly: true,
        secure: false,
        sameSite: "strict",
        maxAge: 6 * 60 * 60 * 1000, // 6 hours
        path: "/",
      });

      expect(mockResponse.cookie).toHaveBeenCalledWith("deviceId", "test-device-id", {
        httpOnly: true,
        secure: false,
        sameSite: "strict",
        maxAge: 6 * 60 * 60 * 1000, // 6 hours
        path: "/",
      });
    });

    it("should set cookies in production environment", () => {
      Object.defineProperty(process.env, "NODE_ENV", {
        value: "production",
        writable: true,
        configurable: true,
      });

      setTokenCookies(mockResponse, mockTokens, "test-device-id");

      expect(mockResponse.cookie).toHaveBeenCalledWith("accessToken", "access-token", {
        httpOnly: true,
        secure: true,
        sameSite: "none", // Changed from 'strict' to 'none' for cross-origin production
        maxAge: 15 * 60 * 1000, // 15 minutes
        path: "/",
      });

      expect(mockResponse.cookie).toHaveBeenCalledWith("refreshToken", "refresh-token", {
        httpOnly: true,
        secure: true,
        sameSite: "none", // Changed from 'strict' to 'none' for cross-origin production
        maxAge: 6 * 60 * 60 * 1000, // 6 hours
        path: "/",
      });

      expect(mockResponse.cookie).toHaveBeenCalledWith("deviceId", "test-device-id", {
        httpOnly: true,
        secure: true,
        sameSite: "none", // Changed from 'strict' to 'none' for cross-origin production
        maxAge: 6 * 60 * 60 * 1000, // 6 hours
        path: "/",
      });
    });

    it("should set cookies with custom domain", () => {
      setTokenCookies(mockResponse, mockTokens, "test-device-id", "example.com");

      expect(mockResponse.cookie).toHaveBeenCalledWith("accessToken", "access-token", {
        httpOnly: true,
        secure: false,
        sameSite: "strict",
        maxAge: 15 * 60 * 1000, // 15 minutes
        path: "/",
        domain: "example.com",
      });

      expect(mockResponse.cookie).toHaveBeenCalledWith("refreshToken", "refresh-token", {
        httpOnly: true,
        secure: false,
        sameSite: "strict",
        maxAge: 6 * 60 * 60 * 1000, // 6 hours
        path: "/",
        domain: "example.com",
      });

      expect(mockResponse.cookie).toHaveBeenCalledWith("deviceId", "test-device-id", {
        httpOnly: true,
        secure: false,
        sameSite: "strict",
        maxAge: 6 * 60 * 60 * 1000, // 6 hours
        path: "/",
        domain: "example.com",
      });
    });
  });

  describe("clearTokenCookies", () => {
    const mockResponse = {
      clearCookie: jest.fn(),
    } as any;

    beforeEach(() => {
      mockResponse.clearCookie.mockClear();
    });

    it("should clear token cookies", () => {
      clearTokenCookies(mockResponse);

      expect(mockResponse.clearCookie).toHaveBeenCalledWith("accessToken", {
        path: "/",
      });

      expect(mockResponse.clearCookie).toHaveBeenCalledWith("refreshToken", {
        path: "/",
      });

      expect(mockResponse.clearCookie).toHaveBeenCalledWith("deviceId", {
        path: "/",
      });

      expect(mockResponse.clearCookie).toHaveBeenCalledWith("jwt", {
        path: "/",
      });
    });

    it("should clear token cookies with custom domain", () => {
      clearTokenCookies(mockResponse, "example.com");

      expect(mockResponse.clearCookie).toHaveBeenCalledWith("accessToken", {
        path: "/",
        domain: "example.com",
      });

      expect(mockResponse.clearCookie).toHaveBeenCalledWith("refreshToken", {
        path: "/",
        domain: "example.com",
      });

      expect(mockResponse.clearCookie).toHaveBeenCalledWith("deviceId", {
        path: "/",
        domain: "example.com",
      });

      expect(mockResponse.clearCookie).toHaveBeenCalledWith("jwt", {
        path: "/",
        domain: "example.com",
      });
    });
  });

  describe("extractTokensFromRequest", () => {
    it("should extract tokens from cookies", () => {
      const mockRequest = {
        cookies: {
          accessToken: "cookie-access-token",
          refreshToken: "cookie-refresh-token",
          deviceId: "cookie-device-id",
        },
        headers: {},
      } as any;

      const result = extractTokensFromRequest(mockRequest);

      expect(result).toEqual({
        accessToken: "cookie-access-token",
        refreshToken: "cookie-refresh-token",
        deviceId: "cookie-device-id",
      });
    });

    it("should extract access token from authorization header", () => {
      const mockRequest = {
        cookies: {},
        headers: {
          authorization: "Bearer header-access-token",
        },
      } as any;

      const result = extractTokensFromRequest(mockRequest);

      expect(result).toEqual({
        accessToken: "header-access-token",
        refreshToken: undefined,
        deviceId: undefined,
      });
    });

    it("should prioritize cookies over headers", () => {
      const mockRequest = {
        cookies: {
          accessToken: "cookie-access-token",
        },
        headers: {
          authorization: "Bearer header-access-token",
        },
      } as any;

      const result = extractTokensFromRequest(mockRequest);

      expect(result).toEqual({
        accessToken: "cookie-access-token",
        refreshToken: undefined,
        deviceId: undefined,
      });
    });

    it("should handle missing tokens", () => {
      const mockRequest = {
        cookies: {},
        headers: {},
      } as any;

      const result = extractTokensFromRequest(mockRequest);

      expect(result).toEqual({
        accessToken: undefined,
        refreshToken: undefined,
        deviceId: undefined,
      });
    });

    it("should handle malformed authorization header", () => {
      const mockRequest = {
        cookies: {},
        headers: {
          authorization: "NotBearer token",
        },
      } as any;

      const result = extractTokensFromRequest(mockRequest);

      expect(result).toEqual({
        accessToken: undefined,
        refreshToken: undefined,
        deviceId: undefined,
      });
    });

    it("should extract device ID from header when not in cookies", () => {
      const mockRequest = {
        cookies: {
          accessToken: "cookie-access-token",
        },
        headers: {
          "x-device-id": "header-device-id",
        },
      } as any;

      const result = extractTokensFromRequest(mockRequest);

      expect(result).toEqual({
        accessToken: "cookie-access-token",
        refreshToken: undefined,
        deviceId: "header-device-id",
      });
    });

    it("should prioritize cookie device ID over header", () => {
      const mockRequest = {
        cookies: {
          deviceId: "cookie-device-id",
        },
        headers: {
          "x-device-id": "header-device-id",
        },
      } as any;

      const result = extractTokensFromRequest(mockRequest);

      expect(result).toEqual({
        accessToken: undefined,
        refreshToken: undefined,
        deviceId: "cookie-device-id",
      });
    });
  });

  describe("getActiveRefreshTokens", () => {
    const mockTokens = [
      {
        id: "token-1",
        token_family: "family-1",
        created_at: new Date(),
        expires_at: new Date(Date.now() + 1000 * 60 * 60),
        session_id: "session-1",
      },
      {
        id: "token-2",
        token_family: "family-2",
        created_at: new Date(),
        expires_at: new Date(Date.now() + 1000 * 60 * 60),
        session_id: "session-2",
      },
    ];

    it("should return active refresh tokens for account", async () => {
      prisma.refreshToken.findMany.mockResolvedValue(mockTokens);

      const result = await getActiveRefreshTokens("account-1");

      expect(prisma.refreshToken.findMany).toHaveBeenCalledWith({
        where: {
          account_id: "account-1",
          is_revoked: false,
          expires_at: { gt: expect.any(Date) },
        },
        select: {
          id: true,
          token_family: true,
          created_at: true,
          expires_at: true,
          session_id: true,
        },
        orderBy: { created_at: "desc" },
      });

      expect(result).toEqual(mockTokens);
    });
  });

  describe("cleanupExpiredTokens", () => {
    it("should cleanup expired and revoked tokens", async () => {
      prisma.refreshToken.deleteMany.mockResolvedValue({ count: 10 });

      const result = await cleanupExpiredTokens();

      expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
        where: {
          OR: [{ expires_at: { lt: expect.any(Date) } }, { is_revoked: true }],
        },
      });

      expect(result).toBe(10);
    });
  });
});
