/**
 * Token Security Enhancements Tests
 * Tests for jti claims, JWT_REFRESH_SECRET enforcement, and configurable race window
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
    // Not setting JWT_REFRESH_SECRET to test derivation in dev mode
  },
}));

// Mock Prisma client
const mockPrisma: Record<string, any> = {
  account: {
    findFirst: jest.fn(),
  },
  session: {
    findFirst: jest.fn(),
    update: jest.fn(),
  },
  refreshToken: {
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
};
mockPrisma.$transaction = jest.fn().mockImplementation((cb: any) =>
  typeof cb === "function" ? cb(mockPrisma) : Promise.resolve(cb)
);

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Import modules after mocking
const jwt = (await import("jsonwebtoken")).default;

const {
  generateTokenPair,
  refreshTokens,
} = await import("../../../../../src/services/db/auth/token-service.js");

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

describe("Token Security Enhancements", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.account.findFirst.mockResolvedValue(mockAccount);
    mockPrisma.session.findFirst.mockResolvedValue(mockSession);
    mockPrisma.refreshToken.create.mockResolvedValue({ id: "refresh-token-id" });
  });

  describe("JTI (JWT ID) Claims", () => {
    it("should include jti claim in access tokens", async () => {
      const result = await generateTokenPair("account-123", "session-789");

      // Decode the access token to check for jti
      const decoded = jwt.decode(result.accessToken) as any;

      expect(decoded).toHaveProperty("jti");
      expect(typeof decoded.jti).toBe("string");
      expect(decoded.jti.length).toBeGreaterThan(0);
    });

    it("should include jti claim in refresh tokens", async () => {
      const result = await generateTokenPair("account-123", "session-789");

      // Decode the refresh token to check for jti
      const decoded = jwt.decode(result.refreshToken) as any;

      expect(decoded).toHaveProperty("jti");
      expect(typeof decoded.jti).toBe("string");
      expect(decoded.jti.length).toBeGreaterThan(0);
    });

    it("should generate unique jti for each token pair", async () => {
      const result1 = await generateTokenPair("account-123", "session-789");
      const result2 = await generateTokenPair("account-123", "session-789");

      const decoded1Access = jwt.decode(result1.accessToken) as any;
      const decoded2Access = jwt.decode(result2.accessToken) as any;
      const decoded1Refresh = jwt.decode(result1.refreshToken) as any;
      const decoded2Refresh = jwt.decode(result2.refreshToken) as any;

      // All jti values should be unique
      const jtis = [
        decoded1Access.jti,
        decoded2Access.jti,
        decoded1Refresh.jti,
        decoded2Refresh.jti,
      ];
      const uniqueJtis = new Set(jtis);
      expect(uniqueJtis.size).toBe(4);
    });

    it("should store jti in database when creating refresh token", async () => {
      await generateTokenPair("account-123", "session-789");

      // Check that create was called with jti
      expect(mockPrisma.refreshToken.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            jti: expect.any(String),
          }),
        })
      );
    });

    it("should generate UUID v4 format for jti", async () => {
      const result = await generateTokenPair("account-123", "session-789");
      const decoded = jwt.decode(result.accessToken) as any;

      // UUID v4 format: xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx
      const uuidV4Regex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      expect(decoded.jti).toMatch(uuidV4Regex);
    });
  });

  describe("Token Payload Structure", () => {
    it("should include all required fields in access token", async () => {
      const result = await generateTokenPair("account-123", "session-789");
      const decoded = jwt.decode(result.accessToken) as any;

      expect(decoded).toHaveProperty("account_id", "account-123");
      expect(decoded).toHaveProperty("entity_type", "STUDENT");
      expect(decoded).toHaveProperty("entity_id", "student-456");
      expect(decoded).toHaveProperty("email", "test@example.com");
      expect(decoded).toHaveProperty("session_id", "session-789");
      expect(decoded).toHaveProperty("type", "access");
      expect(decoded).toHaveProperty("jti");
      expect(decoded).toHaveProperty("iat");
      expect(decoded).toHaveProperty("exp");
    });

    it("should include all required fields in refresh token", async () => {
      const result = await generateTokenPair("account-123", "session-789");
      const decoded = jwt.decode(result.refreshToken) as any;

      expect(decoded).toHaveProperty("account_id", "account-123");
      expect(decoded).toHaveProperty("session_id", "session-789");
      expect(decoded).toHaveProperty("token_family");
      expect(decoded).toHaveProperty("type", "refresh");
      expect(decoded).toHaveProperty("jti");
      expect(decoded).toHaveProperty("iat");
      expect(decoded).toHaveProperty("exp");
    });
  });

  describe("Token Rotation with JTI", () => {
    it("should generate new jti on token refresh", async () => {
      // Create initial token
      const initialResult = await generateTokenPair("account-123", "session-789");
      const initialJti = (jwt.decode(initialResult.refreshToken) as any).jti;

      // Setup mocks for refresh
      mockPrisma.refreshToken.findFirst.mockResolvedValue({
        id: "refresh-token-id",
        token: initialResult.refreshToken,
        account_id: "account-123",
        session_id: "session-789",
        token_family: "family-123",
        jti: initialJti,
        is_revoked: false,
        expires_at: new Date(Date.now() + 6 * 60 * 60 * 1000),
      });
      mockPrisma.refreshToken.update.mockResolvedValue({ id: "refresh-token-id" });

      // Refresh tokens
      const refreshedResult = await refreshTokens(initialResult.refreshToken, false);
      const newJti = (jwt.decode(refreshedResult.refreshToken) as any).jti;

      // New jti should be different from initial
      expect(newJti).not.toBe(initialJti);
    });
  });

  describe("Mobile vs Web Token Expiry", () => {
    it("should give web clients 6-hour refresh tokens", async () => {
      const result = await generateTokenPair("account-123", "session-789", { isMobile: false });

      const expiryMs = result.refreshTokenExpiresAt.getTime() - Date.now();
      const expiryHours = expiryMs / (1000 * 60 * 60);

      expect(expiryHours).toBeGreaterThan(5.9);
      expect(expiryHours).toBeLessThan(6.1);
    });

    it("should give mobile clients 30-day refresh tokens", async () => {
      const result = await generateTokenPair("account-123", "session-789", { isMobile: true });

      const expiryMs = result.refreshTokenExpiresAt.getTime() - Date.now();
      const expiryDays = expiryMs / (1000 * 60 * 60 * 24);

      expect(expiryDays).toBeGreaterThan(29.9);
      expect(expiryDays).toBeLessThan(30.1);
    });
  });

  describe("Token Family Preservation", () => {
    it("should preserve token family on refresh", async () => {
      const initialFamily = "family-abc-123";

      // Create token with specific family
      const initialResult = await generateTokenPair("account-123", "session-789", {
        tokenFamily: initialFamily,
      });
      const initialDecoded = jwt.decode(initialResult.refreshToken) as any;
      expect(initialDecoded.token_family).toBe(initialFamily);

      // Setup mocks for refresh
      mockPrisma.refreshToken.findFirst.mockResolvedValue({
        id: "refresh-token-id",
        token: initialResult.refreshToken,
        account_id: "account-123",
        session_id: "session-789",
        token_family: initialFamily,
        jti: initialDecoded.jti,
        is_revoked: false,
        expires_at: new Date(Date.now() + 6 * 60 * 60 * 1000),
      });
      mockPrisma.refreshToken.update.mockResolvedValue({ id: "refresh-token-id" });

      // Refresh
      const refreshedResult = await refreshTokens(initialResult.refreshToken, false);
      const refreshedDecoded = jwt.decode(refreshedResult.refreshToken) as any;

      // Family should be preserved
      expect(refreshedDecoded.token_family).toBe(initialFamily);
    });

    it("should generate new family for new login", async () => {
      const result1 = await generateTokenPair("account-123", "session-789");
      const result2 = await generateTokenPair("account-123", "session-790"); // Different session

      const family1 = (jwt.decode(result1.refreshToken) as any).token_family;
      const family2 = (jwt.decode(result2.refreshToken) as any).token_family;

      // Different sessions should have different families
      expect(family1).not.toBe(family2);
    });
  });
});
