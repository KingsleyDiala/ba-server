/**
 * Security Logging Enhancements Tests
 * Tests for new audit actions: TOKEN_REFRESH_SUCCESS, 2FA verification logging
 */

import { jest } from "@jest/globals";
import type { Request } from "express";

// Mock logger
jest.unstable_mockModule("../../../../../src/utils/logger.js", () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

// Mock session service
const mockCreateAuditLogService = jest.fn().mockResolvedValue(undefined);
jest.unstable_mockModule("../../../../../src/services/db/auth/session-service.js", () => ({
  createAuditLogService: mockCreateAuditLogService,
  extractDeviceInfo: jest.fn().mockReturnValue({
    device: "Desktop",
    browser: "Chrome",
    os: "macOS",
  }),
  extractLocationInfo: jest.fn().mockReturnValue({
    city: "Berlin",
    country: "Germany",
  }),
}));

// Mock device-id utils
jest.unstable_mockModule("../../../../../src/utils/device-id.js", () => ({
  generateDeviceIdFromRequest: jest.fn().mockReturnValue("test-device-id"),
  extractIpAddress: jest.fn().mockReturnValue("192.168.1.1"),
  extractUserAgent: jest.fn().mockReturnValue("Mozilla/5.0 Test"),
}));

// Import after mocking
const {
  AUDIT_ACTIONS,
  logTokenRefreshSuccess,
  logTokenRefreshFailed,
  logTwoFactorVerified,
} = await import("../../../../../src/services/db/auth/security-logging-service.js");

const { logger } = await import("../../../../../src/utils/logger.js");

// Create mock request
const createMockRequest = (): Request => ({
  ip: "192.168.1.1",
  get: jest.fn().mockImplementation((header: string) => {
    if (header === "User-Agent") return "Mozilla/5.0 Test";
    return undefined;
  }),
  headers: {
    "user-agent": "Mozilla/5.0 Test",
  },
} as unknown as Request);

describe("Security Logging Enhancements", () => {
  // Save original NODE_ENV
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    jest.clearAllMocks();
    // Set NODE_ENV to development to allow security logging to execute
    process.env.NODE_ENV = "development";
  });

  afterEach(() => {
    // Restore original NODE_ENV
    process.env.NODE_ENV = originalNodeEnv;
  });

  describe("AUDIT_ACTIONS", () => {
    it("should include TOKEN_REFRESH_SUCCESS action", () => {
      expect(AUDIT_ACTIONS).toHaveProperty("TOKEN_REFRESH_SUCCESS");
      expect(AUDIT_ACTIONS.TOKEN_REFRESH_SUCCESS).toBe("TOKEN_REFRESH_SUCCESS");
    });

    it("should include TOKEN_REFRESH_FAILED action", () => {
      expect(AUDIT_ACTIONS).toHaveProperty("TOKEN_REFRESH_FAILED");
      expect(AUDIT_ACTIONS.TOKEN_REFRESH_FAILED).toBe("TOKEN_REFRESH_FAILED");
    });

    it("should include TWO_FACTOR_VERIFIED action", () => {
      expect(AUDIT_ACTIONS).toHaveProperty("TWO_FACTOR_VERIFIED");
      expect(AUDIT_ACTIONS.TWO_FACTOR_VERIFIED).toBe("TWO_FACTOR_VERIFIED");
    });

    it("should include TWO_FACTOR_BACKUP_CODE_USED action", () => {
      expect(AUDIT_ACTIONS).toHaveProperty("TWO_FACTOR_BACKUP_CODE_USED");
      expect(AUDIT_ACTIONS.TWO_FACTOR_BACKUP_CODE_USED).toBe("TWO_FACTOR_BACKUP_CODE_USED");
    });

    it("should include TWO_FACTOR_EMAIL_VERIFIED action", () => {
      expect(AUDIT_ACTIONS).toHaveProperty("TWO_FACTOR_EMAIL_VERIFIED");
      expect(AUDIT_ACTIONS.TWO_FACTOR_EMAIL_VERIFIED).toBe("TWO_FACTOR_EMAIL_VERIFIED");
    });
  });

  describe("logTokenRefreshSuccess()", () => {
    it("should log successful token refresh with all details", async () => {
      const req = createMockRequest();
      const accountId = "account-123";
      const tokenFamily = "family-456";
      const sessionId = "session-789";

      await logTokenRefreshSuccess(req, accountId, tokenFamily, sessionId);

      expect(mockCreateAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: accountId,
          action: AUDIT_ACTIONS.TOKEN_REFRESH_SUCCESS,
          entity: "RefreshToken",
          entity_id: sessionId,
          ip_address: "192.168.1.1",
          user_agent: "Mozilla/5.0 Test",
          new_values: expect.objectContaining({
            token_family: tokenFamily,
            timestamp: expect.any(String),
          }),
        })
      );
    });

    it("should not log debug message (disabled to reduce console noise)", async () => {
      const req = createMockRequest();

      await logTokenRefreshSuccess(req, "account-123", "family-456", "session-789");

      // Debug logging was intentionally disabled to reduce console noise
      // Audit log still captures this event via createAuditLogService
      expect(logger.debug).not.toHaveBeenCalled();
    });

    it("should handle errors gracefully", async () => {
      const req = createMockRequest();
      mockCreateAuditLogService.mockRejectedValueOnce(new Error("Database error"));

      // Should not throw
      await expect(
        logTokenRefreshSuccess(req, "account-123", "family-456", "session-789")
      ).resolves.not.toThrow();

      expect(logger.error).toHaveBeenCalledWith(
        "Failed to log token refresh success",
        expect.any(Object)
      );
    });
  });

  describe("logTokenRefreshFailed()", () => {
    it("should log failed token refresh with error details", async () => {
      const req = createMockRequest();
      const error = "Invalid refresh token";
      const accountId = "account-123";

      await logTokenRefreshFailed(req, error, accountId);

      expect(mockCreateAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: accountId,
          action: AUDIT_ACTIONS.TOKEN_REFRESH_FAILED,
          entity: "RefreshToken",
          ip_address: "192.168.1.1",
          user_agent: "Mozilla/5.0 Test",
          new_values: expect.objectContaining({
            error,
            timestamp: expect.any(String),
          }),
        })
      );
    });

    it("should use UNKNOWN for missing accountId", async () => {
      const req = createMockRequest();

      await logTokenRefreshFailed(req, "Token expired", undefined);

      expect(mockCreateAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: "UNKNOWN",
        })
      );
    });

    it("should log warning on failure", async () => {
      const req = createMockRequest();

      await logTokenRefreshFailed(req, "Invalid token", "account-123");

      expect(logger.warn).toHaveBeenCalledWith(
        "Token refresh failed",
        expect.objectContaining({
          ip: "192.168.1.1",
          error: "Invalid token",
          accountId: "account-123",
        })
      );
    });
  });

  describe("logTwoFactorVerified()", () => {
    it("should log TOTP verification with correct action", async () => {
      const req = createMockRequest();

      await logTwoFactorVerified(req, "account-123", "totp");

      expect(mockCreateAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: "account-123",
          action: AUDIT_ACTIONS.TWO_FACTOR_VERIFIED,
          entity: "TwoFactorAuth",
          entity_id: "account-123",
          new_values: expect.objectContaining({
            method: "totp",
          }),
        })
      );
    });

    it("should log backup code usage with specific action", async () => {
      const req = createMockRequest();

      await logTwoFactorVerified(req, "account-123", "backup_code");

      expect(mockCreateAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: AUDIT_ACTIONS.TWO_FACTOR_BACKUP_CODE_USED,
          new_values: expect.objectContaining({
            method: "backup_code",
          }),
        })
      );
    });

    it("should log email OTP verification with specific action", async () => {
      const req = createMockRequest();

      await logTwoFactorVerified(req, "account-123", "email");

      expect(mockCreateAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: AUDIT_ACTIONS.TWO_FACTOR_EMAIL_VERIFIED,
          new_values: expect.objectContaining({
            method: "email",
          }),
        })
      );
    });

    it("should log info message on successful 2FA verification", async () => {
      const req = createMockRequest();

      await logTwoFactorVerified(req, "account-123", "totp");

      expect(logger.info).toHaveBeenCalledWith(
        "2FA verification successful",
        expect.objectContaining({
          accountId: "account-123",
          method: "totp",
        })
      );
    });

    it("should include timestamp in audit log", async () => {
      const req = createMockRequest();
      const before = Date.now();

      await logTwoFactorVerified(req, "account-123", "totp");

      const after = Date.now();
      const callArgs = mockCreateAuditLogService.mock.calls[0][0];
      const timestamp = new Date(callArgs.new_values.timestamp).getTime();

      expect(timestamp).toBeGreaterThanOrEqual(before);
      expect(timestamp).toBeLessThanOrEqual(after);
    });

    it("should handle errors gracefully", async () => {
      const req = createMockRequest();
      mockCreateAuditLogService.mockRejectedValueOnce(new Error("Database error"));

      // Should not throw
      await expect(logTwoFactorVerified(req, "account-123", "totp")).resolves.not.toThrow();

      expect(logger.error).toHaveBeenCalledWith(
        "Failed to log 2FA verification",
        expect.any(Object)
      );
    });
  });

  describe("Audit Action Type Safety", () => {
    it("should have all expected login-related actions", () => {
      const expectedActions = [
        "LOGIN_SUCCESS",
        "LOGIN_FAILED",
        "LOGIN_FAILED_2FA",
        "LOGIN_FAILED_BACKUP",
        "ACCOUNT_LOCKED",
        "ACCOUNT_UNLOCKED",
        "RATE_LIMIT_EXCEEDED",
        "NEW_DEVICE_LOGIN",
        "NEW_LOCATION_LOGIN",
        "TOKEN_REFRESH_SUCCESS",
        "TOKEN_REFRESH_FAILED",
        "LOGOUT_SUCCESS",
        "LOGOUT_OTHER_DEVICES",
        "TWO_FACTOR_VERIFIED",
        "TWO_FACTOR_BACKUP_CODE_USED",
        "TWO_FACTOR_EMAIL_VERIFIED",
      ];

      expectedActions.forEach(action => {
        expect(AUDIT_ACTIONS).toHaveProperty(action);
      });
    });

    it("should have unique action values", () => {
      const actionValues = Object.values(AUDIT_ACTIONS);
      const uniqueValues = new Set(actionValues);
      expect(uniqueValues.size).toBe(actionValues.length);
    });
  });
});
