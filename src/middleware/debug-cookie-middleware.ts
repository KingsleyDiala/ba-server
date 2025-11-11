import { Request, Response, NextFunction } from "express";

/**
 * Debug middleware to log cookie and CORS information
 * Enable by setting DEBUG_COOKIES=true in environment variables
 *
 * This helps diagnose cross-origin cookie issues in production
 */
export function debugCookieMiddleware(req: Request, res: Response, next: NextFunction) {
  const debugEnabled = process.env.DEBUG_COOKIES === "true";

  if (!debugEnabled) {
    return next();
  }

  // Log incoming request details
  // eslint-disable-next-line no-console
  console.log("\n=== 🔍 Cookie Debug Info ===");
  // eslint-disable-next-line no-console
  console.log("Request:", {
    method: req.method,
    path: req.path,
    origin: req.headers.origin || "none",
    referer: req.headers.referer || "none",
  });

  // eslint-disable-next-line no-console
  console.log("Cookies received:", {
    accessToken: req.cookies?.accessToken ? "✓ present" : "✗ missing",
    refreshToken: req.cookies?.refreshToken ? "✓ present" : "✗ missing",
    deviceId: req.cookies?.deviceId ? "✓ present" : "✗ missing",
    all: Object.keys(req.cookies || {}).join(", ") || "none",
  });

  // Intercept response to log Set-Cookie headers
  const originalSetHeader = res.setHeader.bind(res);
  res.setHeader = function (name: string, value: any) {
    if (name.toLowerCase() === "set-cookie") {
      // eslint-disable-next-line no-console
      console.log("Set-Cookie headers:", Array.isArray(value) ? value : [value]);
    }
    return originalSetHeader(name, value);
  };

  // Log CORS headers on response
  res.on("finish", () => {
    // eslint-disable-next-line no-console
    console.log("Response:", {
      status: res.statusCode,
      corsOrigin: res.getHeader("Access-Control-Allow-Origin") || "not set",
      corsCredentials: res.getHeader("Access-Control-Allow-Credentials") || "not set",
      corsExposedHeaders: res.getHeader("Access-Control-Expose-Headers") || "not set",
    });
    // eslint-disable-next-line no-console
    console.log("=== End Debug Info ===\n");
  });

  next();
}

/**
 * Middleware to verify CORS configuration for authenticated routes
 * This ensures proper headers are set for cross-origin cookie sharing
 */
export function verifyCorsForCookies(req: Request, res: Response, next: NextFunction) {
  const origin = req.headers.origin;

  if (origin && process.env.NODE_ENV === "production") {
    // Verify origin is in allowed list
    const allowedOrigins = process.env.CORS_ORIGINS?.split(",") || [];
    const isAllowed = allowedOrigins.some(allowed => {
      // Exact match or wildcard subdomain match
      return allowed === origin || (allowed.startsWith("*.") && origin.endsWith(allowed.slice(1)));
    });

    if (!isAllowed) {
      console.warn("⚠️ Request from unauthorized origin:", origin);
      console.warn("Allowed origins:", allowedOrigins);
    }

    // Ensure CORS headers are set correctly for cookies
    // Note: These are usually set by cors middleware, but we verify here
    if (!res.getHeader("Access-Control-Allow-Credentials")) {
      console.warn("⚠️ Missing Access-Control-Allow-Credentials header");
    }

    if (!res.getHeader("Access-Control-Allow-Origin")) {
      console.warn("⚠️ Missing Access-Control-Allow-Origin header");
    }
  }

  next();
}
