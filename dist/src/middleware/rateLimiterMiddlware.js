import rateLimit from "express-rate-limit";
const isDev = process.env.NODE_ENV === "development";
// No-op middleware for development
const noop = (_, __, next) => next();
// Global Rate Limiter: 100 requests per 15 minutes per IP
export const globalLimiter = isDev
    ? noop
    : rateLimit({
        windowMs: 15 * 60 * 1000, // 15 minutes
        max: isDev ? 200 : 100, // Limit each IP to 100 requests per window
        standardHeaders: true, // Return rate limit info in headers
        legacyHeaders: false, // Disable X-RateLimit headers
        message: {
            error: "Too many requests from this IP, please try again after 15 minutes.",
        },
    });
// Stricter Rate Limiter for Authentication: 10 requests per 10 minutes
export const authLimiter = isDev
    ? noop
    : rateLimit({
        windowMs: 10 * 60 * 1000, // 10 minutes
        max: 10, // Limit each IP to 10 requests per window
        standardHeaders: true,
        legacyHeaders: false,
        message: {
            error: "Too many authentication attempts, please try again after 10 minutes.",
        },
    });
// Stricter Rate Limiter for custom Operations: 50 requests per 15 minutes
export const customLimiter = isDev
    ? noop
    : rateLimit({
        windowMs: 15 * 60 * 1000, // 15 minutes
        max: isDev ? 200 : 50, // Limit each IP to 50 requests per window
        standardHeaders: true,
        legacyHeaders: false,
        message: {
            error: "Too many requests, please try again after 15 minutes.",
        },
    });
//# sourceMappingURL=rateLimiterMiddlware.js.map