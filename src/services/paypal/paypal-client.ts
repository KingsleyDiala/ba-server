/**
 * PayPal Client Service
 * Initializes and provides access to the PayPal SDK
 * Handles encrypted credentials management per business
 */

import { decrypt } from "../../utils/crypto-utils.js";
import { AppError } from "../../middleware/appError.js";
import { logger } from "../../utils/logger.js";
import prisma from "../../prismaClient.js";
import { isProduction, getEnvironment } from "../../utils/environment.js";

// ============================================================
// Types
// ============================================================

export interface PayPalConfig {
  clientId: string;
  clientSecret: string;
  mode: "sandbox" | "live";
  baseUrl: string;
}

export interface PayPalAccessToken {
  accessToken: string;
  expiresAt: Date;
}

// Token cache per business
const tokenCache = new Map<string, PayPalAccessToken>();

// ============================================================
// Configuration
// ============================================================

/**
 * Gets PayPal configuration for a business
 */
export async function getPayPalConfig(businessId: string): Promise<PayPalConfig> {
  const paymentSettings = await prisma.businessPaymentSettings.findUnique({
    where: { business_id: businessId },
  });

  if (!paymentSettings) {
    throw new AppError("Payment settings not found for business", 404);
  }

  if (!paymentSettings.paypal_enabled) {
    throw new AppError("PayPal is not enabled for this business", 400);
  }

  if (!paymentSettings.paypal_client_id || !paymentSettings.paypal_secret_encrypted) {
    throw new AppError("PayPal credentials not configured", 500);
  }

  let clientSecret: string;
  try {
    clientSecret = decrypt(paymentSettings.paypal_secret_encrypted);
  } catch (error) {
    logger.error("Failed to decrypt PayPal secret:", error as Error);
    throw new AppError("Failed to decrypt PayPal configuration", 500);
  }

  const mode = (paymentSettings.paypal_mode as "sandbox" | "live") || "sandbox";
  const baseUrl = mode === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";

  return {
    clientId: paymentSettings.paypal_client_id,
    clientSecret,
    mode,
    baseUrl,
  };
}

/**
 * Validates that PayPal is properly configured for a business
 */
export async function validatePayPalEnabled(businessId: string): Promise<void> {
  const paymentSettings = await prisma.businessPaymentSettings.findUnique({
    where: { business_id: businessId },
  });

  if (!paymentSettings?.paypal_enabled) {
    throw new AppError("PayPal is not enabled for this business", 400);
  }

  if (!paymentSettings.paypal_client_id || !paymentSettings.paypal_secret_encrypted) {
    throw new AppError("PayPal is not fully configured", 500);
  }

  // Environment safety check: Ensure sandbox mode in non-production environments
  const mode = (paymentSettings.paypal_mode as "sandbox" | "live") || "sandbox";
  const environment = getEnvironment();

  if (!isProduction() && mode === "live") {
    logger.error(`[PAYPAL] Live PayPal mode detected in ${environment} environment`, {
      environment,
      mode,
      businessId,
    });
    throw new AppError(
      `PayPal live mode is not allowed in ${environment} environment. Please use sandbox mode.`,
      500
    );
  }

  if (isProduction() && mode === "sandbox") {
    logger.warn("[PAYPAL] Sandbox mode enabled in production environment", {
      environment,
      mode,
      businessId,
    });
    // Note: This is a warning, not an error, as some production environments might use sandbox mode intentionally
  }
}

// ============================================================
// Authentication
// ============================================================

/**
 * Gets an access token for PayPal API calls
 * Uses caching to avoid unnecessary token requests
 */
export async function getPayPalAccessToken(businessId: string): Promise<string> {
  // Check cache first
  const cached = tokenCache.get(businessId);
  if (cached && cached.expiresAt > new Date()) {
    return cached.accessToken;
  }

  const config = await getPayPalConfig(businessId);

  // Request new token
  const auth = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64");

  const response = await fetch(`${config.baseUrl}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${auth}`,
    },
    body: "grant_type=client_credentials",
  });

  if (!response.ok) {
    const error = await response.text();
    logger.error("Failed to get PayPal access token:", new Error(error));
    throw new AppError("Failed to authenticate with PayPal", 500);
  }

  const data = (await response.json()) as {
    access_token: string;
    expires_in: number;
    token_type: string;
  };

  // Cache the token (expire 5 minutes early to be safe)
  const expiresAt = new Date(Date.now() + (data.expires_in - 300) * 1000);
  tokenCache.set(businessId, {
    accessToken: data.access_token,
    expiresAt,
  });

  return data.access_token;
}

/**
 * Clears cached PayPal token for a business
 * Call this when PayPal configuration is updated
 */
export function clearPayPalTokenCache(businessId: string): void {
  tokenCache.delete(businessId);
}

/**
 * Clears all cached PayPal tokens
 */
export function clearAllPayPalTokens(): void {
  tokenCache.clear();
}

// ============================================================
// API Request Helper
// ============================================================

/**
 * Makes an authenticated request to the PayPal API
 */
export async function paypalRequest<T>(
  businessId: string,
  endpoint: string,
  options: {
    method?: string;
    body?: object;
    headers?: Record<string, string>;
  } = {}
): Promise<T> {
  const config = await getPayPalConfig(businessId);
  const accessToken = await getPayPalAccessToken(businessId);

  const response = await fetch(`${config.baseUrl}${endpoint}`, {
    method: options.method || "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
      ...options.headers,
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (!response.ok) {
    const error = await response.text();
    logger.error(`PayPal API error (${endpoint}):`, new Error(error));

    // Parse PayPal error format
    try {
      const errorData = JSON.parse(error);
      throw new AppError(
        errorData.message || errorData.error_description || "PayPal API error",
        response.status
      );
    } catch {
      throw new AppError(`PayPal API error: ${error}`, response.status);
    }
  }

  // Handle empty responses (e.g., 204 No Content)
  const text = await response.text();
  if (!text) {
    return {} as T;
  }

  return JSON.parse(text) as T;
}

export default {
  getPayPalConfig,
  validatePayPalEnabled,
  getPayPalAccessToken,
  clearPayPalTokenCache,
  clearAllPayPalTokens,
  paypalRequest,
};
