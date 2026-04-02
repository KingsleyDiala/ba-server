import { jest } from "@jest/globals";

// Mock Prisma client
jest.unstable_mockModule("../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    account: {
      findUnique: jest.fn().mockResolvedValue(null),
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    loginLog: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
    companySettings: {
      findFirst: jest.fn().mockResolvedValue({ id: "cs-1", company_name: "Test Fahrschule", two_factor_enforcement: "OPTIONAL" }),
      create: jest.fn().mockResolvedValue({ id: "cs-1", company_name: "Test Fahrschule", two_factor_enforcement: "OPTIONAL" }),
    },
    $transaction: jest.fn((callback) => callback({
      account: {
        findUnique: jest.fn().mockResolvedValue(null),
        update: jest.fn(),
      },
    })),
  },
}));
import { Request, Response } from "express";
// Mock changePasswordSchema in account-validation
jest.unstable_mockModule("../../../src/middleware/validators/account-validation.js", () => ({
  __esModule: true,
  changePasswordSchema: { safeParse: jest.fn(() => ({ success: true, data: {} })) },
}));

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock account service
jest.unstable_mockModule("../../../src/services/db/auth/account-service.js", () => ({
  __esModule: true,
  getAllAccountsService: jest.fn(),
  getAccountService: jest.fn(),
  createAccountService: jest.fn(),
  updateAccountService: jest.fn(),
  deleteAccountsService: jest.fn(),
  authenticateAccountService: jest.fn(),
  generatePasswordResetTokenService: jest.fn(),
  resetPasswordService: jest.fn(),
  verifyEmailService: jest.fn(),
  getAccountByEntityService: jest.fn(),
  createAccountForEntityService: jest.fn(),
  changePasswordService: jest.fn(),
  updatePushTokenService: jest.fn(),
  getAccountsWithPushTokensService: jest.fn(),
  // Multi-device push token support
  registerPushTokenService: jest.fn(),
  removePushTokenService: jest.fn(),
  getAccountPushTokensService: jest.fn(),
  deactivatePushTokenService: jest.fn(),
  // Student onboarding functions
  createStudentAccountService: jest.fn(),
  verifyEmailWithTokenService: jest.fn(),
  setInitialPasswordService: jest.fn(),
  resendVerificationTokenService: jest.fn(),
  getAccountByVerificationTokenService: jest.fn(),
  getAccountBySetupTokenService: jest.fn(),
  // Password reset code flow (mobile)
  generatePasswordResetCodeService: jest.fn(),
  verifyPasswordResetCodeService: jest.fn(),
}));

// Mock student email service
jest.unstable_mockModule("../../../src/services/db/fahrschule/studentEmailService.js", () => ({
  __esModule: true,
  sendSetPasswordEmailService: jest.fn().mockResolvedValue({ status: "sent" }),
  sendPasswordChangedEmailService: jest.fn().mockResolvedValue({ status: "sent" }),
  sendWelcomeEmailService: jest.fn().mockResolvedValue({ status: "sent" }),
}));

// Mock security-logging-service
jest.unstable_mockModule("../../../src/services/db/auth/security-logging-service.js", () => ({
  __esModule: true,
  logSecurityEvent: jest.fn().mockResolvedValue(undefined),
  logTokenRefreshSuccess: jest.fn().mockResolvedValue(undefined),
  logTokenRefreshFailed: jest.fn().mockResolvedValue(undefined),
  LoginStatus: {},
}));

// Mock account-lockout-service
jest.unstable_mockModule("../../../src/services/db/auth/account-lockout-service.js", () => ({
  __esModule: true,
  checkAccountLockout: jest.fn().mockResolvedValue({ isLocked: false }),
  recordFailedLoginAttempt: jest.fn().mockResolvedValue({ isLocked: false, remainingAttempts: 5, lockoutDurationMinutes: 0 }),
  clearFailedLoginAttempts: jest.fn().mockResolvedValue(undefined),
  getRemainingLockoutMinutes: jest.fn().mockReturnValue(0),
  checkIpAddressThrottle: jest.fn().mockResolvedValue({ isThrottled: false }),
}));


// Mock session service
jest.unstable_mockModule("../../../src/services/db/auth/session-service.js", () => ({
  extractDeviceInfo: jest.fn().mockReturnValue({ device: "Test Device", browser: "Chrome 100", os: "MacOS 12" }),
  extractLocationInfo: jest.fn().mockReturnValue({ city: "Berlin", country: "Germany" }),
  __esModule: true,
  completeLoginFlowService: jest.fn(),
  getActiveSessionsService: jest.fn(),
  getActiveSessionsWithDeviceInfoService: jest.fn(),
  revokeSessionService: jest.fn(),
  revokeSessionByDeviceService: jest.fn(),
  revokeAllSessionsService: jest.fn(),
  createAuditLogService: jest.fn(),
}));

// Mock two-factor service
jest.unstable_mockModule("../../../src/services/db/auth/two-factor-service.js", () => ({
  __esModule: true,
  hasTwoFactorEnabled: jest.fn().mockResolvedValue(false),
  verifyTotpCode: jest.fn(),
  verifyBackupCode: jest.fn(),
  generateTotpSecret: jest.fn(),
  enableTwoFactor: jest.fn(),
  disableTwoFactor: jest.fn(),
  generateBackupCodes: jest.fn(),
  sendEmailOtp: jest.fn(),
  verifyEmailOtp: jest.fn(),
}));

// Mock trusted-device-service
jest.unstable_mockModule("../../../src/services/db/auth/trusted-device-service.js", () => ({
  __esModule: true,
  isDeviceTrustedFromRequestService: jest.fn().mockResolvedValue(false),
  updateTrustedDeviceLastUsedService: jest.fn().mockResolvedValue(undefined),
  revokeAllTrustedDevicesService: jest.fn().mockResolvedValue(0),
  trustDeviceFromRequestService: jest.fn().mockResolvedValue({}),
  getTrustedDevicesService: jest.fn().mockResolvedValue([]),
  revokeTrustedDeviceService: jest.fn().mockResolvedValue(true),
}));

// Mock token service
jest.unstable_mockModule("../../../src/services/db/auth/token-service.js", () => ({
  __esModule: true,
  refreshTokens: jest.fn(),
  setTokenCookies: jest.fn(),
  clearTokenCookies: jest.fn(),
  generatePartialToken: jest.fn().mockResolvedValue({
    token: "partial-token",
    expiresAt: new Date(Date.now() + 300000),
  }),
  generateTokenPair: jest.fn(),
  verifyAccessToken: jest.fn(),
  generateDeviceId: jest.fn().mockReturnValue("test-device-id"),
}));

// Mock role service
jest.unstable_mockModule("../../../src/services/db/auth/role-service.js", () => ({
  __esModule: true,
  getAccountPermissions: jest.fn(),
  getAccountRolesService: jest.fn(),
  hasAccountRoles: jest.fn(),
  hasAccountPermissions: jest.fn(),
  assignRoleToAccount: jest.fn(),
  removeRoleFromAccount: jest.fn(),
  getAllRoles: jest.fn(),
  createRole: jest.fn(),
}));

// Mock SendGrid utility to prevent database calls
jest.unstable_mockModule("../../../src/utils/sendGrid.js", () => ({
  __esModule: true,
  sendAccountPasswordResetEmail: jest.fn(),
  sendLoginNotificationEmail: jest.fn(),
  sendVerificationEmail: jest.fn(),
  sendNewDeviceLoginEmail: jest.fn(),
}));

// Mock translation helper
jest.unstable_mockModule("../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({
    auth: {
      loginSuccess: () => "Login successful",
      logoutSuccess: () => "Logged out successfully",
      logoutAllSuccess: () => "Logged out from all devices successfully",
      registrationSuccess: () => "Account created successfully",
      emailVerified: () => "Email verified successfully",
      passwordResetSent: () =>
        "If an account with this email exists, a password reset link has been sent",
      passwordResetSuccess: () => "Password reset successfully",
      tokensRefreshed: () => "Tokens refreshed successfully",
      profileRetrieved: () => "Account profile retrieved successfully",
      profileUpdated: () => "Account profile updated successfully",
      sessionsRetrieved: () => "Active sessions retrieved successfully",
      entityAccountCreated: () => "Entity account created successfully",
      accountRetrieved: () => "Account retrieved successfully",
      accountsRetrieved: () => "Accounts retrieved successfully",
      accountsDeleted: () => "Accounts deleted successfully",
      pushTokenRegistered: () => "Push notification token registered successfully",
      pushTokenRemoved: () => "Push notification token removed successfully",
    },
    error: {
      auth: {
        accountNotFound: () => "No account found with this email address",
        accountDeactivated: () => "Account has been deactivated. Please contact administrator.",
        invalidCredentials: () => "Invalid email or password",
        roleMismatch: (expected: string, actual: string) =>
          `Account type mismatch. Expected ${expected} but account is ${actual}`,
        authenticationRequired: () => "Authentication required",
      },
    },
  })),
  createTranslationHelpers: jest.fn(() => ({
    tSuccess: (key: string) => `Success: ${key}`,
    tError: (key: string) => `Error: ${key}`,
  })),
}));

// Mock app error
jest.unstable_mockModule("../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
  UnauthorizedError: class UnauthorizedError extends Error {
    statusCode = 401;
    constructor(message: string) {
      super(message);
      this.name = "UnauthorizedError";
    }
  },
  NotFoundError: class NotFoundError extends Error {
    statusCode = 404;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
  // Mock changePasswordSchema in account-validation
}));

// Import mocked services
const accountService = (await import("../../../src/services/db/auth/account-service.js")) as any;
const sessionService = (await import("../../../src/services/db/auth/session-service.js")) as any;
const tokenService = (await import("../../../src/services/db/auth/token-service.js")) as any;
const roleService = (await import("../../../src/services/db/auth/role-service.js")) as any;

// Import controller functions dynamically after all mocks
const {
  registerAccount,
  loginAccount,
  logoutAccount,
  refreshTokens,
  logoutAllDevices,
  getAccountProfile,
  updateAccountProfile,
  requestPasswordReset,
  resetPassword,
  verifyEmail,
  getActiveSessions,
  createAccountForEntity,
  getAccountByEntity,
  getAllAccounts,
  deleteAccounts,
} = await import("../../../src/controllers/account-controller.js");

describe("Account Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      ip: "127.0.0.1",
      get: jest.fn().mockReturnValue("Mozilla/5.0"),
      cookies: {},
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      cookie: jest.fn().mockReturnThis(),
      clearCookie: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();

    // Mock environment
    Object.defineProperty(process.env, "NODE_ENV", {
      value: "test",
      writable: true,
      configurable: true,
    });
  });

  describe("registerAccount", () => {
    const mockAccount = {
      id: "account-1",
      email: "test@example.com",
      entity_type: "USER",
      entity_id: "user-1",
      is_active: true,
      email_verified: false,
      created_at: new Date(),
    };

    beforeEach(() => {
      accountService.createAccountService.mockResolvedValue(mockAccount);
      sessionService.createAuditLogService.mockResolvedValue({});
    });

    it("should register account successfully", async () => {
      mockReq.body = {
        email: "test@example.com",
        password: "password123",
        entity_type: "USER",
        entity_id: "user-1",
      };

      await registerAccount(mockReq, mockRes, mockNext);

      expect(accountService.createAccountService).toHaveBeenCalledWith({
        email: "test@example.com",
        password: "password123",
        entity_type: "USER",
        entity_id: "user-1",
      });

      expect(sessionService.createAuditLogService).toHaveBeenCalledWith({
        account_id: "account-1",
        action: "ACCOUNT_CREATED",
        entity: "Account",
        entity_id: "account-1",
        new_values: {
          email: "test@example.com",
          entity_type: "USER",
          entity_id: "user-1",
        },
        ip_address: "127.0.0.1",
        user_agent: "Mozilla/5.0",
      });

      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Account created successfully",
        data: {
          id: "account-1",
          email: "test@example.com",
          entity_type: "USER",
          entity_id: "user-1",
          is_active: true,
          email_verified: false,
          created_at: expect.any(Date),
        },
      });
    });

    it("should handle account creation errors", async () => {
      const error = new Error("Email already exists");
      accountService.createAccountService.mockRejectedValue(error);

      mockReq.body = {
        email: "existing@example.com",
        password: "password123",
        entity_type: "USER",
        entity_id: "user-1",
      };

      await expect(registerAccount(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Email already exists"
      );
    });
  });

  describe("loginAccount", () => {
    const mockAccount = {
      id: "account-1",
      email: "test@example.com",
      entity_type: "USER",
      entity_id: "user-1",
      is_active: true,
      email_verified: true,
    };

    const mockLoginData = {
      session: { id: "session-1" },
      tokens: {
        accessToken: "access-token",
        refreshToken: "refresh-token",
      },
      device_session: { id: "device-session-1", device_id: "test-device-id" },
      login_log: { id: "login-log-1" },
    };

    beforeEach(() => {
      accountService.authenticateAccountService.mockResolvedValue(mockAccount);
      sessionService.completeLoginFlowService.mockResolvedValue(mockLoginData);
      sessionService.createAuditLogService.mockResolvedValue({});
      roleService.getAccountPermissions.mockResolvedValue([]);
    });

    it("should login successfully", async () => {
      mockReq.body = {
        email: "test@example.com",
        password: "password123",
      };

      await loginAccount(mockReq, mockRes, mockNext);

      expect(accountService.authenticateAccountService).toHaveBeenCalledWith({
        email: "test@example.com",
        password: "password123",
      });

      // Web client (no X-Client-Type header) should pass isMobile: false
      expect(sessionService.completeLoginFlowService).toHaveBeenCalledWith(
        mockReq,
        "account-1",
        { isMobile: false }
      );

      // Should call setTokenCookies with isMobile option
      expect(tokenService.setTokenCookies).toHaveBeenCalledWith(
        mockRes,
        mockLoginData.tokens,
        mockLoginData.device_session.device_id,
        { isMobile: false }
      );

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Login successful",
        data: {
          account: mockAccount,
          permissions: [],
          tokenInfo: {
            accessTokenExpiresIn: 15 * 60 * 1000, // 15 minutes
            refreshTokenExpiresIn: 6 * 60 * 60 * 1000, // 6 hours for web
            accessTokenExpiresAt: expect.any(String),
            refreshTokenExpiresAt: expect.any(String),
          },
        },
      });
    });

    it("should login successfully with normal refresh token", async () => {
      accountService.authenticateAccountService.mockResolvedValue(mockAccount);
      sessionService.completeLoginFlowService.mockResolvedValue({
        session: { id: "session-1" },
        tokens: {
          accessToken: "access-token",
          refreshToken: "refresh-token",
        },
        device_session: { id: "device-session-1", device_id: "test-device-id" },
        login_log: { id: "login-log-1" },
      });

      mockReq.body = {
        email: "test@example.com",
        password: "password123",
      };

      await loginAccount(mockReq, mockRes, mockNext);

      expect(tokenService.setTokenCookies).toHaveBeenCalledWith(
        mockRes,
        {
          accessToken: "access-token",
          refreshToken: "refresh-token",
        },
        "test-device-id",
        { isMobile: false }
      );

      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should handle account not found error", async () => {
      const error = new Error("Account not found");
      accountService.authenticateAccountService.mockRejectedValue(error);

      mockReq.body = {
        email: "notfound@example.com",
        password: "password123",
      };

      await loginAccount(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        error: "INVALID_CREDENTIALS",
        message: "Invalid email or password",
      });
    });

    it("should handle account deactivated error", async () => {
      const error = new Error("Account deactivated");
      accountService.authenticateAccountService.mockRejectedValue(error);

      mockReq.body = {
        email: "deactivated@example.com",
        password: "password123",
      };

      await loginAccount(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        error: "ACCOUNT_DEACTIVATED",
        message: "Account has been deactivated. Please contact administrator.",
      });
    });

    it("should handle invalid credentials error", async () => {
      const error = new Error("Invalid email or password");
      accountService.authenticateAccountService.mockRejectedValue(error);

      mockReq.body = {
        email: "test@example.com",
        password: "wrongpassword",
      };

      await loginAccount(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        error: "INVALID_CREDENTIALS",
        message: "Invalid email or password",
      });
    });

    it("should set secure cookies in production", async () => {
      Object.defineProperty(process.env, "NODE_ENV", {
        value: "production",
        writable: true,
        configurable: true,
      });

      mockReq.body = {
        email: "test@example.com",
        password: "password123",
      };

      await loginAccount(mockReq, mockRes, mockNext);

      // Verify setTokenCookies was called with the correct parameters
      // The secure flag logic is handled within setTokenCookies
      expect(tokenService.setTokenCookies).toHaveBeenCalledWith(
        mockRes,
        mockLoginData.tokens,
        mockLoginData.device_session.device_id,
        { isMobile: false }
      );
    });
  });

  describe("logoutAccount", () => {
    beforeEach(() => {
      sessionService.revokeSessionByDeviceService.mockResolvedValue(true);
      sessionService.createAuditLogService.mockResolvedValue({});

      // Mock headers for device ID
      (mockReq as any).headers = { "x-device-id": "device-1" };
    });

    it("should logout successfully without authentication", async () => {
      // Mock no cookies (unauthenticated logout)
      (mockReq as any).cookies = {};

      await logoutAccount(mockReq, mockRes, mockNext);

      // Should not call revokeSessionByDeviceService since no valid account
      expect(sessionService.revokeSessionByDeviceService).not.toHaveBeenCalled();

      expect(tokenService.clearTokenCookies).toHaveBeenCalledWith(mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Logged out successfully",
      });
    });

    it("should logout successfully with authentication", async () => {
      // Mock cookies with access token
      (mockReq as any).cookies = { accessToken: "valid-access-token" };

      await logoutAccount(mockReq, mockRes, mockNext);

      // Since we can't easily mock the dynamic import in this test environment,
      // and logout should always succeed regardless, we just verify cookies are cleared
      expect(tokenService.clearTokenCookies).toHaveBeenCalledWith(mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Logged out successfully",
      });
    });
  });

  describe("refreshTokens", () => {
    const mockTokens = {
      accessToken: "new-access-token",
      refreshToken: "new-refresh-token",
    };

    beforeEach(() => {
      tokenService.refreshTokens.mockResolvedValue(mockTokens);
      mockReq.cookies = {
        refreshToken: "old-refresh-token",
        deviceId: "test-device-id",
      };
    });

    it("should refresh tokens successfully", async () => {
      await refreshTokens(mockReq, mockRes, mockNext);

      // Web client (no X-Client-Type header) should pass isMobile: false
      expect(tokenService.refreshTokens).toHaveBeenCalledWith("old-refresh-token", false);

      expect(tokenService.setTokenCookies).toHaveBeenCalledWith(
        mockRes,
        mockTokens,
        "test-device-id",
        { isMobile: false }
      );

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Tokens refreshed successfully",
        data: {
          tokenInfo: {
            accessTokenExpiresIn: 15 * 60 * 1000, // 15 minutes
            refreshTokenExpiresIn: 6 * 60 * 60 * 1000, // 6 hours for web
            accessTokenExpiresAt: expect.any(String),
            refreshTokenExpiresAt: expect.any(String),
          },
        },
      });
    });
  });

  describe("logoutAllDevices", () => {
    beforeEach(() => {
      sessionService.revokeAllSessionsService.mockResolvedValue(3);
      sessionService.createAuditLogService.mockResolvedValue({});

      (mockReq as any).account = { id: "account-1" };
    });

    it("should logout all devices successfully", async () => {
      await logoutAllDevices(mockReq, mockRes, mockNext);

      // revokeAllSessionsService now accepts (accountId, excludeSessionId?)
      // excludeSessionId comes from req.session?.id which is undefined in test
      expect(sessionService.revokeAllSessionsService).toHaveBeenCalledWith("account-1", undefined);

      // Cookies are NOT cleared - current session is kept active
      expect(tokenService.clearTokenCookies).not.toHaveBeenCalled();

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.any(String),
        data: { revoked_count: 3 },
      });
    });
  });

  describe("getAccountProfile", () => {
    const mockAccount = {
      id: "account-1",
      email: "test@example.com",
      entity_type: "USER",
      entity_id: "user-1",
      roles: [],
    };

    beforeEach(() => {
      accountService.getAccountService.mockResolvedValue(mockAccount);
      (mockReq as any).account = { id: "account-1" };
    });

    it("should get account profile successfully", async () => {
      await getAccountProfile(mockReq, mockRes, mockNext);

      expect(accountService.getAccountService).toHaveBeenCalledWith({
        id: "account-1",
      });

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Account profile retrieved successfully",
        data: mockAccount,
      });
    });
  });

  describe("updateAccountProfile", () => {
    const mockUpdatedAccount = {
      id: "account-1",
      email: "updated@example.com",
      entity_type: "USER",
      entity_id: "user-1",
    };

    beforeEach(() => {
      accountService.updateAccountService.mockResolvedValue(mockUpdatedAccount);
      sessionService.createAuditLogService.mockResolvedValue({});

      (mockReq as any).account = { id: "account-1" };
      mockReq.body = { email: "updated@example.com" };
    });

    it("should update account profile successfully", async () => {
      await updateAccountProfile(mockReq, mockRes, mockNext);

      expect(accountService.updateAccountService).toHaveBeenCalledWith("account-1", {
        email: "updated@example.com",
      });

      expect(sessionService.createAuditLogService).toHaveBeenCalledWith({
        account_id: "account-1",
        action: "ACCOUNT_UPDATED",
        entity: "Account",
        entity_id: "account-1",
        new_values: { email: "updated@example.com" },
        ip_address: "127.0.0.1",
        user_agent: "Mozilla/5.0",
      });

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Account profile updated successfully",
        data: mockUpdatedAccount,
      });
    });
  });

  describe("requestPasswordReset", () => {
    beforeEach(() => {
      accountService.generatePasswordResetTokenService.mockResolvedValue("reset-token");
    });

    it("should request password reset successfully", async () => {
      mockReq.body = { email: "test@example.com" };

      await requestPasswordReset(mockReq, mockRes, mockNext);

      expect(accountService.generatePasswordResetTokenService).toHaveBeenCalledWith(
        "test@example.com"
      );

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "If an account with this email exists, a password reset link has been sent",
      });
    });
  });

  describe("resetPassword", () => {
    beforeEach(() => {
      accountService.resetPasswordService.mockResolvedValue({});
    });

    it("should reset password successfully", async () => {
      mockReq.body = {
        token: "reset-token",
        new_password: "newpassword123",
      };

      await resetPassword(mockReq, mockRes, mockNext);

      expect(accountService.resetPasswordService).toHaveBeenCalledWith({
        token: "reset-token",
        newPassword: "newpassword123",
      });

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Password reset successfully",
      });
    });
  });

  describe("verifyEmail", () => {
    beforeEach(() => {
      accountService.verifyEmailService.mockResolvedValue({});
    });

    it("should verify email successfully", async () => {
      mockReq.body = { token: "verification-token" };

      await verifyEmail(mockReq, mockRes, mockNext);

      expect(accountService.verifyEmailService).toHaveBeenCalledWith("verification-token");

      expect(mockRes.status).toHaveBeenCalledWith(200);
      const jsonCall = mockRes.json.mock.calls[0][0];
      expect(jsonCall.success).toBe(true);
      expect(["Email verified successfully", "E-Mail erfolgreich verifiziert"]).toContain(
        jsonCall.message
      );
    });
  });

  describe("getActiveSessions", () => {
    const mockSessions = [
      {
        id: "session-1",
        device_id: "device-1",
        device: "iPhone",
        browser: "Safari",
        os: "iOS",
        location: "Berlin, Germany",
        ip_address: "1.2.3.4",
        created_at: "2024-01-01T00:00:00Z",
        last_active_at: "2024-01-01T00:00:00Z",
        is_current: true,
      },
      {
        id: "session-2",
        device_id: "device-2",
        device: "Desktop",
        browser: "Chrome",
        os: "Windows",
        location: "Munich, Germany",
        ip_address: "5.6.7.8",
        created_at: "2024-01-01T00:00:00Z",
        last_active_at: "2024-01-01T00:00:00Z",
        is_current: false,
      },
    ];

    beforeEach(() => {
      sessionService.getActiveSessionsWithDeviceInfoService.mockResolvedValue({
        sessions: mockSessions,
        total: mockSessions.length,
      });
      (mockReq as any).account = { id: "account-1" };
      (mockReq as any).session = { id: "session-1" };
    });

    it("should get active sessions successfully", async () => {
      await getActiveSessions(mockReq, mockRes, mockNext);

      expect(sessionService.getActiveSessionsWithDeviceInfoService).toHaveBeenCalledWith(
        "account-1",
        "session-1"
      );

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Active sessions retrieved successfully",
        data: { sessions: mockSessions, total: mockSessions.length },
      });
    });
  });

  describe("createAccountForEntity", () => {
    const mockAccount = {
      id: "account-1",
      email: "entity@example.com",
      entity_type: "USER",
      entity_id: "user-1",
    };

    beforeEach(() => {
      accountService.createAccountForEntityService.mockResolvedValue(mockAccount);
    });

    it("should create account for entity successfully", async () => {
      mockReq.body = {
        entity_type: "USER",
        entity_id: "user-1",
        email: "entity@example.com",
        password: "password123",
      };

      await createAccountForEntity(mockReq, mockRes, mockNext);

      expect(accountService.createAccountForEntityService).toHaveBeenCalledWith({
        entity_type: "USER",
        entity_id: "user-1",
        email: "entity@example.com",
        password: "password123",
      });

      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Entity account created successfully",
        data: mockAccount,
      });
    });
  });

  describe("getAccountByEntity", () => {
    const mockAccount = {
      id: "account-1",
      email: "entity@example.com",
      entity_type: "USER",
      entity_id: "user-1",
    };

    beforeEach(() => {
      accountService.getAccountByEntityService.mockResolvedValue(mockAccount);
    });

    it("should get account by entity successfully", async () => {
      mockReq.params = {
        entity_type: "USER",
        entity_id: "user-1",
      };

      await getAccountByEntity(mockReq, mockRes, mockNext);

      expect(accountService.getAccountByEntityService).toHaveBeenCalledWith("USER", "user-1");

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Account retrieved successfully",
        data: { ...mockAccount, has_password: false },
      });
    });
  });

  describe("getAllAccounts", () => {
    const mockAccounts = [
      { id: "account-1", email: "test1@example.com" },
      { id: "account-2", email: "test2@example.com" },
    ];

    beforeEach(() => {
      accountService.getAllAccountsService.mockResolvedValue(mockAccounts);
    });

    it("should get all accounts successfully", async () => {
      await getAllAccounts(mockReq, mockRes, mockNext);

      expect(accountService.getAllAccountsService).toHaveBeenCalled();

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Accounts retrieved successfully",
        data: mockAccounts,
      });
    });
  });

  describe("deleteAccounts", () => {
    beforeEach(() => {
      accountService.deleteAccountsService.mockResolvedValue(2);
      sessionService.createAuditLogService.mockResolvedValue({});

      (mockReq as any).account = { id: "admin-account" };
    });

    it("should delete accounts successfully", async () => {
      mockReq.body = {
        account_ids: ["account-1", "account-2"],
      };

      await deleteAccounts(mockReq, mockRes, mockNext);

      expect(accountService.deleteAccountsService).toHaveBeenCalledWith(
        ["account-1", "account-2"],
        "admin-account",
        "en"
      );

      expect(sessionService.createAuditLogService).toHaveBeenCalledWith({
        account_id: "admin-account",
        action: "ACCOUNTS_DELETED",
        entity: "Account",
        entity_id: "bulk",
        new_values: { deleted_account_ids: ["account-1", "account-2"] },
        ip_address: "127.0.0.1",
        user_agent: "Mozilla/5.0",
      });

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Accounts deleted successfully",
      });
    });
  });

  describe("Mobile Client Detection and Token Handling", () => {
    const mockAccount = {
      id: "account-1",
      email: "test@example.com",
      entity_type: "STUDENT",
      entity_id: "student-1",
      is_active: true,
      email_verified: true,
    };

    const mockLoginData = {
      session: { id: "session-1" },
      tokens: {
        accessToken: "access-token",
        refreshToken: "refresh-token",
      },
      device_session: { id: "device-session-1", device_id: "test-device-id" },
      login_log: { id: "login-log-1" },
    };

    beforeEach(() => {
      accountService.authenticateAccountService.mockResolvedValue(mockAccount);
      sessionService.completeLoginFlowService.mockResolvedValue(mockLoginData);
      sessionService.createAuditLogService.mockResolvedValue({});
      roleService.getAccountPermissions.mockResolvedValue([]);
    });

    describe("loginAccount - Mobile Client", () => {
      it("should detect mobile client via X-Client-Type header", async () => {
        mockReq.body = {
          email: "test@example.com",
          password: "password123",
        };
        mockReq.get = jest.fn((header: string) => {
          if (header === "X-Client-Type") return "mobile";
          return "Mozilla/5.0";
        });

        await loginAccount(mockReq, mockRes, mockNext);

        // Should pass isMobile: true to completeLoginFlowService
        expect(sessionService.completeLoginFlowService).toHaveBeenCalledWith(
          mockReq,
          "account-1",
          { isMobile: true }
        );

        // Should pass isMobile option to setTokenCookies
        expect(tokenService.setTokenCookies).toHaveBeenCalledWith(
          mockRes,
          mockLoginData.tokens,
          mockLoginData.device_session.device_id,
          { isMobile: true }
        );
      });

      it("should include tokens in response body for mobile clients", async () => {
        mockReq.body = {
          email: "test@example.com",
          password: "password123",
        };
        mockReq.get = jest.fn((header: string) => {
          if (header === "X-Client-Type") return "mobile";
          return "Mozilla/5.0";
        });

        await loginAccount(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(200);
        const jsonCall = mockRes.json.mock.calls[0][0];

        // Should include tokens in response for mobile
        expect(jsonCall.data.tokens).toBeDefined();
        expect(jsonCall.data.tokens.accessToken).toBe("access-token");
        expect(jsonCall.data.tokens.refreshToken).toBe("refresh-token");
      });

      it("should return 30-day refresh token expiry for mobile clients", async () => {
        mockReq.body = {
          email: "test@example.com",
          password: "password123",
        };
        mockReq.get = jest.fn((header: string) => {
          if (header === "X-Client-Type") return "mobile";
          return "Mozilla/5.0";
        });

        await loginAccount(mockReq, mockRes, mockNext);

        const jsonCall = mockRes.json.mock.calls[0][0];

        // Mobile should get 30-day refresh token expiry (in milliseconds)
        expect(jsonCall.data.tokenInfo.refreshTokenExpiresIn).toBe(30 * 24 * 60 * 60 * 1000);
      });

      it("should validate login_as role for mobile clients", async () => {
        // Account is STUDENT but trying to login as INSTRUCTOR
        mockReq.body = {
          email: "test@example.com",
          password: "password123",
          login_as: "INSTRUCTOR",
        };
        mockReq.get = jest.fn((header: string) => {
          if (header === "X-Client-Type") return "mobile";
          return "Mozilla/5.0";
        });

        await loginAccount(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(403);
        expect(mockRes.json).toHaveBeenCalledWith({
          success: false,
          error: "ROLE_MISMATCH",
          message: expect.any(String),
        });

        // Should NOT create a session when role mismatches
        expect(sessionService.completeLoginFlowService).not.toHaveBeenCalled();
      });
    });

    describe("loginAccount - Web Client", () => {
      it("should NOT include tokens in response body for web clients", async () => {
        mockReq.body = {
          email: "test@example.com",
          password: "password123",
        };
        // No X-Client-Type header = web client
        mockReq.get = jest.fn().mockReturnValue("Mozilla/5.0");

        await loginAccount(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(200);
        const jsonCall = mockRes.json.mock.calls[0][0];

        // Should NOT include tokens in response for web
        expect(jsonCall.data.tokens).toBeUndefined();
      });

      it("should return 6-hour refresh token expiry for web clients", async () => {
        mockReq.body = {
          email: "test@example.com",
          password: "password123",
        };
        mockReq.get = jest.fn().mockReturnValue("Mozilla/5.0");

        await loginAccount(mockReq, mockRes, mockNext);

        const jsonCall = mockRes.json.mock.calls[0][0];

        // Web should get 6-hour refresh token expiry (in milliseconds)
        expect(jsonCall.data.tokenInfo.refreshTokenExpiresIn).toBe(6 * 60 * 60 * 1000);
      });

      it("should pass isMobile: false to session service for web clients", async () => {
        mockReq.body = {
          email: "test@example.com",
          password: "password123",
        };
        mockReq.get = jest.fn().mockReturnValue("Mozilla/5.0");

        await loginAccount(mockReq, mockRes, mockNext);

        expect(sessionService.completeLoginFlowService).toHaveBeenCalledWith(
          mockReq,
          "account-1",
          { isMobile: false }
        );
      });
    });

    describe("refreshTokens - Mobile Client", () => {
      const mockNewTokens = {
        accessToken: "new-access-token",
        refreshToken: "new-refresh-token",
      };

      beforeEach(() => {
        tokenService.refreshTokens.mockResolvedValue(mockNewTokens);
      });

      it("should accept refresh token from request body for mobile clients", async () => {
        mockReq.cookies = {}; // No cookies
        mockReq.body = { refreshToken: "mobile-refresh-token" };
        mockReq.get = jest.fn((header: string) => {
          if (header === "X-Client-Type") return "mobile";
          return "Mozilla/5.0";
        });
        (mockReq as any).headers = { "x-device-id": "mobile-device-1" };

        await refreshTokens(mockReq, mockRes, mockNext);

        // Should use refresh token from body for mobile clients
        expect(tokenService.refreshTokens).toHaveBeenCalledWith("mobile-refresh-token", true);
      });

      it("should include tokens in response body for mobile clients", async () => {
        mockReq.cookies = { refreshToken: "old-refresh-token", deviceId: "device-1" };
        mockReq.get = jest.fn((header: string) => {
          if (header === "X-Client-Type") return "mobile";
          return "Mozilla/5.0";
        });

        await refreshTokens(mockReq, mockRes, mockNext);

        const jsonCall = mockRes.json.mock.calls[0][0];

        expect(jsonCall.data.tokens).toBeDefined();
        expect(jsonCall.data.tokens.accessToken).toBe("new-access-token");
        expect(jsonCall.data.tokens.refreshToken).toBe("new-refresh-token");
      });

      it("should return 30-day expiry for mobile clients", async () => {
        mockReq.cookies = { refreshToken: "old-refresh-token", deviceId: "device-1" };
        mockReq.get = jest.fn((header: string) => {
          if (header === "X-Client-Type") return "mobile";
          return "Mozilla/5.0";
        });

        await refreshTokens(mockReq, mockRes, mockNext);

        const jsonCall = mockRes.json.mock.calls[0][0];
        expect(jsonCall.data.tokenInfo.refreshTokenExpiresIn).toBe(30 * 24 * 60 * 60 * 1000);
      });

      it("should return 409 for race condition errors", async () => {
        const raceError = new Error("REFRESH_TOKEN_RACE_CONDITION");
        tokenService.refreshTokens.mockRejectedValue(raceError);

        mockReq.cookies = { refreshToken: "old-refresh-token", deviceId: "device-1" };
        mockReq.get = jest.fn().mockReturnValue("Mozilla/5.0");

        await refreshTokens(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(409);
        expect(mockRes.json).toHaveBeenCalledWith({
          success: false,
          error: "REFRESH_TOKEN_RACE_CONDITION",
          message: "Token refresh already in progress. Please retry your original request.",
          retryable: true,
          retryAfter: 1000,
        });

        // Should NOT clear cookies for race conditions
        expect(tokenService.clearTokenCookies).not.toHaveBeenCalled();
      });
    });

    describe("refreshTokens - Web Client", () => {
      const mockNewTokens = {
        accessToken: "new-access-token",
        refreshToken: "new-refresh-token",
      };

      beforeEach(() => {
        tokenService.refreshTokens.mockResolvedValue(mockNewTokens);
      });

      it("should NOT include tokens in response body for web clients", async () => {
        mockReq.cookies = { refreshToken: "old-refresh-token", deviceId: "device-1" };
        mockReq.get = jest.fn().mockReturnValue("Mozilla/5.0");

        await refreshTokens(mockReq, mockRes, mockNext);

        const jsonCall = mockRes.json.mock.calls[0][0];
        expect(jsonCall.data.tokens).toBeUndefined();
      });

      it("should return 6-hour expiry for web clients", async () => {
        mockReq.cookies = { refreshToken: "old-refresh-token", deviceId: "device-1" };
        mockReq.get = jest.fn().mockReturnValue("Mozilla/5.0");

        await refreshTokens(mockReq, mockRes, mockNext);

        const jsonCall = mockRes.json.mock.calls[0][0];
        expect(jsonCall.data.tokenInfo.refreshTokenExpiresIn).toBe(6 * 60 * 60 * 1000);
      });

      it("should pass isMobile: false to refreshTokens service", async () => {
        mockReq.cookies = { refreshToken: "old-refresh-token", deviceId: "device-1" };
        mockReq.get = jest.fn().mockReturnValue("Mozilla/5.0");

        await refreshTokens(mockReq, mockRes, mockNext);

        expect(tokenService.refreshTokens).toHaveBeenCalledWith("old-refresh-token", false);
      });
    });
  });
});
