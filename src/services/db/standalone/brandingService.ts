/**
 * Branding Service
 * Handles business branding configuration (logo, colors, invoice customization)
 */

import prisma from "../../../prismaClient.js";
import { NotFoundError } from "../../../middleware/appError.js";
import { logger } from "../../../utils/logger.js";
import { clearEmailOverrideCache } from "../../../utils/email-utils.js";

// ============================================================
// Types
// ============================================================

export interface BrandingInput {
  primary_color?: string | null;
  secondary_color?: string | null;
  accent_color?: string | null;
  invoice_header_text?: string | null;
  invoice_footer_text?: string | null;
  invoice_terms_text?: string | null;
  invoice_payment_instructions?: string | null;
  email_signature?: string | null;
  email_override_enabled?: boolean;
  email_override_address?: string | null;
}

// ============================================================
// Branding CRUD
// ============================================================

/**
 * Get branding for a business
 */
export async function getBrandingService(businessId: string) {
  const branding = await prisma.businessBranding.findUnique({
    where: { business_id: businessId },
    include: {
      logo_file: {
        select: {
          id: true,
          file_name: true,
          bucket: true,
          type: true,
          size: true,
        },
      },
    },
  });

  return branding;
}

/**
 * Create or update branding for a business
 */
export async function upsertBrandingService(businessId: string, input: BrandingInput) {
  // Verify business exists
  const business = await prisma.business.findUnique({
    where: { id: businessId, deleted_at: null },
  });

  if (!business) {
    throw new NotFoundError("Business not found");
  }

  const branding = await prisma.businessBranding.upsert({
    where: { business_id: businessId },
    create: {
      business_id: businessId,
      primary_color: input.primary_color ?? "#1a56db",
      secondary_color: input.secondary_color ?? "#6b7280",
      accent_color: input.accent_color ?? "#059669",
      invoice_header_text: input.invoice_header_text,
      invoice_footer_text: input.invoice_footer_text,
      invoice_terms_text: input.invoice_terms_text,
      invoice_payment_instructions: input.invoice_payment_instructions,
      email_signature: input.email_signature,
      email_override_enabled: input.email_override_enabled ?? false,
      email_override_address: input.email_override_address,
    },
    update: {
      primary_color: input.primary_color,
      secondary_color: input.secondary_color,
      accent_color: input.accent_color,
      invoice_header_text: input.invoice_header_text,
      invoice_footer_text: input.invoice_footer_text,
      invoice_terms_text: input.invoice_terms_text,
      invoice_payment_instructions: input.invoice_payment_instructions,
      email_signature: input.email_signature,
      ...(input.email_override_enabled !== undefined && {
        email_override_enabled: input.email_override_enabled,
      }),
      ...(input.email_override_address !== undefined && {
        email_override_address: input.email_override_address,
      }),
    },
    include: {
      logo_file: {
        select: {
          id: true,
          file_name: true,
          bucket: true,
          type: true,
          size: true,
        },
      },
    },
  });

  // Clear email override cache when branding is updated
  clearEmailOverrideCache("standalone", businessId);

  logger.info(`Updated branding for business ${businessId}`);

  return branding;
}

/**
 * Update logo for a business
 */
export async function updateLogoService(businessId: string, fileId: string) {
  // Verify business exists
  const business = await prisma.business.findUnique({
    where: { id: businessId, deleted_at: null },
  });

  if (!business) {
    throw new NotFoundError("Business not found");
  }

  // Verify file exists
  const file = await prisma.file.findUnique({
    where: { id: fileId },
  });

  if (!file) {
    throw new NotFoundError("File not found");
  }

  const branding = await prisma.businessBranding.upsert({
    where: { business_id: businessId },
    create: {
      business_id: businessId,
      logo_file_id: fileId,
    },
    update: {
      logo_file_id: fileId,
    },
    include: {
      logo_file: {
        select: {
          id: true,
          file_name: true,
          bucket: true,
          type: true,
          size: true,
        },
      },
    },
  });

  logger.info(`Updated logo for business ${businessId}`);

  return branding;
}

/**
 * Remove logo from branding
 */
export async function removeLogoService(businessId: string) {
  const branding = await prisma.businessBranding.findUnique({
    where: { business_id: businessId },
  });

  if (!branding) {
    return null;
  }

  const updated = await prisma.businessBranding.update({
    where: { business_id: businessId },
    data: { logo_file_id: null },
    include: {
      logo_file: true,
    },
  });

  logger.info(`Removed logo for business ${businessId}`);

  return updated;
}

// ============================================================
// Payment Settings
// ============================================================

export interface PaymentSettingsInput {
  stripe_enabled?: boolean;
  stripe_publishable_key?: string | null;
  stripe_secret_key?: string | null; // Will be encrypted before storing
  stripe_webhook_secret?: string | null; // Will be encrypted before storing
  paypal_enabled?: boolean;
  paypal_client_id?: string | null;
  paypal_secret?: string | null; // Will be encrypted before storing
  paypal_mode?: "sandbox" | "live";
  bank_transfer_enabled?: boolean;
  payment_link_expiry_hours?: number;
}

/**
 * Get payment settings for a business
 */
export async function getPaymentSettingsService(businessId: string): Promise<{
  id: string;
  stripe_enabled: boolean;
  stripe_publishable_key: string | null;
  has_stripe_secret: boolean;
  has_stripe_webhook_secret: boolean;
  paypal_enabled: boolean;
  paypal_client_id: string | null;
  has_paypal_secret: boolean;
  paypal_mode: string | null;
  bank_transfer_enabled: boolean;
  payment_link_expiry_hours: number;
} | null> {
  const settings = await prisma.businessPaymentSettings.findUnique({
    where: { business_id: businessId },
  });

  if (!settings) {
    return null;
  }

  return {
    id: settings.id,
    stripe_enabled: settings.stripe_enabled,
    stripe_publishable_key: settings.stripe_publishable_key,
    has_stripe_secret: !!settings.stripe_secret_key_encrypted,
    has_stripe_webhook_secret: !!settings.stripe_webhook_secret_encrypted,
    paypal_enabled: settings.paypal_enabled,
    paypal_client_id: settings.paypal_client_id,
    has_paypal_secret: !!settings.paypal_secret_encrypted,
    paypal_mode: settings.paypal_mode,
    bank_transfer_enabled: settings.bank_transfer_enabled,
    payment_link_expiry_hours: settings.payment_link_expiry_hours,
  };
}

/**
 * Update payment settings for a business
 */
export async function updatePaymentSettingsService(
  businessId: string,
  input: PaymentSettingsInput
) {
  // Verify business exists
  const business = await prisma.business.findUnique({
    where: { id: businessId, deleted_at: null },
  });

  if (!business) {
    throw new NotFoundError("Business not found");
  }

  // Import encryption utility
  const { encrypt } = await import("../../../utils/crypto-utils.js");

  // Prepare update data
  const updateData: Record<string, unknown> = {};

  if (input.stripe_enabled !== undefined) {
    updateData.stripe_enabled = input.stripe_enabled;
  }
  if (input.stripe_publishable_key !== undefined) {
    updateData.stripe_publishable_key = input.stripe_publishable_key;
  }
  if (input.stripe_secret_key !== undefined && input.stripe_secret_key !== null) {
    updateData.stripe_secret_key_encrypted = encrypt(input.stripe_secret_key);
  }
  if (input.stripe_webhook_secret !== undefined && input.stripe_webhook_secret !== null) {
    updateData.stripe_webhook_secret_encrypted = encrypt(input.stripe_webhook_secret);
  }
  if (input.paypal_enabled !== undefined) {
    updateData.paypal_enabled = input.paypal_enabled;
  }
  if (input.paypal_client_id !== undefined) {
    updateData.paypal_client_id = input.paypal_client_id;
  }
  if (input.paypal_secret !== undefined && input.paypal_secret !== null) {
    updateData.paypal_secret_encrypted = encrypt(input.paypal_secret);
  }
  if (input.paypal_mode !== undefined) {
    updateData.paypal_mode = input.paypal_mode;
  }
  if (input.bank_transfer_enabled !== undefined) {
    updateData.bank_transfer_enabled = input.bank_transfer_enabled;
  }
  if (input.payment_link_expiry_hours !== undefined) {
    updateData.payment_link_expiry_hours = input.payment_link_expiry_hours;
  }

  const settings = await prisma.businessPaymentSettings.upsert({
    where: { business_id: businessId },
    create: {
      business_id: businessId,
      stripe_enabled: input.stripe_enabled ?? false,
      stripe_publishable_key: input.stripe_publishable_key ?? null,
      stripe_secret_key_encrypted: input.stripe_secret_key
        ? encrypt(input.stripe_secret_key)
        : null,
      stripe_webhook_secret_encrypted: input.stripe_webhook_secret
        ? encrypt(input.stripe_webhook_secret)
        : null,
      paypal_enabled: input.paypal_enabled ?? false,
      paypal_client_id: input.paypal_client_id ?? null,
      paypal_secret_encrypted: input.paypal_secret ? encrypt(input.paypal_secret) : null,
      paypal_mode: input.paypal_mode ?? "sandbox",
      bank_transfer_enabled: input.bank_transfer_enabled ?? true,
      payment_link_expiry_hours: input.payment_link_expiry_hours ?? 72,
    },
    update: updateData,
  });

  logger.info(`Updated payment settings for business ${businessId}`);

  return settings;
}

/**
 * Test Stripe connection using provided keys or stored credentials
 */
export async function testStripeConnectionService(
  businessId: string,
  providedSecretKey?: string
): Promise<{ connected: boolean; error?: string }> {
  let secretKey = providedSecretKey;

  // Fall back to stored key if not provided
  if (!secretKey) {
    const settings = await prisma.businessPaymentSettings.findUnique({
      where: { business_id: businessId },
    });

    if (!settings?.stripe_secret_key_encrypted) {
      return { connected: false, error: "No Stripe secret key configured" };
    }

    const { decrypt } = await import("../../../utils/crypto-utils.js");
    secretKey = decrypt(settings.stripe_secret_key_encrypted);
  }

  try {
    const Stripe = (await import("stripe")).default;
    const stripe = new Stripe(secretKey);

    await stripe.balance.retrieve();

    return { connected: true };
  } catch (error: any) {
    logger.warn(`Stripe connection test failed for business ${businessId}: ${error.message}`);
    return { connected: false, error: error.message };
  }
}

/**
 * Test PayPal connection using provided keys or stored credentials
 */
export async function testPayPalConnectionService(
  businessId: string,
  providedClientId?: string,
  providedSecret?: string,
  providedMode?: string
): Promise<{ connected: boolean; error?: string }> {
  let clientId = providedClientId;
  let clientSecret = providedSecret;
  let mode = providedMode;

  // Fall back to stored credentials if not provided
  if (!clientId || !clientSecret) {
    const settings = await prisma.businessPaymentSettings.findUnique({
      where: { business_id: businessId },
    });

    if (!clientId) {
      clientId = settings?.paypal_client_id || undefined;
    }
    if (!clientSecret && settings?.paypal_secret_encrypted) {
      const { decrypt } = await import("../../../utils/crypto-utils.js");
      clientSecret = decrypt(settings.paypal_secret_encrypted);
    }
    if (!mode) {
      mode = settings?.paypal_mode || "sandbox";
    }
  }

  if (!clientId || !clientSecret) {
    return { connected: false, error: "No PayPal credentials configured" };
  }

  mode = mode || "sandbox";

  try {
    const baseUrl =
      mode === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";

    const authResponse = await fetch(`${baseUrl}/v1/oauth2/token`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      },
      body: "grant_type=client_credentials",
    });

    if (authResponse.ok) {
      return { connected: true };
    }

    const errorData = await authResponse.json().catch(() => ({}));
    return {
      connected: false,
      error: (errorData as any).error_description || "Authentication failed",
    };
  } catch (error: any) {
    logger.warn(`PayPal connection test failed for business ${businessId}: ${error.message}`);
    return { connected: false, error: error.message };
  }
}

export default {
  getBrandingService,
  upsertBrandingService,
  updateLogoService,
  removeLogoService,
  getPaymentSettingsService,
  updatePaymentSettingsService,
  testStripeConnectionService,
  testPayPalConnectionService,
};
