/**
 * Email Utilities
 * Centralized email helper functions including development override
 */

import { env } from "../config/env.js";

/**
 * Get the actual recipient email address.
 * In development/testing, redirects all emails to DEV_EMAIL_OVERRIDE if set.
 *
 * @param originalEmail - The intended recipient email
 * @returns The email to actually send to (may be overridden in dev)
 */
export function getRecipientEmail(originalEmail: string): string {
  const devOverride = env.DEV_EMAIL_OVERRIDE;

  if (devOverride) {
    return devOverride;
  }

  return originalEmail;
}

/**
 * Check if email override is active
 */
export function isEmailOverrideActive(): boolean {
  return !!env.DEV_EMAIL_OVERRIDE;
}

/**
 * Get the override email address (or null if not set)
 */
export function getDevEmailOverride(): string | null {
  return env.DEV_EMAIL_OVERRIDE || null;
}
