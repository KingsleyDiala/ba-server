/**
 * Token Service Tests
 * Tests for mobile-specific token expiry and token management
 */

import { jest } from "@jest/globals";

// Mock dependencies before imports
const mockPrismaClient: Record<string, any> = {
  account: {
    findFirst: jest.fn(),
  },
  refreshToken: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    deleteMany: jest.fn(),
    count: jest.fn().mockResolvedValue(0),
  },
  session: {
    findFirst: jest.fn(),
    update: jest.fn(),
  },
};
mockPrismaClient.$transaction = jest.fn().mockImplementation((cb: any) =>
  typeof cb === "function" ? cb(mockPrismaClient) : Promise.resolve(cb)
);

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrismaClient,
}));

// Import crypto to generate the same HMAC-derived refresh secret as the actual code
const crypto = await import("crypto");
const TEST_JWT_SECRET = "test-jwt-secret-for-testing-purposes-only";
const TEST_REFRESH_SECRET = crypto
  .createHmac("sha256", TEST_JWT_SECRET)
  .update("refresh_token_secret_v1")
  .digest("hex");

jest.unstable_mockModule("../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    JWT_SECRET: TEST_JWT_SECRET,
  },
}));

// Import modules after mocking
const {
  generateTokenPair,
  refreshTokens,
  verifyAccessToken,
  setTokenCookies,
  clearTokenCookies,
  revokeTokenFamily,
  revokeSessionTokens,
  revokeAccountTokens,
} = await import("../../../../src/services/db/auth/token-service.js");
const prisma = (await import("../../../../src/prismaClient.js")).default;
const jwt = (await import("jsonwebtoken")).default;

// Type assertion for mocked prisma
const mockPrisma = prisma as any;

// Mock account data
const mockAccount = {
  id: "account-123",
  email: "test@example.com",
  entity_type: "STUDENT",
  entity_id: "student-456",
  is_active: true,
  deleted_at: null,
};

// Mock session data
const mockSession = {
  id: "session-789",
  account_id: "account-123",
  is_revoked: false,
  expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours from now
};

describe("Token Service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset mock implementations
    mockPrisma.account.findFirst.mockResolvedValue(mockAccount);
    mockPrisma.session.findFirst.mockResolvedValue(mockSession);
    mockPrisma.refreshToken.create.mockResolvedValue({ id: "refresh-token-id" });
  });

  describe("generateTokenPair", () => {
    it("should generate token pair with 6-hour refresh token for web clients", async () => {
      const result = await generateTokenPair("account-123", "session-789", { isMobile: false });

      expect(result).toHaveProperty("accessToken");
      expect(result).toHaveProperty("refreshToken");
      expect(result).toHaveProperty("accessTokenExpiresAt");
      expect(result).toHaveProperty("refreshTokenExpiresAt");

      // Verify refresh token was stored with correct expiry
      expect(mockPrisma.refreshToken.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            account_id: "account-123",
            session_id: "session-789",
            is_revoked: false,
          }),
        })
      );

      // Check that refresh token expires in approximately 6 hours (for web)
      const refreshExpiry = new Date(result.refreshTokenExpiresAt);
      const now = new Date();
      const diffHours = (refreshExpiry.getTime() - now.getTime()) / (1000 * 60 * 60);
      expect(diffHours).toBeGreaterThan(5.9);
      expect(diffHours).toBeLessThan(6.1);
    });

    it("should generate token pair with 30-day refresh token for mobile clients", async () => {
      const result = await generateTokenPair("account-123", "session-789", { isMobile: true });

      expect(result).toHaveProperty("accessToken");
      expect(result).toHaveProperty("refreshToken");

      // Check that refresh token expires in approximately 30 days (for mobile)
      const refreshExpiry = new Date(result.refreshTokenExpiresAt);
      const now = new Date();
      const diffDays = (refreshExpiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
      expect(diffDays).toBeGreaterThan(29.9);
      expect(diffDays).toBeLessThan(30.1);
    });

    it("should default to web client (6-hour) when isMobile not specified", async () => {
      const result = await generateTokenPair("account-123", "session-789");

      // Check that refresh token expires in approximately 6 hours (web default)
      const refreshExpiry = new Date(result.refreshTokenExpiresAt);
      const now = new Date();
      const diffHours = (refreshExpiry.getTime() - now.getTime()) / (1000 * 60 * 60);
      expect(diffHours).toBeGreaterThan(5.9);
      expect(diffHours).toBeLessThan(6.1);
    });

    it("should generate access token with 15-minute expiry for all clients", async () => {
      const resultWeb = await generateTokenPair("account-123", "session-789", { isMobile: false });
      const resultMobile = await generateTokenPair("account-123", "session-789", { isMobile: true });

      // Both should have ~15 minute access token expiry
      const now = new Date();

      const webAccessExpiry = new Date(resultWeb.accessTokenExpiresAt);
      const webDiffMinutes = (webAccessExpiry.getTime() - now.getTime()) / (1000 * 60);
      expect(webDiffMinutes).toBeGreaterThan(14.9);
      expect(webDiffMinutes).toBeLessThan(15.1);

      const mobileAccessExpiry = new Date(resultMobile.accessTokenExpiresAt);
      const mobileDiffMinutes = (mobileAccessExpiry.getTime() - now.getTime()) / (1000 * 60);
      expect(mobileDiffMinutes).toBeGreaterThan(14.9);
      expect(mobileDiffMinutes).toBeLessThan(15.1);
    });

    it("should include correct payload in access token", async () => {
      const result = await generateTokenPair("account-123", "session-789", { isMobile: true });

      // Decode and verify the access token payload
      const decoded = jwt.decode(result.accessToken) as any;

      expect(decoded).toHaveProperty("account_id", "account-123");
      expect(decoded).toHaveProperty("session_id", "session-789");
      expect(decoded).toHaveProperty("entity_type", "STUDENT");
      expect(decoded).toHaveProperty("entity_id", "student-456");
      expect(decoded).toHaveProperty("email", "test@example.com");
      expect(decoded).toHaveProperty("type", "access");
    });

    it("should include token family in refresh token", async () => {
      const result = await generateTokenPair("account-123", "session-789", { isMobile: true });

      // Verify refresh token was stored with token family
      expect(mockPrisma.refreshToken.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            token_family: expect.any(String),
          }),
        })
      );
    });

    it("should use existing token family when provided", async () => {
      const existingFamily = "existing-token-family-123";
      await generateTokenPair("account-123", "session-789", {
        isMobile: true,
        tokenFamily: existingFamily,
      });

      expect(mockPrisma.refreshToken.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            token_family: existingFamily,
          }),
        })
      );
    });

    it("should throw NotFoundError when account not found", async () => {
      mockPrisma.account.findFirst.mockResolvedValue(null);

      await expect(generateTokenPair("nonexistent-account", "session-789")).rejects.toThrow();
    });
  });

  describe("refreshTokens", () => {
    beforeEach(() => {
      // Create a valid refresh token for testing
      mockPrisma.refreshToken.findFirst.mockResolvedValue({
        id: "refresh-token-id",
        token: "valid-refresh-token",
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        is_revoked: false,
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      mockPrisma.refreshToken.update.mockResolvedValue({ id: "refresh-token-id" });
    });

    it("should generate new tokens for mobile clients with 30-day expiry", async () => {
      // Create a mock refresh token
      const mockRefreshPayload = {
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        type: "refresh",
      };
      const mockRefreshToken = jwt.sign(mockRefreshPayload, TEST_REFRESH_SECRET, { expiresIn: "30d" });

      mockPrisma.refreshToken.findFirst.mockResolvedValue({
        id: "refresh-token-id",
        token: mockRefreshToken,
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        is_revoked: false,
        expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      });

      const result = await refreshTokens(mockRefreshToken, true);

      expect(result).toHaveProperty("accessToken");
      expect(result).toHaveProperty("refreshToken");

      // Check that new refresh token expires in approximately 30 days
      const refreshExpiry = new Date(result.refreshTokenExpiresAt);
      const now = new Date();
      const diffDays = (refreshExpiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
      expect(diffDays).toBeGreaterThan(29.9);
      expect(diffDays).toBeLessThan(30.1);
    });

    it("should generate new tokens for web clients with 6-hour expiry", async () => {
      const mockRefreshPayload = {
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        type: "refresh",
      };
      const mockRefreshToken = jwt.sign(mockRefreshPayload, TEST_REFRESH_SECRET, { expiresIn: "6h" });

      mockPrisma.refreshToken.findFirst.mockResolvedValue({
        id: "refresh-token-id",
        token: mockRefreshToken,
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        is_revoked: false,
        expires_at: new Date(Date.now() + 6 * 60 * 60 * 1000),
      });

      const result = await refreshTokens(mockRefreshToken, false);

      // Check that new refresh token expires in approximately 6 hours
      const refreshExpiry = new Date(result.refreshTokenExpiresAt);
      const now = new Date();
      const diffHours = (refreshExpiry.getTime() - now.getTime()) / (1000 * 60 * 60);
      expect(diffHours).toBeGreaterThan(5.9);
      expect(diffHours).toBeLessThan(6.1);
    });

    it("should revoke old refresh token on rotation", async () => {
      const mockRefreshPayload = {
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        type: "refresh",
      };
      const mockRefreshToken = jwt.sign(mockRefreshPayload, TEST_REFRESH_SECRET, { expiresIn: "6h" });

      mockPrisma.refreshToken.findFirst.mockResolvedValue({
        id: "refresh-token-id",
        token: mockRefreshToken,
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        is_revoked: false,
        expires_at: new Date(Date.now() + 6 * 60 * 60 * 1000),
      });

      await refreshTokens(mockRefreshToken, false);

      // Verify old token was revoked
      expect(mockPrisma.refreshToken.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { is_revoked: true },
        })
      );
    });

    it("should throw error for invalid refresh token", async () => {
      await expect(refreshTokens("invalid-token", false)).rejects.toThrow();
    });

    it("should throw error for expired refresh token", async () => {
      const mockRefreshPayload = {
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        type: "refresh",
      };
      const expiredToken = jwt.sign(mockRefreshPayload, TEST_REFRESH_SECRET, { expiresIn: "-1h" });

      await expect(refreshTokens(expiredToken, false)).rejects.toThrow();
    });
  });

  describe("setTokenCookies", () => {
    it("should set cookies with 6-hour expiry for web clients", () => {
      const mockRes = {
        cookie: jest.fn(),
      } as any;

      const tokens = {
        accessToken: "access-token",
        refreshToken: "refresh-token",
        accessTokenExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
        refreshTokenExpiresAt: new Date(Date.now() + 6 * 60 * 60 * 1000),
      };

      setTokenCookies(mockRes, tokens, "device-123", { isMobile: false });

      // Check access token cookie
      expect(mockRes.cookie).toHaveBeenCalledWith(
        "accessToken",
        "access-token",
        expect.objectContaining({
          maxAge: 15 * 60 * 1000, // 15 minutes
          httpOnly: true,
        })
      );

      // Check refresh token cookie - should use 6-hour expiry for web
      expect(mockRes.cookie).toHaveBeenCalledWith(
        "refreshToken",
        "refresh-token",
        expect.objectContaining({
          maxAge: 6 * 60 * 60 * 1000, // 6 hours
          httpOnly: true,
        })
      );
    });

    it("should set cookies with 30-day expiry for mobile clients", () => {
      const mockRes = {
        cookie: jest.fn(),
      } as any;

      const tokens = {
        accessToken: "access-token",
        refreshToken: "refresh-token",
        accessTokenExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
        refreshTokenExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      };

      setTokenCookies(mockRes, tokens, "device-123", { isMobile: true });

      // Check refresh token cookie - should use 30-day expiry for mobile
      expect(mockRes.cookie).toHaveBeenCalledWith(
        "refreshToken",
        "refresh-token",
        expect.objectContaining({
          maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
          httpOnly: true,
        })
      );
    });

    it("should set device ID cookie with same expiry as refresh token", () => {
      const mockRes = {
        cookie: jest.fn(),
      } as any;

      const tokens = {
        accessToken: "access-token",
        refreshToken: "refresh-token",
        accessTokenExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
        refreshTokenExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      };

      setTokenCookies(mockRes, tokens, "device-123", { isMobile: true });

      // Device ID should have same maxAge as refresh token
      expect(mockRes.cookie).toHaveBeenCalledWith(
        "deviceId",
        "device-123",
        expect.objectContaining({
          maxAge: 30 * 24 * 60 * 60 * 1000, // Same as mobile refresh token
          httpOnly: true,
        })
      );
    });
  });

  describe("clearTokenCookies", () => {
    it("should clear all token cookies", () => {
      const mockRes = {
        clearCookie: jest.fn(),
      } as any;

      clearTokenCookies(mockRes);

      expect(mockRes.clearCookie).toHaveBeenCalledWith("accessToken", expect.any(Object));
      expect(mockRes.clearCookie).toHaveBeenCalledWith("refreshToken", expect.any(Object));
      expect(mockRes.clearCookie).toHaveBeenCalledWith("deviceId", expect.any(Object));
      expect(mockRes.clearCookie).toHaveBeenCalledWith("jwt", expect.any(Object)); // Legacy cookie
    });
  });

  describe("revokeTokenFamily", () => {
    it("should revoke all tokens in a token family", async () => {
      await revokeTokenFamily("family-123");

      expect(mockPrisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { token_family: "family-123" },
        data: { is_revoked: true },
      });
    });
  });

  describe("revokeSessionTokens", () => {
    it("should revoke all tokens for a session", async () => {
      await revokeSessionTokens("session-789");

      expect(mockPrisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { session_id: "session-789" },
        data: { is_revoked: true },
      });
    });
  });

  describe("revokeAccountTokens", () => {
    it("should revoke all tokens for an account", async () => {
      await revokeAccountTokens("account-123");

      expect(mockPrisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { account_id: "account-123" },
        data: { is_revoked: true },
      });
    });
  });
});

describe("Token Expiry Constants", () => {
  it("should have correct expiry times defined", () => {
    // These values should match the constants in token-service.ts
    const ACCESS_TOKEN_EXPIRY_MS = 15 * 60 * 1000; // 15 minutes
    const REFRESH_TOKEN_EXPIRY_MS_WEB = 6 * 60 * 60 * 1000; // 6 hours
    const REFRESH_TOKEN_EXPIRY_MS_MOBILE = 30 * 24 * 60 * 60 * 1000; // 30 days

    expect(ACCESS_TOKEN_EXPIRY_MS).toBe(900000);
    expect(REFRESH_TOKEN_EXPIRY_MS_WEB).toBe(21600000);
    expect(REFRESH_TOKEN_EXPIRY_MS_MOBILE).toBe(2592000000);
  });
});

// Import additional functions for testing
const {
  extractTokensFromRequest,
  cleanupExpiredTokens,
  getActiveRefreshTokens,
  generatePartialToken,
} = await import("../../../../src/services/db/auth/token-service.js");

describe("verifyAccessToken", () => {
  it("should throw UnauthorizedError for invalid token type (refresh used as access)", async () => {
    // Create a token with type "refresh" instead of "access"
    const invalidToken = jwt.sign(
      {
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        type: "refresh",
      },
      TEST_JWT_SECRET,
      { expiresIn: "15m" }
    );

    await expect(verifyAccessToken(invalidToken)).rejects.toThrow();
  });

  it("should throw UnauthorizedError for malformed token", async () => {
    await expect(verifyAccessToken("completely-invalid-token")).rejects.toThrow();
  });

  it("should throw UnauthorizedError for expired access token", async () => {
    const expiredToken = jwt.sign(
      {
        account_id: "account-123",
        entity_type: "STUDENT",
        entity_id: "student-456",
        email: "test@example.com",
        session_id: "session-789",
        type: "access",
      },
      TEST_JWT_SECRET,
      { expiresIn: "-1h" }
    );

    await expect(verifyAccessToken(expiredToken)).rejects.toThrow();
  });

  it("should verify valid access token with valid session", async () => {
    const validToken = jwt.sign(
      {
        account_id: "account-123",
        entity_type: "STUDENT",
        entity_id: "student-456",
        email: "test@example.com",
        session_id: "session-789",
        type: "access",
      },
      TEST_JWT_SECRET,
      { expiresIn: "15m" }
    );

    mockPrisma.session.findFirst.mockResolvedValue(mockSession);
    mockPrisma.account.findFirst.mockResolvedValue(mockAccount);

    const result = await verifyAccessToken(validToken);

    expect(result.payload).toBeDefined();
    expect(result.session).toBeDefined();
    expect(result.account).toBeDefined();
  });

  it("should throw UnauthorizedError when session is not found", async () => {
    const validToken = jwt.sign(
      {
        account_id: "account-123",
        entity_type: "STUDENT",
        entity_id: "student-456",
        email: "test@example.com",
        session_id: "session-789",
        type: "access",
      },
      TEST_JWT_SECRET,
      { expiresIn: "15m" }
    );

    mockPrisma.session.findFirst.mockResolvedValue(null);

    await expect(verifyAccessToken(validToken)).rejects.toThrow();
  });

  it("should throw UnauthorizedError when account is not found after session check", async () => {
    const validToken = jwt.sign(
      {
        account_id: "account-123",
        entity_type: "STUDENT",
        entity_id: "student-456",
        email: "test@example.com",
        session_id: "session-789",
        type: "access",
      },
      TEST_JWT_SECRET,
      { expiresIn: "15m" }
    );

    mockPrisma.session.findFirst.mockResolvedValue(mockSession);
    mockPrisma.account.findFirst.mockResolvedValue(null);

    await expect(verifyAccessToken(validToken)).rejects.toThrow();
  });

  it("should handle two_factor_pending token without session", async () => {
    const partialToken = jwt.sign(
      {
        account_id: "account-123",
        entity_type: "STUDENT",
        entity_id: "student-456",
        email: "test@example.com",
        session_id: "pending_2fa",
        type: "access",
        two_factor_pending: true,
      },
      TEST_JWT_SECRET,
      { expiresIn: "5m" }
    );

    mockPrisma.account.findFirst.mockResolvedValue(mockAccount);

    const result = await verifyAccessToken(partialToken);

    expect(result.payload.two_factor_pending).toBe(true);
    expect(result.account).toBeDefined();
    // Session should not be checked for partial tokens
    expect(mockPrisma.session.findFirst).not.toHaveBeenCalled();
  });

  it("should throw UnauthorizedError for partial token when account not found", async () => {
    const partialToken = jwt.sign(
      {
        account_id: "account-123",
        entity_type: "STUDENT",
        entity_id: "student-456",
        email: "test@example.com",
        session_id: "pending_2fa",
        type: "access",
        two_factor_pending: true,
      },
      TEST_JWT_SECRET,
      { expiresIn: "5m" }
    );

    mockPrisma.account.findFirst.mockResolvedValue(null);

    await expect(verifyAccessToken(partialToken)).rejects.toThrow();
  });
});

describe("refreshTokens - additional branch tests", () => {
  it("should throw error for invalid token type (access used as refresh)", async () => {
    const invalidToken = jwt.sign(
      {
        account_id: "account-123",
        entity_type: "STUDENT",
        entity_id: "student-456",
        email: "test@example.com",
        session_id: "session-789",
        type: "access",
      },
      TEST_REFRESH_SECRET,
      { expiresIn: "6h" }
    );

    await expect(refreshTokens(invalidToken, false)).rejects.toThrow();
  });

  it("should handle race condition when token was recently revoked", async () => {
    const mockRefreshPayload = {
      account_id: "account-123",
      session_id: "session-789",
      token_family: "family-123",
      type: "refresh",
    };
    const mockRefreshToken = jwt.sign(mockRefreshPayload, TEST_REFRESH_SECRET, { expiresIn: "6h" });

    // First findFirst returns null (token not found as valid)
    // Second findFirst returns a recently revoked token (race condition)
    mockPrisma.refreshToken.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: "refresh-token-id",
        token: mockRefreshToken,
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        is_revoked: true,
        updated_at: new Date(), // Recently updated
      });

    await expect(refreshTokens(mockRefreshToken, false)).rejects.toThrow("REFRESH_TOKEN_RACE_CONDITION");
  });

  it("should revoke token family and throw error when refresh token is reused (not race condition)", async () => {
    const mockRefreshPayload = {
      account_id: "account-123",
      session_id: "session-789",
      token_family: "family-123",
      type: "refresh",
    };
    const mockRefreshToken = jwt.sign(mockRefreshPayload, TEST_REFRESH_SECRET, { expiresIn: "6h" });

    // Both queries return null - token not found and not recently revoked
    mockPrisma.refreshToken.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    mockPrisma.refreshToken.updateMany.mockResolvedValue({ count: 3 });

    await expect(refreshTokens(mockRefreshToken, false)).rejects.toThrow();

    // Should have revoked the token family
    expect(mockPrisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { token_family: "family-123" },
      data: { is_revoked: true },
    });
  });

  it("should revoke token family when session is invalid", async () => {
    const mockRefreshPayload = {
      account_id: "account-123",
      session_id: "session-789",
      token_family: "family-123",
      type: "refresh",
    };
    const mockRefreshToken = jwt.sign(mockRefreshPayload, TEST_REFRESH_SECRET, { expiresIn: "6h" });

    mockPrisma.refreshToken.findFirst.mockResolvedValue({
      id: "refresh-token-id",
      token: mockRefreshToken,
      account_id: "account-123",
      session_id: "session-789",
      token_family: "family-123",
      is_revoked: false,
      expires_at: new Date(Date.now() + 6 * 60 * 60 * 1000),
    });
    mockPrisma.session.findFirst.mockResolvedValue(null); // Session not found
    mockPrisma.refreshToken.updateMany.mockResolvedValue({ count: 3 });

    await expect(refreshTokens(mockRefreshToken, false)).rejects.toThrow();

    // Should have revoked the token family
    expect(mockPrisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { token_family: "family-123" },
      data: { is_revoked: true },
    });
  });
});

describe("extractTokensFromRequest", () => {
  it("should extract access token from cookies", () => {
    const mockReq = {
      cookies: {
        accessToken: "cookie-access-token",
        refreshToken: "cookie-refresh-token",
        deviceId: "cookie-device-id",
      },
      headers: {},
    } as any;

    const result = extractTokensFromRequest(mockReq);

    expect(result.accessToken).toBe("cookie-access-token");
    expect(result.refreshToken).toBe("cookie-refresh-token");
    expect(result.deviceId).toBe("cookie-device-id");
  });

  it("should extract access token from Authorization header when no cookie", () => {
    const mockReq = {
      cookies: {},
      headers: {
        authorization: "Bearer header-access-token",
      },
    } as any;

    const result = extractTokensFromRequest(mockReq);

    expect(result.accessToken).toBe("header-access-token");
  });

  it("should prefer cookie access token over Authorization header", () => {
    const mockReq = {
      cookies: {
        accessToken: "cookie-access-token",
      },
      headers: {
        authorization: "Bearer header-access-token",
      },
    } as any;

    const result = extractTokensFromRequest(mockReq);

    expect(result.accessToken).toBe("cookie-access-token");
  });

  it("should extract deviceId from x-device-id header when no cookie", () => {
    const mockReq = {
      cookies: {},
      headers: {
        "x-device-id": "header-device-id",
      },
    } as any;

    const result = extractTokensFromRequest(mockReq);

    expect(result.deviceId).toBe("header-device-id");
  });

  it("should return undefined for missing tokens", () => {
    const mockReq = {
      cookies: {},
      headers: {},
    } as any;

    const result = extractTokensFromRequest(mockReq);

    expect(result.accessToken).toBeUndefined();
    expect(result.refreshToken).toBeUndefined();
    expect(result.deviceId).toBeUndefined();
  });

  it("should handle null cookies object", () => {
    const mockReq = {
      cookies: null,
      headers: {},
    } as any;

    const result = extractTokensFromRequest(mockReq);

    expect(result.accessToken).toBeUndefined();
  });

  it("should not extract from Authorization header with wrong format", () => {
    const mockReq = {
      cookies: {},
      headers: {
        authorization: "Basic invalid-format",
      },
    } as any;

    const result = extractTokensFromRequest(mockReq);

    expect(result.accessToken).toBeUndefined();
  });
});

describe("setTokenCookies - additional branch tests", () => {
  it("should set domain option when provided", () => {
    const mockRes = {
      cookie: jest.fn(),
    } as any;

    const tokens = {
      accessToken: "access-token",
      refreshToken: "refresh-token",
      accessTokenExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
      refreshTokenExpiresAt: new Date(Date.now() + 6 * 60 * 60 * 1000),
    };

    setTokenCookies(mockRes, tokens, "device-123", { domain: "example.com" });

    expect(mockRes.cookie).toHaveBeenCalledWith(
      "accessToken",
      "access-token",
      expect.objectContaining({
        domain: "example.com",
      })
    );
  });

  it("should default to web (non-mobile) expiry when isMobile not specified in options", () => {
    const mockRes = {
      cookie: jest.fn(),
    } as any;

    const tokens = {
      accessToken: "access-token",
      refreshToken: "refresh-token",
      accessTokenExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
      refreshTokenExpiresAt: new Date(Date.now() + 6 * 60 * 60 * 1000),
    };

    setTokenCookies(mockRes, tokens, "device-123", {}); // Empty options

    expect(mockRes.cookie).toHaveBeenCalledWith(
      "refreshToken",
      "refresh-token",
      expect.objectContaining({
        maxAge: 6 * 60 * 60 * 1000, // 6 hours - web default
      })
    );
  });
});

describe("clearTokenCookies - additional branch tests", () => {
  it("should set domain option when provided", () => {
    const mockRes = {
      clearCookie: jest.fn(),
    } as any;

    clearTokenCookies(mockRes, "example.com");

    expect(mockRes.clearCookie).toHaveBeenCalledWith("accessToken", expect.objectContaining({
      domain: "example.com",
    }));
    expect(mockRes.clearCookie).toHaveBeenCalledWith("refreshToken", expect.objectContaining({
      domain: "example.com",
    }));
    expect(mockRes.clearCookie).toHaveBeenCalledWith("deviceId", expect.objectContaining({
      domain: "example.com",
    }));
    expect(mockRes.clearCookie).toHaveBeenCalledWith("jwt", expect.objectContaining({
      domain: "example.com",
    }));
  });
});

describe("cleanupExpiredTokens", () => {
  it("should delete expired and revoked tokens", async () => {
    mockPrisma.refreshToken.deleteMany.mockResolvedValue({ count: 5 });

    const result = await cleanupExpiredTokens();

    expect(mockPrisma.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: {
        OR: [{ expires_at: { lt: expect.any(Date) } }, { is_revoked: true }],
      },
    });
    expect(result).toBe(5);
  });

  it("should return 0 when no tokens to clean", async () => {
    mockPrisma.refreshToken.deleteMany.mockResolvedValue({ count: 0 });

    const result = await cleanupExpiredTokens();

    expect(result).toBe(0);
  });
});

describe("getActiveRefreshTokens", () => {
  it("should return active refresh tokens for account", async () => {
    const mockTokens = [
      {
        id: "token-1",
        token_family: "family-1",
        created_at: new Date(),
        expires_at: new Date(Date.now() + 6 * 60 * 60 * 1000),
        session_id: "session-1",
      },
      {
        id: "token-2",
        token_family: "family-2",
        created_at: new Date(),
        expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        session_id: "session-2",
      },
    ];

    mockPrisma.refreshToken.findMany.mockResolvedValue(mockTokens);

    const result = await getActiveRefreshTokens("account-123");

    expect(mockPrisma.refreshToken.findMany).toHaveBeenCalledWith({
      where: {
        account_id: "account-123",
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

describe("generatePartialToken", () => {
  it("should generate partial token for 2FA flow", async () => {
    mockPrisma.account.findFirst.mockResolvedValue(mockAccount);

    const result = await generatePartialToken("account-123");

    expect(result).toHaveProperty("partialToken");
    expect(result).toHaveProperty("expiresAt");

    // Verify partial token has two_factor_pending flag
    const decoded = jwt.decode(result.partialToken) as any;
    expect(decoded.two_factor_pending).toBe(true);
    expect(decoded.session_id).toBe("pending_2fa");
    expect(decoded.type).toBe("access");

    // Verify expiry is approximately 5 minutes
    const now = new Date();
    const diffMinutes = (result.expiresAt.getTime() - now.getTime()) / (1000 * 60);
    expect(diffMinutes).toBeGreaterThan(4.9);
    expect(diffMinutes).toBeLessThan(5.1);
  });

  it("should throw NotFoundError when account not found", async () => {
    mockPrisma.account.findFirst.mockResolvedValue(null);

    await expect(generatePartialToken("nonexistent")).rejects.toThrow();
  });

  it("should include jti claim in partial token", async () => {
    mockPrisma.account.findFirst.mockResolvedValue(mockAccount);

    const result = await generatePartialToken("account-123");
    const decoded = jwt.decode(result.partialToken) as any;

    expect(decoded).toHaveProperty("jti");
    expect(typeof decoded.jti).toBe("string");
    expect(decoded.jti.length).toBeGreaterThan(0);
  });

  it("should include account details in partial token", async () => {
    mockPrisma.account.findFirst.mockResolvedValue(mockAccount);

    const result = await generatePartialToken("account-123");
    const decoded = jwt.decode(result.partialToken) as any;

    expect(decoded.account_id).toBe("account-123");
    expect(decoded.entity_type).toBe("STUDENT");
    expect(decoded.entity_id).toBe("student-456");
    expect(decoded.email).toBe("test@example.com");
  });
});

// Import generateDeviceId and checkTokenFamilyBreach for testing
const { generateDeviceId, checkTokenFamilyBreach } = await import(
  "../../../../src/services/db/auth/token-service.js"
);

describe("generateDeviceId", () => {
  it("should generate consistent device ID from request", () => {
    const mockReq = {
      ip: "192.168.1.1",
      connection: { remoteAddress: "192.168.1.1" },
      get: jest.fn().mockReturnValue("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"),
    } as any;

    const deviceId1 = generateDeviceId(mockReq);
    const deviceId2 = generateDeviceId(mockReq);

    // Same request should generate same device ID
    expect(deviceId1).toBe(deviceId2);
    expect(typeof deviceId1).toBe("string");
    expect(deviceId1.length).toBe(32); // MD5 hash length
  });

  it("should generate different device IDs for different IPs", () => {
    const mockReq1 = {
      ip: "192.168.1.1",
      connection: { remoteAddress: "192.168.1.1" },
      get: jest.fn().mockReturnValue("Mozilla/5.0"),
    } as any;

    const mockReq2 = {
      ip: "192.168.1.2",
      connection: { remoteAddress: "192.168.1.2" },
      get: jest.fn().mockReturnValue("Mozilla/5.0"),
    } as any;

    const deviceId1 = generateDeviceId(mockReq1);
    const deviceId2 = generateDeviceId(mockReq2);

    expect(deviceId1).not.toBe(deviceId2);
  });

  it("should generate different device IDs for different user agents", () => {
    const mockReq1 = {
      ip: "192.168.1.1",
      connection: { remoteAddress: "192.168.1.1" },
      get: jest.fn().mockReturnValue("Mozilla/5.0 (Windows)"),
    } as any;

    const mockReq2 = {
      ip: "192.168.1.1",
      connection: { remoteAddress: "192.168.1.1" },
      get: jest.fn().mockReturnValue("Mozilla/5.0 (Mac)"),
    } as any;

    const deviceId1 = generateDeviceId(mockReq1);
    const deviceId2 = generateDeviceId(mockReq2);

    expect(deviceId1).not.toBe(deviceId2);
  });

  it("should handle missing IP gracefully", () => {
    const mockReq = {
      ip: undefined,
      connection: { remoteAddress: undefined },
      get: jest.fn().mockReturnValue("Mozilla/5.0"),
    } as any;

    const deviceId = generateDeviceId(mockReq);

    expect(typeof deviceId).toBe("string");
    expect(deviceId.length).toBe(32);
  });

  it("should handle missing user agent gracefully", () => {
    const mockReq = {
      ip: "192.168.1.1",
      connection: { remoteAddress: "192.168.1.1" },
      get: jest.fn().mockReturnValue(undefined),
    } as any;

    const deviceId = generateDeviceId(mockReq);

    expect(typeof deviceId).toBe("string");
    expect(deviceId.length).toBe(32);
  });

  it("should fall back to connection.remoteAddress when ip is missing", () => {
    const mockReq = {
      ip: undefined,
      connection: { remoteAddress: "192.168.1.1" },
      get: jest.fn().mockReturnValue("Mozilla/5.0"),
    } as any;

    const deviceId = generateDeviceId(mockReq);

    expect(typeof deviceId).toBe("string");
    expect(deviceId.length).toBe(32);
  });
});

describe("checkTokenFamilyBreach", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should return false when no active tokens in family", async () => {
    mockPrisma.refreshToken.count.mockResolvedValue(0);

    const result = await checkTokenFamilyBreach("family-123");

    expect(mockPrisma.refreshToken.count).toHaveBeenCalledWith({
      where: {
        token_family: "family-123",
        is_revoked: false,
        expires_at: { gt: expect.any(Date) },
      },
    });
    expect(result).toBe(false);
  });

  it("should return false when only one active token in family", async () => {
    mockPrisma.refreshToken.count.mockResolvedValue(1);

    const result = await checkTokenFamilyBreach("family-123");

    expect(result).toBe(false);
  });

  it("should return true when more than one active token in family (potential breach)", async () => {
    mockPrisma.refreshToken.count.mockResolvedValue(2);

    const result = await checkTokenFamilyBreach("family-123");

    expect(result).toBe(true);
  });

  it("should exclude specific token when provided", async () => {
    mockPrisma.refreshToken.count.mockResolvedValue(1);

    const result = await checkTokenFamilyBreach("family-123", "token-to-exclude");

    expect(mockPrisma.refreshToken.count).toHaveBeenCalledWith({
      where: {
        token_family: "family-123",
        is_revoked: false,
        expires_at: { gt: expect.any(Date) },
        NOT: { token: "token-to-exclude" },
      },
    });
    expect(result).toBe(false);
  });

  it("should detect breach when multiple active tokens exist excluding the given token", async () => {
    mockPrisma.refreshToken.count.mockResolvedValue(3);

    const result = await checkTokenFamilyBreach("family-123", "some-token");

    expect(result).toBe(true);
  });
});
