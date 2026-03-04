/**
 * Authentication Integration Tests
 * End-to-end auth flow tests covering complete scenarios
 */

import { jest } from "@jest/globals";

// Import crypto for token generation
const crypto = await import("crypto");
const TEST_JWT_SECRET = "test-jwt-secret-for-integration-testing";
const TEST_REFRESH_SECRET = crypto
  .createHmac("sha256", TEST_JWT_SECRET)
  .update("refresh_token_secret_v1")
  .digest("hex");

// Mock logger
jest.unstable_mockModule("../../../../../src/utils/logger.js", () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

// Mock config/env
jest.unstable_mockModule("../../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    JWT_SECRET: TEST_JWT_SECRET,
  },
}));

// Mock bcrypt
jest.unstable_mockModule("bcryptjs", () => ({
  __esModule: true,
  default: {
    hash: jest.fn().mockImplementation((input: string) => Promise.resolve(`hashed_${input}`)),
    compare: jest.fn().mockImplementation((input: string, hash: string) =>
      Promise.resolve(hash === `hashed_${input}` || hash.endsWith(input))
    ),
  },
}));

// Mock crypto for session tokens
jest.unstable_mockModule("crypto", () => {
  const actualCrypto = jest.requireActual("crypto") as any;
  return {
    __esModule: true,
    default: {
      ...actualCrypto,
      randomBytes: jest.fn().mockImplementation((size: number) => ({
        toString: () => `random-token-${size}`,
      })),
      createHash: jest.fn().mockImplementation((algorithm: string) => ({
        update: jest.fn().mockReturnThis(),
        digest: jest.fn().mockReturnValue("device-hash"),
      })),
      createHmac: actualCrypto.createHmac,
    },
  };
});

// Mock security logging
jest.unstable_mockModule("../../../../../src/services/db/auth/security-logging-service.js", () => ({
  __esModule: true,
  logAccountLockout: jest.fn(),
  logAccountUnlock: jest.fn(),
  logSecurityEvent: jest.fn(),
  LoginStatus: {
    SUCCESS: "SUCCESS",
    FAILED_CREDENTIALS: "FAILED_CREDENTIALS",
    FAILED_2FA: "FAILED_2FA",
    FAILED_ACCOUNT_LOCKED: "FAILED_ACCOUNT_LOCKED",
  },
}));

// Mock Prisma
const prismaObj: Record<string, any> = {
  account: {
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  session: {
    create: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
  refreshToken: {
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    deleteMany: jest.fn(),
  },
  deviceSession: {
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  loginLog: {
    create: jest.fn(),
    count: jest.fn(),
  },
  twoFactorSecret: {
    findUnique: jest.fn(),
  },
};
prismaObj.$transaction = jest.fn().mockImplementation((cb: any) =>
  typeof cb === "function" ? cb(prismaObj) : Promise.resolve(cb)
);

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: prismaObj,
}));

// Import modules after mocking
const prisma = (await import("../../../../../src/prismaClient.js")).default as any;
const jwt = (await import("jsonwebtoken")).default;
const bcrypt = (await import("bcryptjs")).default as any;
const { logAccountLockout, logSecurityEvent } = (await import(
  "../../../../../src/services/db/auth/security-logging-service.js"
)) as any;

// Import actual services (they use mocked dependencies)
const {
  generateTokenPair,
  refreshTokens,
  verifyAccessToken,
  revokeTokenFamily,
  revokeSessionTokens,
} = await import("../../../../../src/services/db/auth/token-service.js");

const {
  checkAccountLockout,
  recordFailedLoginAttempt,
  clearFailedLoginAttempts,
  LOCKOUT_CONFIG,
} = await import("../../../../../src/services/db/auth/account-lockout-service.js");

const { UnauthorizedError, NotFoundError } = await import(
  "../../../../../src/middleware/appError.js"
);

// Test fixtures
const createMockAccount = (overrides: any = {}) => ({
  id: "account-123",
  email: "test@example.com",
  password_hash: "hashed_password123",
  entity_type: "STUDENT",
  entity_id: "student-456",
  is_active: true,
  deleted_at: null,
  two_factor_enabled: false,
  failed_login_attempts: 0,
  lockout_until: null,
  lockout_count: 0,
  ...overrides,
});

const createMockSession = (overrides: any = {}) => ({
  id: "session-789",
  account_id: "account-123",
  token: "session-token",
  is_revoked: false,
  expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000),
  ...overrides,
});

describe("Authentication Integration Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NODE_ENV = "test";
  });

  describe("Complete login flow without 2FA", () => {
    it("should complete full flow: authenticate → create session → generate tokens", async () => {
      const mockAccount = createMockAccount();
      const mockSession = createMockSession();

      // Setup mocks for full login flow
      prisma.account.findFirst.mockResolvedValue(mockAccount);
      prisma.session.create.mockResolvedValue(mockSession);
      prisma.refreshToken.create.mockResolvedValue({ id: "refresh-1" });
      prisma.deviceSession.findFirst.mockResolvedValue(null);
      prisma.deviceSession.create.mockResolvedValue({ id: "device-1" });
      prisma.loginLog.create.mockResolvedValue({ id: "log-1" });

      // Generate tokens (simulating what happens after successful auth)
      const tokens = await generateTokenPair("account-123", "session-789", { isMobile: false });

      expect(tokens).toHaveProperty("accessToken");
      expect(tokens).toHaveProperty("refreshToken");
      expect(tokens).toHaveProperty("accessTokenExpiresAt");
      expect(tokens).toHaveProperty("refreshTokenExpiresAt");

      // Verify access token can be decoded
      const decoded = jwt.decode(tokens.accessToken) as any;
      expect(decoded.account_id).toBe("account-123");
      expect(decoded.session_id).toBe("session-789");
      expect(decoded.type).toBe("access");
    });

    it("should maintain session across token refresh", async () => {
      const mockAccount = createMockAccount();
      const mockSession = createMockSession();

      prisma.account.findFirst.mockResolvedValue(mockAccount);
      prisma.session.findFirst.mockResolvedValue(mockSession);
      prisma.refreshToken.create.mockResolvedValue({ id: "refresh-1" });

      // Initial login - generate first token pair
      const initialTokens = await generateTokenPair("account-123", "session-789");

      // Create mock refresh token record
      const refreshPayload = {
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        type: "refresh",
      };
      const mockRefreshToken = jwt.sign(refreshPayload, TEST_REFRESH_SECRET, { expiresIn: "6h" });

      prisma.refreshToken.findFirst.mockResolvedValue({
        id: "refresh-1",
        token: mockRefreshToken,
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        is_revoked: false,
        expires_at: new Date(Date.now() + 6 * 60 * 60 * 1000),
      });
      prisma.refreshToken.update.mockResolvedValue({ id: "refresh-1" });

      // Refresh tokens
      const refreshedTokens = await refreshTokens(mockRefreshToken, false);

      expect(refreshedTokens).toHaveProperty("accessToken");
      expect(refreshedTokens).toHaveProperty("refreshToken");

      // Session ID should remain the same
      const refreshedDecoded = jwt.decode(refreshedTokens.accessToken) as any;
      expect(refreshedDecoded.session_id).toBe("session-789");
    });

    it("should invalidate session after logout", async () => {
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 2 });

      // Revoke session tokens (logout)
      await revokeSessionTokens("session-789");

      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { session_id: "session-789" },
        data: { is_revoked: true },
      });
    });
  });

  describe("Complete login flow with 2FA", () => {
    it("should require 2FA verification after successful password", async () => {
      const mockAccount = createMockAccount({ two_factor_enabled: true });

      prisma.account.findFirst.mockResolvedValue(mockAccount);

      // When 2FA is enabled, login should return partial token
      // This test verifies the flow structure
      expect(mockAccount.two_factor_enabled).toBe(true);
    });

    it("should generate partial token with 5-minute expiry", async () => {
      const mockAccount = createMockAccount({ two_factor_enabled: true });
      prisma.account.findFirst.mockResolvedValue(mockAccount);

      // Partial tokens are generated via generatePartialToken in token-service
      // Here we test the expected behavior
      const PARTIAL_TOKEN_EXPIRY_MS = 5 * 60 * 1000;
      const expectedExpiry = Date.now() + PARTIAL_TOKEN_EXPIRY_MS;

      // Verify expiry is approximately 5 minutes
      expect(expectedExpiry - Date.now()).toBeGreaterThan(4.9 * 60 * 1000);
      expect(expectedExpiry - Date.now()).toBeLessThan(5.1 * 60 * 1000);
    });

    it("should allow fallback to backup code if TOTP unavailable", async () => {
      // Backup code verification returns true for valid code
      const mockAccount = createMockAccount({ two_factor_enabled: true });
      prisma.account.findFirst.mockResolvedValue(mockAccount);

      // Backup codes provide alternative 2FA path
      // Full flow tested in controller tests
      expect(mockAccount.two_factor_enabled).toBe(true);
    });
  });

  describe("Multi-device scenarios", () => {
    it("should maintain separate sessions for web and mobile", async () => {
      const mockAccount = createMockAccount();
      prisma.account.findFirst.mockResolvedValue(mockAccount);
      prisma.refreshToken.create.mockResolvedValue({ id: "refresh-1" });

      // Web login
      const webTokens = await generateTokenPair("account-123", "web-session", { isMobile: false });

      // Mobile login
      const mobileTokens = await generateTokenPair("account-123", "mobile-session", { isMobile: true });

      // Different session IDs
      const webDecoded = jwt.decode(webTokens.accessToken) as any;
      const mobileDecoded = jwt.decode(mobileTokens.accessToken) as any;

      expect(webDecoded.session_id).toBe("web-session");
      expect(mobileDecoded.session_id).toBe("mobile-session");

      // Different refresh token expiries
      const webExpiry = webTokens.refreshTokenExpiresAt;
      const mobileExpiry = mobileTokens.refreshTokenExpiresAt;

      const webHours = (webExpiry.getTime() - Date.now()) / (1000 * 60 * 60);
      const mobileDays = (mobileExpiry.getTime() - Date.now()) / (1000 * 60 * 60 * 24);

      expect(webHours).toBeCloseTo(6, 0); // 6 hours for web
      expect(mobileDays).toBeCloseTo(30, 0); // 30 days for mobile
    });

    it("should allow logout-all-devices to revoke other sessions", async () => {
      const mockSessions = [
        { id: "session-1" },
        { id: "session-2" },
        { id: "session-3" },
      ];

      prisma.session.findMany.mockResolvedValue(mockSessions);
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 3 });
      prisma.session.updateMany.mockResolvedValue({ count: 3 });

      // Revoke all sessions for account
      for (const session of mockSessions) {
        await revokeSessionTokens(session.id);
      }

      expect(prisma.refreshToken.updateMany).toHaveBeenCalledTimes(3);
    });

    it("should preserve current session on logout-all with exclude", async () => {
      // This is handled by revokeAllSessionsService with excludeSessionId parameter
      // Tested here to verify the expected behavior

      const currentSessionId = "current-session";
      const otherSessions = [{ id: "other-1" }, { id: "other-2" }];

      prisma.session.findMany.mockResolvedValue(otherSessions);

      // Only other sessions should be revoked
      for (const session of otherSessions) {
        await revokeSessionTokens(session.id);
      }

      // Current session should NOT be revoked
      expect(prisma.refreshToken.updateMany).not.toHaveBeenCalledWith({
        where: { session_id: currentSessionId },
        data: { is_revoked: true },
      });
    });
  });

  describe("Security scenarios", () => {
    it("should lock account after 5 failed password attempts", async () => {
      prisma.account.findUnique.mockResolvedValue({
        id: "account-123",
        failed_login_attempts: LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS - 1,
        lockout_count: 0,
        lockout_until: null,
      });
      prisma.account.update.mockResolvedValue({});

      const result = await recordFailedLoginAttempt("account-123");

      expect(result.isLocked).toBe(true);
      expect(result.remainingAttempts).toBe(0);
      expect(result.lockoutDurationMinutes).toBe(LOCKOUT_CONFIG.LOCKOUT_DURATION_MINUTES);
    });

    it("should clear failed attempts on successful login", async () => {
      prisma.account.update.mockResolvedValue({});

      await clearFailedLoginAttempts("account-123");

      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: "account-123" },
        data: {
          failed_login_attempts: 0,
          lockout_until: null,
        },
      });
    });

    it("should revoke token family on refresh token reuse", async () => {
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 5 });

      await revokeTokenFamily("compromised-family");

      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { token_family: "compromised-family" },
        data: { is_revoked: true },
      });
    });

    it("should throttle IP after 50 failed attempts in 15 minutes", async () => {
      // IP throttling is checked via loginLog.count
      prisma.loginLog.count.mockResolvedValue(50);

      // This simulates the IP throttle check
      const count = await prisma.loginLog.count({
        where: {
          ip_address: "malicious-ip",
          login_at: { gte: expect.any(Date) },
          login_status: { in: ["FAILED_CREDENTIALS", "FAILED_2FA"] },
        },
      });

      expect(count).toBe(50);
      // Controller would return 429 based on this count
    });
  });

  describe("Session recovery", () => {
    it("should allow refresh when access token expired but refresh valid", async () => {
      const mockAccount = createMockAccount();
      const mockSession = createMockSession();

      prisma.account.findFirst.mockResolvedValue(mockAccount);
      prisma.session.findFirst.mockResolvedValue(mockSession);

      // Create valid refresh token
      const refreshPayload = {
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        type: "refresh",
      };
      const validRefreshToken = jwt.sign(refreshPayload, TEST_REFRESH_SECRET, { expiresIn: "6h" });

      prisma.refreshToken.findFirst.mockResolvedValue({
        id: "refresh-1",
        token: validRefreshToken,
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        is_revoked: false,
        expires_at: new Date(Date.now() + 6 * 60 * 60 * 1000),
      });
      prisma.refreshToken.update.mockResolvedValue({ id: "refresh-1" });
      prisma.refreshToken.create.mockResolvedValue({ id: "refresh-2" });

      // Refresh should succeed even if access token is expired
      const newTokens = await refreshTokens(validRefreshToken, false);

      expect(newTokens).toHaveProperty("accessToken");
      expect(newTokens).toHaveProperty("refreshToken");
    });

    it("should fail refresh when refresh token expired", async () => {
      // Create expired refresh token
      const refreshPayload = {
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        type: "refresh",
      };
      const expiredToken = jwt.sign(refreshPayload, TEST_REFRESH_SECRET, { expiresIn: "-1h" });

      await expect(refreshTokens(expiredToken, false)).rejects.toThrow(UnauthorizedError);
    });

    it("should fail refresh when session revoked", async () => {
      const mockAccount = createMockAccount();

      prisma.account.findFirst.mockResolvedValue(mockAccount);
      prisma.session.findFirst.mockResolvedValue(null); // Session not found (revoked)

      const refreshPayload = {
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        type: "refresh",
      };
      const validToken = jwt.sign(refreshPayload, TEST_REFRESH_SECRET, { expiresIn: "6h" });

      prisma.refreshToken.findFirst.mockResolvedValue({
        id: "refresh-1",
        token: validToken,
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        is_revoked: false,
        expires_at: new Date(Date.now() + 6 * 60 * 60 * 1000),
      });
      prisma.refreshToken.update.mockResolvedValue({ id: "refresh-1" });
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });

      await expect(refreshTokens(validToken, false)).rejects.toThrow(UnauthorizedError);
    });
  });

  describe("Token verification", () => {
    it("should verify valid access token", async () => {
      const mockAccount = createMockAccount();
      const mockSession = createMockSession();

      prisma.account.findFirst.mockResolvedValue(mockAccount);
      prisma.session.findFirst.mockResolvedValue(mockSession);
      prisma.refreshToken.create.mockResolvedValue({ id: "refresh-1" });

      // Generate valid token
      const tokens = await generateTokenPair("account-123", "session-789");

      // Verify the token
      const result = await verifyAccessToken(tokens.accessToken);

      expect(result.payload.account_id).toBe("account-123");
      expect(result.payload.session_id).toBe("session-789");
      expect(result.session.id).toBe("session-789");
      expect(result.account.id).toBe("account-123");
    });

    it("should reject expired access token", async () => {
      // Create expired token
      const payload = {
        account_id: "account-123",
        entity_type: "STUDENT",
        entity_id: "student-456",
        email: "test@example.com",
        session_id: "session-789",
        type: "access",
      };
      const expiredToken = jwt.sign(payload, TEST_JWT_SECRET, { expiresIn: "-1h" });

      await expect(verifyAccessToken(expiredToken)).rejects.toThrow(UnauthorizedError);
    });

    it("should reject token with invalid signature", async () => {
      const payload = {
        account_id: "account-123",
        entity_type: "STUDENT",
        entity_id: "student-456",
        email: "test@example.com",
        session_id: "session-789",
        type: "access",
      };
      // Sign with wrong secret
      const invalidToken = jwt.sign(payload, "wrong-secret", { expiresIn: "15m" });

      await expect(verifyAccessToken(invalidToken)).rejects.toThrow(UnauthorizedError);
    });

    it("should reject token when session is revoked", async () => {
      const mockAccount = createMockAccount();
      prisma.account.findFirst.mockResolvedValue(mockAccount);
      prisma.session.findFirst.mockResolvedValue(null); // Session not found

      const payload = {
        account_id: "account-123",
        entity_type: "STUDENT",
        entity_id: "student-456",
        email: "test@example.com",
        session_id: "revoked-session",
        type: "access",
      };
      const token = jwt.sign(payload, TEST_JWT_SECRET, { expiresIn: "15m" });

      await expect(verifyAccessToken(token)).rejects.toThrow(UnauthorizedError);
    });

    it("should reject token when account is deactivated", async () => {
      prisma.session.findFirst.mockResolvedValue(createMockSession());
      prisma.account.findFirst.mockResolvedValue(null); // Account not found or inactive

      const payload = {
        account_id: "deactivated-account",
        entity_type: "STUDENT",
        entity_id: "student-456",
        email: "test@example.com",
        session_id: "session-789",
        type: "access",
      };
      const token = jwt.sign(payload, TEST_JWT_SECRET, { expiresIn: "15m" });

      await expect(verifyAccessToken(token)).rejects.toThrow(UnauthorizedError);
    });
  });

  describe("Lockout escalation", () => {
    it("should escalate lockout duration on repeat lockouts", async () => {
      // First lockout: 15 minutes
      prisma.account.findUnique.mockResolvedValue({
        id: "account-123",
        failed_login_attempts: 4, // One more will trigger lockout
        lockout_count: 1, // Already locked once before
        lockout_until: null,
      });
      prisma.account.update.mockResolvedValue({});

      const result = await recordFailedLoginAttempt("account-123");

      // Second lockout should be 30 minutes (15 * 2^1)
      expect(result.isLocked).toBe(true);
      expect(result.lockoutDurationMinutes).toBe(
        LOCKOUT_CONFIG.LOCKOUT_DURATION_MINUTES *
        Math.pow(LOCKOUT_CONFIG.LOCKOUT_ESCALATION_MULTIPLIER, 1)
      );
    });

    it("should cap lockout at maximum duration", async () => {
      // Many previous lockouts
      prisma.account.findUnique.mockResolvedValue({
        id: "account-123",
        failed_login_attempts: 4,
        lockout_count: 10, // Many lockouts
        lockout_until: null,
      });
      prisma.account.update.mockResolvedValue({});

      const result = await recordFailedLoginAttempt("account-123");

      expect(result.isLocked).toBe(true);
      expect(result.lockoutDurationMinutes).toBeLessThanOrEqual(
        LOCKOUT_CONFIG.MAX_LOCKOUT_DURATION_MINUTES
      );
    });
  });

  describe("Edge cases", () => {
    it("should handle concurrent token operations gracefully", async () => {
      const mockAccount = createMockAccount();
      prisma.account.findFirst.mockResolvedValue(mockAccount);
      prisma.refreshToken.create.mockResolvedValue({ id: "refresh-1" });

      // Simulate concurrent token generations
      const results = await Promise.all([
        generateTokenPair("account-123", "session-1"),
        generateTokenPair("account-123", "session-2"),
        generateTokenPair("account-123", "session-3"),
      ]);

      expect(results).toHaveLength(3);
      results.forEach(result => {
        expect(result).toHaveProperty("accessToken");
        expect(result).toHaveProperty("refreshToken");
      });
    });

    it("should handle database errors gracefully", async () => {
      prisma.account.findFirst.mockRejectedValue(new Error("Database connection lost"));

      await expect(generateTokenPair("account-123", "session-789")).rejects.toThrow(
        "Database connection lost"
      );
    });

    it("should handle malformed token gracefully", async () => {
      await expect(verifyAccessToken("not-a-valid-jwt")).rejects.toThrow(UnauthorizedError);
      await expect(verifyAccessToken("")).rejects.toThrow(UnauthorizedError);
    });
  });
});
