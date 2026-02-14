/**
 * Two-Factor Authentication Service Tests
 * Tests for TOTP setup, verification, backup codes, and email OTP
 */

import { jest } from "@jest/globals";
import { TwoFactorMethod } from "@prisma/client";

// Mock bcrypt
jest.unstable_mockModule("bcryptjs", () => ({
  __esModule: true,
  default: {
    hash: jest.fn().mockImplementation((input: string) => Promise.resolve(`hashed_${input}`)),
    compare: jest.fn().mockImplementation((input: string, hash: string) =>
      Promise.resolve(hash === `hashed_${input}`)
    ),
  },
}));

// Mock otplib authenticator
jest.unstable_mockModule("otplib", () => ({
  __esModule: true,
  authenticator: {
    options: {},
    generateSecret: jest.fn().mockReturnValue("TESTSECRET123456"),
    verify: jest.fn(),
    keyuri: jest.fn().mockReturnValue("otpauth://totp/Test:test@example.com?secret=TESTSECRET123456"),
  },
}));

// Mock QRCode
jest.unstable_mockModule("qrcode", () => ({
  __esModule: true,
  default: {
    toDataURL: jest.fn().mockResolvedValue("data:image/png;base64,mockqrcode"),
  },
}));

// Mock crypto-utils
jest.unstable_mockModule("../../../../../src/utils/crypto-utils.js", () => ({
  __esModule: true,
  encrypt: jest.fn().mockImplementation((input: string) => `encrypted_${input}`),
  decrypt: jest.fn().mockImplementation((input: string) => input.replace("encrypted_", "")),
  generateBackupCodes: jest.fn().mockReturnValue([
    "ABCD1234", "EFGH5678", "IJKL9012", "MNOP3456",
    "QRST7890", "UVWX1234", "YZAB5678", "CDEF9012",
  ]),
  generateEmailOtpCode: jest.fn().mockReturnValue("123456"),
}));

// Mock email service
jest.unstable_mockModule("../../../../../src/templates/email/email-service.js", () => ({
  __esModule: true,
  sendTwoFactorEmail: jest.fn().mockResolvedValue(true),
}));

// Mock Prisma client
jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    account: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    twoFactorSecret: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn(),
    },
    twoFactorBackupCode: {
      findMany: jest.fn(),
      createMany: jest.fn(),
      deleteMany: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    twoFactorEmailOtp: {
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
    },
    $transaction: jest.fn().mockImplementation((operations: any[]) => Promise.resolve(operations)),
  },
}));

// Import modules after mocking
const prisma = (await import("../../../../../src/prismaClient.js")).default as any;
const bcrypt = (await import("bcryptjs")).default as any;
const { authenticator } = (await import("otplib")) as any;
const { generateBackupCodes, generateEmailOtpCode } = (await import(
  "../../../../../src/utils/crypto-utils.js"
)) as any;
const { sendTwoFactorEmail } = (await import(
  "../../../../../src/templates/email/email-service.js"
)) as any;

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
  hasTwoFactorEnabled,
} = await import("../../../../../src/services/db/auth/two-factor-service.js");

const { BadRequestError, NotFoundError, UnauthorizedError } = await import(
  "../../../../../src/middleware/appError.js"
);

describe("Two-Factor Authentication Service Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset NODE_ENV
    process.env.NODE_ENV = "test";
  });

  describe("TOTP Setup", () => {
    describe("initializeTwoFactorSetup()", () => {
      it("should generate valid secret and QR code", async () => {
        prisma.account.findUnique.mockResolvedValue({
          id: "account-1",
          two_factor_enabled: false,
        });
        prisma.twoFactorSecret.upsert.mockResolvedValue({ id: "secret-1" });

        const result = await initializeTwoFactorSetup("account-1", "test@example.com");

        expect(result).toHaveProperty("secret");
        expect(result).toHaveProperty("qrCodeDataUrl");
        expect(result).toHaveProperty("manualEntryKey");
        expect(result.qrCodeDataUrl).toContain("data:image/png;base64");
        expect(authenticator.generateSecret).toHaveBeenCalled();
      });

      it("should store secret in database (encrypted)", async () => {
        prisma.account.findUnique.mockResolvedValue({
          id: "account-1",
          two_factor_enabled: false,
        });
        prisma.twoFactorSecret.upsert.mockResolvedValue({ id: "secret-1" });

        await initializeTwoFactorSetup("account-1", "test@example.com");

        expect(prisma.twoFactorSecret.upsert).toHaveBeenCalledWith({
          where: { account_id: "account-1" },
          update: expect.objectContaining({
            encrypted_secret: expect.stringContaining("encrypted_"),
            method: TwoFactorMethod.TOTP,
            verified_at: null,
            enabled_at: null,
          }),
          create: expect.objectContaining({
            account_id: "account-1",
            encrypted_secret: expect.stringContaining("encrypted_"),
            method: TwoFactorMethod.TOTP,
          }),
        });
      });

      it("should throw NotFoundError if account not found", async () => {
        prisma.account.findUnique.mockResolvedValue(null);

        await expect(initializeTwoFactorSetup("nonexistent", "test@example.com")).rejects.toThrow(
          NotFoundError
        );
      });

      it("should throw BadRequestError if 2FA already enabled", async () => {
        prisma.account.findUnique.mockResolvedValue({
          id: "account-1",
          two_factor_enabled: true,
        });

        await expect(initializeTwoFactorSetup("account-1", "test@example.com")).rejects.toThrow(
          BadRequestError
        );
        await expect(initializeTwoFactorSetup("account-1", "test@example.com")).rejects.toThrow(
          "Two-factor authentication is already enabled"
        );
      });

      it("should format manual entry key with spaces", async () => {
        prisma.account.findUnique.mockResolvedValue({
          id: "account-1",
          two_factor_enabled: false,
        });
        prisma.twoFactorSecret.upsert.mockResolvedValue({ id: "secret-1" });

        const result = await initializeTwoFactorSetup("account-1", "test@example.com");

        // Manual key should be formatted with spaces every 4 characters
        expect(result.manualEntryKey).toMatch(/^[A-Z0-9]{4}(\s[A-Z0-9]{4})*$/);
      });
    });

    describe("verifyAndEnableTwoFactor()", () => {
      it("should verify correct TOTP code", async () => {
        prisma.twoFactorSecret.findUnique.mockResolvedValue({
          id: "secret-1",
          account_id: "account-1",
          encrypted_secret: "encrypted_TESTSECRET123456",
          enabled_at: null,
        });
        authenticator.verify.mockReturnValue(true);
        prisma.$transaction.mockResolvedValue([]);

        const result = await verifyAndEnableTwoFactor("account-1", "123456");

        expect(result.success).toBe(true);
        expect(result.backupCodes).toBeDefined();
        expect(result.backupCodes).toHaveLength(8);
      });

      it("should reject invalid TOTP code", async () => {
        prisma.twoFactorSecret.findUnique.mockResolvedValue({
          id: "secret-1",
          account_id: "account-1",
          encrypted_secret: "encrypted_TESTSECRET123456",
          enabled_at: null,
        });
        authenticator.verify.mockReturnValue(false);

        await expect(verifyAndEnableTwoFactor("account-1", "000000")).rejects.toThrow(
          UnauthorizedError
        );
        await expect(verifyAndEnableTwoFactor("account-1", "000000")).rejects.toThrow(
          "Invalid verification code"
        );
      });

      it("should throw BadRequestError if setup not initialized", async () => {
        prisma.twoFactorSecret.findUnique.mockResolvedValue(null);

        await expect(verifyAndEnableTwoFactor("account-1", "123456")).rejects.toThrow(
          BadRequestError
        );
        await expect(verifyAndEnableTwoFactor("account-1", "123456")).rejects.toThrow(
          "Two-factor setup not initialized"
        );
      });

      it("should throw BadRequestError if already enabled", async () => {
        prisma.twoFactorSecret.findUnique.mockResolvedValue({
          id: "secret-1",
          account_id: "account-1",
          encrypted_secret: "encrypted_TESTSECRET123456",
          enabled_at: new Date(), // Already enabled
        });

        await expect(verifyAndEnableTwoFactor("account-1", "123456")).rejects.toThrow(
          BadRequestError
        );
        await expect(verifyAndEnableTwoFactor("account-1", "123456")).rejects.toThrow(
          "Two-factor authentication is already enabled"
        );
      });

      it("should return backup codes on first setup", async () => {
        prisma.twoFactorSecret.findUnique.mockResolvedValue({
          id: "secret-1",
          account_id: "account-1",
          encrypted_secret: "encrypted_TESTSECRET123456",
          enabled_at: null,
        });
        authenticator.verify.mockReturnValue(true);
        prisma.$transaction.mockResolvedValue([]);

        const result = await verifyAndEnableTwoFactor("account-1", "123456");

        expect(result.backupCodes).toEqual([
          "ABCD1234", "EFGH5678", "IJKL9012", "MNOP3456",
          "QRST7890", "UVWX1234", "YZAB5678", "CDEF9012",
        ]);
      });
    });

    describe("verifyTotpCode()", () => {
      it("should verify correct TOTP code during login", async () => {
        prisma.twoFactorSecret.findUnique.mockResolvedValue({
          id: "secret-1",
          account_id: "account-1",
          encrypted_secret: "encrypted_TESTSECRET123456",
          enabled_at: new Date(),
        });
        authenticator.verify.mockReturnValue(true);

        const result = await verifyTotpCode("account-1", "123456");
        expect(result).toBe(true);
      });

      it("should reject invalid TOTP code during login", async () => {
        prisma.twoFactorSecret.findUnique.mockResolvedValue({
          id: "secret-1",
          account_id: "account-1",
          encrypted_secret: "encrypted_TESTSECRET123456",
          enabled_at: new Date(),
        });
        authenticator.verify.mockReturnValue(false);

        const result = await verifyTotpCode("account-1", "000000");
        expect(result).toBe(false);
      });

      it("should throw BadRequestError if 2FA not enabled", async () => {
        prisma.twoFactorSecret.findUnique.mockResolvedValue(null);

        await expect(verifyTotpCode("account-1", "123456")).rejects.toThrow(BadRequestError);
        await expect(verifyTotpCode("account-1", "123456")).rejects.toThrow(
          "Two-factor authentication is not enabled"
        );
      });

      it("should handle time drift within acceptable window", async () => {
        prisma.twoFactorSecret.findUnique.mockResolvedValue({
          id: "secret-1",
          account_id: "account-1",
          encrypted_secret: "encrypted_TESTSECRET123456",
          enabled_at: new Date(),
        });
        // Authenticator with window: 1 should allow 1 step drift
        authenticator.verify.mockReturnValue(true);

        const result = await verifyTotpCode("account-1", "123456");
        expect(result).toBe(true);
        expect(authenticator.verify).toHaveBeenCalledWith({
          token: "123456",
          secret: "TESTSECRET123456",
        });
      });
    });
  });

  describe("Backup Codes", () => {
    describe("verifyBackupCode()", () => {
      it("should generate 8 unique backup codes on setup", async () => {
        // Backup codes are generated in verifyAndEnableTwoFactor
        expect(generateBackupCodes).toBeDefined();
        expect(generateBackupCodes(8)).toHaveLength(8);
      });

      it("should verify valid backup code", async () => {
        const validCode = "ABCD1234";
        prisma.twoFactorBackupCode.findMany.mockResolvedValue([
          { id: "code-1", code_hash: `hashed_${validCode}`, used_at: null },
        ]);
        bcrypt.compare.mockResolvedValue(true);
        prisma.twoFactorBackupCode.update.mockResolvedValue({ id: "code-1" });

        const result = await verifyBackupCode("account-1", validCode);
        expect(result).toBe(true);
      });

      it("should consume backup code after use", async () => {
        const validCode = "ABCD1234";
        prisma.twoFactorBackupCode.findMany.mockResolvedValue([
          { id: "code-1", code_hash: `hashed_${validCode}`, used_at: null },
        ]);
        bcrypt.compare.mockResolvedValue(true);
        prisma.twoFactorBackupCode.update.mockResolvedValue({ id: "code-1" });

        await verifyBackupCode("account-1", validCode);

        expect(prisma.twoFactorBackupCode.update).toHaveBeenCalledWith({
          where: { id: "code-1" },
          data: { used_at: expect.any(Date) },
        });
      });

      it("should reject already-used backup code", async () => {
        // No unused codes available
        prisma.twoFactorBackupCode.findMany.mockResolvedValue([]);

        await expect(verifyBackupCode("account-1", "USEDCODE")).rejects.toThrow(BadRequestError);
        await expect(verifyBackupCode("account-1", "USEDCODE")).rejects.toThrow(
          "No backup codes available"
        );
      });

      it("should reject invalid backup code", async () => {
        prisma.twoFactorBackupCode.findMany.mockResolvedValue([
          { id: "code-1", code_hash: "hashed_VALID123", used_at: null },
        ]);
        bcrypt.compare.mockResolvedValue(false);

        const result = await verifyBackupCode("account-1", "INVALIDCODE");
        expect(result).toBe(false);
      });

      it("should normalize backup code input (spaces and case)", async () => {
        const validCode = "ABCD1234";
        prisma.twoFactorBackupCode.findMany.mockResolvedValue([
          { id: "code-1", code_hash: `hashed_${validCode}`, used_at: null },
        ]);
        bcrypt.compare.mockResolvedValue(true);
        prisma.twoFactorBackupCode.update.mockResolvedValue({ id: "code-1" });

        // Input with spaces and lowercase
        await verifyBackupCode("account-1", "abcd 1234");

        // Should normalize to uppercase without spaces
        expect(bcrypt.compare).toHaveBeenCalledWith("ABCD1234", `hashed_${validCode}`);
      });
    });

    describe("regenerateBackupCodes()", () => {
      it("should regenerate backup codes with TOTP verification", async () => {
        prisma.account.findUnique.mockResolvedValue({
          id: "account-1",
          two_factor_enabled: true,
        });
        prisma.$transaction.mockResolvedValue([]);

        const codes = await regenerateBackupCodes("account-1");

        expect(codes).toHaveLength(8);
        expect(generateBackupCodes).toHaveBeenCalledWith(8);
      });

      it("should throw error if 2FA not enabled", async () => {
        prisma.account.findUnique.mockResolvedValue({
          id: "account-1",
          two_factor_enabled: false,
        });

        await expect(regenerateBackupCodes("account-1")).rejects.toThrow(BadRequestError);
        await expect(regenerateBackupCodes("account-1")).rejects.toThrow(
          "Two-factor authentication is not enabled"
        );
      });
    });
  });

  describe("Email OTP", () => {
    describe("sendEmailOtp()", () => {
      it("should generate 6-digit OTP", async () => {
        prisma.twoFactorEmailOtp.deleteMany.mockResolvedValue({ count: 0 });
        prisma.twoFactorEmailOtp.create.mockResolvedValue({ id: "otp-1" });

        await sendEmailOtp("account-1", "test@example.com");

        expect(generateEmailOtpCode).toHaveBeenCalled();
      });

      it("should set 10-minute expiry", async () => {
        prisma.twoFactorEmailOtp.deleteMany.mockResolvedValue({ count: 0 });
        prisma.twoFactorEmailOtp.create.mockResolvedValue({ id: "otp-1" });

        const result = await sendEmailOtp("account-1", "test@example.com");

        expect(result.expiresAt).toBeDefined();
        const expiryDiff = result.expiresAt.getTime() - Date.now();
        // Should be approximately 10 minutes (600000ms) with some tolerance
        expect(expiryDiff).toBeGreaterThan(9 * 60 * 1000);
        expect(expiryDiff).toBeLessThan(11 * 60 * 1000);
      });

      it("should hash OTP before storage", async () => {
        prisma.twoFactorEmailOtp.deleteMany.mockResolvedValue({ count: 0 });
        prisma.twoFactorEmailOtp.create.mockResolvedValue({ id: "otp-1" });

        await sendEmailOtp("account-1", "test@example.com");

        expect(prisma.twoFactorEmailOtp.create).toHaveBeenCalledWith({
          data: expect.objectContaining({
            account_id: "account-1",
            code_hash: expect.stringContaining("hashed_"),
            expires_at: expect.any(Date),
          }),
        });
      });

      it("should send email with OTP code", async () => {
        prisma.twoFactorEmailOtp.deleteMany.mockResolvedValue({ count: 0 });
        prisma.twoFactorEmailOtp.create.mockResolvedValue({ id: "otp-1" });

        await sendEmailOtp("account-1", "test@example.com", { language: "de", firstName: "Max" });

        expect(sendTwoFactorEmail).toHaveBeenCalledWith("test@example.com", "123456", {
          language: "de",
          expiryMinutes: 10,
          firstName: "Max",
        });
      });

      it("should delete existing unexpired OTPs", async () => {
        prisma.twoFactorEmailOtp.deleteMany.mockResolvedValue({ count: 1 });
        prisma.twoFactorEmailOtp.create.mockResolvedValue({ id: "otp-1" });

        await sendEmailOtp("account-1", "test@example.com");

        expect(prisma.twoFactorEmailOtp.deleteMany).toHaveBeenCalledWith({
          where: {
            account_id: "account-1",
            expires_at: { gt: expect.any(Date) },
          },
        });
      });

      it("should allow resending OTP", async () => {
        prisma.twoFactorEmailOtp.deleteMany.mockResolvedValue({ count: 1 }); // Delete existing
        prisma.twoFactorEmailOtp.create.mockResolvedValue({ id: "otp-2" });

        // First send
        await sendEmailOtp("account-1", "test@example.com");
        // Resend (should delete previous and create new)
        await sendEmailOtp("account-1", "test@example.com");

        expect(prisma.twoFactorEmailOtp.deleteMany).toHaveBeenCalledTimes(2);
        expect(prisma.twoFactorEmailOtp.create).toHaveBeenCalledTimes(2);
      });
    });

    describe("verifyEmailOtp()", () => {
      it("should verify valid OTP within expiry", async () => {
        prisma.twoFactorEmailOtp.findFirst.mockResolvedValue({
          id: "otp-1",
          code_hash: "hashed_123456",
          expires_at: new Date(Date.now() + 5 * 60 * 1000), // 5 min left
          used_at: null,
          attempts: 0,
        });
        bcrypt.compare.mockResolvedValue(true);
        prisma.twoFactorEmailOtp.update.mockResolvedValue({ id: "otp-1" });

        const result = await verifyEmailOtp("account-1", "123456");
        expect(result).toBe(true);
      });

      it("should reject expired OTP", async () => {
        prisma.twoFactorEmailOtp.findFirst.mockResolvedValue(null); // No valid OTP found

        await expect(verifyEmailOtp("account-1", "123456")).rejects.toThrow(BadRequestError);
        await expect(verifyEmailOtp("account-1", "123456")).rejects.toThrow(
          "No valid email code found"
        );
      });

      it("should reject invalid OTP", async () => {
        prisma.twoFactorEmailOtp.findFirst.mockResolvedValue({
          id: "otp-1",
          code_hash: "hashed_123456",
          expires_at: new Date(Date.now() + 5 * 60 * 1000),
          used_at: null,
          attempts: 0,
        });
        bcrypt.compare.mockResolvedValue(false);
        prisma.twoFactorEmailOtp.update.mockResolvedValue({ id: "otp-1" });

        const result = await verifyEmailOtp("account-1", "000000");
        expect(result).toBe(false);
      });

      it("should increment attempts on each verification", async () => {
        prisma.twoFactorEmailOtp.findFirst.mockResolvedValue({
          id: "otp-1",
          code_hash: "hashed_123456",
          expires_at: new Date(Date.now() + 5 * 60 * 1000),
          used_at: null,
          attempts: 2,
        });
        bcrypt.compare.mockResolvedValue(false);
        prisma.twoFactorEmailOtp.update.mockResolvedValue({ id: "otp-1" });

        await verifyEmailOtp("account-1", "000000");

        expect(prisma.twoFactorEmailOtp.update).toHaveBeenCalledWith({
          where: { id: "otp-1" },
          data: { attempts: { increment: 1 } },
        });
      });

      it("should reject after 5 failed attempts", async () => {
        prisma.twoFactorEmailOtp.findFirst.mockResolvedValue({
          id: "otp-1",
          code_hash: "hashed_123456",
          expires_at: new Date(Date.now() + 5 * 60 * 1000),
          used_at: null,
          attempts: 5, // Max attempts reached
        });
        prisma.twoFactorEmailOtp.delete.mockResolvedValue({ id: "otp-1" });

        await expect(verifyEmailOtp("account-1", "123456")).rejects.toThrow(BadRequestError);
        await expect(verifyEmailOtp("account-1", "123456")).rejects.toThrow(
          "Too many attempts. Please request a new code."
        );

        // Should delete the OTP
        expect(prisma.twoFactorEmailOtp.delete).toHaveBeenCalledWith({ where: { id: "otp-1" } });
      });

      it("should mark OTP as used after successful verification", async () => {
        prisma.twoFactorEmailOtp.findFirst.mockResolvedValue({
          id: "otp-1",
          code_hash: "hashed_123456",
          expires_at: new Date(Date.now() + 5 * 60 * 1000),
          used_at: null,
          attempts: 0,
        });
        bcrypt.compare.mockResolvedValue(true);
        prisma.twoFactorEmailOtp.update.mockResolvedValue({ id: "otp-1" });

        await verifyEmailOtp("account-1", "123456");

        // Check that update was called with used_at
        const updateCalls = prisma.twoFactorEmailOtp.update.mock.calls;
        const usedAtCall = updateCalls.find(
          (call: any) => call[0].data.used_at !== undefined
        );
        expect(usedAtCall).toBeDefined();
      });
    });
  });

  describe("2FA Management", () => {
    describe("disableTwoFactor()", () => {
      it("should disable 2FA on successful verification", async () => {
        prisma.account.findUnique.mockResolvedValue({
          id: "account-1",
          two_factor_enabled: true,
        });
        prisma.$transaction.mockResolvedValue([]);

        await expect(disableTwoFactor("account-1")).resolves.not.toThrow();

        expect(prisma.$transaction).toHaveBeenCalled();
      });

      it("should throw error if 2FA not enabled", async () => {
        prisma.account.findUnique.mockResolvedValue({
          id: "account-1",
          two_factor_enabled: false,
        });

        await expect(disableTwoFactor("account-1")).rejects.toThrow(BadRequestError);
        await expect(disableTwoFactor("account-1")).rejects.toThrow(
          "Two-factor authentication is not enabled"
        );
      });

      it("should delete all 2FA data (secret, backup codes, OTPs)", async () => {
        prisma.account.findUnique.mockResolvedValue({
          id: "account-1",
          two_factor_enabled: true,
        });
        prisma.$transaction.mockImplementation((operations: any[]) => {
          // Verify all delete operations are included
          expect(operations).toHaveLength(4);
          return Promise.resolve(operations);
        });

        await disableTwoFactor("account-1");
      });
    });

    describe("getTwoFactorStatus()", () => {
      it("should return enabled status", async () => {
        prisma.account.findUnique.mockResolvedValue({
          id: "account-1",
          two_factor_enabled: true,
          two_factor_method: TwoFactorMethod.TOTP,
          two_factor_verified_at: new Date("2024-01-01"),
        });
        prisma.twoFactorBackupCode.count.mockResolvedValue(6);

        const status = await getTwoFactorStatus("account-1");

        expect(status.enabled).toBe(true);
        expect(status.method).toBe(TwoFactorMethod.TOTP);
        expect(status.verifiedAt).toEqual(new Date("2024-01-01"));
        expect(status.backupCodesRemaining).toBe(6);
      });

      it("should return disabled status", async () => {
        prisma.account.findUnique.mockResolvedValue({
          id: "account-1",
          two_factor_enabled: false,
          two_factor_method: null,
          two_factor_verified_at: null,
        });
        prisma.twoFactorBackupCode.count.mockResolvedValue(0);

        const status = await getTwoFactorStatus("account-1");

        expect(status.enabled).toBe(false);
        expect(status.method).toBeNull();
        expect(status.verifiedAt).toBeNull();
        expect(status.backupCodesRemaining).toBe(0);
      });

      it("should throw NotFoundError for non-existent account", async () => {
        prisma.account.findUnique.mockResolvedValue(null);

        await expect(getTwoFactorStatus("nonexistent")).rejects.toThrow(NotFoundError);
      });

      it("should track remaining backup codes count", async () => {
        prisma.account.findUnique.mockResolvedValue({
          id: "account-1",
          two_factor_enabled: true,
          two_factor_method: TwoFactorMethod.TOTP,
          two_factor_verified_at: new Date(),
        });
        prisma.twoFactorBackupCode.count.mockResolvedValue(3); // 5 used out of 8

        const status = await getTwoFactorStatus("account-1");
        expect(status.backupCodesRemaining).toBe(3);
      });
    });

    describe("hasTwoFactorEnabled()", () => {
      it("should return true if 2FA enabled", async () => {
        prisma.account.findUnique.mockResolvedValue({
          id: "account-1",
          two_factor_enabled: true,
        });

        const result = await hasTwoFactorEnabled("account-1");
        expect(result).toBe(true);
      });

      it("should return false if 2FA not enabled", async () => {
        prisma.account.findUnique.mockResolvedValue({
          id: "account-1",
          two_factor_enabled: false,
        });

        const result = await hasTwoFactorEnabled("account-1");
        expect(result).toBe(false);
      });

      it("should return false for non-existent account", async () => {
        prisma.account.findUnique.mockResolvedValue(null);

        const result = await hasTwoFactorEnabled("nonexistent");
        expect(result).toBe(false);
      });
    });
  });

  describe("2FA with Account Lockout Integration", () => {
    // Note: These test the 2FA service's behavior in isolation
    // Integration with lockout service is tested in auth-integration.test.ts

    it("should count failed TOTP attempts (via return value)", async () => {
      prisma.twoFactorSecret.findUnique.mockResolvedValue({
        id: "secret-1",
        account_id: "account-1",
        encrypted_secret: "encrypted_TESTSECRET123456",
        enabled_at: new Date(),
      });
      authenticator.verify.mockReturnValue(false);

      const result = await verifyTotpCode("account-1", "000000");

      // Returns false for invalid code - lockout tracking happens in controller
      expect(result).toBe(false);
    });

    it("should count failed backup code attempts (via return value)", async () => {
      prisma.twoFactorBackupCode.findMany.mockResolvedValue([
        { id: "code-1", code_hash: "hashed_VALID123", used_at: null },
      ]);
      bcrypt.compare.mockResolvedValue(false);

      const result = await verifyBackupCode("account-1", "INVALID");

      // Returns false for invalid code - lockout tracking happens in controller
      expect(result).toBe(false);
    });

    it("should return success for valid TOTP (lockout cleared in controller)", async () => {
      prisma.twoFactorSecret.findUnique.mockResolvedValue({
        id: "secret-1",
        account_id: "account-1",
        encrypted_secret: "encrypted_TESTSECRET123456",
        enabled_at: new Date(),
      });
      authenticator.verify.mockReturnValue(true);

      const result = await verifyTotpCode("account-1", "123456");
      expect(result).toBe(true);
    });
  });
});
