/**
 * Rate Limit Logger Middleware
 *
 * Captures and logs rate limit violations for security monitoring.
 * This middleware wraps around rate limiters to persist rate limit
 * events to the audit log for forensic analysis.
 */

import { Request, Response, NextFunction } from "express";
import { logRateLimitExceeded } from "../services/db/auth/security-logging-service.js";

/**
 * Create a middleware that logs rate limit violations
 * Use this after your rate limiter middleware to capture blocked requests
 *
 * @param rateLimiterName - Name of the rate limiter for identification
 */
export function createRateLimitLogger(rateLimiterName: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    // Store original end function
    const originalEnd = res.end;

    // Override end to capture response
    res.end = function (this: Response, ...args: unknown[]) {
      // Check if request was rate limited
      if (res.statusCode === 429) {
        const accountId = (req as { account?: { id?: string } }).account?.id;
        const email = (req.body as { email?: string })?.email;

        // Log asynchronously - don't block the response
        setImmediate(() => {
          logRateLimitExceeded(req, rateLimiterName, accountId, email).catch(() => {
            // Silently ignore errors to not affect the request
          });
        });
      }

      // Call original end
      return originalEnd.apply(this, args as [unknown?, BufferEncoding?, (() => void)?]);
    };

    next();
  };
}

/**
 * Middleware to log rate limit events inline (use before rate limiter)
 * This is an alternative approach that hooks into Express error handling
 */
export function rateLimitEventLogger(rateLimiterName: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    // Listen for the 'finish' event which fires after response is sent
    res.on("finish", () => {
      if (res.statusCode === 429) {
        const accountId = (req as { account?: { id?: string } }).account?.id;
        const email = (req.body as { email?: string })?.email;

        logRateLimitExceeded(req, rateLimiterName, accountId, email).catch(() => {
          // Silently ignore errors
        });
      }
    });

    next();
  };
}

export default createRateLimitLogger;
