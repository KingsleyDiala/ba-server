/**
 * Stripe Client Service
 * Initializes and provides access to the Stripe SDK
 * Handles encrypted API key management
 */

import Stripe from "stripe";
import prisma from "../../prismaClient.js";
import { decrypt } from "../../utils/crypto-utils.js";
import { AppError } from "../../middleware/appError.js";
import { logger } from "../../utils/logger.js";
import { isProduction, getEnvironment } from "../../utils/environment.js";

// Stripe API version - use a specific version for stability
const STRIPE_API_VERSION = "2025-12-15.clover" as const;

// Cache for Stripe clients to avoid repeated initialization
let stripeClientCache: Stripe | null = null;
let stripeConfigCache: {
  enabled: boolean;
  testMode: boolean;
  publishableKey: string | null;
  feeAbsorbedBy: "company" | "student";
  // Payment method toggles
  applePayEnabled: boolean;
  googlePayEnabled: boolean;
  cardEnabled: boolean;
  sepaEnabled: boolean;
  klarnaEnabled: boolean;
  paypalEnabled: boolean;
} | null = null;
let lastConfigFetch = 0;
const CONFIG_CACHE_TTL = 60000; // 1 minute cache

/**
 * Stripe fee structure for EU payments
 * These are approximate rates - actual fees may vary slightly
 */
export const STRIPE_FEE_RATES = {
  // Card payments (including Apple Pay, Google Pay): 1.5% + €0.25
  card: { percentage: 1.5, fixed: 25 }, // fixed in cents
  // SEPA Direct Debit: €0.35 flat
  sepa: { percentage: 0, fixed: 35 }, // fixed in cents
} as const;

export type PaymentMethodType = "card" | "sepa";

/**
 * Calculate Stripe processing fee for a given amount and payment method
 * @param amountInCents - The invoice amount in cents
 * @param methodType - The payment method type ("card" or "sepa")
 * @returns Fee amount in cents
 */
export function calculateStripeFee(
  amountInCents: number,
  methodType: PaymentMethodType = "card"
): number {
  const rates = STRIPE_FEE_RATES[methodType];
  const percentageFee = Math.round((amountInCents * rates.percentage) / 100);
  return percentageFee + rates.fixed;
}

/**
 * Calculate total amount including fee when student absorbs
 * @param invoiceAmountInCents - The original invoice amount in cents
 * @param methodType - The payment method type
 * @param feeAbsorbedBy - Who absorbs the fee
 * @returns Object with breakdown: invoiceAmount, fee, totalAmount (all in cents)
 */
export function calculatePaymentAmounts(
  invoiceAmountInCents: number,
  methodType: PaymentMethodType = "card",
  feeAbsorbedBy: "company" | "student" = "company"
): {
  invoiceAmount: number;
  fee: number;
  totalAmount: number;
} {
  if (feeAbsorbedBy === "company") {
    // Company absorbs fees - student pays only invoice amount
    return {
      invoiceAmount: invoiceAmountInCents,
      fee: 0,
      totalAmount: invoiceAmountInCents,
    };
  }

  // Student absorbs fees - calculate and add fee
  const fee = calculateStripeFee(invoiceAmountInCents, methodType);
  return {
    invoiceAmount: invoiceAmountInCents,
    fee,
    totalAmount: invoiceAmountInCents + fee,
  };
}

/**
 * Gets the Stripe configuration from CompanySettings
 * Results are cached for performance
 */
export async function getStripeConfig(): Promise<{
  enabled: boolean;
  testMode: boolean;
  publishableKey: string | null;
  terminalLocationId: string | null;
  feeAbsorbedBy: "company" | "student";
  // Payment method toggles
  applePayEnabled: boolean;
  googlePayEnabled: boolean;
  cardEnabled: boolean;
  sepaEnabled: boolean;
  klarnaEnabled: boolean;
  paypalEnabled: boolean;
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
      stripe_fee_absorbed_by: true,
      // Payment method toggles
      stripe_apple_pay_enabled: true,
      stripe_google_pay_enabled: true,
      stripe_card_enabled: true,
      stripe_sepa_enabled: true,
      stripe_klarna_enabled: true,
      stripe_paypal_enabled: true,
    },
  });

  if (!settings) {
    return {
      enabled: false,
      testMode: true,
      publishableKey: null,
      terminalLocationId: null,
      feeAbsorbedBy: "company",
      applePayEnabled: true,
      googlePayEnabled: true,
      cardEnabled: true,
      sepaEnabled: true,
      klarnaEnabled: true,
      paypalEnabled: true,
    };
  }

  // Ensure feeAbsorbedBy is valid, default to "company"
  const feeAbsorbedBy = settings.stripe_fee_absorbed_by === "student" ? "student" : "company";

  // Update cache
  stripeConfigCache = {
    enabled: settings.stripe_enabled,
    testMode: settings.stripe_test_mode,
    publishableKey: settings.stripe_publishable_key,
    feeAbsorbedBy,
    applePayEnabled: settings.stripe_apple_pay_enabled,
    googlePayEnabled: settings.stripe_google_pay_enabled,
    cardEnabled: settings.stripe_card_enabled,
    sepaEnabled: settings.stripe_sepa_enabled,
    klarnaEnabled: settings.stripe_klarna_enabled,
    paypalEnabled: settings.stripe_paypal_enabled,
  };
  lastConfigFetch = now;

  return {
    enabled: settings.stripe_enabled,
    testMode: settings.stripe_test_mode,
    publishableKey: settings.stripe_publishable_key,
    terminalLocationId: settings.stripe_terminal_location_id,
    feeAbsorbedBy,
    applePayEnabled: settings.stripe_apple_pay_enabled,
    googlePayEnabled: settings.stripe_google_pay_enabled,
    cardEnabled: settings.stripe_card_enabled,
    sepaEnabled: settings.stripe_sepa_enabled,
    klarnaEnabled: settings.stripe_klarna_enabled,
    paypalEnabled: settings.stripe_paypal_enabled,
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
    logger.error("Failed to decrypt Stripe secret key:", error as Error);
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

  // Environment safety check: Ensure test mode in non-production environments
  const environment = getEnvironment();
  if (!isProduction() && !config.testMode) {
    logger.error(`[STRIPE] Live Stripe keys detected in ${environment} environment`, {
      environment,
      testMode: config.testMode,
    });
    throw new AppError(
      `Stripe live mode is not allowed in ${environment} environment. Please use test mode.`,
      500
    );
  }

  if (isProduction() && config.testMode) {
    logger.warn("[STRIPE] Test mode enabled in production environment", {
      environment,
      testMode: config.testMode,
    });
    // Note: This is a warning, not an error, as some production environments might use test mode intentionally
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
  calculateStripeFee,
  calculatePaymentAmounts,
  STRIPE_FEE_RATES,
};
