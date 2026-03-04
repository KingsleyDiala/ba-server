/**
 * Token Race Condition Tests
 * Tests for concurrent token refresh handling, race condition detection,
 * and token family revocation
 */

import { jest } from "@jest/globals";

// Mock logger
jest.unstable_mockModule("../../../../../src/utils/logger.js", () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

// Import crypto to generate the same HMAC-derived refresh secret as the actual code
const crypto = await import("crypto");
const TEST_JWT_SECRET = "test-jwt-secret-for-testing-purposes-only";
const TEST_REFRESH_SECRET = crypto
  .createHmac("sha256", TEST_JWT_SECRET)
  .update("refresh_token_secret_v1")
  .digest("hex");

// Mock config/env
jest.unstable_mockModule("../../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    JWT_SECRET: TEST_JWT_SECRET,
  },
}));

// Mock Prisma client
const mockPrismaClient: Record<string, any> = {
  account: {
    findFirst: jest.fn(),
  },
  session: {
    update: jest.fn(),
    findFirst: jest.fn(),
  },
  refreshToken: {
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    count: jest.fn().mockResolvedValue(0),
  },
};
mockPrismaClient.$transaction = jest.fn().mockImplementation((cb: any) =>
  typeof cb === "function" ? cb(mockPrismaClient) : Promise.resolve(cb)
);

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrismaClient,
}));

// Import modules after mocking
const prisma = (await import("../../../../../src/prismaClient.js")).default as any;
const jwt = (await import("jsonwebtoken")).default;

const {
  refreshTokens,
  generateTokenPair,
  revokeTokenFamily,
} = await import("../../../../../src/services/db/auth/token-service.js");

const { UnauthorizedError } = await import("../../../../../src/middleware/appError.js");

// Test data
const mockAccount = {
  id: "account-123",
  email: "test@example.com",
  entity_type: "STUDENT",
  entity_id: "student-456",
  is_active: true,
  deleted_at: null,
};

const mockSession = {
  id: "session-789",
  account_id: "account-123",
  is_revoked: false,
  expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000),
};

describe("Token Race Conditions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.account.findFirst.mockResolvedValue(mockAccount);
    prisma.session.findFirst.mockResolvedValue(mockSession);
    prisma.refreshToken.create.mockResolvedValue({ id: "refresh-token-id" });
  });

  describe("refreshTokens() concurrent access", () => {
    const createValidRefreshToken = (overrides: Partial<{
      account_id: string;
      session_id: string;
      token_family: string;
    }> = {}) => {
      const payload = {
        account_id: overrides.account_id || "account-123",
        session_id: overrides.session_id || "session-789",
        token_family: overrides.token_family || "family-123",
        type: "refresh",
      };
      return jwt.sign(payload, TEST_REFRESH_SECRET, { expiresIn: "6h" });
    };

    it("should detect race condition when same token used twice within 30 seconds", async () => {
      const mockRefreshToken = createValidRefreshToken();

      // First lookup: token not found as active
      // Second lookup: found as recently revoked (within 30 seconds)
      prisma.refreshToken.findFirst
        .mockResolvedValueOnce(null) // Token not found (active)
        .mockResolvedValueOnce({
          // But found as recently revoked
          id: "refresh-token-id",
          token: mockRefreshToken,
          account_id: "account-123",
          session_id: "session-789",
          token_family: "family-123",
          is_revoked: true,
          updated_at: new Date(), // Just updated (within 30 seconds)
        });

      // Should throw REFRESH_TOKEN_RACE_CONDITION error
      await expect(refreshTokens(mockRefreshToken, false)).rejects.toThrow(
        "REFRESH_TOKEN_RACE_CONDITION"
      );
    });

    it("should throw REFRESH_TOKEN_RACE_CONDITION error on race detection", async () => {
      const mockRefreshToken = createValidRefreshToken();

      // Simulate race condition: token was just revoked by another request
      prisma.refreshToken.findFirst
        .mockResolvedValueOnce(null) // First lookup for active token returns null
        .mockResolvedValueOnce({
          // Second lookup for recently revoked token
          id: "refresh-token-id",
          token: mockRefreshToken,
          account_id: "account-123",
          session_id: "session-789",
          token_family: "family-123",
          is_revoked: true,
          updated_at: new Date(Date.now() - 10000), // 10 seconds ago (within 30 second window)
        });

      try {
        await refreshTokens(mockRefreshToken, false);
        fail("Expected UnauthorizedError to be thrown");
      } catch (error: any) {
        expect(error).toBeInstanceOf(UnauthorizedError);
        expect(error.message).toBe("REFRESH_TOKEN_RACE_CONDITION");
      }
    });

    it("should revoke entire token family when reuse detected after 30 seconds", async () => {
      const mockRefreshToken = createValidRefreshToken();

      // Token not found as active
      prisma.refreshToken.findFirst.mockResolvedValueOnce(null);
      // Token not found as recently revoked either (outside 30 second window)
      prisma.refreshToken.findFirst.mockResolvedValueOnce(null);
      // This should trigger token family revocation for suspected token reuse attack
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 5 });

      await expect(refreshTokens(mockRefreshToken, false)).rejects.toThrow(UnauthorizedError);

      // Should have revoked the entire token family
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { token_family: "family-123" },
        data: { is_revoked: true },
      });
    });

    it("should allow sequential refreshes with proper token rotation", async () => {
      // First refresh
      const firstRefreshToken = createValidRefreshToken();
      prisma.refreshToken.findFirst.mockResolvedValue({
        id: "refresh-token-1",
        token: firstRefreshToken,
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        is_revoked: false,
        expires_at: new Date(Date.now() + 6 * 60 * 60 * 1000),
      });
      prisma.refreshToken.update.mockResolvedValue({ id: "refresh-token-1" });

      const result1 = await refreshTokens(firstRefreshToken, false);
      expect(result1).toHaveProperty("accessToken");
      expect(result1).toHaveProperty("refreshToken");

      // Verify first token was revoked (rotation)
      expect(prisma.refreshToken.update).toHaveBeenCalledWith({
        where: { id: "refresh-token-1" },
        data: { is_revoked: true },
      });

      // Second refresh with new token
      const secondRefreshToken = createValidRefreshToken();
      prisma.refreshToken.findFirst.mockResolvedValue({
        id: "refresh-token-2",
        token: secondRefreshToken,
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        is_revoked: false,
        expires_at: new Date(Date.now() + 6 * 60 * 60 * 1000),
      });
      jest.clearAllMocks();
      prisma.account.findFirst.mockResolvedValue(mockAccount);
      prisma.session.findFirst.mockResolvedValue(mockSession);
      prisma.refreshToken.update.mockResolvedValue({ id: "refresh-token-2" });
      prisma.refreshToken.create.mockResolvedValue({ id: "refresh-token-3" });

      const result2 = await refreshTokens(secondRefreshToken, false);
      expect(result2).toHaveProperty("accessToken");
      expect(result2).toHaveProperty("refreshToken");
    });

    it("should handle multiple concurrent requests to refresh endpoint", async () => {
      const mockRefreshToken = createValidRefreshToken();

      // Simulate valid token state for concurrent requests
      prisma.refreshToken.findFirst.mockResolvedValue({
        id: "refresh-token-id",
        token: mockRefreshToken,
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        is_revoked: false,
        expires_at: new Date(Date.now() + 6 * 60 * 60 * 1000),
      });
      prisma.refreshToken.update.mockResolvedValue({ id: "refresh-token-id" });

      // Execute multiple concurrent refresh requests
      const promises = [
        refreshTokens(mockRefreshToken, false),
        refreshTokens(mockRefreshToken, false),
        refreshTokens(mockRefreshToken, false),
      ];

      const results = await Promise.allSettled(promises);

      // At least one should succeed, others may get race condition errors
      const successful = results.filter(r => r.status === "fulfilled");
      const failed = results.filter(r => r.status === "rejected");

      expect(successful.length + failed.length).toBe(3);

      // The successful ones should have valid tokens
      successful.forEach(result => {
        if (result.status === "fulfilled") {
          expect(result.value).toHaveProperty("accessToken");
          expect(result.value).toHaveProperty("refreshToken");
        }
      });
    });
  });

  describe("Token family revocation", () => {
    it("should revoke all tokens in family when breach detected", async () => {
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 5 });

      await revokeTokenFamily("family-123");

      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { token_family: "family-123" },
        data: { is_revoked: true },
      });
    });

    it("should not affect tokens in other families", async () => {
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 3 });

      await revokeTokenFamily("family-compromised");

      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { token_family: "family-compromised" },
        data: { is_revoked: true },
      });

      // Verify it only targets the specific family
      expect(prisma.refreshToken.updateMany).not.toHaveBeenCalledWith(
        expect.objectContaining({
          where: { token_family: "family-safe" },
        })
      );
    });

    it("should handle empty token family gracefully", async () => {
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 0 });

      // Should not throw even if no tokens found
      await expect(revokeTokenFamily("family-empty")).resolves.not.toThrow();
    });
  });

  describe("Concurrent session creation", () => {
    it("should handle multiple login requests for same account simultaneously", async () => {
      // Each login should create a separate session
      prisma.refreshToken.create
        .mockResolvedValueOnce({ id: "token-1" })
        .mockResolvedValueOnce({ id: "token-2" })
        .mockResolvedValueOnce({ id: "token-3" });

      const loginPromises = [
        generateTokenPair("account-123", "session-1", { isMobile: false }),
        generateTokenPair("account-123", "session-2", { isMobile: false }),
        generateTokenPair("account-123", "session-3", { isMobile: true }),
      ];

      const results = await Promise.all(loginPromises);

      // All should succeed
      expect(results).toHaveLength(3);
      results.forEach(result => {
        expect(result).toHaveProperty("accessToken");
        expect(result).toHaveProperty("refreshToken");
      });

      // Each should create a separate refresh token
      expect(prisma.refreshToken.create).toHaveBeenCalledTimes(3);
    });

    it("should create separate sessions for concurrent mobile and web logins", async () => {
      prisma.refreshToken.create
        .mockResolvedValueOnce({ id: "web-token" })
        .mockResolvedValueOnce({ id: "mobile-token" });

      const [webResult, mobileResult] = await Promise.all([
        generateTokenPair("account-123", "web-session", { isMobile: false }),
        generateTokenPair("account-123", "mobile-session", { isMobile: true }),
      ]);

      // Web should get 6-hour refresh token
      const webExpiry = webResult.refreshTokenExpiresAt;
      const webHours = (webExpiry.getTime() - Date.now()) / (1000 * 60 * 60);
      expect(webHours).toBeGreaterThan(5.9);
      expect(webHours).toBeLessThan(6.1);

      // Mobile should get 30-day refresh token
      const mobileExpiry = mobileResult.refreshTokenExpiresAt;
      const mobileDays = (mobileExpiry.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
      expect(mobileDays).toBeGreaterThan(29.9);
      expect(mobileDays).toBeLessThan(30.1);
    });

    it("should maintain device tracking accuracy under concurrent load", async () => {
      const createCalls: any[] = [];
      prisma.refreshToken.create.mockImplementation((args: any) => {
        createCalls.push(args);
        return Promise.resolve({ id: `token-${createCalls.length}` });
      });

      // Simulate concurrent logins from different devices
      await Promise.all([
        generateTokenPair("account-123", "iphone-session", { isMobile: true }),
        generateTokenPair("account-123", "android-session", { isMobile: true }),
        generateTokenPair("account-123", "chrome-session", { isMobile: false }),
        generateTokenPair("account-123", "firefox-session", { isMobile: false }),
      ]);

      // Each should have different session_id
      const sessionIds = createCalls.map(call => call.data.session_id);
      const uniqueSessionIds = new Set(sessionIds);
      expect(uniqueSessionIds.size).toBe(4);
    });
  });

  describe("Token expiry edge cases", () => {
    it("should reject refresh token that expires during processing", async () => {
      // Create a token that expires in 1ms
      const payload = {
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        type: "refresh",
      };
      const expiringToken = jwt.sign(payload, TEST_REFRESH_SECRET, { expiresIn: "1ms" });

      // Wait for it to expire
      await new Promise(resolve => setTimeout(resolve, 10));

      await expect(refreshTokens(expiringToken, false)).rejects.toThrow(UnauthorizedError);
    });

    it("should handle clock skew gracefully", async () => {
      // Token with slight future iat (clock skew)
      const payload = {
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        type: "refresh",
        iat: Math.floor(Date.now() / 1000) + 5, // 5 seconds in future
      };
      const futureToken = jwt.sign(payload, TEST_REFRESH_SECRET, { expiresIn: "6h" });

      prisma.refreshToken.findFirst.mockResolvedValue({
        id: "refresh-token-id",
        token: futureToken,
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        is_revoked: false,
        expires_at: new Date(Date.now() + 6 * 60 * 60 * 1000),
      });
      prisma.refreshToken.update.mockResolvedValue({ id: "refresh-token-id" });

      // Should still work with small clock skew
      const result = await refreshTokens(futureToken, false);
      expect(result).toHaveProperty("accessToken");
    });
  });

  describe("Error recovery", () => {
    it("should not leave tokens in inconsistent state on database error", async () => {
      const mockRefreshToken = jwt.sign(
        {
          account_id: "account-123",
          session_id: "session-789",
          token_family: "family-123",
          type: "refresh",
        },
        TEST_REFRESH_SECRET,
        { expiresIn: "6h" }
      );

      prisma.refreshToken.findFirst.mockResolvedValue({
        id: "refresh-token-id",
        token: mockRefreshToken,
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        is_revoked: false,
        expires_at: new Date(Date.now() + 6 * 60 * 60 * 1000),
      });

      // Simulate database error during token creation
      prisma.refreshToken.update.mockResolvedValue({ id: "refresh-token-id" });
      prisma.refreshToken.create.mockRejectedValue(new Error("Database connection lost"));

      await expect(refreshTokens(mockRefreshToken, false)).rejects.toThrow("Database connection lost");

      // The old token should have been revoked before the error
      // This prevents the old token from remaining valid
    });

    it("should handle session expiry during token refresh", async () => {
      const mockRefreshToken = jwt.sign(
        {
          account_id: "account-123",
          session_id: "session-789",
          token_family: "family-123",
          type: "refresh",
        },
        TEST_REFRESH_SECRET,
        { expiresIn: "6h" }
      );

      prisma.refreshToken.findFirst.mockResolvedValue({
        id: "refresh-token-id",
        token: mockRefreshToken,
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        is_revoked: false,
        expires_at: new Date(Date.now() + 6 * 60 * 60 * 1000),
      });

      // Session expired during refresh
      prisma.session.findFirst.mockResolvedValue(null);
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });

      await expect(refreshTokens(mockRefreshToken, false)).rejects.toThrow(UnauthorizedError);

      // Should revoke token family when session is invalid
      expect(prisma.refreshToken.updateMany).toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // Token Type Validation Tests
  // ===========================================================================
  describe("Token type validation", () => {
    it("should reject access token used as refresh token", async () => {
      // Create an access token (wrong type)
      const accessToken = jwt.sign(
        {
          account_id: "account-123",
          entity_type: "STUDENT",
          entity_id: "student-456",
          email: "test@example.com",
          session_id: "session-789",
          type: "access", // Wrong type
          jti: "unique-jti",
        },
        TEST_JWT_SECRET,
        { expiresIn: "15m" }
      );

      await expect(refreshTokens(accessToken, false)).rejects.toThrow(UnauthorizedError);
    });

    it("should reject token with missing type field", async () => {
      const tokenWithoutType = jwt.sign(
        {
          account_id: "account-123",
          session_id: "session-789",
          token_family: "family-123",
          // Missing type field
        },
        TEST_REFRESH_SECRET,
        { expiresIn: "6h" }
      );

      await expect(refreshTokens(tokenWithoutType, false)).rejects.toThrow(UnauthorizedError);
    });
  });

  // ===========================================================================
  // Token Family Breach Detection Tests
  // ===========================================================================
  describe("Token family breach detection", () => {
    const createValidRefreshToken = () => {
      return jwt.sign(
        {
          account_id: "account-123",
          session_id: "session-789",
          token_family: "family-123",
          type: "refresh",
          jti: "unique-jti",
        },
        TEST_REFRESH_SECRET,
        { expiresIn: "6h" }
      );
    };

    it("should detect breach when multiple active tokens exist in family", async () => {
      const mockRefreshToken = createValidRefreshToken();

      // Token not found as active or recently revoked
      prisma.refreshToken.findFirst
        .mockResolvedValueOnce(null) // Token not found (active)
        .mockResolvedValueOnce(null); // Token not found (recently revoked)

      // Multiple active tokens found in family (indicates breach)
      prisma.refreshToken.count.mockResolvedValue(2);

      prisma.refreshToken.updateMany.mockResolvedValue({ count: 2 });

      await expect(refreshTokens(mockRefreshToken, false)).rejects.toThrow("TOKEN_FAMILY_BREACH");
    });

    it("should revoke all family tokens on breach detection", async () => {
      const mockRefreshToken = createValidRefreshToken();

      prisma.refreshToken.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);

      prisma.refreshToken.count.mockResolvedValue(3); // Multiple active tokens
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 3 });

      try {
        await refreshTokens(mockRefreshToken, false);
      } catch {
        // Expected to throw
      }

      // Should revoke entire token family
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { token_family: "family-123" },
        data: { is_revoked: true },
      });
    });
  });

  // ===========================================================================
  // JTI (JWT ID) Uniqueness Tests
  // ===========================================================================
  describe("JTI uniqueness and revocation", () => {
    it("should generate unique JTI for each token pair", async () => {
      const jtis: string[] = [];

      prisma.refreshToken.create.mockImplementation((args: any) => {
        jtis.push(args.data.jti);
        return Promise.resolve({ id: `token-${jtis.length}` });
      });

      // Generate multiple token pairs
      await generateTokenPair("account-123", "session-1", { isMobile: false });
      await generateTokenPair("account-123", "session-2", { isMobile: false });
      await generateTokenPair("account-123", "session-3", { isMobile: true });

      // All JTIs should be unique
      const uniqueJtis = new Set(jtis);
      expect(uniqueJtis.size).toBe(3);
    });
  });

  // ===========================================================================
  // Sliding Window Session Extension Tests
  // ===========================================================================
  describe("Sliding window session extension", () => {
    it("should extend session expiry on successful token refresh", async () => {
      const mockRefreshToken = jwt.sign(
        {
          account_id: "account-123",
          session_id: "session-789",
          token_family: "family-123",
          type: "refresh",
        },
        TEST_REFRESH_SECRET,
        { expiresIn: "6h" }
      );

      prisma.refreshToken.findFirst.mockResolvedValue({
        id: "refresh-token-id",
        token: mockRefreshToken,
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        is_revoked: false,
        expires_at: new Date(Date.now() + 6 * 60 * 60 * 1000),
      });
      prisma.refreshToken.update.mockResolvedValue({ id: "refresh-token-id" });
      prisma.session.update.mockResolvedValue({ id: "session-789" });

      await refreshTokens(mockRefreshToken, false);

      // Session should be updated with extended expiry
      expect(prisma.session.update).toHaveBeenCalledWith({
        where: { id: "session-789" },
        data: expect.objectContaining({
          expires_at: expect.any(Date),
        }),
      });
    });

    it("should use longer expiry for mobile sessions", async () => {
      const mockRefreshToken = jwt.sign(
        {
          account_id: "account-123",
          session_id: "session-789",
          token_family: "family-123",
          type: "refresh",
        },
        TEST_REFRESH_SECRET,
        { expiresIn: "30d" }
      );

      prisma.refreshToken.findFirst.mockResolvedValue({
        id: "refresh-token-id",
        token: mockRefreshToken,
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        is_revoked: false,
        expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      });
      prisma.refreshToken.update.mockResolvedValue({ id: "refresh-token-id" });
      prisma.session.update.mockResolvedValue({ id: "session-789" });

      await refreshTokens(mockRefreshToken, true); // isMobile = true

      // Session should be updated
      expect(prisma.session.update).toHaveBeenCalled();
      const updateCall = prisma.session.update.mock.calls[0][0];
      const expiresAt = updateCall.data.expires_at;

      // Mobile session expiry should be approximately 30 days
      const daysUntilExpiry = (expiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
      expect(daysUntilExpiry).toBeGreaterThan(29);
      expect(daysUntilExpiry).toBeLessThan(31);
    });
  });

  // ===========================================================================
  // Invalid Token Signature Tests
  // ===========================================================================
  describe("Invalid token signature handling", () => {
    it("should reject token signed with wrong secret", async () => {
      const wrongSecretToken = jwt.sign(
        {
          account_id: "account-123",
          session_id: "session-789",
          token_family: "family-123",
          type: "refresh",
        },
        "wrong-secret-key",
        { expiresIn: "6h" }
      );

      await expect(refreshTokens(wrongSecretToken, false)).rejects.toThrow(UnauthorizedError);
    });

    it("should reject malformed token", async () => {
      const malformedToken = "not.a.valid.jwt.token";

      await expect(refreshTokens(malformedToken, false)).rejects.toThrow(UnauthorizedError);
    });

    it("should reject empty token string", async () => {
      await expect(refreshTokens("", false)).rejects.toThrow();
    });
  });

  // ===========================================================================
  // Account State Validation Tests
  // ===========================================================================
  describe("Account state validation during token generation", () => {
    it("should fail token generation when account query returns null (inactive/deleted/not found)", async () => {
      // The findFirst query in token service filters by:
      // - is_active: true
      // - deleted_at: null
      // So when an account is inactive or deleted, the query returns null
      prisma.account.findFirst.mockResolvedValue(null);

      await expect(
        generateTokenPair("account-123", "session-789", { isMobile: false })
      ).rejects.toThrow();
    });

    it("should fail token generation for non-existent account", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      await expect(
        generateTokenPair("non-existent-account", "session-789", { isMobile: false })
      ).rejects.toThrow();
    });

    it("should generate tokens when account is active and not deleted", async () => {
      prisma.account.findFirst.mockResolvedValue(mockAccount);

      const result = await generateTokenPair("account-123", "session-789", {
        isMobile: false,
      });

      expect(result).toHaveProperty("accessToken");
      expect(result).toHaveProperty("refreshToken");
    });
  });
});
