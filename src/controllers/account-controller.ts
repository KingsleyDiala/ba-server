import expressAsyncHandler from "express-async-handler";
import { EntityType } from "@prisma/client";
import {
  getAllAccountsService,
  getAccountService,
  createAccountService,
  updateAccountService,
  deleteAccountsService,
  authenticateAccountService,
  generatePasswordResetTokenService,
  resetPasswordService,
  changePasswordService,
  verifyEmailService,
  getAccountByEntityService,
  createAccountForEntityService,
} from "../services/db/auth/account-service.js";
import {
  completeLoginFlowService,
  getActiveSessionsService,
  revokeSessionByDeviceService,
  revokeAllSessionsService,
  createAuditLogService,
} from "../services/db/auth/session-service.js";
import { sendAccountPasswordResetEmail } from "../utils/sendGrid.js";
import { BadRequestError, UnauthorizedError } from "../middleware/appError.js";
import { refreshTokens as refreshTokensService } from "../services/db/auth/token-service.js";
import {
  createResponseMessages,
  getLanguageFromReq,
} from "../utils/response-translation-helper.js";
import { Request, Response } from "express";

// Token expiry constants
const ACCESS_TOKEN_EXPIRY = 2 * 60 * 1000; // 2 minutes (for testing)
const REFRESH_TOKEN_DEFAULT_EXPIRY = 6 * 60 * 60 * 1000; // 6 hours
const REFRESH_TOKEN_EXTENDED_EXPIRY = 7 * 24 * 60 * 60 * 1000; // 7 days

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
  extendRefreshToken?: boolean; // Optional field to extend refresh token to 7 days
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
    const { email, password, extendRefreshToken = false } = req.body;

    try {
      // Authenticate account
      const account = await authenticateAccountService({ email, password });

      // Complete login flow (create session, device session, login log, generate tokens)
      const loginData = await completeLoginFlowService(req, account.id);

      // Log successful login
      await createAuditLogService({
        account_id: account.id,
        action: "LOGIN_SUCCESS",
        entity: "Account",
        entity_id: account.id,
        ip_address: req.ip,
        user_agent: req.get("User-Agent"),
      });

      // Calculate refresh token max age based on extendRefreshToken option
      const refreshTokenMaxAge = extendRefreshToken
        ? REFRESH_TOKEN_EXTENDED_EXPIRY // 7 days if extended
        : REFRESH_TOKEN_DEFAULT_EXPIRY; // 6 hours default

      // Set tokens as HTTP-only cookies
      res.cookie("accessToken", loginData.tokens.accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
        maxAge: ACCESS_TOKEN_EXPIRY,
      });

      res.cookie("refreshToken", loginData.tokens.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
        maxAge: refreshTokenMaxAge,
      });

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
          },
          permissions: [],
          tokenInfo: {
            accessTokenExpiresIn: ACCESS_TOKEN_EXPIRY, // milliseconds
            refreshTokenExpiresIn: refreshTokenMaxAge, // milliseconds
            accessTokenExpiresAt: new Date(Date.now() + ACCESS_TOKEN_EXPIRY).toISOString(),
            refreshTokenExpiresAt: new Date(Date.now() + refreshTokenMaxAge).toISOString(),
          },
        },
      });
    } catch (error: any) {
      // Handle specific authentication errors with proper HTTP status codes that frontend expects
      if (error.message?.includes("Account not found")) {
        res.status(401).json({
          success: false,
          error: "ACCOUNT_NOT_FOUND",
          message: rm.error.auth.accountNotFound(),
        });
        return;
      }

      if (error.message?.includes("Account deactivated")) {
        res.status(403).json({
          success: false,
          error: "ACCOUNT_DEACTIVATED",
          message: rm.error.auth.accountDeactivated(),
        });
        return;
      }

      if (error.message?.includes("Invalid email or password")) {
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
// Utility function to check if request is authenticated
function isAuthenticatedRequest(req: Request): req is Request {
  return req.account !== undefined;
}

const logoutAccount = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  // Clear cookies first - this should always happen regardless of authentication status
  res.clearCookie("accessToken");
  res.clearCookie("refreshToken");

  try {
    // Try to get account info if authenticated
    const deviceId = req.headers["x-device-id"] as string;
    let account = req.account;
    if (isAuthenticatedRequest(req)) {
      account = req.account;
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
    console.warn("Logout session cleanup failed, but cookies cleared:", error);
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
  const refreshToken = req.cookies.refreshToken;

  if (!refreshToken) {
    throw new BadRequestError("Refresh token not provided");
    return;
  }

  try {
    // Refresh the tokens
    const newTokens = await refreshTokensService(refreshToken);

    // Set new tokens as HTTP-only cookies
    res.cookie("accessToken", newTokens.accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      maxAge: ACCESS_TOKEN_EXPIRY,
    });

    res.cookie("refreshToken", newTokens.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      maxAge: REFRESH_TOKEN_DEFAULT_EXPIRY,
    });

    res.status(200).json({
      success: true,
      message: rm.auth.tokensRefreshed(),
      data: {
        tokenInfo: {
          accessTokenExpiresIn: ACCESS_TOKEN_EXPIRY, // milliseconds
          refreshTokenExpiresIn: REFRESH_TOKEN_DEFAULT_EXPIRY, // milliseconds
          accessTokenExpiresAt: new Date(Date.now() + ACCESS_TOKEN_EXPIRY).toISOString(),
          refreshTokenExpiresAt: new Date(Date.now() + REFRESH_TOKEN_DEFAULT_EXPIRY).toISOString(),
        },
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

    // Clear invalid cookies for other errors
    res.clearCookie("accessToken");
    res.clearCookie("refreshToken");

    throw new UnauthorizedError("Invalid or expired refresh token");
  }
});

// Logout from all devices
const logoutAllDevices = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const account = req.account;

  // Revoke all sessions
  await revokeAllSessionsService(account.id);

  // Log logout from all devices
  await createAuditLogService({
    account_id: account.id,
    action: "LOGOUT_ALL_DEVICES",
    entity: "Account",
    entity_id: account.id,
    ip_address: req.ip,
    user_agent: req.get("User-Agent"),
  });

  // Clear cookies
  res.clearCookie("accessToken");
  res.clearCookie("refreshToken");

  res.status(200).json({
    success: true,
    message: rm.auth.logoutAllSuccess(),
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
    const { email } = req.body;

    if (!email) {
      throw new BadRequestError("Email is required");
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
        console.warn("Failed to log password reset request:", auditError);
      }

      // Always return success message to prevent email enumeration attacks
      res.status(200).json({
        success: true,
        message: rm.auth.passwordResetSent(),
      });
    } catch (error: any) {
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

// Change password (for authenticated users)
const changePassword = expressAsyncHandler(async (req: Request, res: Response) => {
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
    res.clearCookie("accessToken", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
    });
    res.clearCookie("refreshToken", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
    });

    res.status(200).json({
      success: true,
      message:
        "Das Passwort wurde erfolgreich geändert. Bitte meld dich erneut mit deinem neuen Passwort an.",
    });
  } catch (error: any) {
    // Create audit log for failed password change attempt
    await createAuditLogService({
      account_id: accountId,
      action: "PASSWORD_CHANGE_FAILED",
      entity_id: accountId,
      ip_address: (req.ip || req.socket?.remoteAddress || "unknown") as string,
      user_agent: req.get("User-Agent") || "unknown",
    });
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

// Get active sessions
const getActiveSessions = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const account = req.account;

  const sessions = await getActiveSessionsService(account.id);

  res.status(200).json({
    success: true,
    message: rm.auth.sessionsRetrieved(),
    data: sessions,
  });
});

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

  res.status(200).json({
    success: true,
    message: rm.auth.accountRetrieved(),
    data: account,
  });
});

// Get all accounts (admin only)
const getAllAccounts = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const accounts = await getAllAccountsService();

  res.status(200).json({
    success: true,
    message: rm.auth.accountsRetrieved(),
    data: accounts,
  });
});

// Delete accounts (admin only)
const deleteAccounts = expressAsyncHandler(
  async (req: Request<{}, {}, DeleteAccountsBody>, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { account_ids } = req.body;
    const adminAccount = req.account;

    await deleteAccountsService(account_ids);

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

  const accessToken = req.cookies.accessToken;
  const refreshToken = req.cookies.refreshToken;

  try {
    // First, try to validate the access token
    if (accessToken) {
      try {
        const { verifyAccessToken } = await import("../services/db/auth/token-service.js");
        const { account } = await verifyAccessToken(accessToken);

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
            },
            permissions: [], // TODO: Get actual user permissions
            tokenInfo: {
              accessTokenExpiresIn: ACCESS_TOKEN_EXPIRY,
              refreshTokenExpiresIn: REFRESH_TOKEN_DEFAULT_EXPIRY,
              accessTokenExpiresAt: new Date(Date.now() + ACCESS_TOKEN_EXPIRY).toISOString(),
              refreshTokenExpiresAt: new Date(
                Date.now() + REFRESH_TOKEN_DEFAULT_EXPIRY
              ).toISOString(),
            },
          },
        });
        return;
      } catch (accessTokenError) {
        // Access token is invalid/expired, try to refresh
        console.log("Access token invalid, attempting refresh...");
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
      // Attempt to refresh tokens
      const newTokens = await refreshTokensService(refreshToken);

      // Set new tokens as HTTP-only cookies
      res.cookie("accessToken", newTokens.accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
        maxAge: ACCESS_TOKEN_EXPIRY,
      });

      res.cookie("refreshToken", newTokens.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
        maxAge: REFRESH_TOKEN_DEFAULT_EXPIRY,
      });

      // Get user data from the new access token
      const { verifyAccessToken } = await import("../services/db/auth/token-service.js");
      const { account } = await verifyAccessToken(newTokens.accessToken);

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
          },
          permissions: [], // TODO: Get actual user permissions
          tokenInfo: {
            accessTokenExpiresIn: ACCESS_TOKEN_EXPIRY,
            refreshTokenExpiresIn: REFRESH_TOKEN_DEFAULT_EXPIRY,
            accessTokenExpiresAt: new Date(Date.now() + ACCESS_TOKEN_EXPIRY).toISOString(),
            refreshTokenExpiresAt: new Date(
              Date.now() + REFRESH_TOKEN_DEFAULT_EXPIRY
            ).toISOString(),
          },
          refreshed: true, // Indicate that tokens were refreshed
        },
      });
      return;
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
      res.clearCookie("accessToken");
      res.clearCookie("refreshToken");

      res.status(401).json({
        success: false,
        error: "INVALID_SESSION",
        message: "Session has expired",
      });
      return;
    }
  } catch (error: any) {
    console.error("Session validation error:", error);
    res.status(401).json({
      success: false,
      error: "SESSION_VALIDATION_FAILED",
      message: rm.error.auth.authenticationRequired(),
    });
  }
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
  resetPassword,
  changePassword,
  verifyEmail,
  getActiveSessions,
  createAccountForEntity,
  getAccountByEntity,
  getAllAccounts,
  deleteAccounts,
  validateSession,
};
