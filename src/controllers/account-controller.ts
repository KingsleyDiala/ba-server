import expressAsyncHandler from "express-async-handler";
import jwt from "jsonwebtoken";
import { EntityType } from "@prisma/client";
import { generateDeviceIdFromRequest } from "../utils/device-id.js";
import { logger } from "../utils/logger.js";
import {
  getAllAccountsService,
  getAccountService,
  createAccountService,
  updateAccountService,
  deleteAccountsService,
  authenticateAccountService,
  generatePasswordResetTokenService,
  generatePasswordResetCodeService,
  verifyPasswordResetCodeService,
  resetPasswordService,
  changePasswordService,
  verifyEmailService,
  getAccountByEntityService,
  createAccountForEntityService,
  updatePushTokenService,
  registerPushTokenService,
  removePushTokenService,
  verifyEmailWithTokenService,
  setInitialPasswordService,
  resendVerificationTokenService,
} from "../services/db/auth/account-service.js";
import {
  sendSetPasswordEmailService,
  sendPasswordChangedEmailService,
  sendWelcomeEmailService,
} from "../services/db/fahrschule/studentEmailService.js";
import {
  completeLoginFlowService,
  getActiveSessionsWithDeviceInfoService,
  revokeSessionService,
  revokeSessionByDeviceService,
  revokeAllSessionsService,
  createAuditLogService,
} from "../services/db/auth/session-service.js";
import { getAccountPermissions, getAccountRolesService } from "../services/db/auth/role-service.js";
import { sendAccountPasswordResetEmail } from "../utils/sendGrid.js";
import { sendPasswordResetCodeTemplateEmail } from "../templates/email/email-service.js";
import { BadRequestError, UnauthorizedError } from "../middleware/appError.js";
import {
  refreshTokens as refreshTokensService,
  setTokenCookies,
  clearTokenCookies,
  generatePartialToken,
} from "../services/db/auth/token-service.js";
import { hasTwoFactorEnabled } from "../services/db/auth/two-factor-service.js";
import {
  isDeviceTrustedFromRequestService,
  updateTrustedDeviceLastUsedService,
  revokeAllTrustedDevicesService,
} from "../services/db/auth/trusted-device-service.js";
import {
  createResponseMessages,
  createTranslationHelpers,
  getLanguageFromReq,
} from "../utils/response-translation-helper.js";
import { Request, Response } from "express";
import {
  logSecurityEvent,
  logTokenRefreshSuccess,
  logTokenRefreshFailed,
  LoginStatus,
} from "../services/db/auth/security-logging-service.js";
import {
  checkAccountLockout,
  recordFailedLoginAttempt,
  clearFailedLoginAttempts,
  getRemainingLockoutMinutes,
  checkIpAddressThrottle,
} from "../services/db/auth/account-lockout-service.js";
import prisma from "../prismaClient.js";
import { getCompanySettings as getCompanySettingsService } from "../services/db/fahrschule/companySettings.js";
import { isInstructorMobileAccessEnabled } from "../services/db/fahrschule/instructor-mobile-settings.js";

// Token expiry constants
const ACCESS_TOKEN_EXPIRY = 15 * 60 * 1000; // 15 minutes
const REFRESH_TOKEN_EXPIRY_WEB = 6 * 60 * 60 * 1000; // 6 hours for web (admin panel)
const REFRESH_TOKEN_EXPIRY_MOBILE = 30 * 24 * 60 * 60 * 1000; // 30 days for mobile app

/**
 * Check if request is from mobile client based on X-Client-Type header
 */
function isMobileClient(req: Request): boolean {
  return req.get("X-Client-Type") === "mobile";
}

/**
 * Get appropriate refresh token expiry based on client type
 */
function getRefreshTokenExpiry(isMobile: boolean): number {
  return isMobile ? REFRESH_TOKEN_EXPIRY_MOBILE : REFRESH_TOKEN_EXPIRY_WEB;
}

/**
 * Fetch first_name and last_name from the entity table (User, Student, DrivingInstructor)
 */
async function getEntityName(
  entityType: string,
  entityId: string
): Promise<{ first_name: string; last_name: string } | null> {
  try {
    switch (entityType) {
      case "USER": {
        const user = await prisma.user.findUnique({
          where: { id: entityId },
          select: { first_name: true, last_name: true },
        });
        return user;
      }
      case "STUDENT": {
        const student = await prisma.student.findUnique({
          where: { id: entityId },
          select: { first_name: true, last_name: true },
        });
        return student;
      }
      case "INSTRUCTOR": {
        const instructor = await prisma.drivingInstructor.findUnique({
          where: { id: entityId },
          select: { first_name: true, last_name: true },
        });
        return instructor;
      }
      default:
        return null;
    }
  } catch {
    return null;
  }
}

// Request body interfaces
interface RegisterAccountBody {
  email: string;
  password: string;
  entity_type: EntityType;
  entity_id: string;
}

interface LoginAccountBody {
  email: string;
  password: string;
  /** Expected role for mobile app login - validates account type matches before creating session */
  login_as?: "STUDENT" | "INSTRUCTOR";
}

interface ResetPasswordBody {
  token: string;
  new_password: string;
}

interface VerifyEmailBody {
  token: string;
}

interface RequestPasswordResetBody {
  email: string;
}

interface ChangePasswordBody {
  current_password: string;
  new_password: string;
  confirm_password: string;
}

interface CreateAccountForEntityBody {
  entity_type: EntityType;
  entity_id: string;
  email: string;
  password: string;
}

interface DeleteAccountsBody {
  account_ids: string[];
}

interface UpdatePushTokenBody {
  push_token: string | null;
  platform?: "ios" | "android";
  device_id?: string;
}

interface VerifyStudentEmailBody {
  token: string;
}

interface SetInitialPasswordBody {
  token: string;
  password: string;
}

interface ResendVerificationBody {
  email: string;
}

// Register new account
const registerAccount = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { email, password, entity_type, entity_id } = req.body as RegisterAccountBody;

  const account = await createAccountService({
    email,
    password,
    entity_type,
    entity_id,
  });

  // Create audit log entry for account creation
  await createAuditLogService({
    account_id: account.id,
    action: "ACCOUNT_CREATED",
    entity: "Account",
    entity_id: account.id,
    new_values: {
      email: account.email,
      entity_type: account.entity_type,
      entity_id: account.entity_id,
    },
    ip_address: req.ip,
    user_agent: req.get("User-Agent"),
  });

  res.status(201).json({
    success: true,
    message: rm.auth.registrationSuccess(),
    data: {
      id: account.id,
      email: account.email,
      entity_type: account.entity_type,
      entity_id: account.entity_id,
      created_at: account.created_at,
      email_verified: account.email_verified,
      is_active: account.is_active,
    },
  });
});

// Login with account credentials
const loginAccount = expressAsyncHandler(
  async (req: Request<{}, {}, LoginAccountBody>, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { email, password, login_as } = req.body;

    // Helper function to log security events asynchronously
    const logEvent = (status: LoginStatus, accountId?: string, failureReason?: string) => {
      // Skip in test mode to avoid async operations interfering with test cleanup
      if (process.env.NODE_ENV === "test") {
        return;
      }
      // Non-blocking security event logging
      setImmediate(() => {
        logSecurityEvent({
          accountId,
          email,
          req,
          status,
          failureReason,
        }).catch(err => {
          logger.error("Failed to log security event", { err, email, status });
        });
      });
    };

    try {
      // Step 1: Check IP-based throttling to detect brute force across accounts
      const ipThrottle = await checkIpAddressThrottle(req.ip || "unknown");
      if (ipThrottle.isThrottled) {
        logEvent("RATE_LIMITED", undefined, "IP address throttled");
        res.status(429).json({
          success: false,
          error: "RATE_LIMITED",
          message: rm.error.auth.rateLimited
            ? rm.error.auth.rateLimited()
            : "Too many login attempts. Please try again later.",
        });
        return;
      }

      // Step 2: Look up account by email to check lockout status (before authentication)
      const existingAccount = await prisma.account.findUnique({
        where: { email: email.toLowerCase() },
        select: {
          id: true,
          email: true,
          entity_type: true,
          entity_id: true,
          is_active: true,
          email_verified: true,
          lockout_until: true,
          failed_login_attempts: true,
        },
      });

      // Step 3: Check if account is locked (only if account exists)
      if (existingAccount) {
        const lockoutStatus = await checkAccountLockout(existingAccount.id);

        if (lockoutStatus.isLocked) {
          const remainingMinutes = getRemainingLockoutMinutes(lockoutStatus.lockoutUntil);

          logEvent("ACCOUNT_LOCKED", existingAccount.id, "Account is locked");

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
      }

      // Step 4: Authenticate account (validates credentials)
      const account = await authenticateAccountService({ email, password });

      // If login_as is specified (mobile app), validate that account type matches BEFORE creating session
      // This prevents orphaned sessions when user selects wrong login type
      if (login_as && account.entity_type !== login_as) {
        logEvent("FAILED_CREDENTIALS", account.id, `Role mismatch: expected ${login_as}`);
        res.status(403).json({
          success: false,
          error: "ROLE_MISMATCH",
          message: rm.error.auth.roleMismatch(login_as, account.entity_type),
        });
        return;
      }

      // Step 5: Check mobile access for instructor mobile login
      const isMobile = isMobileClient(req);
      if (isMobile && account.entity_type === "INSTRUCTOR" && account.entity_id) {
        const mobileAccessEnabled = await isInstructorMobileAccessEnabled(account.entity_id);
        if (!mobileAccessEnabled) {
          logEvent("FAILED_CREDENTIALS", account.id, "Mobile access disabled");
          res.status(403).json({
            success: false,
            error: "MOBILE_ACCESS_DISABLED",
            message: rm.error.auth.mobileAccessDisabled(),
          });
          return;
        }
      }

      // Step 5b: Check if instructor contract has expired
      if (account.entity_type === "INSTRUCTOR" && account.entity_id) {
        const instructorRecord = await prisma.drivingInstructor.findUnique({
          where: { id: account.entity_id },
          select: { active_till: true, status: true },
        });

        // Check active_till in real-time (in case cron hasn't run yet)
        if (instructorRecord?.active_till && new Date(instructorRecord.active_till) < new Date()) {
          // Auto-archive on login attempt if still ACTIVE
          if (instructorRecord.status === "ACTIVE") {
            await prisma.$transaction([
              prisma.drivingInstructor.update({
                where: { id: account.entity_id },
                data: { status: "ARCHIVED" },
              }),
              prisma.account.update({
                where: { id: account.id },
                data: { is_active: false },
              }),
            ]);
          }

          logEvent("FAILED_CREDENTIALS", account.id, "Instructor contract expired");
          res.status(403).json({
            success: false,
            error: "CONTRACT_EXPIRED",
            message: rm.error.auth.contractExpired(),
          });
          return;
        }

        // Also block if instructor is already archived (e.g., by cron or admin)
        if (instructorRecord?.status === "ARCHIVED") {
          logEvent("FAILED_CREDENTIALS", account.id, "Instructor archived");
          res.status(403).json({
            success: false,
            error: "CONTRACT_EXPIRED",
            message: rm.error.auth.contractExpired(),
          });
          return;
        }
      }

      // Step 6: Clear failed login attempts on successful authentication
      await clearFailedLoginAttempts(account.id);
      const refreshTokenExpiry = getRefreshTokenExpiry(isMobile);

      // Check if 2FA is enabled for this account
      const has2FA = await hasTwoFactorEnabled(account.id);

      if (has2FA) {
        // Check if device is trusted (can skip 2FA)
        const isDeviceTrusted = await isDeviceTrustedFromRequestService(req, account.id);

        if (isDeviceTrusted) {
          // Device is trusted - update last used timestamp and skip 2FA
          const deviceId = generateDeviceIdFromRequest(req);
          await updateTrustedDeviceLastUsedService(account.id, deviceId);

          // Log trusted device login
          await createAuditLogService({
            account_id: account.id,
            action: "LOGIN_TRUSTED_DEVICE",
            entity: "Account",
            entity_id: account.id,
            ip_address: req.ip,
            user_agent: req.get("User-Agent"),
            new_values: { device_id: deviceId, two_factor_skipped: true },
          });

          // Continue to complete login flow (skip 2FA)
        } else {
          // Device not trusted - require 2FA
          // Issue partial token for 2FA verification
          const partialTokenResult = await generatePartialToken(account.id);

          // Log partial login (2FA pending) - don't count as full success yet
          await createAuditLogService({
            account_id: account.id,
            action: "LOGIN_2FA_REQUIRED",
            entity: "Account",
            entity_id: account.id,
            ip_address: req.ip,
            user_agent: req.get("User-Agent"),
          });

          res.status(200).json({
            success: true,
            message: rm.auth.twoFactorRequired
              ? rm.auth.twoFactorRequired()
              : "Two-factor authentication required",
            data: {
              two_factor_required: true,
              account: {
                id: account.id,
                email: account.email,
                entity_type: account.entity_type,
                entity_id: account.entity_id,
                onboarding_completed_at: account.onboarding_completed_at,
              },
              partialToken: partialTokenResult.partialToken,
              expiresAt: partialTokenResult.expiresAt.toISOString(),
            },
          });
          return;
        }
      }

      // Step 5b: Check if 2FA enforcement requires setup (user has no 2FA but enforcement is on)
      if (!has2FA) {
        const companySettings = await getCompanySettingsService();
        if (companySettings.two_factor_enforcement === "REQUIRED_ALL") {
          // User must set up 2FA before completing login
          const partialTokenResult = await generatePartialToken(account.id);

          await createAuditLogService({
            account_id: account.id,
            action: "LOGIN_2FA_SETUP_REQUIRED",
            entity: "Account",
            entity_id: account.id,
            ip_address: req.ip,
            user_agent: req.get("User-Agent"),
          });

          res.status(200).json({
            success: true,
            message: rm.auth.twoFactorSetupRequired
              ? rm.auth.twoFactorSetupRequired()
              : "Two-factor authentication setup required",
            data: {
              two_factor_setup_required: true,
              account: {
                id: account.id,
                email: account.email,
                entity_type: account.entity_type,
                entity_id: account.entity_id,
                onboarding_completed_at: account.onboarding_completed_at,
              },
              partialToken: partialTokenResult.partialToken,
              expiresAt: partialTokenResult.expiresAt.toISOString(),
            },
          });
          return;
        }
      }

      // Step 6: Complete login flow (create session, device session, login log, generate tokens)
      // Mobile clients get 30-day refresh tokens, web clients get 6-hour tokens
      const loginData = await completeLoginFlowService(req, account.id, { isMobile });

      // Get user permissions for frontend
      const permissions = await getAccountPermissions(account.id);

      // Step 7: Log successful login with security event (includes anomaly detection)
      logEvent("SUCCESS", account.id);

      // Set tokens and device ID as HTTP-only cookies
      setTokenCookies(res, loginData.tokens, loginData.device_session.device_id, { isMobile });

      // Get entity name for personalization
      const entityName = await getEntityName(account.entity_type, account.entity_id);

      res.status(200).json({
        success: true,
        message: rm.auth.loginSuccess(),
        data: {
          account: {
            id: account.id,
            email: account.email,
            entity_type: account.entity_type,
            entity_id: account.entity_id,
            is_active: account.is_active,
            email_verified: account.email_verified,
            onboarding_completed_at: account.onboarding_completed_at,
            onboarding_checklist_dismissed_at: account.onboarding_checklist_dismissed_at,
            onboarding_checklist_completed: account.onboarding_checklist_completed,
            ...(entityName && {
              first_name: entityName.first_name,
              last_name: entityName.last_name,
            }),
          },
          permissions,
          tokenInfo: {
            accessTokenExpiresIn: ACCESS_TOKEN_EXPIRY, // milliseconds
            refreshTokenExpiresIn: refreshTokenExpiry, // milliseconds (6h web / 30d mobile)
            accessTokenExpiresAt: new Date(Date.now() + ACCESS_TOKEN_EXPIRY).toISOString(),
            refreshTokenExpiresAt: new Date(Date.now() + refreshTokenExpiry).toISOString(),
          },
          // Include tokens in response body for mobile clients (cookies don't work in React Native)
          ...(isMobile && {
            tokens: {
              accessToken: loginData.tokens.accessToken,
              refreshToken: loginData.tokens.refreshToken,
            },
          }),
        },
      });
    } catch (error: any) {
      // Handle specific authentication errors with proper HTTP status codes

      if (error.message?.includes("Account not found")) {
        // Log failed attempt but don't reveal account existence
        logEvent("FAILED_ACCOUNT_NOT_FOUND", undefined, "Account not found");

        res.status(401).json({
          success: false,
          error: "INVALID_CREDENTIALS",
          // Use generic message to prevent email enumeration
          message: rm.error.auth.invalidCredentials(),
        });
        return;
      }

      if (error.message?.includes("Account deactivated")) {
        // Look up account to record the failed attempt
        const deactivatedAccount = await prisma.account.findUnique({
          where: { email: email.toLowerCase() },
          select: { id: true },
        });

        if (deactivatedAccount) {
          await recordFailedLoginAttempt(deactivatedAccount.id, req.ip, req.get("User-Agent"));
          logEvent("FAILED_ACCOUNT_DEACTIVATED", deactivatedAccount.id, "Account deactivated");
        }

        res.status(403).json({
          success: false,
          error: "ACCOUNT_DEACTIVATED",
          message: rm.error.auth.accountDeactivated(),
        });
        return;
      }

      if (error.message?.includes("Invalid email or password")) {
        // Look up account to record the failed attempt
        const failedAccount = await prisma.account.findUnique({
          where: { email: email.toLowerCase() },
          select: { id: true },
        });

        if (failedAccount) {
          // Record failed attempt and potentially lock account
          const lockoutResult = await recordFailedLoginAttempt(
            failedAccount.id,
            req.ip,
            req.get("User-Agent")
          );

          logEvent("FAILED_CREDENTIALS", failedAccount.id, "Invalid password");

          // If account was just locked, return 423 with lockout info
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

          // Return remaining attempts hint (without revealing exact count for security)
          const remainingMessage =
            lockoutResult.remainingAttempts <= 2
              ? rm.error.auth.tooManyFailedAttempts
                ? rm.error.auth.tooManyFailedAttempts({
                    remaining: lockoutResult.remainingAttempts,
                  })
                : `Warning: ${lockoutResult.remainingAttempts} attempts remaining before lockout.`
              : "";

          res.status(401).json({
            success: false,
            error: "INVALID_CREDENTIALS",
            message:
              rm.error.auth.invalidCredentials() + (remainingMessage ? ` ${remainingMessage}` : ""),
            data: {
              remainingAttempts: lockoutResult.remainingAttempts,
            },
          });
          return;
        } else {
          // Account doesn't exist - log but use generic message
          logEvent(
            "FAILED_ACCOUNT_NOT_FOUND",
            undefined,
            "Invalid credentials (account not found)"
          );
        }

        res.status(401).json({
          success: false,
          error: "INVALID_CREDENTIALS",
          message: rm.error.auth.invalidCredentials(),
        });
        return;
      }

      // Re-throw other errors to be handled by global error handler
      throw error;
    }
  }
);

// Logout from current device

const logoutAccount = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  // Clear cookies first - this should always happen regardless of authentication status
  clearTokenCookies(res);

  try {
    // Get device ID from cookies first, then generate if missing
    let deviceId = req.cookies?.deviceId || (req.headers["x-device-id"] as string);

    // If no device ID in cookies/headers, generate it consistently
    if (!deviceId) {
      deviceId = generateDeviceIdFromRequest(req);
    }

    // Try to authenticate the user to get account info for session cleanup
    let account = null;
    const authHeader = req.headers.authorization as string | undefined;
    const accessToken =
      req.cookies?.accessToken ||
      (authHeader?.startsWith("Bearer ") ? authHeader.split(" ")[1] : undefined);

    if (accessToken) {
      try {
        const { verifyAccessToken } = await import("../services/db/auth/token-service.js");
        const tokenData = await verifyAccessToken(accessToken);
        account = tokenData.account;
      } catch (_error) {
        // Token invalid, but that's okay for logout
        logger.debug("Invalid token during logout, but continuing with logout process");
      }
    }

    if (account && deviceId) {
      // Revoke current session if we have valid account and device info
      await revokeSessionByDeviceService(account.id, deviceId);

      // Log logout
      await createAuditLogService({
        account_id: account.id,
        action: "LOGOUT_SUCCESS",
        entity: "Account",
        entity_id: account.id,
        ip_address: req.ip,
        user_agent: req.get("User-Agent"),
      });
    }
  } catch (error) {
    // Don't fail logout if there are issues with session cleanup
    // Cookies are already cleared, which is the most important part
    logger.warn("Logout session cleanup failed, but cookies cleared", {
      error: error instanceof Error ? error.message : String(error),
    });
  }

  // Always return success - logout should be idempotent
  res.status(200).json({
    success: true,
    message: rm.auth.logoutSuccess(),
  });
});

// Refresh tokens
const refreshTokens = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  // Check if client is mobile (React Native)
  const isMobile = isMobileClient(req);
  const refreshTokenExpiry = getRefreshTokenExpiry(isMobile);

  // Get refresh token from cookies or Authorization header (for mobile)
  let refreshToken = req.cookies?.refreshToken;

  // Mobile clients may send refresh token in request body or Authorization header
  if (!refreshToken && isMobile) {
    refreshToken = req.body?.refreshToken;
  }

  if (!refreshToken) {
    throw new BadRequestError("Refresh token not provided");
  }

  // Decode the refresh token to extract account info for audit logging
  // (decode without verification - just for logging purposes)
  const decodedRefreshToken = jwt.decode(refreshToken) as {
    account_id?: string;
    session_id?: string;
    token_family?: string;
  } | null;

  try {
    // Refresh the tokens (mobile clients get 30-day refresh tokens)
    const newTokens = await refreshTokensService(refreshToken, isMobile);

    // Get device ID from existing cookies or generate if missing
    let deviceId = req.cookies?.deviceId || (req.headers["x-device-id"] as string);
    if (!deviceId) {
      deviceId = generateDeviceIdFromRequest(req);
    }

    // Set new tokens and device ID as HTTP-only cookies
    setTokenCookies(res, newTokens, deviceId, { isMobile });

    // Log successful token refresh for audit trail
    if (decodedRefreshToken?.account_id) {
      // Fire and forget - don't block response
      logTokenRefreshSuccess(
        req,
        decodedRefreshToken.account_id,
        decodedRefreshToken.token_family || "unknown",
        decodedRefreshToken.session_id || "unknown"
      ).catch(err => logger.error("Failed to log token refresh success", { err }));
    }

    res.status(200).json({
      success: true,
      message: rm.auth.tokensRefreshed(),
      data: {
        tokenInfo: {
          accessTokenExpiresIn: ACCESS_TOKEN_EXPIRY, // milliseconds
          refreshTokenExpiresIn: refreshTokenExpiry, // milliseconds (6h web / 30d mobile)
          accessTokenExpiresAt: new Date(Date.now() + ACCESS_TOKEN_EXPIRY).toISOString(),
          refreshTokenExpiresAt: new Date(Date.now() + refreshTokenExpiry).toISOString(),
        },
        // Include tokens in response body for mobile clients
        ...(isMobile && {
          tokens: {
            accessToken: newTokens.accessToken,
            refreshToken: newTokens.refreshToken,
          },
        }),
      },
    });
  } catch (error: any) {
    // Handle specific refresh token errors
    if (error.message === "REFRESH_TOKEN_RACE_CONDITION") {
      // Don't clear cookies for race conditions - another request might have succeeded
      res.status(409).json({
        success: false,
        error: "REFRESH_TOKEN_RACE_CONDITION",
        message: "Token refresh already in progress. Please retry your original request.",
        retryable: true,
        retryAfter: 1000, // Suggest retry after 1 second
      });
      return;
    }

    // Log failed token refresh for audit trail
    logTokenRefreshFailed(
      req,
      error.message || "Unknown error",
      decodedRefreshToken?.account_id
    ).catch(err => logger.error("Failed to log token refresh failure", { err }));

    // Clear invalid cookies for other errors
    clearTokenCookies(res);

    throw new UnauthorizedError("Invalid or expired refresh token");
  }
});

// Logout from all other devices (keeps current session active)
const logoutAllDevices = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const account = req.account;
  const currentSessionId = req.session?.id;

  // Revoke all sessions EXCEPT the current one
  const revokedCount = await revokeAllSessionsService(account.id, currentSessionId);

  // Log logout from other devices
  await createAuditLogService({
    account_id: account.id,
    action: "LOGOUT_OTHER_DEVICES",
    entity: "Account",
    entity_id: account.id,
    ip_address: req.ip,
    user_agent: req.get("User-Agent"),
    new_values: { revoked_sessions: revokedCount },
  });

  // Don't clear cookies - keep current session active

  res.status(200).json({
    success: true,
    message: rm.auth.logoutAllSuccess(),
    data: { revoked_count: revokedCount },
  });
});

// Get account profile
const getAccountProfile = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const account = req.account;

  const profile = await getAccountService({ id: account.id });

  res.status(200).json({
    success: true,
    message: rm.auth.profileRetrieved(),
    data: profile,
  });
});

// Update account profile
const updateAccountProfile = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const account = req.account;
  const updateData = req.body;

  const updatedAccount = await updateAccountService(account.id, updateData);

  // Log profile update
  await createAuditLogService({
    account_id: account.id,
    action: "ACCOUNT_UPDATED",
    entity: "Account",
    entity_id: account.id,
    new_values: updateData,
    ip_address: req.ip,
    user_agent: req.get("User-Agent"),
  });

  res.status(200).json({
    success: true,
    message: rm.auth.profileUpdated(),
    data: updatedAccount,
  });
});

// Request password reset
const requestPasswordReset = expressAsyncHandler(
  async (req: Request<{}, {}, RequestPasswordResetBody>, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { tError } = createTranslationHelpers(language);
    const { email } = req.body;

    if (!email) {
      throw new BadRequestError(tError("validation.email.required"));
    }

    try {
      // Generate reset token and save to database
      const resetToken = await generatePasswordResetTokenService(email);

      // Send password reset email
      await sendAccountPasswordResetEmail(email, resetToken);

      // Log password reset request
      try {
        const account = await getAccountService({ email });
        if (account) {
          await createAuditLogService({
            account_id: account.id,
            action: "PASSWORD_RESET_REQUESTED",
            entity: "Account",
            entity_id: account.id,
            ip_address: req.ip,
            user_agent: req.get("User-Agent"),
          });
        }
      } catch (auditError) {
        // Don't fail the request if audit logging fails
        logger.warn("Failed to log password reset request", {
          error: auditError instanceof Error ? auditError.message : String(auditError),
        });
      }

      // Always return success message to prevent email enumeration attacks
      res.status(200).json({
        success: true,
        message: rm.auth.passwordResetSent(),
      });
    } catch {
      // Always return success message to prevent email enumeration attacks
      res.status(200).json({
        success: true,
        message: rm.auth.passwordResetSent(),
      });
    }
  }
);

// Reset password
const resetPassword = expressAsyncHandler(
  async (req: Request<{}, {}, ResetPasswordBody>, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { token, new_password } = req.body;

    await resetPasswordService({ token, newPassword: new_password });

    res.status(200).json({
      success: true,
      message: rm.auth.passwordResetSuccess(),
    });
  }
);

// Request password reset code (mobile flow — sends 6-digit code via email)
const requestPasswordResetCode = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const { tError } = createTranslationHelpers(language);
  const { email } = req.body;

  if (!email) {
    throw new BadRequestError(tError("validation.email.required"));
  }

  try {
    const { code, firstName } = await generatePasswordResetCodeService(email);

    // Send email with 6-digit code
    await sendPasswordResetCodeTemplateEmail(email, code, firstName);

    // Audit log
    try {
      const account = await getAccountService({ email });
      if (account) {
        await createAuditLogService({
          account_id: account.id,
          action: "PASSWORD_RESET_CODE_REQUESTED",
          entity: "Account",
          entity_id: account.id,
          ip_address: req.ip,
          user_agent: req.get("User-Agent"),
        });
      }
    } catch {
      // Don't fail if audit logging fails
    }

    res.status(200).json({
      success: true,
      message: rm.auth.passwordResetSent(),
    });
  } catch {
    // Always return success to prevent email enumeration
    res.status(200).json({
      success: true,
      message: rm.auth.passwordResetSent(),
    });
  }
});

// Verify password reset code (mobile flow — returns a reset token)
const verifyPasswordResetCode = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const { email, code } = req.body;

  const resetToken = await verifyPasswordResetCodeService({ email, code });

  res.status(200).json({
    success: true,
    message: rm.auth.passwordResetSuccess(),
    data: { resetToken },
  });
});

// Change password (for authenticated users)
const changePassword = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const { current_password, new_password } = req.body as ChangePasswordBody;
  const accountId = req.account.id;

  try {
    // Change the password
    await changePasswordService({
      accountId,
      currentPassword: current_password,
      newPassword: new_password,
    });

    // Revoke all sessions to force re-authentication with new password
    await revokeAllSessionsService(accountId);

    // Revoke all trusted devices (password change invalidates device trust)
    await revokeAllTrustedDevicesService(accountId, "password_change");

    // Create audit log for password change
    await createAuditLogService({
      account_id: accountId,
      action: "PASSWORD_CHANGED",
      entity_id: accountId,
      ip_address: (req.ip || req.socket?.remoteAddress || "unknown") as string,
      user_agent: req.get("User-Agent") || "unknown",
      entity: req.account.entity_type,
    });

    // Clear authentication cookies
    clearTokenCookies(res);

    res.status(200).json({
      success: true,
      message: rm.auth.passwordChangeSuccess(),
    });
  } catch (error) {
    // Create audit log for failed password change attempt
    await createAuditLogService({
      account_id: accountId,
      action: "PASSWORD_CHANGE_FAILED",
      entity_id: accountId,
      ip_address: (req.ip || req.socket?.remoteAddress || "unknown") as string,
      user_agent: req.get("User-Agent") || "unknown",
    });

    // Re-throw the error to be handled by the global error handler
    throw error;
  }
});

// Verify email
const verifyEmail = expressAsyncHandler(
  async (req: Request<{}, {}, VerifyEmailBody>, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { token } = req.body;

    await verifyEmailService(token);

    res.status(200).json({
      success: true,
      message: rm.auth.emailVerified(),
    });
  }
);

// Get active sessions with device info
const getActiveSessions = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const account = req.account;
  const currentSessionId = req.session?.id;

  const result = await getActiveSessionsWithDeviceInfoService(account.id, currentSessionId);

  res.status(200).json({
    success: true,
    message: rm.auth.sessionsRetrieved(),
    data: result,
  });
});

// Revoke a specific session
const revokeSessionController = expressAsyncHandler(
  async (req: Request<{ sessionId: string }>, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const account = req.account;
    const currentSessionId = req.session?.id;
    const { sessionId } = req.params;

    // Cannot revoke current session - use logout instead
    if (sessionId === currentSessionId) {
      throw new BadRequestError(rm.auth.cannotRevokeCurrentSession());
    }

    // Revoke the session (service validates ownership via account_id)
    const revoked = await revokeSessionService(sessionId, account.id);

    if (!revoked) {
      throw new BadRequestError(rm.auth.sessionNotFound());
    }

    // Log the session revocation
    await createAuditLogService({
      account_id: account.id,
      action: "SESSION_REVOKED",
      entity: "Session",
      entity_id: sessionId,
      ip_address: req.ip,
      user_agent: req.get("User-Agent"),
    });

    res.status(200).json({
      success: true,
      message: rm.auth.sessionRevoked(),
    });
  }
);

// ============================================
// Trusted Device Management
// ============================================

/**
 * GET /accounts/trusted-devices
 * Get all trusted devices for current account
 */
const getTrustedDevices = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const accountId = req.account.id;

  const { getTrustedDevicesService } =
    await import("../services/db/auth/trusted-device-service.js");

  const devices = await getTrustedDevicesService(accountId);

  res.status(200).json({
    success: true,
    message: rm.auth.trustedDevicesRetrieved
      ? rm.auth.trustedDevicesRetrieved()
      : "Trusted devices retrieved",
    data: devices,
  });
});

/**
 * DELETE /accounts/trusted-devices/:deviceId
 * Revoke a specific trusted device
 */
const revokeTrustedDevice = expressAsyncHandler(
  async (req: Request<{ deviceId: string }>, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const accountId = req.account.id;
    const { deviceId } = req.params;

    const { revokeTrustedDeviceService } =
      await import("../services/db/auth/trusted-device-service.js");

    const revoked = await revokeTrustedDeviceService(accountId, deviceId, "user_action");

    if (!revoked) {
      throw new BadRequestError(
        rm.auth.trustedDeviceNotFound
          ? rm.auth.trustedDeviceNotFound()
          : "Trusted device not found or already revoked"
      );
    }

    // Log the device revocation
    await createAuditLogService({
      account_id: accountId,
      action: "TRUSTED_DEVICE_REVOKED",
      entity: "TrustedDevice",
      entity_id: deviceId,
      ip_address: req.ip,
      user_agent: req.get("User-Agent"),
    });

    res.status(200).json({
      success: true,
      message: rm.auth.trustedDeviceRevoked
        ? rm.auth.trustedDeviceRevoked()
        : "Trusted device revoked",
    });
  }
);

/**
 * DELETE /accounts/trusted-devices
 * Revoke all trusted devices for current account
 */
const revokeAllTrustedDevicesController = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const accountId = req.account.id;

    const count = await revokeAllTrustedDevicesService(accountId, "user_action");

    // Log the bulk device revocation
    await createAuditLogService({
      account_id: accountId,
      action: "ALL_TRUSTED_DEVICES_REVOKED",
      entity: "TrustedDevice",
      ip_address: req.ip,
      user_agent: req.get("User-Agent"),
      new_values: { devices_revoked: count },
    });

    res.status(200).json({
      success: true,
      message: rm.auth.allTrustedDevicesRevoked
        ? rm.auth.allTrustedDevicesRevoked()
        : "All trusted devices revoked",
      data: { devices_revoked: count },
    });
  }
);

// Create account for specific entity
const createAccountForEntity = expressAsyncHandler(
  async (req: Request<{}, {}, CreateAccountForEntityBody>, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { entity_type, entity_id, email, password } = req.body;

    const account = await createAccountForEntityService({
      entity_type,
      entity_id,
      email,
      password,
    });

    // Log account creation
    await createAuditLogService({
      account_id: account.id,
      action: "ENTITY_ACCOUNT_CREATED",
      entity: "Account",
      entity_id: account.id,
      new_values: { entity_type, entity_id, email },
      ip_address: req.ip,
      user_agent: req.get("User-Agent"),
    });

    res.status(201).json({
      success: true,
      message: rm.auth.entityAccountCreated(),
      data: account,
    });
  }
);

// Get account by entity
const getAccountByEntity = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { entity_type, entity_id } = req.params;

  // Validate entity_type
  if (!Object.values(EntityType).includes(entity_type as EntityType)) {
    throw new BadRequestError(`Invalid entity_type: ${entity_type}`);
  }

  const account = await getAccountByEntityService(entity_type as EntityType, entity_id);

  // Strip sensitive fields before sending to client
  const {
    password,
    email_verification_token: _email_verification_token,
    email_verification_expires: _email_verification_expires,
    initial_setup_token: _initial_setup_token,
    initial_setup_expires: _initial_setup_expires,
    ...safeAccount
  } = account || {};

  res.status(200).json({
    success: true,
    message: rm.auth.accountRetrieved(),
    data: account ? { ...safeAccount, has_password: !!password } : null,
  });
});

// Get all accounts (admin only)
const getAllAccounts = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const accounts = await getAllAccountsService();

  // Filter sensitive data from response
  const sanitizedAccounts = accounts.map(account => ({
    id: account.id,
    email: account.email,
    entity_type: account.entity_type,
    entity_id: account.entity_id,
    is_active: account.is_active,
    email_verified: account.email_verified,
    created_at: account.created_at,
    last_login_at: account.last_login_at,
    // Do not expose: password, push_token, password_reset_token, sessions, etc.
  }));

  res.status(200).json({
    success: true,
    message: rm.auth.accountsRetrieved(),
    data: sanitizedAccounts,
  });
});

// Delete accounts (admin only)
const deleteAccounts = expressAsyncHandler(
  async (req: Request<{}, {}, DeleteAccountsBody>, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { account_ids } = req.body;
    const adminAccount = req.account;

    await deleteAccountsService(account_ids, adminAccount.id, language);

    // Log account deletion
    await createAuditLogService({
      account_id: adminAccount.id,
      action: "ACCOUNTS_DELETED",
      entity: "Account",
      entity_id: "bulk",
      new_values: { deleted_account_ids: account_ids },
      ip_address: req.ip,
      user_agent: req.get("User-Agent"),
    });

    res.status(200).json({
      success: true,
      message: rm.auth.accountsDeleted(),
    });
  }
);

// Validate current session - check token validity and refresh if needed
const validateSession = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  // Check if client is mobile (React Native)
  const isMobile = isMobileClient(req);
  const refreshTokenExpiry = getRefreshTokenExpiry(isMobile);

  const accessToken = req.cookies?.accessToken;
  let refreshToken = req.cookies?.refreshToken;

  // Mobile clients may send tokens in request body
  if (isMobile && !refreshToken) {
    refreshToken = req.body?.refreshToken;
  }

  try {
    // First, try to validate the access token
    if (accessToken) {
      try {
        const { verifyAccessToken } = await import("../services/db/auth/token-service.js");
        const { account } = await verifyAccessToken(accessToken);

        // Get user permissions, roles, and entity name
        const permissions = await getAccountPermissions(account.id);
        const accountRolesData = await getAccountRolesService(account.id);
        const roles = accountRolesData?.roles?.map((r: any) => r.name) ?? [];
        const entityName = await getEntityName(account.entity_type, account.entity_id);

        // Access token is valid, return user data
        res.status(200).json({
          success: true,
          message: "Session is valid",
          data: {
            account: {
              id: account.id,
              email: account.email,
              entity_type: account.entity_type,
              entity_id: account.entity_id,
              is_active: account.is_active,
              email_verified: account.email_verified,
              onboarding_completed_at: account.onboarding_completed_at,
              onboarding_checklist_dismissed_at: account.onboarding_checklist_dismissed_at,
              onboarding_checklist_completed: account.onboarding_checklist_completed,
              ...(entityName && {
                first_name: entityName.first_name,
                last_name: entityName.last_name,
              }),
              roles,
            },
            permissions,
            tokenInfo: {
              accessTokenExpiresIn: ACCESS_TOKEN_EXPIRY,
              refreshTokenExpiresIn: refreshTokenExpiry,
              accessTokenExpiresAt: new Date(Date.now() + ACCESS_TOKEN_EXPIRY).toISOString(),
              refreshTokenExpiresAt: new Date(Date.now() + refreshTokenExpiry).toISOString(),
            },
          },
        });
        return;
      } catch {
        // Access token is invalid/expired, try to refresh
        logger.debug("Access token invalid, attempting refresh");
      }
    }

    // Access token is missing or invalid, try refresh token
    if (!refreshToken) {
      res.status(401).json({
        success: false,
        error: "NO_VALID_TOKENS",
        message: rm.error.auth.authenticationRequired(),
      });
      return;
    }

    try {
      // Attempt to refresh tokens (mobile clients get 30-day refresh tokens)
      const newTokens = await refreshTokensService(refreshToken, isMobile);

      // Get device ID from existing cookies or generate if missing
      let deviceId = req.cookies?.deviceId || (req.headers["x-device-id"] as string);
      if (!deviceId) {
        deviceId = generateDeviceIdFromRequest(req);
      }

      // Set new tokens and device ID as HTTP-only cookies
      setTokenCookies(res, newTokens, deviceId, { isMobile });

      // Get user data from the new access token
      const { verifyAccessToken } = await import("../services/db/auth/token-service.js");
      const { account } = await verifyAccessToken(newTokens.accessToken);

      // Get user permissions, roles, and entity name
      const permissions = await getAccountPermissions(account.id);
      const accountRolesData = await getAccountRolesService(account.id);
      const roles = accountRolesData?.roles?.map((r: any) => r.name) ?? [];
      const entityName = await getEntityName(account.entity_type, account.entity_id);

      res.status(200).json({
        success: true,
        message: "Session refreshed and valid",
        data: {
          account: {
            id: account.id,
            email: account.email,
            entity_type: account.entity_type,
            entity_id: account.entity_id,
            is_active: account.is_active,
            email_verified: account.email_verified,
            onboarding_completed_at: account.onboarding_completed_at,
            onboarding_checklist_dismissed_at: account.onboarding_checklist_dismissed_at,
            ...(entityName && {
              first_name: entityName.first_name,
              last_name: entityName.last_name,
            }),
            roles,
          },
          permissions,
          tokenInfo: {
            accessTokenExpiresIn: ACCESS_TOKEN_EXPIRY,
            refreshTokenExpiresIn: refreshTokenExpiry,
            accessTokenExpiresAt: new Date(Date.now() + ACCESS_TOKEN_EXPIRY).toISOString(),
            refreshTokenExpiresAt: new Date(Date.now() + refreshTokenExpiry).toISOString(),
          },
          refreshed: true, // Indicate that tokens were refreshed
          // Include tokens in response body for mobile clients
          ...(isMobile && {
            tokens: {
              accessToken: newTokens.accessToken,
              refreshToken: newTokens.refreshToken,
            },
          }),
        },
      });
    } catch (refreshError: any) {
      // Handle specific refresh token errors
      if (refreshError.message === "REFRESH_TOKEN_RACE_CONDITION") {
        res.status(409).json({
          success: false,
          error: "REFRESH_TOKEN_RACE_CONDITION",
          message: "Token refresh already in progress. Please retry your request.",
          retryable: true,
          retryAfter: 1000,
        });
        return;
      }

      // Clear invalid cookies
      clearTokenCookies(res);

      res.status(401).json({
        success: false,
        error: "INVALID_SESSION",
        message: "Session has expired",
      });
    }
  } catch (error: any) {
    logger.error("Session validation error", error instanceof Error ? error : { error });
    res.status(401).json({
      success: false,
      error: "SESSION_VALIDATION_FAILED",
      message: rm.error.auth.authenticationRequired(),
    });
  }
});

// Update push token for push notifications (multi-device support)
const updatePushToken = expressAsyncHandler(
  async (req: Request<{}, {}, UpdatePushTokenBody>, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const account = req.account;

    const { push_token, platform, device_id } = req.body;

    if (push_token) {
      // Register or update push token (multi-device)
      await registerPushTokenService({
        accountId: account.id,
        token: push_token,
        platform,
        deviceId: device_id,
      });

      // Also update legacy field for backward compatibility
      await updatePushTokenService({
        accountId: account.id,
        pushToken: push_token,
        platform,
      });
    } else {
      // Remove push token(s)
      await removePushTokenService({
        accountId: account.id,
        deviceId: device_id,
      });
    }

    // Log push token update
    await createAuditLogService({
      account_id: account.id,
      action: push_token ? "PUSH_TOKEN_REGISTERED" : "PUSH_TOKEN_REMOVED",
      entity: "Account",
      entity_id: account.id,
      new_values: { platform, device_id, has_token: !!push_token },
      ip_address: req.ip,
      user_agent: req.get("User-Agent"),
    });

    res.status(200).json({
      success: true,
      message: push_token ? rm.auth.pushTokenRegistered() : rm.auth.pushTokenRemoved(),
      data: {
        push_token_updated_at: new Date(),
      },
    });
  }
);

/**
 * Look up the first name for any entity type (student, user, instructor)
 */
async function getEntityFirstName(
  entityType: EntityType | null,
  entityId: string | null
): Promise<string | undefined> {
  if (!entityId) {
    return undefined;
  }

  try {
    switch (entityType) {
      case EntityType.STUDENT: {
        const student = await prisma.student.findUnique({
          where: { id: entityId },
          select: { first_name: true },
        });
        return student?.first_name;
      }
      case EntityType.USER: {
        const user = await prisma.user.findUnique({
          where: { id: entityId },
          select: { first_name: true },
        });
        return user?.first_name;
      }
      case EntityType.INSTRUCTOR: {
        const instructor = await prisma.drivingInstructor.findUnique({
          where: { id: entityId },
          select: { first_name: true },
        });
        return instructor?.first_name;
      }
      default:
        return undefined;
    }
  } catch {
    return undefined;
  }
}

// Verify student email (for student onboarding flow)
// This is a PUBLIC endpoint - no authentication required
// It verifies the email and triggers sending the "Set Password" email
const verifyStudentEmail = expressAsyncHandler(
  async (req: Request<{}, {}, VerifyStudentEmailBody>, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { token } = req.body;

    if (!token) {
      throw new BadRequestError(
        language === "de"
          ? "Verifizierungstoken ist erforderlich"
          : "Verification token is required"
      );
    }

    try {
      // Verify email and get setup token
      const { account, initialSetupToken } = await verifyEmailWithTokenService(token);

      // Get entity name for personalized email
      const firstName = await getEntityFirstName(account.entity_type, account.entity_id);

      // Send "Set Password" email
      await sendSetPasswordEmailService({
        email: account.email,
        firstName,
        setupToken: initialSetupToken,
        language: language as "de" | "en",
      });

      // Log email verification
      await createAuditLogService({
        account_id: account.id,
        action: "EMAIL_VERIFIED",
        entity: "Account",
        entity_id: account.id,
        ip_address: req.ip,
        user_agent: req.get("User-Agent"),
      });

      res.status(200).json({
        success: true,
        message: rm.auth.emailVerified(),
        data: {
          email_verified: true,
          set_password_email_sent: true,
        },
      });
    } catch (error: any) {
      // Handle specific errors
      if (error.message?.includes("Invalid") || error.message?.includes("expired")) {
        res.status(400).json({
          success: false,
          error: "INVALID_TOKEN",
          message:
            language === "de"
              ? "Ungültiger oder abgelaufener Bestätigungslink"
              : "Invalid or expired verification link",
        });
        return;
      }

      if (error.message?.includes("already verified")) {
        res.status(400).json({
          success: false,
          error: "ALREADY_VERIFIED",
          message:
            language === "de"
              ? "E-Mail wurde bereits verifiziert"
              : "Email has already been verified",
        });
        return;
      }

      throw error;
    }
  }
);

// Set initial password (for student onboarding flow)
// This is a PUBLIC endpoint - no authentication required
const setInitialPassword = expressAsyncHandler(
  async (req: Request<{}, {}, SetInitialPasswordBody>, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { tError } = createTranslationHelpers(language);
    const { token, password } = req.body;

    if (!token) {
      throw new BadRequestError(tError("validation.token.setup_token_required"));
    }

    if (!password || password.length < 8) {
      throw new BadRequestError(tError("validation.password.min_length", { min: 8 }));
    }

    try {
      // Set the initial password
      const account = await setInitialPasswordService({ token, password });

      // Get entity name for personalized email
      const firstName = await getEntityFirstName(account.entity_type, account.entity_id);

      // Send password changed confirmation email
      await sendPasswordChangedEmailService({
        email: account.email,
        firstName,
        language: language as "de" | "en",
      });

      // Log password set
      await createAuditLogService({
        account_id: account.id,
        action: "INITIAL_PASSWORD_SET",
        entity: "Account",
        entity_id: account.id,
        ip_address: req.ip,
        user_agent: req.get("User-Agent"),
      });

      res.status(200).json({
        success: true,
        message: rm.auth.passwordResetSuccess(),
        data: {
          password_set: true,
          can_login: true,
          entity_type: account.entity_type,
        },
      });
    } catch (error: any) {
      // Handle specific errors
      if (error.message?.includes("Invalid") || error.message?.includes("expired")) {
        res.status(400).json({
          success: false,
          error: "INVALID_TOKEN",
          message:
            language === "de"
              ? "Ungültiger oder abgelaufener Setup-Link"
              : "Invalid or expired setup link",
        });
        return;
      }

      if (error.message?.includes("already set")) {
        res.status(400).json({
          success: false,
          error: "PASSWORD_ALREADY_SET",
          message:
            language === "de"
              ? "Passwort wurde bereits festgelegt"
              : "Password has already been set",
        });
        return;
      }

      throw error;
    }
  }
);

// Request account deletion
// Authenticated users can request their account to be deleted
// This sends notifications to admins who can then process the request
const requestAccountDeletion = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const account = req.account;

  const { reason } = req.body as { reason?: string };

  // Import service dynamically to avoid circular dependency
  const { requestAccountDeletion: requestDeletionService } =
    await import("../services/db/auth/account-deletion-request-service.js");

  const result = await requestDeletionService({
    accountId: account.id,
    reason,
  });

  // Log the deletion request
  await createAuditLogService({
    account_id: account.id,
    action: "ACCOUNT_DELETION_REQUESTED",
    entity: "Account",
    entity_id: account.id,
    new_values: { reason: reason || null },
    ip_address: req.ip,
    user_agent: req.get("User-Agent"),
  });

  res.status(200).json({
    success: true,
    message:
      language === "de"
        ? "Ihre Löschungsanfrage wurde erfolgreich übermittelt. Das Team wird sich in Kürze bei Ihnen melden."
        : "Your deletion request has been submitted successfully. The team will contact you shortly.",
    data: {
      emailsSent: result.emailsSent,
      notificationsCreated: result.notificationsCreated,
    },
  });
});

// Get deletion request status
// Authenticated users can check if they have an active deletion request
const getDeletionRequestStatus = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const account = req.account;

  const { getDeletionRequestStatus: getStatus } =
    await import("../services/db/auth/account-deletion-request-service.js");

  const status = await getStatus(account.id);

  res.status(200).json({
    success: true,
    message:
      language === "de" ? "Löschungsanfrage-Status abgerufen" : "Deletion request status retrieved",
    data: status,
  });
});

// Cancel deletion request
// Authenticated users can cancel their pending deletion request
const cancelDeletionRequest = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const account = req.account;

  const { cancelDeletionRequest: cancelRequest } =
    await import("../services/db/auth/account-deletion-request-service.js");

  await cancelRequest(account.id);

  // Log the cancellation
  await createAuditLogService({
    account_id: account.id,
    action: "ACCOUNT_DELETION_CANCELLED",
    entity: "Account",
    entity_id: account.id,
    ip_address: req.ip,
    user_agent: req.get("User-Agent"),
  });

  res.status(200).json({
    success: true,
    message:
      language === "de"
        ? "Ihre Löschungsanfrage wurde zurückgezogen."
        : "Your deletion request has been cancelled.",
  });
});

// Resolve (approve/reject) a deletion request — archives ALL related notifications
// Admin-only endpoint
const resolveDeletionRequestHandler = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { accountId, action, rejectionReason } = req.body as {
    accountId?: string;
    action?: "approved" | "rejected";
    rejectionReason?: string;
  };

  if (!accountId) {
    throw new BadRequestError(
      language === "de" ? "Konto-ID ist erforderlich." : "Account ID is required."
    );
  }

  const { resolveDeletionRequest } =
    await import("../services/db/auth/account-deletion-request-service.js");

  const archivedCount = await resolveDeletionRequest(accountId, action, rejectionReason);

  // Log the resolution
  await createAuditLogService({
    account_id: req.account.id,
    action: "ACCOUNT_DELETION_RESOLVED",
    entity: "Account",
    entity_id: accountId,
    ip_address: req.ip,
    user_agent: req.get("User-Agent"),
  });

  res.status(200).json({
    success: true,
    message:
      language === "de"
        ? "Löschungsanfrage wurde bearbeitet."
        : "Deletion request has been resolved.",
    data: { archivedCount },
  });
});

// Resend verification email
// This is a PUBLIC endpoint - no authentication required
const resendVerificationEmail = expressAsyncHandler(
  async (req: Request<{}, {}, ResendVerificationBody>, res: Response) => {
    const language = getLanguageFromReq(req);
    const { tError } = createTranslationHelpers(language);
    const { email } = req.body;

    if (!email) {
      throw new BadRequestError(tError("validation.email.required"));
    }

    try {
      // Always return success to prevent email enumeration
      const verificationToken = await resendVerificationTokenService(email);

      if (verificationToken) {
        // Get student name for personalized email
        let firstName: string | undefined;
        try {
          const prisma = await import("../prismaClient.js").then(m => m.default);
          const account = await prisma.account.findUnique({
            where: { email },
            select: { entity_id: true },
          });
          if (account?.entity_id) {
            const student = await prisma.student.findUnique({
              where: { id: account.entity_id },
              select: { first_name: true },
            });
            firstName = student?.first_name;
          }
        } catch {
          // Ignore errors
        }

        // Send welcome email with verification link
        await sendWelcomeEmailService({
          email,
          firstName,
          verificationToken,
          language: language as "de" | "en",
        });
      }
    } catch {
      // Silently ignore errors to prevent email enumeration
    }

    // Always return success to prevent email enumeration
    res.status(200).json({
      success: true,
      message:
        language === "de"
          ? "Falls die E-Mail-Adresse registriert ist, wurde eine Bestätigungs-E-Mail gesendet"
          : "If the email is registered, a verification email has been sent",
    });
  }
);

// Request data export (GDPR Art. 15/20)
// Authenticated users can request a full export of their personal data
const requestDataExport = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const account = req.account;

  const { canRequestExport, requestDataExport: exportService } =
    await import("../services/db/auth/data-export-service.js");

  // Check rate limit (1 per 24h)
  const rateCheck = await canRequestExport(account.id);
  if (!rateCheck.allowed) {
    res.status(429).json({
      success: false,
      error: "EXPORT_RATE_LIMITED",
      message:
        language === "de"
          ? "Sie können nur einmal pro 24 Stunden einen Datenexport anfordern."
          : "You can only request a data export once every 24 hours.",
      data: { nextAvailableAt: rateCheck.nextAvailableAt },
    });
    return;
  }

  // Generate and send export (runs in background)
  exportService(account.id).catch(err => {
    logger.error("Data export failed", { err, accountId: account.id });
  });

  // Log the export request
  await createAuditLogService({
    account_id: account.id,
    action: "DATA_EXPORT_REQUESTED",
    entity: "Account",
    entity_id: account.id,
    ip_address: req.ip,
    user_agent: req.get("User-Agent"),
  });

  res.status(200).json({
    success: true,
    message:
      language === "de"
        ? "Ihr Datenexport wird erstellt und an Ihre E-Mail-Adresse gesendet."
        : "Your data export is being generated and will be sent to your email address.",
  });
});

// Complete onboarding wizard
const completeOnboardingWizard = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const account = req.account;

  await prisma.account.update({
    where: { id: account.id },
    data: { onboarding_completed_at: new Date() },
  });

  res.status(200).json({
    success: true,
    message: language === "de" ? "Onboarding abgeschlossen." : "Onboarding completed.",
  });
});

// Dismiss onboarding checklist
const dismissOnboardingChecklist = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const account = req.account;

  await prisma.account.update({
    where: { id: account.id },
    data: { onboarding_checklist_dismissed_at: new Date() },
  });

  res.status(200).json({
    success: true,
    message: language === "de" ? "Checkliste ausgeblendet." : "Checklist dismissed.",
  });
});

// Get lightweight counts for onboarding checklist
const getOnboardingChecklistCounts = expressAsyncHandler(async (_req: Request, res: Response) => {
  const [companySettings, branchCount, instructorCount, studentCount, vehicleCount, classCount] =
    await Promise.all([
      prisma.companySettings.findFirst({ select: { company_name: true } }),
      prisma.branch.count({ where: { deleted_at: null } }),
      prisma.drivingInstructor.count({ where: { deleted_at: null } }),
      prisma.student.count({ where: { deleted_at: null } }),
      prisma.vehicle.count({ where: { deleted_at: null } }),
      prisma.class.count({ where: { deleted_at: null } }),
    ]);

  res.status(200).json({
    success: true,
    data: {
      hasCompanySettings: !!companySettings?.company_name,
      hasBranches: branchCount > 0,
      hasInstructors: instructorCount > 0,
      hasStudents: studentCount > 0,
      hasVehicles: vehicleCount > 0,
      hasClasses: classCount > 0,
    },
  });
});

// Mark a checklist item as permanently complete
const completeChecklistItem = expressAsyncHandler(async (req: Request, res: Response) => {
  const account = req.account;
  const { items } = req.body as { items: string[] };

  if (!items || !Array.isArray(items) || items.length === 0) {
    res.status(400).json({ success: false, message: "items array is required" });
    return;
  }

  const validKeys = [
    "companySettings",
    "createBranch",
    "addInstructor",
    "addStudent",
    "addVehicle",
    "setupClass",
  ];
  const filteredItems = items.filter(key => validKeys.includes(key));

  if (filteredItems.length === 0) {
    res.status(400).json({ success: false, message: "No valid checklist keys provided" });
    return;
  }

  // Merge with existing completed items
  const existing = (account.onboarding_checklist_completed as Record<string, string> | null) || {};
  const now = new Date().toISOString();
  const updated = { ...existing };
  for (const key of filteredItems) {
    if (!updated[key]) {
      updated[key] = now;
    }
  }

  await prisma.account.update({
    where: { id: account.id },
    data: { onboarding_checklist_completed: updated },
  });

  res.status(200).json({
    success: true,
    data: { onboarding_checklist_completed: updated },
  });
});

export {
  registerAccount,
  loginAccount,
  logoutAccount,
  refreshTokens,
  logoutAllDevices,
  getAccountProfile,
  updateAccountProfile,
  requestPasswordReset,
  requestPasswordResetCode,
  verifyPasswordResetCode,
  resetPassword,
  changePassword,
  verifyEmail,
  getActiveSessions,
  revokeSessionController,
  getTrustedDevices,
  revokeTrustedDevice,
  revokeAllTrustedDevicesController,
  createAccountForEntity,
  getAccountByEntity,
  getAllAccounts,
  deleteAccounts,
  validateSession,
  updatePushToken,
  verifyStudentEmail,
  setInitialPassword,
  resendVerificationEmail,
  requestAccountDeletion,
  getDeletionRequestStatus,
  cancelDeletionRequest,
  resolveDeletionRequestHandler,
  requestDataExport,
  completeOnboardingWizard,
  dismissOnboardingChecklist,
  getOnboardingChecklistCounts,
  completeChecklistItem,
};
