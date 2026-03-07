/**
 * Email Utilities
 * Centralized email helper functions including development and admin-level overrides
 */

import { env } from "../config/env.js";
import prisma from "../prismaClient.js";
import { logger } from "./logger.js";

// Cache for email override settings (5 minute TTL)
interface OverrideCache {
  value: { enabled: boolean; address: string | null } | null;
  expiresAt: number;
}

const fahrschuleOverrideCache: OverrideCache = { value: null, expiresAt: 0 };
const standaloneOverrideCache: Map<string, OverrideCache> = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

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
 * Get recipient email for driving school (Fahrschule) emails.
 * Checks: 1) ENV override, 2) CompanySettings DB override, 3) original email
 *
 * @param originalEmail - The intended recipient email
 * @returns Object with the email to send to and whether it was overridden
 */
export async function getFahrschuleRecipientEmail(
  originalEmail: string
): Promise<{ email: string; overridden: boolean; originalEmail: string }> {
  // 1. ENV override takes priority
  const devOverride = env.DEV_EMAIL_OVERRIDE;
  if (devOverride) {
    return { email: devOverride, overridden: true, originalEmail };
  }

  // 2. Check DB-level override from CompanySettings
  try {
    const now = Date.now();
    if (!fahrschuleOverrideCache.value || now > fahrschuleOverrideCache.expiresAt) {
      const settings = await prisma.companySettings.findFirst({
        select: {
          email_override_enabled: true,
          email_override_address: true,
        },
      });
      fahrschuleOverrideCache.value = {
        enabled: settings?.email_override_enabled ?? false,
        address: settings?.email_override_address ?? null,
      };
      fahrschuleOverrideCache.expiresAt = now + CACHE_TTL_MS;
    }

    const cached = fahrschuleOverrideCache.value;
    if (cached.enabled && cached.address) {
      logger.debug("[Email Override] Fahrschule: Redirecting email to override address");
      return { email: cached.address, overridden: true, originalEmail };
    }
  } catch (error) {
    logger.error("[Email Override] Failed to check Fahrschule override settings", error as Error);
  }

  return { email: originalEmail, overridden: false, originalEmail };
}

/**
 * Get recipient email for standalone invoice emails.
 * Checks: 1) ENV override, 2) BusinessBranding DB override, 3) original email
 *
 * @param originalEmail - The intended recipient email
 * @param businessId - The business ID to look up override settings
 * @returns Object with the email to send to and whether it was overridden
 */
export async function getStandaloneRecipientEmail(
  originalEmail: string,
  businessId: string
): Promise<{ email: string; overridden: boolean; originalEmail: string }> {
  // 1. ENV override takes priority
  const devOverride = env.DEV_EMAIL_OVERRIDE;
  if (devOverride) {
    return { email: devOverride, overridden: true, originalEmail };
  }

  // 2. Check DB-level override from BusinessBranding
  try {
    const now = Date.now();
    const cached = standaloneOverrideCache.get(businessId);
    if (!cached || !cached.value || now > cached.expiresAt) {
      const branding = await prisma.businessBranding.findUnique({
        where: { business_id: businessId },
        select: {
          email_override_enabled: true,
          email_override_address: true,
        },
      });
      const newCache: OverrideCache = {
        value: {
          enabled: branding?.email_override_enabled ?? false,
          address: branding?.email_override_address ?? null,
        },
        expiresAt: now + CACHE_TTL_MS,
      };
      standaloneOverrideCache.set(businessId, newCache);
    }

    const entry = standaloneOverrideCache.get(businessId)!.value!;
    if (entry.enabled && entry.address) {
      logger.debug("[Email Override] Standalone: Redirecting email to override address");
      return { email: entry.address, overridden: true, originalEmail };
    }
  } catch (error) {
    logger.error("[Email Override] Failed to check Standalone override settings", error as Error);
  }

  return { email: originalEmail, overridden: false, originalEmail };
}

/**
 * Clear the email override cache (call when settings are updated)
 */
export function clearEmailOverrideCache(
  type: "fahrschule" | "standalone",
  businessId?: string
): void {
  if (type === "fahrschule") {
    fahrschuleOverrideCache.value = null;
    fahrschuleOverrideCache.expiresAt = 0;
  } else if (type === "standalone" && businessId) {
    standaloneOverrideCache.delete(businessId);
  }
}

/**
 * Check if email override is active (ENV-level only)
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
