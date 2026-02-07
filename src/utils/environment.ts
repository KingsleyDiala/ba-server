/**
 * Environment utility helpers
 * Provides centralized environment checks for restricting operations to specific environments
 */

/**
 * Get current environment
 */
export function getEnvironment(): string {
  return process.env.NODE_ENV || "development";
}

/**
 * Check if running in production environment
 */
export function isProduction(): boolean {
  return getEnvironment() === "production";
}

/**
 * Check if running in staging environment
 */
export function isStaging(): boolean {
  return getEnvironment() === "staging";
}

/**
 * Check if running in development environment
 */
export function isDevelopment(): boolean {
  return getEnvironment() === "development";
}

/**
 * Check if running in test environment
 */
export function isTest(): boolean {
  return getEnvironment() === "test";
}

/**
 * Check if running in production or staging (environments where real operations should occur)
 */
export function isProductionOrStaging(): boolean {
  return isProduction() || isStaging();
}

/**
 * Check if external services should be enabled
 * External services include: email sending, push notifications, payment processing, etc.
 * These should only run in production and staging environments
 *
 * Can be overridden with ENABLE_EXTERNAL_SERVICES_IN_DEV=true for testing
 */
export function isExternalServicesEnabled(): boolean {
  // Check for development override flag
  if (isDevelopment() && process.env.ENABLE_EXTERNAL_SERVICES_IN_DEV === "true") {
    return true;
  }

  return isProductionOrStaging();
}

/**
 * Validate that external services are enabled, throw error if not
 * @param serviceName Name of the service for error message
 * @throws Error if not in production or staging
 */
export function requireExternalServices(serviceName: string): void {
  if (!isExternalServicesEnabled()) {
    throw new Error(
      `${serviceName} is disabled in ${getEnvironment()} environment. ` +
        `This service only runs in production and staging.`
    );
  }
}
