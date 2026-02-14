/**
 * Two-Factor Authentication Routes
 * All routes prefixed with /api/v1/2fa
 */

import express from "express";
import {
  initSetup,
  verifySetup,
  verifyCode,
  verifyBackup,
  sendEmailCode,
  verifyEmailCode,
  regenerateCodes,
  disable,
  getStatus,
} from "../controllers/two-factor-controller.js";
import {
  authenticateAccount,
  authenticatePartialToken,
} from "../middleware/account-auth-middleware.js";
import {
  validateTotpCode,
  validateBackupCode,
  validateDisableTwoFactor,
} from "../middleware/validators/two-factor-validation.js";
import {
  twoFactorVerifyLimiter,
  twoFactorEmailLimiter,
} from "../middleware/rateLimiterMiddlware.js";

const router = express.Router();

// ============================================================
// Setup Routes (require full authentication)
// ============================================================

/**
 * POST /2fa/setup/init
 * Initialize 2FA setup - generates secret and QR code
 */
router.post("/setup/init", authenticateAccount, initSetup);

/**
 * POST /2fa/setup/verify
 * Verify TOTP code and enable 2FA
 */
router.post("/setup/verify", authenticateAccount, validateTotpCode, verifySetup);

// ============================================================
// Verification Routes (require partial token - during login)
// ============================================================

/**
 * POST /2fa/verify
 * Verify TOTP code during login
 */
router.post(
  "/verify",
  twoFactorVerifyLimiter,
  authenticatePartialToken,
  validateTotpCode,
  verifyCode
);

/**
 * POST /2fa/backup/verify
 * Verify backup code during login
 */
router.post(
  "/backup/verify",
  twoFactorVerifyLimiter,
  authenticatePartialToken,
  validateBackupCode,
  verifyBackup
);

/**
 * POST /2fa/email/send
 * Send email OTP for 2FA verification
 */
router.post("/email/send", twoFactorEmailLimiter, authenticatePartialToken, sendEmailCode);

/**
 * POST /2fa/email/verify
 * Verify email OTP during login
 */
router.post(
  "/email/verify",
  twoFactorVerifyLimiter,
  authenticatePartialToken,
  validateTotpCode, // Same 6-digit format
  verifyEmailCode
);

// ============================================================
// Management Routes (require full authentication)
// ============================================================

/**
 * POST /2fa/backup/regenerate
 * Regenerate backup codes (requires current 2FA code)
 */
router.post("/backup/regenerate", authenticateAccount, validateTotpCode, regenerateCodes);

/**
 * POST /2fa/disable
 * Disable 2FA (requires password + 2FA code)
 */
router.post("/disable", authenticateAccount, validateDisableTwoFactor, disable);

/**
 * GET /2fa/status
 * Get 2FA status for current account
 */
router.get("/status", authenticateAccount, getStatus);

export default router;
