/**
 * Two-Factor Authentication Controller Tests
 * Tests for all 2FA endpoints: setup, verification, backup codes, email OTP
 */

import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn) => fn),
}));

// Mock logger
jest.unstable_mockModule("../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

// Mock bcrypt
jest.unstable_mockModule("bcryptjs", () => ({
  __esModule: true,
  default: {
    compare: jest.fn(),
    hash: jest.fn(),
  },
}));

// Mock response translation helper
jest.unstable_mockModule("../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  createResponseMessages: jest.fn().mockReturnValue({
    auth: {
      twoFactorSetupInitiated: () => "2FA setup initiated",
      twoFactorEnabled: () => "Two-factor authentication enabled",
      twoFactorVerified: () => "Two-factor authentication verified",
      twoFactorEmailSent: () => "Verification code sent to your email",
      backupCodesRegenerated: () => "Backup codes regenerated",
      twoFactorDisabled: () => "Two-factor authentication disabled",
    },
    error: {
      twoFactor: {
        invalidCode: () => "Invalid verification code",
        invalidBackupCode: () => "Invalid backup code",
      },
      auth: {
        accountLocked: (opts: { minutes: number }) => `Account locked for ${opts.minutes} minutes`,
        invalidCredentials: () => "Invalid credentials",
        noPassword: () => "Account has no password set",
      },
    },
  }),
  getLanguageFromReq: jest.fn().mockReturnValue("en"),
}));

// Mock two-factor service
jest.unstable_mockModule("../../../src/services/db/auth/two-factor-service.js", () => ({
  __esModule: true,
  initializeTwoFactorSetup: jest.fn(),
  verifyAndEnableTwoFactor: jest.fn(),
  verifyTotpCode: jest.fn(),
  verifyBackupCode: jest.fn(),
  sendEmailOtp: jest.fn(),
  verifyEmailOtp: jest.fn(),
  regenerateBackupCodes: jest.fn(),
  disableTwoFactor: jest.fn(),
  getTwoFactorStatus: jest.fn(),
  getAccountEmail: jest.fn(),
}));

// Mock account service
jest.unstable_mockModule("../../../src/services/db/auth/account-service.js", () => ({
  __esModule: true,
  getAccountService: jest.fn(),
}));

// Mock session service
jest.unstable_mockModule("../../../src/services/db/auth/session-service.js", () => ({
  __esModule: true,
  completeLoginFlowService: jest.fn(),
  createAuditLogService: jest.fn(),
  extractDeviceInfo: jest.fn().mockReturnValue({ browser: "Chrome", os: "macOS" }),
  extractLocationInfo: jest.fn().mockReturnValue({ city: "Berlin", country: "Germany" }),
}));

// Mock token service
jest.unstable_mockModule("../../../src/services/db/auth/token-service.js", () => ({
  __esModule: true,
  setTokenCookies: jest.fn(),
}));

// Mock security logging service
jest.unstable_mockModule("../../../src/services/db/auth/security-logging-service.js", () => ({
  __esModule: true,
  logSecurityEvent: jest.fn().mockResolvedValue(undefined),
  logTwoFactorVerified: jest.fn().mockResolvedValue(undefined),
}));

// Mock trusted-device-service
jest.unstable_mockModule("../../../src/services/db/auth/trusted-device-service.js", () => ({
  __esModule: true,
  trustDeviceFromRequestService: jest.fn().mockResolvedValue({}),
  revokeAllTrustedDevicesService: jest.fn().mockResolvedValue(0),
}));

// Mock account lockout service
jest.unstable_mockModule("../../../src/services/db/auth/account-lockout-service.js", () => ({
  __esModule: true,
  checkAccountLockout: jest.fn(),
  recordFailedLoginAttempt: jest.fn(),
  clearFailedLoginAttempts: jest.fn(),
  getRemainingLockoutMinutes: jest.fn(),
}));

// Import modules after mocking
const {
  initializeTwoFactorSetup,
  verifyAndEnableTwoFactor,
  verifyTotpCode,
  verifyBackupCode,
  sendEmailOtp,
  verifyEmailOtp,
  regenerateBackupCodes,
  disableTwoFactor,
  getTwoFactorStatus,
  getAccountEmail,
} = (await import("../../../src/services/db/auth/two-factor-service.js")) as any;

const { getAccountService } = (await import("../../../src/services/db/auth/account-service.js")) as any;

const { completeLoginFlowService, createAuditLogService } = (await import(
  "../../../src/services/db/auth/session-service.js"
)) as any;

const { setTokenCookies } = (await import("../../../src/services/db/auth/token-service.js")) as any;

const {
  checkAccountLockout,
  recordFailedLoginAttempt,
  clearFailedLoginAttempts,
  getRemainingLockoutMinutes,
} = (await import("../../../src/services/db/auth/account-lockout-service.js")) as any;

const bcrypt = (await import("bcryptjs")).default as any;

const {
  initSetup,
  verifySetup,
  verifyCode,
  verifyBackup,
  sendEmailCode,
  verifyEmailCode,
  regenerateCodes,
  disable,
  getStatus,
} = await import("../../../src/controllers/two-factor-controller.js");

// Test helpers
const mockRequest = (overrides: any = {}) => ({
  account: { id: "account-123", email: "test@example.com" },
  body: {},
  ip: "192.168.1.1",
  get: jest.fn().mockReturnValue("Mozilla/5.0"),
  ...overrides,
});

const mockResponse = () => {
  const res: any = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  res.cookie = jest.fn().mockReturnValue(res);
  return res;
};

describe("Two-Factor Controller", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (checkAccountLockout as jest.Mock).mockResolvedValue({ isLocked: false });
    (getRemainingLockoutMinutes as jest.Mock).mockReturnValue(0);
  });

  describe("POST /2fa/setup/init - initSetup()", () => {
    it("should return QR code and manual key for authenticated user", async () => {
      (initializeTwoFactorSetup as jest.Mock).mockResolvedValue({
        qrCodeDataUrl: "data:image/png;base64,qrcode",
        manualEntryKey: "ABCD EFGH IJKL MNOP",
      });
      (createAuditLogService as jest.Mock).mockResolvedValue(undefined);

      const req = mockRequest();
      const res = mockResponse();

      await initSetup(req, res);

      expect(initializeTwoFactorSetup).toHaveBeenCalledWith("account-123", "test@example.com");
      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: "account-123",
          action: "2FA_SETUP_INITIATED",
        })
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            qrCodeDataUrl: "data:image/png;base64,qrcode",
            manualEntryKey: "ABCD EFGH IJKL MNOP",
          },
        })
      );
    });

    it("should require authentication", async () => {
      const req = mockRequest({ account: null });
      const res = mockResponse();

      // The middleware would normally block this, but let's test controller behavior
      await expect(initSetup(req, res)).rejects.toThrow();
    });
  });

  describe("POST /2fa/setup/verify - verifySetup()", () => {
    it("should enable 2FA with valid TOTP code", async () => {
      (verifyAndEnableTwoFactor as jest.Mock).mockResolvedValue({
        backupCodes: ["CODE1", "CODE2", "CODE3"],
      });
      (createAuditLogService as jest.Mock).mockResolvedValue(undefined);

      const req = mockRequest({ body: { code: "123456" } });
      const res = mockResponse();

      await verifySetup(req, res);

      expect(verifyAndEnableTwoFactor).toHaveBeenCalledWith("account-123", "123456");
      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "2FA_ENABLED",
        })
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { backupCodes: ["CODE1", "CODE2", "CODE3"] },
        })
      );
    });

    it("should reject invalid TOTP code format", async () => {
      const req = mockRequest({ body: { code: "12345" } }); // 5 digits instead of 6
      const res = mockResponse();

      await expect(verifySetup(req, res)).rejects.toThrow("Invalid verification code");
    });

    it("should return backup codes on first setup", async () => {
      (verifyAndEnableTwoFactor as jest.Mock).mockResolvedValue({
        backupCodes: ["BACKUP1", "BACKUP2", "BACKUP3", "BACKUP4"],
      });

      const req = mockRequest({ body: { code: "123456" } });
      const res = mockResponse();

      await verifySetup(req, res);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            backupCodes: expect.arrayContaining(["BACKUP1", "BACKUP2"]),
          }),
        })
      );
    });
  });

  describe("POST /2fa/verify (TOTP) - verifyCode()", () => {
    const mockLoginResult = {
      tokens: {
        accessToken: "access-token",
        refreshToken: "refresh-token",
        accessTokenExpiresAt: new Date(),
      },
      device_session: { device_id: "device-123" },
    };

    beforeEach(() => {
      (completeLoginFlowService as jest.Mock).mockResolvedValue(mockLoginResult);
      (getAccountService as jest.Mock).mockResolvedValue({
        id: "account-123",
        email: "test@example.com",
        entity_type: "STUDENT",
        entity_id: "student-456",
      });
      (clearFailedLoginAttempts as jest.Mock).mockResolvedValue(undefined);
    });

    it("should complete login with valid TOTP code", async () => {
      (verifyTotpCode as jest.Mock).mockResolvedValue(true);

      const req = mockRequest({ body: { code: "123456" } });
      const res = mockResponse();

      await verifyCode(req, res);

      expect(verifyTotpCode).toHaveBeenCalledWith("account-123", "123456");
      expect(clearFailedLoginAttempts).toHaveBeenCalledWith("account-123");
      expect(completeLoginFlowService).toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            accessToken: "access-token",
            refreshToken: "refresh-token",
          }),
        })
      );
    });

    it("should return 423 if account locked", async () => {
      (checkAccountLockout as jest.Mock).mockResolvedValue({
        isLocked: true,
        lockoutUntil: new Date(Date.now() + 900000),
      });
      (getRemainingLockoutMinutes as jest.Mock).mockReturnValue(15);

      const req = mockRequest({ body: { code: "123456" } });
      const res = mockResponse();

      await verifyCode(req, res);

      expect(res.status).toHaveBeenCalledWith(423);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: "ACCOUNT_LOCKED",
          data: expect.objectContaining({ remainingMinutes: 15 }),
        })
      );
    });

    it("should return 401 for invalid code", async () => {
      (verifyTotpCode as jest.Mock).mockResolvedValue(false);
      (recordFailedLoginAttempt as jest.Mock).mockResolvedValue({
        isLocked: false,
        remainingAttempts: 4,
      });

      const req = mockRequest({ body: { code: "000000" } });
      const res = mockResponse();

      await expect(verifyCode(req, res)).rejects.toThrow("Invalid verification code");
      expect(recordFailedLoginAttempt).toHaveBeenCalled();
    });

    it("should record failed attempt on invalid code", async () => {
      (verifyTotpCode as jest.Mock).mockResolvedValue(false);
      (recordFailedLoginAttempt as jest.Mock).mockResolvedValue({
        isLocked: false,
        remainingAttempts: 4,
      });

      const req = mockRequest({ body: { code: "000000" } });
      const res = mockResponse();

      await expect(verifyCode(req, res)).rejects.toThrow();
      expect(recordFailedLoginAttempt).toHaveBeenCalledWith(
        "account-123",
        "192.168.1.1",
        "Mozilla/5.0"
      );
    });

    it("should clear failed attempts on success", async () => {
      (verifyTotpCode as jest.Mock).mockResolvedValue(true);

      const req = mockRequest({ body: { code: "123456" } });
      const res = mockResponse();

      await verifyCode(req, res);

      expect(clearFailedLoginAttempts).toHaveBeenCalledWith("account-123");
    });

    it("should set cookies for web clients", async () => {
      (verifyTotpCode as jest.Mock).mockResolvedValue(true);

      const req = mockRequest({
        body: { code: "123456" },
        get: jest.fn().mockImplementation((header: string) => {
          if (header === "X-Client-Type") return "web";
          return "Mozilla/5.0";
        }),
      });
      const res = mockResponse();

      await verifyCode(req, res);

      expect(setTokenCookies).toHaveBeenCalled();
    });

    it("should return tokens in body for mobile clients", async () => {
      (verifyTotpCode as jest.Mock).mockResolvedValue(true);

      const req = mockRequest({
        body: { code: "123456" },
        get: jest.fn().mockImplementation((header: string) => {
          if (header === "X-Client-Type") return "mobile";
          return "MobileApp/1.0";
        }),
      });
      const res = mockResponse();

      await verifyCode(req, res);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            accessToken: expect.any(String),
            refreshToken: expect.any(String),
          }),
        })
      );
    });

    it("should lock account after failed attempt triggers lockout", async () => {
      (verifyTotpCode as jest.Mock).mockResolvedValue(false);
      (recordFailedLoginAttempt as jest.Mock).mockResolvedValue({
        isLocked: true,
        lockoutDurationMinutes: 15,
        lockoutUntil: new Date(Date.now() + 900000),
      });

      const req = mockRequest({ body: { code: "000000" } });
      const res = mockResponse();

      await verifyCode(req, res);

      expect(res.status).toHaveBeenCalledWith(423);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: "ACCOUNT_LOCKED",
        })
      );
    });
  });

  describe("POST /2fa/backup/verify - verifyBackup()", () => {
    const mockLoginResult = {
      tokens: {
        accessToken: "access-token",
        refreshToken: "refresh-token",
        accessTokenExpiresAt: new Date(),
      },
      device_session: { device_id: "device-123" },
    };

    beforeEach(() => {
      (completeLoginFlowService as jest.Mock).mockResolvedValue(mockLoginResult);
      (getAccountService as jest.Mock).mockResolvedValue({
        id: "account-123",
        email: "test@example.com",
        entity_type: "STUDENT",
        entity_id: "student-456",
      });
      (getTwoFactorStatus as jest.Mock).mockResolvedValue({
        enabled: true,
        backupCodesRemaining: 7,
      });
      (clearFailedLoginAttempts as jest.Mock).mockResolvedValue(undefined);
    });

    it("should complete login with valid backup code", async () => {
      (verifyBackupCode as jest.Mock).mockResolvedValue(true);

      const req = mockRequest({ body: { code: "ABCD1234" } });
      const res = mockResponse();

      await verifyBackup(req, res);

      expect(verifyBackupCode).toHaveBeenCalledWith("account-123", "ABCD1234");
      expect(clearFailedLoginAttempts).toHaveBeenCalledWith("account-123");
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should consume backup code after use", async () => {
      (verifyBackupCode as jest.Mock).mockResolvedValue(true);

      const req = mockRequest({ body: { code: "ABCD1234" } });
      const res = mockResponse();

      await verifyBackup(req, res);

      // The service handles consumption, we verify it was called
      expect(verifyBackupCode).toHaveBeenCalled();
    });

    it("should return remaining backup codes count", async () => {
      (verifyBackupCode as jest.Mock).mockResolvedValue(true);

      const req = mockRequest({ body: { code: "ABCD1234" } });
      const res = mockResponse();

      await verifyBackup(req, res);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            backupCodesRemaining: 7,
          }),
        })
      );
    });

    it("should record failed attempt on invalid code", async () => {
      (verifyBackupCode as jest.Mock).mockResolvedValue(false);
      (recordFailedLoginAttempt as jest.Mock).mockResolvedValue({
        isLocked: false,
        remainingAttempts: 4,
      });

      const req = mockRequest({ body: { code: "INVALID1" } });
      const res = mockResponse();

      await expect(verifyBackup(req, res)).rejects.toThrow();
      expect(recordFailedLoginAttempt).toHaveBeenCalled();
    });

    it("should return 423 if account locked", async () => {
      (checkAccountLockout as jest.Mock).mockResolvedValue({
        isLocked: true,
        lockoutUntil: new Date(Date.now() + 900000),
      });
      (getRemainingLockoutMinutes as jest.Mock).mockReturnValue(15);

      const req = mockRequest({ body: { code: "ABCD1234" } });
      const res = mockResponse();

      await verifyBackup(req, res);

      expect(res.status).toHaveBeenCalledWith(423);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: "ACCOUNT_LOCKED",
        })
      );
    });

    it("should reject code that is too short", async () => {
      const req = mockRequest({ body: { code: "ABC" } }); // Less than 8 chars
      const res = mockResponse();

      await expect(verifyBackup(req, res)).rejects.toThrow("Invalid backup code");
    });
  });

  describe("POST /2fa/email/send - sendEmailCode()", () => {
    it("should send OTP email", async () => {
      (getAccountEmail as jest.Mock).mockResolvedValue("test@example.com");
      (sendEmailOtp as jest.Mock).mockResolvedValue({
        expiresAt: new Date(Date.now() + 600000),
      });
      (createAuditLogService as jest.Mock).mockResolvedValue(undefined);

      const req = mockRequest();
      const res = mockResponse();

      await sendEmailCode(req, res);

      expect(getAccountEmail).toHaveBeenCalledWith("account-123");
      expect(sendEmailOtp).toHaveBeenCalledWith("account-123", "test@example.com", { language: "en" });
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should return expiry timestamp", async () => {
      const expiresAt = new Date(Date.now() + 600000);
      (getAccountEmail as jest.Mock).mockResolvedValue("test@example.com");
      (sendEmailOtp as jest.Mock).mockResolvedValue({ expiresAt });

      const req = mockRequest();
      const res = mockResponse();

      await sendEmailCode(req, res);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { expiresAt },
        })
      );
    });

    it("should log 2FA_EMAIL_SENT audit event", async () => {
      (getAccountEmail as jest.Mock).mockResolvedValue("test@example.com");
      (sendEmailOtp as jest.Mock).mockResolvedValue({
        expiresAt: new Date(),
      });

      const req = mockRequest();
      const res = mockResponse();

      await sendEmailCode(req, res);

      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "2FA_EMAIL_SENT",
        })
      );
    });
  });

  describe("POST /2fa/email/verify - verifyEmailCode()", () => {
    const mockLoginResult = {
      tokens: {
        accessToken: "access-token",
        refreshToken: "refresh-token",
        accessTokenExpiresAt: new Date(),
      },
      device_session: { device_id: "device-123" },
    };

    beforeEach(() => {
      (completeLoginFlowService as jest.Mock).mockResolvedValue(mockLoginResult);
      (getAccountService as jest.Mock).mockResolvedValue({
        id: "account-123",
        email: "test@example.com",
        entity_type: "STUDENT",
        entity_id: "student-456",
      });
      (clearFailedLoginAttempts as jest.Mock).mockResolvedValue(undefined);
    });

    it("should complete login with valid email OTP", async () => {
      (verifyEmailOtp as jest.Mock).mockResolvedValue(true);

      const req = mockRequest({ body: { code: "123456" } });
      const res = mockResponse();

      await verifyEmailCode(req, res);

      expect(verifyEmailOtp).toHaveBeenCalledWith("account-123", "123456");
      expect(clearFailedLoginAttempts).toHaveBeenCalledWith("account-123");
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should reject expired OTP", async () => {
      (verifyEmailOtp as jest.Mock).mockResolvedValue(false);
      (recordFailedLoginAttempt as jest.Mock).mockResolvedValue({
        isLocked: false,
        remainingAttempts: 4,
      });

      const req = mockRequest({ body: { code: "000000" } });
      const res = mockResponse();

      await expect(verifyEmailCode(req, res)).rejects.toThrow("Invalid verification code");
    });

    it("should record failed attempt on invalid OTP", async () => {
      (verifyEmailOtp as jest.Mock).mockResolvedValue(false);
      (recordFailedLoginAttempt as jest.Mock).mockResolvedValue({
        isLocked: false,
        remainingAttempts: 4,
      });

      const req = mockRequest({ body: { code: "000000" } });
      const res = mockResponse();

      await expect(verifyEmailCode(req, res)).rejects.toThrow();
      expect(recordFailedLoginAttempt).toHaveBeenCalled();
    });

    it("should return 423 if account locked", async () => {
      (checkAccountLockout as jest.Mock).mockResolvedValue({
        isLocked: true,
        lockoutUntil: new Date(Date.now() + 900000),
      });
      (getRemainingLockoutMinutes as jest.Mock).mockReturnValue(15);

      const req = mockRequest({ body: { code: "123456" } });
      const res = mockResponse();

      await verifyEmailCode(req, res);

      expect(res.status).toHaveBeenCalledWith(423);
    });

    it("should reject invalid code format", async () => {
      const req = mockRequest({ body: { code: "12345" } }); // 5 digits
      const res = mockResponse();

      await expect(verifyEmailCode(req, res)).rejects.toThrow("Invalid verification code");
    });
  });

  describe("POST /2fa/backup/regenerate - regenerateCodes()", () => {
    it("should regenerate backup codes with TOTP verification", async () => {
      (verifyTotpCode as jest.Mock).mockResolvedValue(true);
      (regenerateBackupCodes as jest.Mock).mockResolvedValue([
        "NEW1", "NEW2", "NEW3", "NEW4",
      ]);
      (createAuditLogService as jest.Mock).mockResolvedValue(undefined);

      const req = mockRequest({ body: { code: "123456" } });
      const res = mockResponse();

      await regenerateCodes(req, res);

      expect(verifyTotpCode).toHaveBeenCalledWith("account-123", "123456");
      expect(regenerateBackupCodes).toHaveBeenCalledWith("account-123");
      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "2FA_BACKUP_REGENERATED",
        })
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { backupCodes: ["NEW1", "NEW2", "NEW3", "NEW4"] },
        })
      );
    });

    it("should reject invalid TOTP code", async () => {
      (verifyTotpCode as jest.Mock).mockResolvedValue(false);

      const req = mockRequest({ body: { code: "000000" } });
      const res = mockResponse();

      await expect(regenerateCodes(req, res)).rejects.toThrow("Invalid verification code");
    });

    it("should reject missing code", async () => {
      const req = mockRequest({ body: {} });
      const res = mockResponse();

      await expect(regenerateCodes(req, res)).rejects.toThrow("Invalid verification code");
    });
  });

  describe("POST /2fa/disable - disable()", () => {
    beforeEach(() => {
      (getAccountService as jest.Mock).mockResolvedValue({
        id: "account-123",
        password: "hashed_password",
      });
    });

    it("should require password and TOTP verification", async () => {
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (verifyTotpCode as jest.Mock).mockResolvedValue(true);
      (disableTwoFactor as jest.Mock).mockResolvedValue(undefined);
      (createAuditLogService as jest.Mock).mockResolvedValue(undefined);

      const req = mockRequest({ body: { password: "password123", code: "123456" } });
      const res = mockResponse();

      await disable(req, res);

      expect(bcrypt.compare).toHaveBeenCalled();
      expect(verifyTotpCode).toHaveBeenCalledWith("account-123", "123456");
      expect(disableTwoFactor).toHaveBeenCalledWith("account-123");
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should disable 2FA on successful verification", async () => {
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (verifyTotpCode as jest.Mock).mockResolvedValue(true);
      (disableTwoFactor as jest.Mock).mockResolvedValue(undefined);

      const req = mockRequest({ body: { password: "password123", code: "123456" } });
      const res = mockResponse();

      await disable(req, res);

      expect(disableTwoFactor).toHaveBeenCalledWith("account-123");
    });

    it("should reject invalid password", async () => {
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      const req = mockRequest({ body: { password: "wrong_password", code: "123456" } });
      const res = mockResponse();

      await expect(disable(req, res)).rejects.toThrow("Invalid credentials");
    });

    it("should reject invalid TOTP code", async () => {
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (verifyTotpCode as jest.Mock).mockResolvedValue(false);

      const req = mockRequest({ body: { password: "password123", code: "000000" } });
      const res = mockResponse();

      await expect(disable(req, res)).rejects.toThrow("Invalid verification code");
    });

    it("should log 2FA_DISABLED audit event", async () => {
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (verifyTotpCode as jest.Mock).mockResolvedValue(true);
      (disableTwoFactor as jest.Mock).mockResolvedValue(undefined);

      const req = mockRequest({ body: { password: "password123", code: "123456" } });
      const res = mockResponse();

      await disable(req, res);

      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "2FA_DISABLED",
        })
      );
    });

    it("should reject if account has no password", async () => {
      (getAccountService as jest.Mock).mockResolvedValue({
        id: "account-123",
        password: null,
      });

      const req = mockRequest({ body: { password: "password123", code: "123456" } });
      const res = mockResponse();

      await expect(disable(req, res)).rejects.toThrow("Account has no password set");
    });
  });

  describe("GET /2fa/status - getStatus()", () => {
    it("should return enabled status", async () => {
      (getTwoFactorStatus as jest.Mock).mockResolvedValue({
        enabled: true,
        method: "TOTP",
        verifiedAt: new Date(),
        backupCodesRemaining: 8,
      });

      const req = mockRequest();
      const res = mockResponse();

      await getStatus(req, res);

      expect(getTwoFactorStatus).toHaveBeenCalledWith("account-123");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            enabled: true,
            method: "TOTP",
            backupCodesRemaining: 8,
          }),
        })
      );
    });

    it("should return disabled status", async () => {
      (getTwoFactorStatus as jest.Mock).mockResolvedValue({
        enabled: false,
        method: null,
        verifiedAt: null,
        backupCodesRemaining: 0,
      });

      const req = mockRequest();
      const res = mockResponse();

      await getStatus(req, res);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            enabled: false,
          }),
        })
      );
    });

    it("should track remaining backup codes count", async () => {
      (getTwoFactorStatus as jest.Mock).mockResolvedValue({
        enabled: true,
        method: "TOTP",
        verifiedAt: new Date(),
        backupCodesRemaining: 3,
      });

      const req = mockRequest();
      const res = mockResponse();

      await getStatus(req, res);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            backupCodesRemaining: 3,
          }),
        })
      );
    });
  });

  describe("Partial Token Handling", () => {
    it("should accept partial token for 2FA verification endpoints", async () => {
      // Partial tokens have two_factor_pending: true
      // The middleware handles this, controller just receives the account
      (checkAccountLockout as jest.Mock).mockResolvedValue({ isLocked: false });
      (verifyTotpCode as jest.Mock).mockResolvedValue(true);
      (completeLoginFlowService as jest.Mock).mockResolvedValue({
        tokens: {
          accessToken: "full-access-token",
          refreshToken: "full-refresh-token",
          accessTokenExpiresAt: new Date(),
        },
        device_session: { device_id: "device-123" },
      });
      (getAccountService as jest.Mock).mockResolvedValue({
        id: "account-123",
        email: "test@example.com",
        entity_type: "STUDENT",
        entity_id: "student-456",
      });
      (clearFailedLoginAttempts as jest.Mock).mockResolvedValue(undefined);

      const req = mockRequest({ body: { code: "123456" } });
      const res = mockResponse();

      await verifyCode(req, res);

      // Should complete login and issue full tokens
      expect(completeLoginFlowService).toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should not create session until 2FA verified", async () => {
      // When 2FA fails, no session should be created
      (checkAccountLockout as jest.Mock).mockResolvedValue({ isLocked: false });
      (verifyTotpCode as jest.Mock).mockResolvedValue(false);
      (recordFailedLoginAttempt as jest.Mock).mockResolvedValue({
        isLocked: false,
        remainingAttempts: 4,
      });

      const req = mockRequest({ body: { code: "000000" } });
      const res = mockResponse();

      await expect(verifyCode(req, res)).rejects.toThrow();

      // completeLoginFlowService should NOT have been called
      expect(completeLoginFlowService).not.toHaveBeenCalled();
    });
  });
});
