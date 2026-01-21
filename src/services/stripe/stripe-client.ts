/**
 * Stripe Client Service
 * Initializes and provides access to the Stripe SDK
 * Handles encrypted API key management
 */

import Stripe from "stripe";
import prisma from "../../prismaClient.js";
import { decrypt } from "../../utils/crypto-utils.js";
import { AppError } from "../../middleware/appError.js";

// Stripe API version - use a specific version for stability
const STRIPE_API_VERSION = "2025-12-15.clover" as const;

// Cache for Stripe clients to avoid repeated initialization
let stripeClientCache: Stripe | null = null;
let stripeConfigCache: {
  enabled: boolean;
  testMode: boolean;
  publishableKey: string | null;
} | null = null;
let lastConfigFetch = 0;
const CONFIG_CACHE_TTL = 60000; // 1 minute cache

/**
 * Gets the Stripe configuration from CompanySettings
 * Results are cached for performance
 */
export async function getStripeConfig(): Promise<{
  enabled: boolean;
  testMode: boolean;
  publishableKey: string | null;
  terminalLocationId: string | null;
}> {
  const now = Date.now();

  // Return cached config if still valid
  if (stripeConfigCache && now - lastConfigFetch < CONFIG_CACHE_TTL) {
    return {
      ...stripeConfigCache,
      terminalLocationId: null, // Always fetch fresh for terminal
    };
  }

  const settings = await prisma.companySettings.findFirst({
    select: {
      stripe_enabled: true,
      stripe_test_mode: true,
      stripe_publishable_key: true,
      stripe_terminal_location_id: true,
    },
  });

  if (!settings) {
    return {
      enabled: false,
      testMode: true,
      publishableKey: null,
      terminalLocationId: null,
    };
  }

  // Update cache
  stripeConfigCache = {
    enabled: settings.stripe_enabled,
    testMode: settings.stripe_test_mode,
    publishableKey: settings.stripe_publishable_key,
  };
  lastConfigFetch = now;

  return {
    enabled: settings.stripe_enabled,
    testMode: settings.stripe_test_mode,
    publishableKey: settings.stripe_publishable_key,
    terminalLocationId: settings.stripe_terminal_location_id,
  };
}

/**
 * Gets a Stripe client instance
 * Initializes the SDK with the decrypted secret key
 * @throws AppError if Stripe is not configured or disabled
 */
export async function getStripeClient(): Promise<Stripe> {
  // Return cached client if available
  if (stripeClientCache) {
    return stripeClientCache;
  }

  const settings = await prisma.companySettings.findFirst({
    select: {
      stripe_enabled: true,
      stripe_test_mode: true,
      stripe_secret_key: true,
    },
  });

  if (!settings) {
    throw new AppError("Company settings not found", 500);
  }

  if (!settings.stripe_enabled) {
    throw new AppError("Stripe payments are not enabled", 400);
  }

  if (!settings.stripe_secret_key) {
    throw new AppError("Stripe API key not configured", 500);
  }

  // Decrypt the secret key
  let secretKey: string;
  try {
    secretKey = decrypt(settings.stripe_secret_key);
  } catch (error) {
    console.error("Failed to decrypt Stripe secret key:", error);
    throw new AppError("Failed to decrypt Stripe configuration", 500);
  }

  // Validate key format
  const expectedPrefix = settings.stripe_test_mode ? "sk_test_" : "sk_live_";
  if (!secretKey.startsWith(expectedPrefix)) {
    const modeLabel = settings.stripe_test_mode ? "test" : "live";
    throw new AppError(`Stripe secret key does not match configured mode (${modeLabel})`, 500);
  }

  // Initialize Stripe client
  stripeClientCache = new Stripe(secretKey, {
    apiVersion: STRIPE_API_VERSION,
    typescript: true,
    appInfo: {
      name: "BABM Driving School",
      version: "1.0.0",
    },
  });

  return stripeClientCache;
}

/**
 * Clears the cached Stripe client
 * Call this when Stripe configuration is updated
 */
export function clearStripeClientCache(): void {
  stripeClientCache = null;
  stripeConfigCache = null;
  lastConfigFetch = 0;
}

/**
 * Validates that Stripe is properly configured and enabled
 * @throws AppError if Stripe is not ready for use
 */
export async function validateStripeEnabled(): Promise<void> {
  const config = await getStripeConfig();

  if (!config.enabled) {
    throw new AppError("Stripe payments are not enabled", 400);
  }

  if (!config.publishableKey) {
    throw new AppError("Stripe is not fully configured", 500);
  }
}

/**
 * Gets the publishable key for client-side SDK initialization
 * This key is safe to expose to clients
 */
export async function getPublishableKey(): Promise<string> {
  const config = await getStripeConfig();

  if (!config.enabled) {
    throw new AppError("Stripe payments are not enabled", 400);
  }

  if (!config.publishableKey) {
    throw new AppError("Stripe publishable key not configured", 500);
  }

  return config.publishableKey;
}

/**
 * Checks if Stripe is in test mode
 */
export async function isTestMode(): Promise<boolean> {
  const config = await getStripeConfig();
  return config.testMode;
}

export default {
  getStripeClient,
  getStripeConfig,
  getPublishableKey,
  clearStripeClientCache,
  validateStripeEnabled,
  isTestMode,
};
