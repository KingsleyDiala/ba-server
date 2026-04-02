import { Request, Response } from "express";
import rateLimit from "express-rate-limit";
import { logger } from "../utils/logger.js";

// More robust development/test environment detection
// SECURITY: DISABLE_RATE_LIMIT is ignored in production to prevent accidental exposure
const isNonProdEnv =
  process.env.NODE_ENV === "development" ||
  (process.env.NODE_ENV as string) === "dev" ||
  process.env.NODE_ENV === "test" ||
  !process.env.NODE_ENV;

const disableRateLimitRequested = process.env.DISABLE_RATE_LIMIT === "true";

// Warn if someone tries to disable rate limiting in production
if (disableRateLimitRequested && process.env.NODE_ENV === "production") {
  logger.warn("SECURITY: DISABLE_RATE_LIMIT is ignored in production environment");
}

// Only allow disabling rate limiting in non-production environments
const isDev = isNonProdEnv || (disableRateLimitRequested && process.env.NODE_ENV !== "production");

// No-op middleware for development (bypasses all rate limiting)
const noop = (_: any, __: any, next: any) => {
  next();
};

// Helper function to create custom error response for frontend compatibility
const createErrorResponse = (message: string, errorCode: string, retryAfter?: number) => ({
  success: false,
  error: errorCode,
  message,
  timestamp: new Date().toISOString(),
  ...(retryAfter !== undefined && { retryAfter }),
});

// Rate Limiter for refresh token requests: 5 requests per minute per IP (increased for testing)
export const refreshTokenLimiter = isDev
  ? noop
  : rateLimit({
      windowMs: 60 * 1000, // 1 minute
      max: 5, // Increased from 1 to 5 to handle race conditions during testing
      standardHeaders: true,
      legacyHeaders: false,
      message: (_: Request, res: Response) => {
        res.setHeader("Retry-After", 60);
        return createErrorResponse(
          "Too many refresh token requests, please try again after 1 minute.",
          "RATE_LIMITED",
          60
        );
      },
      skipSuccessfulRequests: false,
      skipFailedRequests: false,
      keyGenerator: req => {
        return `${req.ip}_${req.get("User-Agent")?.slice(0, 50) || "unknown"}`;
      },
    });

// Global Rate Limiter: 1000 requests per 15 minutes per IP
export const globalLimiter = isDev
  ? noop
  : rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 1000, // Limit each IP to 1000 requests per window
      standardHeaders: true, // Return rate limit info in headers
      legacyHeaders: false, // Disable X-RateLimit headers
      message: (_: Request, res: Response) => {
        res.setHeader("Retry-After", Math.ceil(15 * 60));
        return createErrorResponse(
          "Too many requests from this IP, please try again after 15 minutes.",
          "RATE_LIMITED",
          15 * 60
        );
      },
      // Skip successful requests in rate limiting
      skipSuccessfulRequests: false,
      // Skip failed requests in rate limiting
      skipFailedRequests: false,
    });

// Stricter Rate Limiter for Authentication: 5 failed requests per 15 minutes
export const authLimiter = isDev
  ? noop
  : rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 5, // Limit each IP to 5 failed requests per window
      standardHeaders: true,
      legacyHeaders: false,
      message: (_: Request, res: Response) => {
        res.setHeader("Retry-After", Math.ceil(15 * 60));
        return createErrorResponse(
          "Too many authentication attempts, please try again after 15 minutes.",
          "RATE_LIMITED",
          15 * 60
        );
      },
      // Skip successful requests so failed logins don't count against successful ones
      skipSuccessfulRequests: true,
      skipFailedRequests: false,
      // Custom key generator to include user agent for better tracking
      keyGenerator: req => {
        return `${req.ip}_${req.get("User-Agent")?.slice(0, 50) || "unknown"}`;
      },
    });

// Rate Limiter for custom Operations: 100 requests per 15 minutes
export const customLimiter = isDev
  ? noop
  : rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 100, // Limit each IP to 100 requests per window (reduced from 500 for better control)
      standardHeaders: true,
      legacyHeaders: false,
      message: (_: Request, res: Response) => {
        res.setHeader("Retry-After", Math.ceil(15 * 60));
        return createErrorResponse(
          "Too many requests, please try again after 15 minutes.",
          "RATE_LIMITED",
          15 * 60
        );
      },
      skipSuccessfulRequests: false,
      skipFailedRequests: false,
    });

// Special limiter for password reset requests: 3 requests per hour
export const passwordResetLimiter = isDev
  ? noop
  : rateLimit({
      windowMs: 60 * 60 * 1000, // 1 hour
      max: 3, // Limit each IP to 3 password reset requests per hour
      standardHeaders: true,
      legacyHeaders: false,
      message: (_: Request, res: Response) => {
        res.setHeader("Retry-After", Math.ceil(60 * 60));
        return createErrorResponse(
          "Too many password reset attempts, please try again after 1 hour.",
          "RATE_LIMITED",
          60 * 60
        );
      },
      skipSuccessfulRequests: false,
      skipFailedRequests: false,
      // Use email as key for password reset attempts
      keyGenerator: req => {
        const email = req.body?.email;
        return email ? `pwd_reset_${email}` : req.ip;
      },
    });

// Rate limiter for push token operations: 20 requests per 15 minutes per account
export const pushTokenLimiter = isDev
  ? noop
  : rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 20, // Limit each account to 20 push token updates per window
      standardHeaders: true,
      legacyHeaders: false,
      message: (_: Request, res: Response) => {
        res.setHeader("Retry-After", Math.ceil(15 * 60));
        return createErrorResponse(
          "Too many push token update attempts, please try again after 15 minutes.",
          "RATE_LIMITED",
          15 * 60
        );
      },
      skipSuccessfulRequests: false,
      skipFailedRequests: false,
      // Use account ID from authenticated user for rate limiting
      keyGenerator: req => {
        const accountId = (req as any).account?.id || req.ip;
        return `push_token_${accountId}`;
      },
    });

// Rate limiter for web push subscribe/unsubscribe: 10 requests per 15 minutes per account
export const webPushLimiter = isDev
  ? noop
  : rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 10,
      standardHeaders: true,
      legacyHeaders: false,
      message: (_: Request, res: Response) => {
        res.setHeader("Retry-After", Math.ceil(15 * 60));
        return createErrorResponse(
          "Too many web push requests, please try again after 15 minutes.",
          "RATE_LIMITED",
          15 * 60
        );
      },
      skipSuccessfulRequests: false,
      skipFailedRequests: false,
      keyGenerator: req => {
        const accountId = (req as any).account?.id || req.ip;
        return `web_push_${accountId}`;
      },
    });

// Rate limiter for 2FA verification attempts: 5 attempts per 15 minutes per account
export const twoFactorVerifyLimiter = isDev
  ? noop
  : rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 5, // Limit each account to 5 verification attempts per window
      standardHeaders: true,
      legacyHeaders: false,
      message: (_: Request, res: Response) => {
        res.setHeader("Retry-After", Math.ceil(15 * 60));
        return createErrorResponse(
          "Too many verification attempts, please try again after 15 minutes.",
          "RATE_LIMITED",
          15 * 60
        );
      },
      skipSuccessfulRequests: true, // Only count failed attempts
      skipFailedRequests: false,
      // Use IP + user agent as key since we don't have account ID yet during 2FA
      keyGenerator: req => {
        return `2fa_verify_${req.ip}_${req.get("User-Agent")?.slice(0, 50) || "unknown"}`;
      },
    });

// Rate limiter for 2FA email OTP requests: 3 requests per 10 minutes per IP
export const twoFactorEmailLimiter = isDev
  ? noop
  : rateLimit({
      windowMs: 10 * 60 * 1000, // 10 minutes
      max: 3, // Limit each IP to 3 email OTP requests per window
      standardHeaders: true,
      legacyHeaders: false,
      message: (_: Request, res: Response) => {
        res.setHeader("Retry-After", Math.ceil(10 * 60));
        return createErrorResponse(
          "Too many email code requests, please try again after 10 minutes.",
          "RATE_LIMITED",
          10 * 60
        );
      },
      skipSuccessfulRequests: false,
      skipFailedRequests: false,
      keyGenerator: req => {
        return `2fa_email_${req.ip}`;
      },
    });

// Rate limiter for recurring invoice operations: 100 requests per 15 minutes per business
export const recurringInvoiceLimiter = isDev
  ? noop
  : rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 100, // Limit each business to 100 recurring invoice requests per window
      standardHeaders: true,
      legacyHeaders: false,
      message: (_: Request, res: Response) => {
        res.setHeader("Retry-After", Math.ceil(15 * 60));
        return createErrorResponse(
          "Too many recurring invoice requests, please try again after 15 minutes.",
          "RATE_LIMITED",
          15 * 60
        );
      },
      skipSuccessfulRequests: false,
      skipFailedRequests: false,
      // Use business_id from query or body for rate limiting
      keyGenerator: req => {
        const businessId = req.query.business_id || req.body?.business_id;
        return businessId ? `recurring_${businessId}` : `recurring_${req.ip}`;
      },
    });

// Rate limiter for document sign session generation: 10 requests per 5 minutes per account
export const generateSignSessionRateLimiter = isDev
  ? noop
  : rateLimit({
      windowMs: 5 * 60 * 1000, // 5 minutes
      max: 10, // Limit each account to 10 sign session generations per window
      standardHeaders: true,
      legacyHeaders: false,
      message: (_: Request, res: Response) => {
        res.setHeader("Retry-After", Math.ceil(5 * 60));
        return createErrorResponse(
          "Too many document sign session requests, please try again after 5 minutes.",
          "RATE_LIMITED",
          5 * 60
        );
      },
      skipSuccessfulRequests: false,
      skipFailedRequests: false,
      // Use account ID from authenticated user for rate limiting
      keyGenerator: req => {
        const accountId = (req as any).account?.id || req.ip;
        return `sign_session_${accountId}`;
      },
    });

// Rate limiter for payment connection tests: 5 requests per 15 minutes per account
export const paymentTestLimiter = isDev
  ? noop
  : rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 5, // Limit each account to 5 connection tests per window
      standardHeaders: true,
      legacyHeaders: false,
      message: (_: Request, res: Response) => {
        res.setHeader("Retry-After", Math.ceil(15 * 60));
        return createErrorResponse(
          "Too many payment connection test requests, please try again after 15 minutes.",
          "RATE_LIMITED",
          15 * 60
        );
      },
      skipSuccessfulRequests: false,
      skipFailedRequests: false,
      keyGenerator: req => {
        const accountId = (req as any).account?.id || req.ip;
        return `payment_test_${accountId}`;
      },
    });

// Rate limiter for data export requests: 5 requests per 24 hours per account
export const registrationUploadLimiter = isDev
  ? noop
  : rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 20, // Limit each IP to 20 file uploads per 15 minutes
      standardHeaders: true,
      legacyHeaders: false,
      message: (_: Request, res: Response) => {
        res.setHeader("Retry-After", Math.ceil(15 * 60));
        return createErrorResponse(
          "Too many file uploads, please try again after 15 minutes.",
          "RATE_LIMITED",
          15 * 60
        );
      },
      skipSuccessfulRequests: false,
      skipFailedRequests: false,
    });

// Rate limiter for public contact form: 5 submissions per 15 minutes per IP
export const contactFormLimiter = isDev
  ? noop
  : rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 5,
      standardHeaders: true,
      legacyHeaders: false,
      message: (_: Request, res: Response) => {
        res.setHeader("Retry-After", Math.ceil(15 * 60));
        return createErrorResponse(
          "Too many contact form submissions, please try again after 15 minutes.",
          "RATE_LIMITED",
          15 * 60
        );
      },
      skipSuccessfulRequests: false,
      skipFailedRequests: false,
    });

// Rate limiter for public registration: 3 registrations per hour per IP
export const publicRegistrationLimiter = isDev
  ? noop
  : rateLimit({
      windowMs: 60 * 60 * 1000, // 1 hour
      max: 3,
      standardHeaders: true,
      legacyHeaders: false,
      message: (_: Request, res: Response) => {
        res.setHeader("Retry-After", Math.ceil(60 * 60));
        return createErrorResponse(
          "Too many registration attempts, please try again after 1 hour.",
          "RATE_LIMITED",
          60 * 60
        );
      },
      skipSuccessfulRequests: false,
      skipFailedRequests: false,
    });

// Rate limiter for public read endpoints: 60 requests per minute per IP
export const publicReadLimiter = isDev
  ? noop
  : rateLimit({
      windowMs: 60 * 1000, // 1 minute
      max: 60,
      standardHeaders: true,
      legacyHeaders: false,
      message: (_: Request, res: Response) => {
        res.setHeader("Retry-After", 60);
        return createErrorResponse(
          "Too many requests, please try again after 1 minute.",
          "RATE_LIMITED",
          60
        );
      },
      skipSuccessfulRequests: false,
      skipFailedRequests: false,
    });

export const dataExportLimiter = isDev
  ? noop
  : rateLimit({
      windowMs: 24 * 60 * 60 * 1000, // 24 hours
      max: 5, // Limit each account to 5 data export requests per day
      standardHeaders: true,
      legacyHeaders: false,
      message: (_: Request, res: Response) => {
        res.setHeader("Retry-After", Math.ceil(24 * 60 * 60));
        return createErrorResponse(
          "Too many data export requests, please try again after 24 hours.",
          "RATE_LIMITED",
          24 * 60 * 60
        );
      },
      skipSuccessfulRequests: false,
      skipFailedRequests: false,
      keyGenerator: req => {
        const accountId = (req as any).account?.id || req.ip;
        return `data_export_${accountId}`;
      },
    });
