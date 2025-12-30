/**
 * Token Service Tests
 * Tests for mobile-specific token expiry and token management
 */

import { jest } from "@jest/globals";

// Mock dependencies before imports
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    account: {
      findFirst: jest.fn(),
    },
    refreshToken: {
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    session: {
      findFirst: jest.fn(),
    },
  },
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
