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

// Mock sendGrid
jest.unstable_mockModule("../../../../../src/utils/sendGrid.js", () => ({
  sendNewDeviceLoginEmail: jest.fn(),
}));

// Mock device-id utilities
jest.unstable_mockModule("../../../../../src/utils/device-id.js", () => ({
  generateDeviceIdFromRequest: jest.fn(),
  extractIpAddress: jest.fn(),
  extractUserAgent: jest.fn(),
}));

// Mock session service
jest.unstable_mockModule("../../../../../src/services/db/auth/session-service.js", () => ({
  createAuditLogService: jest.fn(),
  createLoginLogService: jest.fn(),
  extractDeviceInfo: jest.fn(),
  extractLocationInfo: jest.fn(),
}));

// Mock Prisma client
jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    deviceSession: {
      findFirst: jest.fn(),
    },
    loginLog: {
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    notification: {
      create: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
  },
}));

// Import modules after mocking
const prisma = (await import("../../../../../src/prismaClient.js")).default as any;
const { logger } = (await import("../../../../../src/utils/logger.js")) as any;
const { sendNewDeviceLoginEmail } = (await import("../../../../../src/utils/sendGrid.js")) as any;
const { generateDeviceIdFromRequest, extractIpAddress, extractUserAgent } = (await import(
  "../../../../../src/utils/device-id.js"
)) as any;
const { createAuditLogService, extractDeviceInfo, extractLocationInfo } = (await import(
  "../../../../../src/services/db/auth/session-service.js"
)) as any;

const {
  detectLoginAnomalies,
  logSecurityEvent,
  logAccountLockout,
  logAccountUnlock,
  logRateLimitExceeded,
  logTokenRefreshFailed,
  AUDIT_ACTIONS,
} = await import("../../../../../src/services/db/auth/security-logging-service.js");

describe("Security Logging Service Tests", () => {
  const mockRequest = {
    ip: "192.168.1.100",
    connection: { remoteAddress: "192.168.1.100" },
    get: jest.fn().mockReturnValue("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"),
    originalUrl: "/api/v1/accounts/login",
    method: "POST",
  } as any;

  // Save original NODE_ENV
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    jest.clearAllMocks();
    // Set NODE_ENV to development to allow security logging to execute
    process.env.NODE_ENV = "development";

    // Default mock implementations
    extractIpAddress.mockReturnValue("192.168.1.100");
    extractUserAgent.mockReturnValue(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
    );
    generateDeviceIdFromRequest.mockReturnValue("device-hash-123");
    extractDeviceInfo.mockReturnValue({
      device: "Desktop",
      browser: "Chrome 120",
      os: "Windows 10",
    });
    extractLocationInfo.mockReturnValue({
      city: "Berlin",
      country: "DE",
    });
    createAuditLogService.mockResolvedValue({});
    prisma.loginLog.create.mockResolvedValue({});
    prisma.notification.create.mockResolvedValue({});
    sendNewDeviceLoginEmail.mockResolvedValue({ status: "sent" });
  });

  afterEach(() => {
    // Restore original NODE_ENV
    process.env.NODE_ENV = originalNodeEnv;
  });

  describe("AUDIT_ACTIONS", () => {
    it("should have all required audit action constants", () => {
      expect(AUDIT_ACTIONS).toHaveProperty("LOGIN_SUCCESS");
      expect(AUDIT_ACTIONS).toHaveProperty("LOGIN_FAILED");
      expect(AUDIT_ACTIONS).toHaveProperty("LOGIN_FAILED_2FA");
      expect(AUDIT_ACTIONS).toHaveProperty("LOGIN_FAILED_BACKUP");
      expect(AUDIT_ACTIONS).toHaveProperty("ACCOUNT_LOCKED");
      expect(AUDIT_ACTIONS).toHaveProperty("ACCOUNT_UNLOCKED");
      expect(AUDIT_ACTIONS).toHaveProperty("RATE_LIMIT_EXCEEDED");
      expect(AUDIT_ACTIONS).toHaveProperty("NEW_DEVICE_LOGIN");
      expect(AUDIT_ACTIONS).toHaveProperty("NEW_LOCATION_LOGIN");
      expect(AUDIT_ACTIONS).toHaveProperty("TOKEN_REFRESH_FAILED");
    });
  });

  describe("detectLoginAnomalies", () => {
    it("should detect new device when no existing device session", async () => {
      prisma.deviceSession.findFirst.mockResolvedValue(null);
      prisma.loginLog.findFirst.mockResolvedValue({ id: "log-1" }); // Existing location

      const result = await detectLoginAnomalies("account-1", "device-hash-123", "Berlin", "DE");

      expect(result).toEqual({
        isNewDevice: true,
        isNewLocation: false,
      });

      expect(prisma.deviceSession.findFirst).toHaveBeenCalledWith({
        where: { account_id: "account-1", device_id: "device-hash-123" },
      });
    });

    it("should detect known device when existing device session exists", async () => {
      prisma.deviceSession.findFirst.mockResolvedValue({ id: "session-1" });
      prisma.loginLog.findFirst.mockResolvedValue({ id: "log-1" });

      const result = await detectLoginAnomalies("account-1", "device-hash-123", "Berlin", "DE");

      expect(result).toEqual({
        isNewDevice: false,
        isNewLocation: false,
      });
    });

    it("should detect new location when no previous successful login from that location", async () => {
      prisma.deviceSession.findFirst.mockResolvedValue({ id: "session-1" });
      prisma.loginLog.findFirst.mockResolvedValue(null); // No previous login from this location

      const result = await detectLoginAnomalies("account-1", "device-hash-123", "Munich", "DE");

      expect(result).toEqual({
        isNewDevice: false,
        isNewLocation: true,
      });

      expect(prisma.loginLog.findFirst).toHaveBeenCalledWith({
        where: {
          account_id: "account-1",
          city: "Munich",
          country: "DE",
          login_status: "SUCCESS",
        },
      });
    });

    it("should not flag new location when city and country are undefined", async () => {
      prisma.deviceSession.findFirst.mockResolvedValue({ id: "session-1" });
      prisma.loginLog.findFirst.mockResolvedValue(null);

      const result = await detectLoginAnomalies(
        "account-1",
        "device-hash-123",
        undefined,
        undefined
      );

      expect(result).toEqual({
        isNewDevice: false,
        isNewLocation: false, // Should be false because no location info
      });
    });

    it("should detect both new device and new location", async () => {
      prisma.deviceSession.findFirst.mockResolvedValue(null);
      prisma.loginLog.findFirst.mockResolvedValue(null);

      const result = await detectLoginAnomalies("account-1", "new-device-hash", "Paris", "FR");

      expect(result).toEqual({
        isNewDevice: true,
        isNewLocation: true,
      });
    });
  });

  describe("logSecurityEvent", () => {
    it("should log successful login with all details", async () => {
      prisma.deviceSession.findFirst.mockResolvedValue({ id: "session-1" }); // Known device
      prisma.loginLog.findFirst.mockResolvedValue({ id: "log-1" }); // Known location

      await logSecurityEvent({
        accountId: "account-1",
        email: "user@example.com",
        req: mockRequest,
        status: "SUCCESS",
      });

      // Should create login log
      expect(prisma.loginLog.create).toHaveBeenCalledWith({
        data: {
          account_id: "account-1",
          ip_address: "192.168.1.100",
          device: "Desktop",
          browser: "Chrome 120",
          os: "Windows 10",
          city: "Berlin",
          country: "DE",
          login_status: "SUCCESS",
          failure_reason: undefined,
          is_new_device: false,
          is_new_location: false,
          device_id: "device-hash-123",
        },
      });

      // Should create audit log
      expect(createAuditLogService).toHaveBeenCalledWith({
        account_id: "account-1",
        action: AUDIT_ACTIONS.LOGIN_SUCCESS,
        entity: "Account",
        entity_id: "account-1",
        ip_address: "192.168.1.100",
        user_agent: expect.any(String),
        new_values: expect.objectContaining({
          status: "SUCCESS",
          email: "user@example.com",
        }),
      });

      // For a known device and known location, no security alerts are sent,
      // so logger.warn should NOT be called (no failed login)
      expect(logger.warn).not.toHaveBeenCalled();
    });

    it("should log failed login with failure reason", async () => {
      await logSecurityEvent({
        accountId: "account-1",
        email: "user@example.com",
        req: mockRequest,
        status: "FAILED_CREDENTIALS",
        failureReason: "Invalid password",
      });

      expect(prisma.loginLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          login_status: "FAILED_CREDENTIALS",
          failure_reason: "Invalid password",
          is_new_device: false, // Not checked for failed logins
          is_new_location: false,
        }),
      });

      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: AUDIT_ACTIONS.LOGIN_FAILED,
        })
      );

      expect(logger.warn).toHaveBeenCalledWith("Login failed", expect.any(Object));
    });

    it("should not detect anomalies for failed logins", async () => {
      await logSecurityEvent({
        accountId: "account-1",
        email: "user@example.com",
        req: mockRequest,
        status: "FAILED_CREDENTIALS",
      });

      // Should NOT check for anomalies on failed login
      expect(prisma.deviceSession.findFirst).not.toHaveBeenCalled();
      expect(prisma.loginLog.findFirst).not.toHaveBeenCalled();
    });

    it("should not create login log for attempts without account ID", async () => {
      await logSecurityEvent({
        email: "nonexistent@example.com",
        req: mockRequest,
        status: "FAILED_ACCOUNT_NOT_FOUND",
      });

      expect(prisma.loginLog.create).not.toHaveBeenCalled();

      // But should still create audit log
      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: "UNKNOWN",
          action: AUDIT_ACTIONS.LOGIN_FAILED,
        })
      );
    });

    it("should trigger new device alert on successful login from new device", async () => {
      prisma.deviceSession.findFirst.mockResolvedValue(null); // New device
      prisma.loginLog.findFirst.mockResolvedValue({ id: "log-1" }); // Known location

      await logSecurityEvent({
        accountId: "account-1",
        email: "user@example.com",
        req: mockRequest,
        status: "SUCCESS",
      });

      // Should create notification for new device
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          account_id: "account-1",
          type: "SECURITY_ALERT",
          title: "security.new_device_login_title",
          priority: "HIGH",
        }),
      });

      // Should create audit log for new device login
      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: AUDIT_ACTIONS.NEW_DEVICE_LOGIN,
        })
      );
    });

    it("should trigger new location alert on successful login from new location", async () => {
      prisma.deviceSession.findFirst.mockResolvedValue({ id: "session-1" }); // Known device
      prisma.loginLog.findFirst.mockResolvedValue(null); // New location

      await logSecurityEvent({
        accountId: "account-1",
        email: "user@example.com",
        req: mockRequest,
        status: "SUCCESS",
      });

      // Should create notification for new location
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          account_id: "account-1",
          type: "SECURITY_ALERT",
          title: "security.new_location_login_title",
          priority: "NORMAL",
        }),
      });
    });

    it("should map FAILED_2FA status to LOGIN_FAILED_2FA action", async () => {
      await logSecurityEvent({
        accountId: "account-1",
        req: mockRequest,
        status: "FAILED_2FA",
        failureReason: "Invalid 2FA code",
      });

      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: AUDIT_ACTIONS.LOGIN_FAILED_2FA,
        })
      );
    });

    it("should map FAILED_2FA_BACKUP status to LOGIN_FAILED_BACKUP action", async () => {
      await logSecurityEvent({
        accountId: "account-1",
        req: mockRequest,
        status: "FAILED_2FA_BACKUP",
        failureReason: "Invalid backup code",
      });

      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: AUDIT_ACTIONS.LOGIN_FAILED_BACKUP,
        })
      );
    });

    it("should map ACCOUNT_LOCKED status correctly", async () => {
      await logSecurityEvent({
        accountId: "account-1",
        req: mockRequest,
        status: "ACCOUNT_LOCKED",
      });

      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: AUDIT_ACTIONS.ACCOUNT_LOCKED,
        })
      );
    });

    it("should map RATE_LIMITED status correctly", async () => {
      await logSecurityEvent({
        req: mockRequest,
        status: "RATE_LIMITED",
      });

      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: AUDIT_ACTIONS.RATE_LIMIT_EXCEEDED,
        })
      );
    });

    it("should handle login log creation errors gracefully", async () => {
      prisma.loginLog.create.mockRejectedValue(new Error("DB error"));

      await logSecurityEvent({
        accountId: "account-1",
        req: mockRequest,
        status: "SUCCESS",
      });

      expect(logger.error).toHaveBeenCalledWith("Failed to create login log", expect.any(Object));

      // Should still create audit log
      expect(createAuditLogService).toHaveBeenCalled();
    });

    it("should handle audit log creation errors gracefully", async () => {
      createAuditLogService.mockRejectedValue(new Error("Audit log error"));

      await logSecurityEvent({
        accountId: "account-1",
        req: mockRequest,
        status: "FAILED_CREDENTIALS",
      });

      expect(logger.error).toHaveBeenCalledWith("Failed to create audit log", expect.any(Object));
    });
  });

  describe("logAccountLockout", () => {
    it("should create audit log and notification for account lockout", async () => {
      const lockoutUntil = new Date(Date.now() + 15 * 60 * 1000);

      await logAccountLockout(
        "account-1",
        lockoutUntil,
        15,
        5,
        "192.168.1.100",
        "Mozilla/5.0"
      );

      expect(createAuditLogService).toHaveBeenCalledWith({
        account_id: "account-1",
        action: AUDIT_ACTIONS.ACCOUNT_LOCKED,
        entity: "Account",
        entity_id: "account-1",
        ip_address: "192.168.1.100",
        user_agent: "Mozilla/5.0",
        new_values: {
          lockout_until: lockoutUntil.toISOString(),
          lockout_duration_minutes: 15,
          failed_attempts: 5,
        },
      });

      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          account_id: "account-1",
          type: "SECURITY_ALERT",
          title: "security.account_locked_title",
          priority: "HIGH",
        }),
      });

      expect(logger.warn).toHaveBeenCalledWith("Account locked", expect.any(Object));
    });

    it("should handle errors gracefully", async () => {
      createAuditLogService.mockRejectedValue(new Error("Audit error"));

      await logAccountLockout("account-1", new Date(), 15, 5);

      expect(logger.error).toHaveBeenCalledWith(
        "Failed to log account lockout",
        expect.any(Object)
      );
    });
  });

  describe("logAccountUnlock", () => {
    it("should create audit log for manual account unlock", async () => {
      await logAccountUnlock(
        "account-1",
        "admin-1",
        "manual",
        "192.168.1.100",
        "Mozilla/5.0"
      );

      expect(createAuditLogService).toHaveBeenCalledWith({
        account_id: "admin-1",
        action: AUDIT_ACTIONS.ACCOUNT_UNLOCKED,
        entity: "Account",
        entity_id: "account-1",
        ip_address: "192.168.1.100",
        user_agent: "Mozilla/5.0",
        new_values: expect.objectContaining({
          unlocked_by: "admin-1",
          reason: "manual",
        }),
      });

      expect(logger.info).toHaveBeenCalledWith("Account unlocked", {
        accountId: "account-1",
        unlockedBy: "admin-1",
        reason: "manual",
      });
    });

    it("should create audit log for automatic account unlock", async () => {
      await logAccountUnlock("account-1", "system", "automatic");

      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          new_values: expect.objectContaining({
            reason: "automatic",
          }),
        })
      );
    });

    it("should handle errors gracefully", async () => {
      createAuditLogService.mockRejectedValue(new Error("Audit error"));

      await logAccountUnlock("account-1", "admin-1", "manual");

      expect(logger.error).toHaveBeenCalledWith(
        "Failed to log account unlock",
        expect.any(Object)
      );
    });
  });

  describe("logRateLimitExceeded", () => {
    it("should create audit log for rate limit event", async () => {
      await logRateLimitExceeded(mockRequest, "login", "account-1", "user@example.com");

      expect(createAuditLogService).toHaveBeenCalledWith({
        account_id: "account-1",
        action: AUDIT_ACTIONS.RATE_LIMIT_EXCEEDED,
        entity: "RateLimiter",
        entity_id: "login",
        ip_address: "192.168.1.100",
        user_agent: expect.any(String),
        new_values: {
          limiter: "login",
          endpoint: "/api/v1/accounts/login",
          method: "POST",
          email: "user@example.com",
        },
      });

      expect(logger.warn).toHaveBeenCalledWith("Rate limit exceeded", expect.any(Object));
    });

    it("should use UNKNOWN for account_id when not provided", async () => {
      await logRateLimitExceeded(mockRequest, "login");

      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: "UNKNOWN",
        })
      );
    });

    it("should handle errors gracefully", async () => {
      createAuditLogService.mockRejectedValue(new Error("Audit error"));

      await logRateLimitExceeded(mockRequest, "login");

      expect(logger.error).toHaveBeenCalledWith(
        "Failed to log rate limit event",
        expect.any(Object)
      );
    });
  });

  describe("logTokenRefreshFailed", () => {
    it("should create audit log for token refresh failure", async () => {
      await logTokenRefreshFailed(mockRequest, "Token expired", "account-1");

      expect(createAuditLogService).toHaveBeenCalledWith({
        account_id: "account-1",
        action: AUDIT_ACTIONS.TOKEN_REFRESH_FAILED,
        entity: "RefreshToken",
        ip_address: "192.168.1.100",
        user_agent: expect.any(String),
        new_values: {
          error: "Token expired",
          timestamp: expect.any(String),
        },
      });

      expect(logger.warn).toHaveBeenCalledWith("Token refresh failed", expect.any(Object));
    });

    it("should use UNKNOWN for account_id when not provided", async () => {
      await logTokenRefreshFailed(mockRequest, "Invalid token");

      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: "UNKNOWN",
        })
      );
    });

    it("should handle errors gracefully", async () => {
      createAuditLogService.mockRejectedValue(new Error("Audit error"));

      await logTokenRefreshFailed(mockRequest, "Error");

      expect(logger.error).toHaveBeenCalledWith(
        "Failed to log token refresh failure",
        expect.any(Object)
      );
    });
  });

  describe("Edge Cases", () => {
    it("should handle missing device info gracefully", async () => {
      extractDeviceInfo.mockReturnValue({
        device: undefined,
        browser: undefined,
        os: undefined,
      });

      await logSecurityEvent({
        accountId: "account-1",
        req: mockRequest,
        status: "SUCCESS",
      });

      // Should still create login log with undefined values
      expect(prisma.loginLog.create).toHaveBeenCalled();
    });

    it("should handle missing location info gracefully", async () => {
      extractLocationInfo.mockReturnValue({
        city: undefined,
        country: undefined,
      });

      await logSecurityEvent({
        accountId: "account-1",
        req: mockRequest,
        status: "SUCCESS",
      });

      expect(prisma.loginLog.create).toHaveBeenCalled();
    });

    it("should handle unknown IP address", async () => {
      extractIpAddress.mockReturnValue("unknown");

      await logSecurityEvent({
        accountId: "account-1",
        req: mockRequest,
        status: "SUCCESS",
      });

      expect(prisma.loginLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          ip_address: "unknown",
        }),
      });
    });

    it("should handle missing User-Agent", async () => {
      extractUserAgent.mockReturnValue(undefined);

      await logSecurityEvent({
        accountId: "account-1",
        req: mockRequest,
        status: "SUCCESS",
      });

      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          user_agent: undefined,
        })
      );
    });
  });
});
