/**
 * Two-Factor Authentication Controller
 * Handles all 2FA endpoints: setup, verification, backup codes, email OTP
 */

import expressAsyncHandler from "express-async-handler";
import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import {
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
} from "../services/db/auth/two-factor-service.js";
import { getAccountService } from "../services/db/auth/account-service.js";
import {
  completeLoginFlowService,
  createAuditLogService,
} from "../services/db/auth/session-service.js";
import { setTokenCookies } from "../services/db/auth/token-service.js";
import { BadRequestError, UnauthorizedError } from "../middleware/appError.js";
import {
  createResponseMessages,
  getLanguageFromReq,
} from "../utils/response-translation-helper.js";
import { logger } from "../utils/logger.js";
import {
  logSecurityEvent,
  logTwoFactorVerified,
} from "../services/db/auth/security-logging-service.js";
import {
  recordFailedLoginAttempt,
  checkAccountLockout,
  clearFailedLoginAttempts,
  getRemainingLockoutMinutes,
} from "../services/db/auth/account-lockout-service.js";
import {
  trustDeviceFromRequestService,
  revokeAllTrustedDevicesService,
} from "../services/db/auth/trusted-device-service.js";

// Request body interfaces
interface VerifyCodeBody {
  code: string;
  trustDevice?: boolean;
}

interface DisableTwoFactorBody {
  password: string;
  code: string;
}

/**
 * POST /2fa/setup/init
 * Initialize 2FA setup - generates secret and QR code
 * Requires: Full authentication
 */
export const initSetup = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const accountId = req.account!.id;
  const email = req.account!.email;

  const setupData = await initializeTwoFactorSetup(accountId, email);

  // Audit log
  await createAuditLogService({
    account_id: accountId,
    action: "2FA_SETUP_INITIATED",
    entity: "Account",
    entity_id: accountId,
    ip_address: req.ip,
    user_agent: req.get("User-Agent"),
  });

  logger.info("2FA setup initiated");

  res.status(200).json({
    message: rm.auth.twoFactorSetupInitiated
      ? rm.auth.twoFactorSetupInitiated()
      : "2FA setup initiated",
    data: {
      qrCodeDataUrl: setupData.qrCodeDataUrl,
      manualEntryKey: setupData.manualEntryKey,
    },
  });
});

/**
 * POST /2fa/setup/verify
 * Verify TOTP code and enable 2FA
 * Returns backup codes on success
 * Requires: Full authentication
 */
export const verifySetup = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const accountId = req.account!.id;
  const { code } = req.body as VerifyCodeBody;

  if (!code || code.length !== 6) {
    throw new BadRequestError(
      rm.error.twoFactor?.invalidCode
        ? rm.error.twoFactor.invalidCode()
        : "Invalid verification code"
    );
  }

  const result = await verifyAndEnableTwoFactor(accountId, code);

  // Audit log
  await createAuditLogService({
    account_id: accountId,
    action: "2FA_ENABLED",
    entity: "Account",
    entity_id: accountId,
    ip_address: req.ip,
    user_agent: req.get("User-Agent"),
  });

  logger.info("2FA enabled", { accountId });

  res.status(200).json({
    message: rm.auth.twoFactorEnabled
      ? rm.auth.twoFactorEnabled()
      : "Two-factor authentication enabled",
    data: {
      backupCodes: result.backupCodes,
    },
  });
});

/**
 * POST /2fa/verify
 * Verify TOTP code during login
 * Requires: Partial token (2FA pending)
 */
export const verifyCode = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const accountId = req.account!.id;
  const { code, trustDevice } = req.body as VerifyCodeBody;

  // Check if account is locked before attempting verification
  const lockoutStatus = await checkAccountLockout(accountId);
  if (lockoutStatus.isLocked) {
    const remainingMinutes = getRemainingLockoutMinutes(lockoutStatus.lockoutUntil);

    // Log security event
    setImmediate(() => {
      logSecurityEvent({
        accountId,
        req,
        status: "ACCOUNT_LOCKED",
        failureReason: "Account locked during 2FA verification",
      }).catch(() => {});
    });

    res.status(423).json({
      success: false,
      error: "ACCOUNT_LOCKED",
      message: rm.error.auth.accountLocked
        ? rm.error.auth.accountLocked({ minutes: remainingMinutes })
        : `Your account is locked for ${remainingMinutes} minutes.`,
      data: {
        remainingMinutes,
        lockoutUntil: lockoutStatus.lockoutUntil?.toISOString(),
      },
    });
    return;
  }

  if (!code || code.length !== 6) {
    throw new BadRequestError(
      rm.error.twoFactor?.invalidCode
        ? rm.error.twoFactor.invalidCode()
        : "Invalid verification code"
    );
  }

  const isValid = await verifyTotpCode(accountId, code);

  if (!isValid) {
    // Record failed attempt for lockout tracking
    const lockoutResult = await recordFailedLoginAttempt(accountId, req.ip, req.get("User-Agent"));

    // Log security event
    setImmediate(() => {
      logSecurityEvent({
        accountId,
        req,
        status: "FAILED_2FA",
        failureReason: "Invalid TOTP code",
      }).catch(() => {});
    });

    // If account was just locked, return 423
    if (lockoutResult.isLocked) {
      res.status(423).json({
        success: false,
        error: "ACCOUNT_LOCKED",
        message: rm.error.auth.accountLocked
          ? rm.error.auth.accountLocked({ minutes: lockoutResult.lockoutDurationMinutes })
          : `Your account has been locked for ${lockoutResult.lockoutDurationMinutes} minutes due to too many failed attempts.`,
        data: {
          remainingMinutes: lockoutResult.lockoutDurationMinutes,
          lockoutUntil: lockoutResult.lockoutUntil?.toISOString(),
        },
      });
      return;
    }

    throw new UnauthorizedError(
      rm.error.twoFactor?.invalidCode
        ? rm.error.twoFactor.invalidCode()
        : "Invalid verification code"
    );
  }

  // Clear failed attempts on successful 2FA verification
  await clearFailedLoginAttempts(accountId);

  // Complete login flow - issue full tokens
  const isMobile = req.get("X-Client-Type") === "mobile";

  const loginResult = await completeLoginFlowService(req, accountId, { isMobile });

  // Get account details for response
  const account = await getAccountService({ id: accountId });

  // Log successful security event
  setImmediate(() => {
    logSecurityEvent({
      accountId,
      req,
      status: "SUCCESS",
    }).catch(() => {});
  });

  // Log 2FA verification for audit trail
  setImmediate(() => {
    logTwoFactorVerified(req, accountId, "totp").catch(() => {});
  });

  // Handle trust device request
  let trustedDeviceCreated = false;
  if (trustDevice === true) {
    try {
      await trustDeviceFromRequestService(req, accountId);
      trustedDeviceCreated = true;
      logger.info("Device trusted after 2FA verification", { accountId });
    } catch (error) {
      logger.warn("Failed to trust device", { accountId, error });
      // Don't fail the login if device trust fails
    }
  }

  // Set cookies for web clients
  if (!isMobile) {
    setTokenCookies(res, loginResult.tokens, loginResult.device_session.device_id);
  }

  logger.info("2FA verification successful", { accountId });

  res.status(200).json({
    message: rm.auth.twoFactorVerified
      ? rm.auth.twoFactorVerified()
      : "Two-factor authentication verified",
    data: {
      accessToken: loginResult.tokens.accessToken,
      refreshToken: loginResult.tokens.refreshToken,
      expiresAt: loginResult.tokens.accessTokenExpiresAt,
      account: {
        id: account!.id,
        email: account!.email,
        entity_type: account!.entity_type,
        entity_id: account!.entity_id,
        onboarding_completed_at: account!.onboarding_completed_at,
      },
      trusted_device_created: trustedDeviceCreated,
    },
  });
});

/**
 * POST /2fa/backup/verify
 * Verify backup code during login
 * Requires: Partial token (2FA pending)
 */
export const verifyBackup = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const accountId = req.account!.id;
  const { code, trustDevice } = req.body as VerifyCodeBody;

  // Check if account is locked before attempting verification
  const lockoutStatus = await checkAccountLockout(accountId);
  if (lockoutStatus.isLocked) {
    const remainingMinutes = getRemainingLockoutMinutes(lockoutStatus.lockoutUntil);

    setImmediate(() => {
      logSecurityEvent({
        accountId,
        req,
        status: "ACCOUNT_LOCKED",
        failureReason: "Account locked during backup code verification",
      }).catch(() => {});
    });

    res.status(423).json({
      success: false,
      error: "ACCOUNT_LOCKED",
      message: rm.error.auth.accountLocked
        ? rm.error.auth.accountLocked({ minutes: remainingMinutes })
        : `Your account is locked for ${remainingMinutes} minutes.`,
      data: {
        remainingMinutes,
        lockoutUntil: lockoutStatus.lockoutUntil?.toISOString(),
      },
    });
    return;
  }

  if (!code || code.length < 8) {
    throw new BadRequestError(
      rm.error.twoFactor?.invalidBackupCode
        ? rm.error.twoFactor.invalidBackupCode()
        : "Invalid backup code"
    );
  }

  const isValid = await verifyBackupCode(accountId, code);

  if (!isValid) {
    // Record failed attempt for lockout tracking
    const lockoutResult = await recordFailedLoginAttempt(accountId, req.ip, req.get("User-Agent"));

    // Log security event
    setImmediate(() => {
      logSecurityEvent({
        accountId,
        req,
        status: "FAILED_2FA_BACKUP",
        failureReason: "Invalid backup code",
      }).catch(() => {});
    });

    // If account was just locked, return 423
    if (lockoutResult.isLocked) {
      res.status(423).json({
        success: false,
        error: "ACCOUNT_LOCKED",
        message: rm.error.auth.accountLocked
          ? rm.error.auth.accountLocked({ minutes: lockoutResult.lockoutDurationMinutes })
          : `Your account has been locked for ${lockoutResult.lockoutDurationMinutes} minutes due to too many failed attempts.`,
        data: {
          remainingMinutes: lockoutResult.lockoutDurationMinutes,
          lockoutUntil: lockoutResult.lockoutUntil?.toISOString(),
        },
      });
      return;
    }

    throw new UnauthorizedError(
      rm.error.twoFactor?.invalidBackupCode
        ? rm.error.twoFactor.invalidBackupCode()
        : "Invalid backup code"
    );
  }

  // Clear failed attempts on successful verification
  await clearFailedLoginAttempts(accountId);

  // Complete login flow
  const isMobile = req.get("X-Client-Type") === "mobile";

  const loginResult = await completeLoginFlowService(req, accountId, { isMobile });

  const account = await getAccountService({ id: accountId });

  // Log successful security event
  setImmediate(() => {
    logSecurityEvent({
      accountId,
      req,
      status: "SUCCESS",
    }).catch(() => {});
  });

  // Log backup code usage for audit trail
  setImmediate(() => {
    logTwoFactorVerified(req, accountId, "backup_code").catch(() => {});
  });

  // Handle trust device request
  let trustedDeviceCreated = false;
  if (trustDevice === true) {
    try {
      await trustDeviceFromRequestService(req, accountId);
      trustedDeviceCreated = true;
      logger.info("Device trusted after backup code verification", { accountId });
    } catch (error) {
      logger.warn("Failed to trust device", { accountId, error });
    }
  }

  if (!isMobile) {
    setTokenCookies(res, loginResult.tokens, loginResult.device_session.device_id);
  }

  // Get remaining backup codes count
  const status = await getTwoFactorStatus(accountId);

  logger.info("2FA backup code used", { accountId, remainingCodes: status.backupCodesRemaining });

  res.status(200).json({
    message: rm.auth.twoFactorVerified
      ? rm.auth.twoFactorVerified()
      : "Two-factor authentication verified",
    data: {
      accessToken: loginResult.tokens.accessToken,
      refreshToken: loginResult.tokens.refreshToken,
      expiresAt: loginResult.tokens.accessTokenExpiresAt,
      account: {
        id: account!.id,
        email: account!.email,
        entity_type: account!.entity_type,
        entity_id: account!.entity_id,
        onboarding_completed_at: account!.onboarding_completed_at,
      },
      backupCodesRemaining: status.backupCodesRemaining,
      trusted_device_created: trustedDeviceCreated,
    },
  });
});

/**
 * POST /2fa/email/send
 * Send email OTP for 2FA verification
 * Requires: Partial token (2FA pending)
 */
export const sendEmailCode = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const accountId = req.account!.id;
  const email = await getAccountEmail(accountId);

  // sendEmailOtp generates code, stores hash, and sends email via sendTwoFactorEmail
  const result = await sendEmailOtp(accountId, email, { language });

  // Audit log
  await createAuditLogService({
    account_id: accountId,
    action: "2FA_EMAIL_SENT",
    entity: "Account",
    entity_id: accountId,
    ip_address: req.ip,
    user_agent: req.get("User-Agent"),
  });

  res.status(200).json({
    message: rm.auth.twoFactorEmailSent
      ? rm.auth.twoFactorEmailSent()
      : "Verification code sent to your email",
    data: {
      expiresAt: result.expiresAt,
    },
  });
});

/**
 * POST /2fa/email/verify
 * Verify email OTP during login
 * Requires: Partial token (2FA pending)
 */
export const verifyEmailCode = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const accountId = req.account!.id;
  const { code, trustDevice } = req.body as VerifyCodeBody;

  // Check if account is locked before attempting verification
  const lockoutStatus = await checkAccountLockout(accountId);
  if (lockoutStatus.isLocked) {
    const remainingMinutes = getRemainingLockoutMinutes(lockoutStatus.lockoutUntil);

    setImmediate(() => {
      logSecurityEvent({
        accountId,
        req,
        status: "ACCOUNT_LOCKED",
        failureReason: "Account locked during email OTP verification",
      }).catch(() => {});
    });

    res.status(423).json({
      success: false,
      error: "ACCOUNT_LOCKED",
      message: rm.error.auth.accountLocked
        ? rm.error.auth.accountLocked({ minutes: remainingMinutes })
        : `Your account is locked for ${remainingMinutes} minutes.`,
      data: {
        remainingMinutes,
        lockoutUntil: lockoutStatus.lockoutUntil?.toISOString(),
      },
    });
    return;
  }

  if (!code || code.length !== 6) {
    throw new BadRequestError(
      rm.error.twoFactor?.invalidCode
        ? rm.error.twoFactor.invalidCode()
        : "Invalid verification code"
    );
  }

  const isValid = await verifyEmailOtp(accountId, code);

  if (!isValid) {
    // Record failed attempt for lockout tracking
    const lockoutResult = await recordFailedLoginAttempt(accountId, req.ip, req.get("User-Agent"));

    // Log security event
    setImmediate(() => {
      logSecurityEvent({
        accountId,
        req,
        status: "FAILED_2FA",
        failureReason: "Invalid email OTP code",
      }).catch(() => {});
    });

    // If account was just locked, return 423
    if (lockoutResult.isLocked) {
      res.status(423).json({
        success: false,
        error: "ACCOUNT_LOCKED",
        message: rm.error.auth.accountLocked
          ? rm.error.auth.accountLocked({ minutes: lockoutResult.lockoutDurationMinutes })
          : `Your account has been locked for ${lockoutResult.lockoutDurationMinutes} minutes due to too many failed attempts.`,
        data: {
          remainingMinutes: lockoutResult.lockoutDurationMinutes,
          lockoutUntil: lockoutResult.lockoutUntil?.toISOString(),
        },
      });
      return;
    }

    throw new UnauthorizedError(
      rm.error.twoFactor?.invalidCode
        ? rm.error.twoFactor.invalidCode()
        : "Invalid verification code"
    );
  }

  // Clear failed attempts on successful verification
  await clearFailedLoginAttempts(accountId);

  // Complete login flow
  const isMobile = req.get("X-Client-Type") === "mobile";

  const loginResult = await completeLoginFlowService(req, accountId, { isMobile });

  const account = await getAccountService({ id: accountId });

  // Log successful security event
  setImmediate(() => {
    logSecurityEvent({
      accountId,
      req,
      status: "SUCCESS",
    }).catch(() => {});
  });

  // Log email OTP verification for audit trail
  setImmediate(() => {
    logTwoFactorVerified(req, accountId, "email").catch(() => {});
  });

  // Handle trust device request
  let trustedDeviceCreated = false;
  if (trustDevice === true) {
    try {
      await trustDeviceFromRequestService(req, accountId);
      trustedDeviceCreated = true;
      logger.info("Device trusted after email OTP verification", { accountId });
    } catch (error) {
      logger.warn("Failed to trust device", { accountId, error });
    }
  }

  if (!isMobile) {
    setTokenCookies(res, loginResult.tokens, loginResult.device_session.device_id);
  }

  res.status(200).json({
    message: rm.auth.twoFactorVerified
      ? rm.auth.twoFactorVerified()
      : "Two-factor authentication verified",
    data: {
      accessToken: loginResult.tokens.accessToken,
      refreshToken: loginResult.tokens.refreshToken,
      expiresAt: loginResult.tokens.accessTokenExpiresAt,
      account: {
        id: account!.id,
        email: account!.email,
        entity_type: account!.entity_type,
        entity_id: account!.entity_id,
        onboarding_completed_at: account!.onboarding_completed_at,
      },
      trusted_device_created: trustedDeviceCreated,
    },
  });
});

/**
 * POST /2fa/backup/regenerate
 * Regenerate backup codes
 * Requires: Full authentication + 2FA code verification
 */
export const regenerateCodes = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const accountId = req.account!.id;
  const { code } = req.body as VerifyCodeBody;

  // Verify current 2FA code first
  if (!code || code.length !== 6) {
    throw new BadRequestError(
      rm.error.twoFactor?.invalidCode
        ? rm.error.twoFactor.invalidCode()
        : "Invalid verification code"
    );
  }

  const isValid = await verifyTotpCode(accountId, code);
  if (!isValid) {
    throw new UnauthorizedError(
      rm.error.twoFactor?.invalidCode
        ? rm.error.twoFactor.invalidCode()
        : "Invalid verification code"
    );
  }

  const backupCodes = await regenerateBackupCodes(accountId);

  // Audit log
  await createAuditLogService({
    account_id: accountId,
    action: "2FA_BACKUP_REGENERATED",
    entity: "Account",
    entity_id: accountId,
    ip_address: req.ip,
    user_agent: req.get("User-Agent"),
  });

  logger.info("2FA backup codes regenerated", { accountId });

  res.status(200).json({
    message: rm.auth.backupCodesRegenerated
      ? rm.auth.backupCodesRegenerated()
      : "Backup codes regenerated",
    data: {
      backupCodes,
    },
  });
});

/**
 * POST /2fa/disable
 * Disable 2FA
 * Requires: Full authentication + password + 2FA code
 */
export const disable = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const accountId = req.account!.id;
  const { password, code } = req.body as DisableTwoFactorBody;

  // Get account with password
  const account = await getAccountService({ id: accountId });
  if (!account?.password) {
    throw new BadRequestError(
      rm.error.auth.noPassword ? rm.error.auth.noPassword() : "Account has no password set"
    );
  }

  // Verify password
  const isPasswordValid = await bcrypt.compare(password, account.password);
  if (!isPasswordValid) {
    throw new UnauthorizedError(rm.error.auth.invalidCredentials());
  }

  // Verify 2FA code
  if (!code || code.length !== 6) {
    throw new BadRequestError(
      rm.error.twoFactor?.invalidCode
        ? rm.error.twoFactor.invalidCode()
        : "Invalid verification code"
    );
  }

  const isCodeValid = await verifyTotpCode(accountId, code);
  if (!isCodeValid) {
    throw new UnauthorizedError(
      rm.error.twoFactor?.invalidCode
        ? rm.error.twoFactor.invalidCode()
        : "Invalid verification code"
    );
  }

  await disableTwoFactor(accountId);

  // Revoke all trusted devices (2FA disable invalidates device trust)
  await revokeAllTrustedDevicesService(accountId, "2fa_disabled");

  // Audit log
  await createAuditLogService({
    account_id: accountId,
    action: "2FA_DISABLED",
    entity: "Account",
    entity_id: accountId,
    ip_address: req.ip,
    user_agent: req.get("User-Agent"),
  });

  logger.info("2FA disabled", { accountId });

  res.status(200).json({
    message: rm.auth.twoFactorDisabled
      ? rm.auth.twoFactorDisabled()
      : "Two-factor authentication disabled",
  });
});

/**
 * GET /2fa/status
 * Get 2FA status for current account
 * Requires: Full authentication
 */
export const getStatus = expressAsyncHandler(async (req: Request, res: Response) => {
  const accountId = req.account!.id;

  const status = await getTwoFactorStatus(accountId);

  res.status(200).json({
    data: {
      enabled: status.enabled,
      method: status.method,
      verifiedAt: status.verifiedAt,
      backupCodesRemaining: status.backupCodesRemaining,
    },
  });
});
