// This file has been refactored!
// Login log cleanup has been moved to the jobs system: /src/jobs/login-log-cleanup.ts
// The new system provides:
// - Environment-based job control (disabled in development)
// - Configurable retention period via LOGIN_LOG_RETENTION_DAYS
// - Proper audit logging and error handling
// - Admin dashboard integration
// - Default 12-month retention (365 days) instead of 3 months (90 days)
export {};
//# sourceMappingURL=index.js.map