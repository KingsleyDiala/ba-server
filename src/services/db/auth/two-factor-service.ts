/**
 * Two-Factor Authentication Service
 * Handles TOTP setup, verification, backup codes, and email OTP
 */

import { TwoFactorMethod } from "@prisma/client";
import { authenticator } from "otplib";
import QRCode from "qrcode";
import bcrypt from "bcryptjs";
import prisma from "../../../prismaClient.js";
import {
  encrypt,
  decrypt,
  generateBackupCodes,
  generateEmailOtpCode,
} from "../../../utils/crypto-utils.js";
import { BadRequestError, NotFoundError, UnauthorizedError } from "../../../middleware/appError.js";
import { serviceMessages } from "../../../utils/service-translation-helper.js";
import { sendTwoFactorEmail } from "../../../templates/email/email-service.js";
import { logger } from "../../../utils/logger.js";

// Configure TOTP settings
authenticator.options = {
  window: 1, // Allow 1 step drift (30 seconds before/after)
  step: 30, // 30 second window
};

const APP_NAME = "BA Fahrschule";
const BACKUP_CODES_COUNT = 8;
const EMAIL_OTP_EXPIRY_MINUTES = 10;
const MAX_EMAIL_OTP_ATTEMPTS = 5;

// Types
export interface TwoFactorSetupResponse {
  secret: string;
  qrCodeDataUrl: string;
  manualEntryKey: string;
}

export interface TwoFactorVerifyResponse {
  success: boolean;
  backupCodes?: string[];
}

export interface TwoFactorStatus {
  enabled: boolean;
  method: TwoFactorMethod | null;
  verifiedAt: Date | null;
  backupCodesRemaining: number;
}

/**
 * Initialize 2FA setup - generates secret and QR code
 * Does NOT enable 2FA yet - user must verify first
 */
export async function initializeTwoFactorSetup(
  accountId: string,
  email: string
): Promise<TwoFactorSetupResponse> {
  // Check if 2FA is already enabled
  const account = await prisma.account.findUnique({
    where: { id: accountId },
    select: { two_factor_enabled: true },
  });

  if (!account) {
    throw new NotFoundError(serviceMessages.validation.notFound("Account"));
  }

  if (account.two_factor_enabled) {
    throw new BadRequestError("Two-factor authentication is already enabled");
  }

  // Generate new TOTP secret
  const secret = authenticator.generateSecret();

  // Create or update the TwoFactorSecret record (pending verification)
  await prisma.twoFactorSecret.upsert({
    where: { account_id: accountId },
    update: {
      encrypted_secret: encrypt(secret),
      method: TwoFactorMethod.TOTP,
      verified_at: null,
      enabled_at: null,
    },
    create: {
      account_id: accountId,
      encrypted_secret: encrypt(secret),
      method: TwoFactorMethod.TOTP,
    },
  });

  // Generate QR code
  const otpauthUrl = authenticator.keyuri(email, APP_NAME, secret);
  const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl, {
    width: 256,
    margin: 2,
    color: {
      dark: "#000000",
      light: "#ffffff",
    },
  });

  // Format secret for manual entry (groups of 4)
  const manualEntryKey = secret.match(/.{1,4}/g)?.join(" ") || secret;

  return {
    secret,
    qrCodeDataUrl,
    manualEntryKey,
  };
}

/**
 * Verify TOTP code during setup and enable 2FA
 * Returns backup codes on successful verification
 */
export async function verifyAndEnableTwoFactor(
  accountId: string,
  code: string
): Promise<TwoFactorVerifyResponse> {
  // Get the pending secret
  const twoFactorSecret = await prisma.twoFactorSecret.findUnique({
    where: { account_id: accountId },
  });

  if (!twoFactorSecret) {
    throw new BadRequestError("Two-factor setup not initialized. Please start setup first.");
  }

  if (twoFactorSecret.enabled_at) {
    throw new BadRequestError("Two-factor authentication is already enabled");
  }

  // Decrypt and verify the code
  const secret = decrypt(twoFactorSecret.encrypted_secret);
  const isValid = authenticator.verify({ token: code, secret });

  if (!isValid) {
    throw new UnauthorizedError("Invalid verification code");
  }

  // Generate backup codes
  const backupCodes = generateBackupCodes(BACKUP_CODES_COUNT);
  const hashedCodes = await Promise.all(backupCodes.map(code => bcrypt.hash(code, 12)));

  // Transaction: enable 2FA, store backup codes, update account
  await prisma.$transaction([
    // Mark secret as verified and enabled
    prisma.twoFactorSecret.update({
      where: { account_id: accountId },
      data: {
        verified_at: new Date(),
        enabled_at: new Date(),
      },
    }),
    // Delete any existing backup codes
    prisma.twoFactorBackupCode.deleteMany({
      where: { account_id: accountId },
    }),
    // Create new backup codes
    prisma.twoFactorBackupCode.createMany({
      data: hashedCodes.map(hash => ({
        account_id: accountId,
        code_hash: hash,
      })),
    }),
    // Enable 2FA on account
    prisma.account.update({
      where: { id: accountId },
      data: {
        two_factor_enabled: true,
        two_factor_method: TwoFactorMethod.TOTP,
        two_factor_verified_at: new Date(),
      },
    }),
  ]);

  return {
    success: true,
    backupCodes,
  };
}

/**
 * Verify TOTP code during login
 */
export async function verifyTotpCode(accountId: string, code: string): Promise<boolean> {
  const twoFactorSecret = await prisma.twoFactorSecret.findUnique({
    where: { account_id: accountId },
  });

  if (!twoFactorSecret || !twoFactorSecret.enabled_at) {
    throw new BadRequestError("Two-factor authentication is not enabled");
  }

  const secret = decrypt(twoFactorSecret.encrypted_secret);
  return authenticator.verify({ token: code, secret });
}

/**
 * Verify backup code during login
 * Marks the code as used after successful verification
 */
export async function verifyBackupCode(accountId: string, code: string): Promise<boolean> {
  // Get all unused backup codes for this account
  const backupCodes = await prisma.twoFactorBackupCode.findMany({
    where: {
      account_id: accountId,
      used_at: null,
    },
  });

  if (backupCodes.length === 0) {
    throw new BadRequestError("No backup codes available");
  }

  // Check each code
  for (const backupCode of backupCodes) {
    const isMatch = await bcrypt.compare(
      code.replace(/\s/g, "").toUpperCase(),
      backupCode.code_hash
    );
    if (isMatch) {
      // Mark as used
      await prisma.twoFactorBackupCode.update({
        where: { id: backupCode.id },
        data: { used_at: new Date() },
      });
      return true;
    }
  }

  return false;
}

/**
 * Send email OTP for 2FA verification
 */
export async function sendEmailOtp(
  accountId: string,
  email: string,
  options: { language?: "de" | "en"; firstName?: string } = {}
): Promise<{ expiresAt: Date; otpCode?: string }> {
  const { language = "de", firstName } = options;

  // Delete any existing unexpired OTPs
  await prisma.twoFactorEmailOtp.deleteMany({
    where: {
      account_id: accountId,
      expires_at: { gt: new Date() },
    },
  });

  // Generate new OTP
  const otpCode = generateEmailOtpCode();
  const expiresAt = new Date(Date.now() + EMAIL_OTP_EXPIRY_MINUTES * 60 * 1000);
  const codeHash = await bcrypt.hash(otpCode, 12);

  // Store hashed OTP
  await prisma.twoFactorEmailOtp.create({
    data: {
      account_id: accountId,
      code_hash: codeHash,
      expires_at: expiresAt,
    },
  });

  // Send email with OTP code
  await sendTwoFactorEmail(email, otpCode, {
    language,
    expiryMinutes: EMAIL_OTP_EXPIRY_MINUTES,
    firstName,
  });

  logger.info("2FA Email OTP sent", { email: email.substring(0, 3) + "***", expiresAt });

  // Return OTP code only in development for testing
  return {
    expiresAt,
    ...(process.env.NODE_ENV === "development" && { otpCode }),
  };
}

/**
 * Verify email OTP during login
 */
export async function verifyEmailOtp(accountId: string, code: string): Promise<boolean> {
  // Get the latest unexpired OTP
  const emailOtp = await prisma.twoFactorEmailOtp.findFirst({
    where: {
      account_id: accountId,
      expires_at: { gt: new Date() },
      used_at: null,
    },
    orderBy: { created_at: "desc" },
  });

  if (!emailOtp) {
    throw new BadRequestError("No valid email code found. Please request a new code.");
  }

  // Check attempts
  if (emailOtp.attempts >= MAX_EMAIL_OTP_ATTEMPTS) {
    // Delete the OTP to force requesting a new one
    await prisma.twoFactorEmailOtp.delete({ where: { id: emailOtp.id } });
    throw new BadRequestError("Too many attempts. Please request a new code.");
  }

  // Increment attempts
  await prisma.twoFactorEmailOtp.update({
    where: { id: emailOtp.id },
    data: { attempts: { increment: 1 } },
  });

  // Verify code
  const isMatch = await bcrypt.compare(code, emailOtp.code_hash);

  if (isMatch) {
    // Mark as used
    await prisma.twoFactorEmailOtp.update({
      where: { id: emailOtp.id },
      data: { used_at: new Date() },
    });
    return true;
  }

  return false;
}

/**
 * Regenerate backup codes (requires 2FA verification first)
 */
export async function regenerateBackupCodes(accountId: string): Promise<string[]> {
  const account = await prisma.account.findUnique({
    where: { id: accountId },
    select: { two_factor_enabled: true },
  });

  if (!account?.two_factor_enabled) {
    throw new BadRequestError("Two-factor authentication is not enabled");
  }

  // Generate new codes
  const backupCodes = generateBackupCodes(BACKUP_CODES_COUNT);
  const hashedCodes = await Promise.all(backupCodes.map(code => bcrypt.hash(code, 12)));

  // Replace existing codes
  await prisma.$transaction([
    prisma.twoFactorBackupCode.deleteMany({
      where: { account_id: accountId },
    }),
    prisma.twoFactorBackupCode.createMany({
      data: hashedCodes.map(hash => ({
        account_id: accountId,
        code_hash: hash,
      })),
    }),
  ]);

  return backupCodes;
}

/**
 * Disable 2FA (requires password verification + 2FA code)
 */
export async function disableTwoFactor(accountId: string): Promise<void> {
  const account = await prisma.account.findUnique({
    where: { id: accountId },
    select: { two_factor_enabled: true },
  });

  if (!account?.two_factor_enabled) {
    throw new BadRequestError("Two-factor authentication is not enabled");
  }

  // Transaction: remove all 2FA data
  await prisma.$transaction([
    // Delete secret
    prisma.twoFactorSecret.deleteMany({
      where: { account_id: accountId },
    }),
    // Delete backup codes
    prisma.twoFactorBackupCode.deleteMany({
      where: { account_id: accountId },
    }),
    // Delete email OTPs
    prisma.twoFactorEmailOtp.deleteMany({
      where: { account_id: accountId },
    }),
    // Update account
    prisma.account.update({
      where: { id: accountId },
      data: {
        two_factor_enabled: false,
        two_factor_method: null,
        two_factor_verified_at: null,
      },
    }),
  ]);
}

/**
 * Get 2FA status for an account
 */
export async function getTwoFactorStatus(accountId: string): Promise<TwoFactorStatus> {
  const account = await prisma.account.findUnique({
    where: { id: accountId },
    select: {
      two_factor_enabled: true,
      two_factor_method: true,
      two_factor_verified_at: true,
    },
  });

  if (!account) {
    throw new NotFoundError(serviceMessages.validation.notFound("Account"));
  }

  // Count remaining backup codes
  const backupCodesRemaining = await prisma.twoFactorBackupCode.count({
    where: {
      account_id: accountId,
      used_at: null,
    },
  });

  return {
    enabled: account.two_factor_enabled,
    method: account.two_factor_method,
    verifiedAt: account.two_factor_verified_at,
    backupCodesRemaining,
  };
}

/**
 * Check if account has 2FA enabled
 */
export async function hasTwoFactorEnabled(accountId: string): Promise<boolean> {
  const account = await prisma.account.findUnique({
    where: { id: accountId },
    select: { two_factor_enabled: true },
  });
  return account?.two_factor_enabled ?? false;
}

/**
 * Get account email for sending OTP
 */
export async function getAccountEmail(accountId: string): Promise<string> {
  const account = await prisma.account.findUnique({
    where: { id: accountId },
    select: { email: true },
  });

  if (!account) {
    throw new NotFoundError(serviceMessages.validation.notFound("Account"));
  }

  return account.email;
}
