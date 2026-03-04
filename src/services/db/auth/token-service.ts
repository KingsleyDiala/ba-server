import jwt from "jsonwebtoken";
import crypto from "crypto";
import { v4 as uuidv4 } from "uuid";
import { Request, Response } from "express";
import prisma from "../../../prismaClient.js";
import { env } from "../../../config/env.js";
import { UnauthorizedError, NotFoundError } from "../../../middleware/appError.js";
import { serviceMessages } from "../../../utils/service-translation-helper.js";
import { Account, Session, Prisma } from "@prisma/client";

// Utility function to generate consistent device ID
export function generateDeviceId(req: Request): string {
  const ip_address = req.ip || req.connection.remoteAddress || "unknown";
  const user_agent = req.get("User-Agent") || "unknown";
  return crypto.createHash("md5").update(`${user_agent}-${ip_address}`).digest("hex");
}

// Token payload interfaces
interface AccessTokenPayload {
  account_id: string;
  entity_type: string;
  entity_id: string;
  email: string;
  session_id: string;
  type: "access";
  /** Unique token identifier for token revocation */
  jti: string;
  /** True if this is a partial token pending 2FA verification */
  two_factor_pending?: boolean;
  iat?: number;
  exp?: number;
}

interface RefreshTokenPayload {
  account_id: string;
  session_id: string;
  token_family: string; // To invalidate token families on security breach
  type: "refresh";
  /** Unique token identifier for token revocation */
  jti: string;
  iat?: number;
  exp?: number;
}

// Token pair interface
export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: Date;
  refreshTokenExpiresAt: Date;
}

// Token verification result
interface TokenVerificationResult {
  payload: AccessTokenPayload;
  session: Session;
  account: Account;
}

// Configuration constants
const ACCESS_TOKEN_EXPIRY = "15m"; // 15 minutes
const REFRESH_TOKEN_EXPIRY_WEB = "6h"; // 6 hours for web (admin panel)
const REFRESH_TOKEN_EXPIRY_MOBILE = "30d"; // 30 days for mobile app
const ACCESS_TOKEN_EXPIRY_MS = 15 * 60 * 1000; // 15 minutes in milliseconds
const REFRESH_TOKEN_EXPIRY_MS_WEB = 6 * 60 * 60 * 1000; // 6 hours in milliseconds
const REFRESH_TOKEN_EXPIRY_MS_MOBILE = 30 * 24 * 60 * 60 * 1000; // 30 days in milliseconds

// Race condition window for token refresh (configurable via environment)
const RACE_CONDITION_WINDOW_MS = parseInt(process.env.TOKEN_RACE_WINDOW_MS || "30000", 10);

// Generate JWT secret for refresh tokens
// SECURITY: In production, JWT_REFRESH_SECRET must be explicitly set
// In development, derives from JWT_SECRET for convenience
const REFRESH_TOKEN_SECRET = (() => {
  if (env.JWT_REFRESH_SECRET) {
    return env.JWT_REFRESH_SECRET;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SECURITY ERROR: JWT_REFRESH_SECRET must be explicitly set in production. " +
        "Generate a secure random string (at least 32 characters) and set it as an environment variable."
    );
  }

  // Development fallback - derive from JWT_SECRET
  console.warn(
    "⚠️  WARNING: JWT_REFRESH_SECRET not set. Using derived secret (acceptable for development only)."
  );
  return crypto
    .createHmac("sha256", env.JWT_SECRET)
    .update("refresh_token_secret_v1")
    .digest("hex");
})();

/**
 * Generate a new token family ID for refresh token rotation
 */
function generateTokenFamily(): string {
  return crypto.randomUUID();
}

/**
 * Options for token generation
 */
interface GenerateTokenOptions {
  /** Whether this is a mobile client (gets longer refresh token) */
  isMobile?: boolean;
  /** Existing token family for rotation */
  tokenFamily?: string;
}

/**
 * Generate access and refresh token pair
 * Mobile clients get 30-day refresh tokens, web clients get 6-hour tokens
 *
 * @param txClient - Optional Prisma transaction client for atomic operations.
 *                   When provided, all DB queries run within the transaction.
 */
export async function generateTokenPair(
  account_id: string,
  session_id: string,
  options: GenerateTokenOptions = {},
  txClient?: Prisma.TransactionClient
): Promise<TokenPair> {
  const db = txClient || prisma;
  const { isMobile = false, tokenFamily } = options;

  // Get account details
  const account = await db.account.findFirst({
    where: { id: account_id, deleted_at: null, is_active: true },
  });

  if (!account) {
    throw new NotFoundError(serviceMessages.auth.accountNotFound());
  }

  // Generate new token family if not provided (for new login)
  const token_family = tokenFamily || generateTokenFamily();

  // Select expiry based on client type
  const refreshTokenExpiry = isMobile ? REFRESH_TOKEN_EXPIRY_MOBILE : REFRESH_TOKEN_EXPIRY_WEB;
  const refreshTokenExpiryMs = isMobile
    ? REFRESH_TOKEN_EXPIRY_MS_MOBILE
    : REFRESH_TOKEN_EXPIRY_MS_WEB;

  // Generate unique token IDs for revocation capability
  const accessTokenJti = uuidv4();
  const refreshTokenJti = uuidv4();

  // Access token payload
  const accessPayload: AccessTokenPayload = {
    account_id,
    entity_type: account.entity_type,
    entity_id: account.entity_id,
    email: account.email,
    session_id,
    type: "access",
    jti: accessTokenJti,
  };

  // Refresh token payload
  const refreshPayload: RefreshTokenPayload = {
    account_id,
    session_id,
    token_family,
    type: "refresh",
    jti: refreshTokenJti,
  };

  // Generate tokens
  const accessToken = jwt.sign(accessPayload, env.JWT_SECRET, {
    expiresIn: ACCESS_TOKEN_EXPIRY,
  });

  const refreshToken = jwt.sign(refreshPayload, REFRESH_TOKEN_SECRET, {
    expiresIn: refreshTokenExpiry,
  });

  // Calculate expiration dates
  const now = new Date();
  const accessTokenExpiresAt = new Date(now.getTime() + ACCESS_TOKEN_EXPIRY_MS);
  const refreshTokenExpiresAt = new Date(now.getTime() + refreshTokenExpiryMs);

  // Store refresh token in database with jti for revocation
  await db.refreshToken.create({
    data: {
      token: refreshToken,
      account_id,
      session_id,
      token_family,
      jti: refreshTokenJti,
      expires_at: refreshTokenExpiresAt,
      is_revoked: false,
    },
  });

  return {
    accessToken,
    refreshToken,
    accessTokenExpiresAt,
    refreshTokenExpiresAt,
  };
}

/**
 * Verify access token
 */
export async function verifyAccessToken(token: string): Promise<TokenVerificationResult> {
  try {
    // Verify JWT
    const payload = jwt.verify(token, env.JWT_SECRET) as AccessTokenPayload;

    // Validate token type
    if (payload.type !== "access") {
      throw new UnauthorizedError(serviceMessages.auth.invalidTokenType());
    }

    // For partial tokens (2FA pending), skip session check
    if (payload.two_factor_pending) {
      // Get account only - no session exists yet
      const account = await prisma.account.findFirst({
        where: {
          id: payload.account_id,
          deleted_at: null,
          is_active: true,
        },
      });

      if (!account) {
        throw new UnauthorizedError(serviceMessages.auth.accountNotFound());
      }

      // Return with null session for partial tokens
      return { payload, session: null as unknown as Session, account };
    }

    // Get session for full tokens
    const session = await prisma.session.findFirst({
      where: {
        id: payload.session_id,
        account_id: payload.account_id,
        is_revoked: false,
        expires_at: { gt: new Date() },
      },
    });

    if (!session) {
      throw new UnauthorizedError(serviceMessages.auth.sessionNotFound());
    }

    // Get account
    const account = await prisma.account.findFirst({
      where: {
        id: payload.account_id,
        deleted_at: null,
        is_active: true,
      },
    });

    if (!account) {
      throw new UnauthorizedError(serviceMessages.auth.accountNotFound());
    }

    return { payload, session, account };
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      throw new UnauthorizedError(serviceMessages.auth.invalidAccessToken());
    }
    if (error instanceof jwt.TokenExpiredError) {
      throw new UnauthorizedError(serviceMessages.auth.accessTokenExpired());
    }
    throw error;
  }
}

/**
 * Verify refresh token and generate new token pair
 * @param refreshTokenString - The refresh token to verify
 * @param isMobile - Whether this is a mobile client (gets longer refresh token)
 */
export async function refreshTokens(
  refreshTokenString: string,
  isMobile: boolean = false
): Promise<TokenPair> {
  try {
    // Verify refresh token
    const payload = jwt.verify(refreshTokenString, REFRESH_TOKEN_SECRET) as RefreshTokenPayload;

    // Validate token type
    if (payload.type !== "refresh") {
      throw new UnauthorizedError(serviceMessages.auth.invalidTokenType());
    }

    // Get refresh token from database
    const refreshTokenRecord = await prisma.refreshToken.findFirst({
      where: {
        token: refreshTokenString,
        account_id: payload.account_id,
        session_id: payload.session_id,
        token_family: payload.token_family,
        is_revoked: false,
        expires_at: { gt: new Date() },
      },
    });

    if (!refreshTokenRecord) {
      // Check if this token was recently revoked - indicates race condition
      // Window is configurable via TOKEN_RACE_WINDOW_MS env var (default 30 seconds)
      const recentlyRevokedToken = await prisma.refreshToken.findFirst({
        where: {
          token: refreshTokenString,
          account_id: payload.account_id,
          session_id: payload.session_id,
          token_family: payload.token_family,
          is_revoked: true,
          updated_at: { gt: new Date(Date.now() - RACE_CONDITION_WINDOW_MS) },
        },
      });

      if (recentlyRevokedToken) {
        // This is likely a race condition - token was just used by another request
        throw new UnauthorizedError("REFRESH_TOKEN_RACE_CONDITION");
      }

      // Check if this is a token family breach (token reuse attack)
      // If there are still active tokens in the family but our token isn't found,
      // it means someone is using a rotated-out token
      const isBreach = await checkTokenFamilyBreach(payload.token_family);

      // Revoke all tokens in family for security
      await revokeTokenFamily(payload.token_family);

      if (isBreach) {
        // Token family breach detected - possible session hijacking
        throw new UnauthorizedError("TOKEN_FAMILY_BREACH");
      }

      throw new UnauthorizedError(serviceMessages.auth.refreshTokenNotFound());
    }

    // Check if session is still valid
    const session = await prisma.session.findFirst({
      where: {
        id: payload.session_id,
        account_id: payload.account_id,
        is_revoked: false,
        expires_at: { gt: new Date() },
      },
    });

    if (!session) {
      // Revoke all tokens in family and throw error
      await revokeTokenFamily(payload.token_family);
      throw new UnauthorizedError(serviceMessages.auth.sessionNotFound());
    }

    // Calculate new session expiry (sliding window)
    // Session should last as long as refresh token from this point
    const refreshTokenExpiryMs = isMobile
      ? REFRESH_TOKEN_EXPIRY_MS_MOBILE
      : REFRESH_TOKEN_EXPIRY_MS_WEB;
    const newSessionExpiry = new Date(Date.now() + refreshTokenExpiryMs);

    // ATOMIC: Revoke old token, extend session, and create new token pair
    // in a single transaction to prevent race conditions where a concurrent
    // request sees "no active token" between revocation and creation.
    return await prisma.$transaction(async tx => {
      // Revoke current refresh token (rotation)
      await tx.refreshToken.update({
        where: { id: refreshTokenRecord.id },
        data: { is_revoked: true },
      });

      // Extend session expiry (sliding window)
      await tx.session.update({
        where: { id: session.id },
        data: { expires_at: newSessionExpiry },
      });

      // Generate new token pair within the same transaction
      return await generateTokenPair(
        payload.account_id,
        payload.session_id,
        { isMobile, tokenFamily: payload.token_family },
        tx
      );
    });
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      throw new UnauthorizedError(serviceMessages.auth.invalidRefreshToken());
    }
    if (error instanceof jwt.TokenExpiredError) {
      throw new UnauthorizedError(serviceMessages.auth.refreshTokenExpired());
    }
    throw error;
  }
}

/**
 * Revoke all tokens in a token family (security breach detection)
 */
export async function revokeTokenFamily(tokenFamily: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { token_family: tokenFamily },
    data: { is_revoked: true },
  });
}

/**
 * Check if a token family has been breached
 * A breach is detected when the token was revoked but there are still active tokens in the family,
 * indicating the token was potentially stolen and used by an attacker
 */
export async function checkTokenFamilyBreach(
  tokenFamily: string,
  excludeToken?: string
): Promise<boolean> {
  // Count active (non-revoked, non-expired) tokens in the family
  const activeTokenCount = await prisma.refreshToken.count({
    where: {
      token_family: tokenFamily,
      is_revoked: false,
      expires_at: { gt: new Date() },
      ...(excludeToken ? { NOT: { token: excludeToken } } : {}),
    },
  });

  // If there's more than one active token in the family, it's a potential breach
  // (Only one token should be active at a time due to rotation)
  return activeTokenCount > 1;
}

/**
 * Revoke all refresh tokens for a session
 */
export async function revokeSessionTokens(sessionId: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { session_id: sessionId },
    data: { is_revoked: true },
  });
}

/**
 * Revoke all refresh tokens for an account
 */
export async function revokeAccountTokens(accountId: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { account_id: accountId },
    data: { is_revoked: true },
  });
}

/**
 * Set HTTP-only cookies for tokens and device ID
 *
 * CRITICAL for Cross-Origin (Vercel Frontend):
 * - sameSite='none' (lowercase, NOT 'None') is REQUIRED for cross-domain
 * - secure=true is REQUIRED with sameSite='none'
 * - domain should NOT be set (defaults to backend domain, browser handles cross-origin)
 * - httpOnly=true prevents JavaScript access (security)
 * - credentials=true must be set in CORS and frontend requests
 *
 * Cookie Behavior:
 * - Cookies are set by backend domain (e.g., api.example.com)
 * - Browser automatically sends them with credentialed requests
 * - Frontend MUST include withCredentials:true or credentials:'include'
 */
export function setTokenCookies(
  res: Response,
  tokens: TokenPair,
  deviceId: string,
  options: { domain?: string; isMobile?: boolean } = {}
): void {
  const { domain, isMobile = false } = options;
  const isProduction = process.env.NODE_ENV === "production";

  // Select refresh token expiry based on client type
  const refreshTokenExpiryMs = isMobile
    ? REFRESH_TOKEN_EXPIRY_MS_MOBILE
    : REFRESH_TOKEN_EXPIRY_MS_WEB;

  // CRITICAL: Use lowercase 'none' not 'None'
  // For production cross-origin requests (e.g., Vercel frontend), use 'none'
  // For development cross-origin requests (localhost:3000 → localhost:8000), use 'lax'
  // Note: 'strict' blocks cookies on cross-origin requests, causing auth failures in dev
  const cookieOptions = {
    httpOnly: true,
    secure: isProduction, // true in production (HTTPS required)
    sameSite: (isProduction ? "none" : "lax") as "none" | "lax",
    path: "/",
    // DO NOT set domain - let browser handle it for cross-origin
    // Only include domain if explicitly provided (usually for subdomain sharing)
    ...(domain && { domain }),
  };

  // Set access token cookie
  res.cookie("accessToken", tokens.accessToken, {
    ...cookieOptions,
    maxAge: ACCESS_TOKEN_EXPIRY_MS,
  });

  // Set refresh token cookie
  res.cookie("refreshToken", tokens.refreshToken, {
    ...cookieOptions,
    maxAge: refreshTokenExpiryMs,
  });

  // Set device ID cookie
  res.cookie("deviceId", deviceId, {
    ...cookieOptions,
    maxAge: refreshTokenExpiryMs, // Same as refresh token
  });
}

/**
 * Clear token cookies and device ID
 */
export function clearTokenCookies(res: Response, domain?: string): void {
  res.clearCookie("accessToken", {
    path: "/",
    ...(domain && { domain }),
  });

  res.clearCookie("refreshToken", {
    path: "/",
    ...(domain && { domain }),
  });

  res.clearCookie("deviceId", {
    path: "/",
    ...(domain && { domain }),
  });

  // Also clear legacy jwt cookie if it exists
  res.clearCookie("jwt", {
    path: "/",
    ...(domain && { domain }),
  });
}

/**
 * Extract tokens and device ID from request (cookies or headers)
 */
export function extractTokensFromRequest(req: Request): {
  accessToken?: string;
  refreshToken?: string;
  deviceId?: string;
} {
  const authHeader = req.headers.authorization as string | undefined;
  const accessToken =
    req.cookies?.accessToken ||
    (authHeader?.startsWith("Bearer ") ? authHeader.split(" ")[1] : undefined);

  const refreshToken = req.cookies?.refreshToken;
  const deviceId = req.cookies?.deviceId || (req.headers["x-device-id"] as string);

  return { accessToken, refreshToken, deviceId };
}

/**
 * Get active refresh tokens for an account (for security monitoring)
 */
export async function getActiveRefreshTokens(accountId: string) {
  return prisma.refreshToken.findMany({
    where: {
      account_id: accountId,
      is_revoked: false,
      expires_at: { gt: new Date() },
    },
    select: {
      id: true,
      token_family: true,
      created_at: true,
      expires_at: true,
      session_id: true,
    },
    orderBy: { created_at: "desc" },
  });
}

/**
 * Clean up expired refresh tokens (run as periodic job)
 */
export async function cleanupExpiredTokens(): Promise<number> {
  const result = await prisma.refreshToken.deleteMany({
    where: {
      OR: [{ expires_at: { lt: new Date() } }, { is_revoked: true }],
    },
  });

  return result.count;
}

// ============================================================
// Two-Factor Authentication Token Support
// ============================================================

const PARTIAL_TOKEN_EXPIRY = "5m"; // 5 minutes for 2FA verification
const PARTIAL_TOKEN_EXPIRY_MS = 5 * 60 * 1000;

/**
 * Partial token response for 2FA flow
 */
export interface PartialTokenResult {
  partialToken: string;
  expiresAt: Date;
}

/**
 * Generate a partial access token for 2FA verification
 * This token has limited scope and short expiry (5 minutes)
 * It can only be used to complete 2FA verification
 */
export async function generatePartialToken(account_id: string): Promise<PartialTokenResult> {
  // Get account details
  const account = await prisma.account.findFirst({
    where: { id: account_id, deleted_at: null, is_active: true },
  });

  if (!account) {
    throw new NotFoundError(serviceMessages.auth.accountNotFound());
  }

  // Partial token payload - no session_id since session isn't created yet
  const payload: AccessTokenPayload = {
    account_id,
    entity_type: account.entity_type,
    entity_id: account.entity_id,
    email: account.email,
    session_id: "pending_2fa", // Placeholder - real session created after 2FA
    type: "access",
    jti: uuidv4(), // Unique token ID for this partial token
    two_factor_pending: true,
  };

  // Generate partial token with short expiry
  const partialToken = jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: PARTIAL_TOKEN_EXPIRY,
  });

  const expiresAt = new Date(Date.now() + PARTIAL_TOKEN_EXPIRY_MS);

  return {
    partialToken,
    expiresAt,
  };
}
