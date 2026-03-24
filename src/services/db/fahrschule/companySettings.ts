import { Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError } from "@/middleware/appError.js";
import { clearEmailOverrideCache } from "@/utils/email-utils.js";

import { Decimal } from "@prisma/client/runtime/library";

// Type for company settings data (all fields except id and timestamps)
export type CompanySettingsData = {
  company_name: string;
  company_email?: string | null;
  company_website?: string | null;
  company_phone_1?: string | null;
  company_phone_2?: string | null;
  address?: string | null;
  city?: string | null;
  postcode?: string | null;
  country?: string | null;
  tax_id?: string | null;
  vat_number?: string | null;
  registration_number?: string | null;
  registration_court?: string | null;
  managing_directors?: string | null;
  // Legal Document URLs
  privacy_policy_url?: string | null;
  terms_of_service_url?: string | null;
  imprint_url?: string | null;
  facebook_url?: string | null;
  instagram_url?: string | null;
  twitter_url?: string | null;
  linkedin_url?: string | null;
  youtube_url?: string | null;
  tiktok_url?: string | null;
  logo_file_id?: string | null;
  favicon_file_id?: string | null;
  primary_color?: string | null;
  secondary_color?: string | null;
  // Credit Limits
  default_student_credit_limit?: Decimal | null;
  default_benefactor_credit_limit?: Decimal | null;
  // Banking
  bank_name?: string | null;
  bank_iban?: string | null;
  bank_bic?: string | null;
  bank_account_holder?: string | null;
  // Billing Configuration
  billing_timing?: "IMMEDIATE" | "ON_COMPLETION" | null;
  // Invoice Configuration
  prices_include_tax?: boolean;
  default_tax_rate?: number | null;
  invoice_payment_terms_days?: number | null;
  invoice_footer_text?: string | null;
  invoice_terms_conditions?: string | null;
  invoice_legal_disclaimer?: string | null;
  invoice_payment_instructions?: string | null;
  // Invoice Display Toggles
  invoice_show_tax_id?: boolean;
  invoice_show_vat_number?: boolean;
  invoice_show_registration?: boolean;
  invoice_show_court?: boolean;
  invoice_show_directors?: boolean;
  invoice_show_contact?: boolean;
  invoice_hide_bank_when_paid?: boolean;
  // Payment Reminder Settings
  payment_reminder_enabled?: boolean;
  payment_reminder_first_days?: number | null;
  payment_reminder_second_days?: number | null;
  payment_reminder_final_days?: number | null;
  payment_reminder_restrict_booking?: boolean;
  auto_mark_overdue?: boolean;
  // Cancellation Policy Settings
  cancellation_policy_enabled?: boolean;
  default_cancellation_window_hours?: number;
  default_late_cancellation_fee_percent?: number;
  // Cost Estimate Settings
  cost_estimate_retention_days?: number | null;
  // Scheduling Defaults
  scheduling_slot_increment_minutes?: number;
  scheduling_lesson_duration_minutes?: number;
  scheduling_default_start_time?: string;
  scheduling_default_end_time?: string;
  scheduling_booking_request_expiry_hours?: number;
  scheduling_booking_window_days?: number;
  scheduling_minimum_notice_hours?: number;
  // Security Settings
  two_factor_enforcement?: "OPTIONAL" | "REQUIRED_ALL";
  // Leave Management
  leave_types_requiring_approval?: string | null;
  // Opening Hours
  monday_is_open?: boolean;
  monday_open_time?: string | null;
  monday_close_time?: string | null;
  tuesday_is_open?: boolean;
  tuesday_open_time?: string | null;
  tuesday_close_time?: string | null;
  wednesday_is_open?: boolean;
  wednesday_open_time?: string | null;
  wednesday_close_time?: string | null;
  thursday_is_open?: boolean;
  thursday_open_time?: string | null;
  thursday_close_time?: string | null;
  friday_is_open?: boolean;
  friday_open_time?: string | null;
  friday_close_time?: string | null;
  saturday_is_open?: boolean;
  saturday_open_time?: string | null;
  saturday_close_time?: string | null;
  sunday_is_open?: boolean;
  sunday_open_time?: string | null;
  sunday_close_time?: string | null;
};

// Include relations for logo, favicon files, and cancellation policy tiers
const companySettingsInclude: Prisma.CompanySettingsInclude = {
  logo_file: true,
  favicon_file: true,
  cancellation_policy_tiers: {
    where: { deleted_at: null },
    orderBy: { hours_before: "asc" },
  },
};

/**
 * Get company settings (singleton pattern)
 * Returns the existing record or creates a default one if none exists
 */
async function getCompanySettings(tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  // Try to find existing record
  let settings = await client.companySettings.findFirst({
    include: companySettingsInclude,
  });

  // If no record exists, create default one
  if (!settings) {
    settings = await client.companySettings.create({
      data: {
        company_name: "Meine Fahrschule", // Default placeholder name
      },
      include: companySettingsInclude,
    });
  }

  return settings;
}

/**
 * Update company settings (singleton pattern)
 * Always updates the single existing record
 */
async function updateCompanySettings(
  data: Partial<CompanySettingsData>,
  tx?: Prisma.TransactionClient
) {
  // Invalidate caches when settings are updated
  _bufferConfigCache = null;
  clearEmailOverrideCache("fahrschule");

  const client = tx || prisma;

  // Get or create the settings record first
  const existingSettings = await getCompanySettings(tx);

  const updatedSettings = await client.companySettings.update({
    where: { id: existingSettings.id },
    data: data,
    include: companySettingsInclude,
  });

  return updatedSettings;
}

/**
 * Update logo file reference
 */
async function updateLogoFile(fileId: string | null, tx?: Prisma.TransactionClient) {
  return updateCompanySettings({ logo_file_id: fileId }, tx);
}

/**
 * Update favicon file reference
 */
async function updateFaviconFile(fileId: string | null, tx?: Prisma.TransactionClient) {
  return updateCompanySettings({ favicon_file_id: fileId }, tx);
}

/**
 * Get the billing timing setting
 * Returns "IMMEDIATE" or "ON_COMPLETION"
 * Defaults to "IMMEDIATE" if not set
 */
async function getBillingTiming(
  tx?: Prisma.TransactionClient
): Promise<"IMMEDIATE" | "ON_COMPLETION"> {
  const settings = await getCompanySettings(tx);
  const timing = settings.billing_timing as "IMMEDIATE" | "ON_COMPLETION" | null;
  return timing || "IMMEDIATE";
}

/**
 * Get the cost estimate retention days setting
 * Returns the number of days before CUSTOM cost estimates are auto-deleted
 * Defaults to 30 days if not set
 */
async function getCostEstimateRetentionDays(tx?: Prisma.TransactionClient): Promise<number> {
  const settings = await getCompanySettings(tx);
  return settings.cost_estimate_retention_days ?? 30;
}

/**
 * Scheduling defaults from company settings.
 * Used as fallbacks when values are not configured per-instructor.
 */
export interface SchedulingDefaults {
  slotIncrementMinutes: number;
  lessonDurationMinutes: number;
  defaultStartTime: string;
  defaultEndTime: string;
  bookingRequestExpiryHours: number;
  bookingWindowDays: number;
  minimumNoticeHours: number;
}

async function getSchedulingDefaults(tx?: Prisma.TransactionClient): Promise<SchedulingDefaults> {
  const settings = await getCompanySettings(tx);
  return {
    slotIncrementMinutes: settings.scheduling_slot_increment_minutes ?? 15,
    lessonDurationMinutes: settings.scheduling_lesson_duration_minutes ?? 45,
    defaultStartTime: settings.scheduling_default_start_time ?? "08:00",
    defaultEndTime: settings.scheduling_default_end_time ?? "16:30",
    bookingRequestExpiryHours: settings.scheduling_booking_request_expiry_hours ?? 24,
    bookingWindowDays: settings.scheduling_booking_window_days ?? 14,
    minimumNoticeHours: settings.scheduling_minimum_notice_hours ?? 0,
  };
}

// ============================================================================
// Vehicle Buffer Functions
// ============================================================================

export interface VehicleBufferConfig {
  enabled: boolean;
  minutes: number;
}

let _bufferConfigCache: { config: VehicleBufferConfig; expiresAt: number } | null = null;

async function getVehicleBufferConfig(tx?: Prisma.TransactionClient): Promise<VehicleBufferConfig> {
  // Skip cache when inside a transaction
  if (!tx && _bufferConfigCache && Date.now() < _bufferConfigCache.expiresAt) {
    return _bufferConfigCache.config;
  }

  const settings = await getCompanySettings(tx);
  const config = {
    enabled: settings.vehicle_buffer_enabled ?? false,
    minutes: settings.vehicle_buffer_minutes ?? 15,
  };

  // Cache for 60 seconds (skip caching inside transactions)
  if (!tx) {
    _bufferConfigCache = { config, expiresAt: Date.now() + 60_000 };
  }

  return config;
}

// ============================================================================
// Cancellation Policy Functions
// ============================================================================

/**
 * Result type for cancellation policy evaluation
 */
export interface CancellationPolicyResult {
  feePercent: number;
  isLateCancellation: boolean;
  matchedTier?: {
    hours_before: number;
    fee_percent: number;
  };
}

/**
 * Input type for cancellation policy tier
 */
export interface CancellationPolicyTierInput {
  hours_before: number;
  fee_percent: number;
}

/**
 * Branch fallback settings type
 */
interface BranchCancellationSettings {
  cancellation_window_hours: number;
  late_cancellation_fee_percent: number;
}

/**
 * Get the cancellation fee based on company policy or branch fallback
 *
 * @param tx - Transaction client
 * @param hoursUntilStart - Hours until the appointment starts
 * @param branchFallback - Optional branch settings to use if company policy is disabled
 * @returns CancellationPolicyResult with fee percent and late cancellation flag
 */
async function getCancellationPolicy(
  tx: Prisma.TransactionClient,
  hoursUntilStart: number,
  branchFallback?: BranchCancellationSettings | null
): Promise<CancellationPolicyResult> {
  const settings = await tx.companySettings.findFirst({
    include: {
      cancellation_policy_tiers: {
        where: { deleted_at: null },
        orderBy: { hours_before: "asc" },
      },
    },
  });

  // If company policy disabled or no tiers, fall back to branch/default settings
  if (!settings?.cancellation_policy_enabled || !settings.cancellation_policy_tiers?.length) {
    const windowHours =
      branchFallback?.cancellation_window_hours ??
      settings?.default_cancellation_window_hours ??
      24;
    const feePercent =
      branchFallback?.late_cancellation_fee_percent ??
      settings?.default_late_cancellation_fee_percent ??
      100;
    const isLate = hoursUntilStart < windowHours;

    return {
      feePercent: isLate ? feePercent : 0,
      isLateCancellation: isLate,
    };
  }

  // Find matching tier - tiers are ordered by hours_before ascending
  // Find the first tier where hoursUntilStart < tier.hours_before
  for (const tier of settings.cancellation_policy_tiers) {
    if (hoursUntilStart < tier.hours_before) {
      return {
        feePercent: tier.fee_percent,
        isLateCancellation: tier.fee_percent > 0,
        matchedTier: {
          hours_before: tier.hours_before,
          fee_percent: tier.fee_percent,
        },
      };
    }
  }

  // No tier matched (cancellation is very early, beyond all tiers)
  return {
    feePercent: 0,
    isLateCancellation: false,
  };
}

/**
 * Get cancellation policy settings and tiers
 */
async function getCancellationPolicySettings(tx?: Prisma.TransactionClient) {
  const client = tx || prisma;
  const settings = await client.companySettings.findFirst({
    select: {
      cancellation_policy_enabled: true,
      default_cancellation_window_hours: true,
      default_late_cancellation_fee_percent: true,
      cancellation_policy_tiers: {
        where: { deleted_at: null },
        orderBy: { hours_before: "asc" },
        select: {
          id: true,
          hours_before: true,
          fee_percent: true,
        },
      },
    },
  });

  return {
    enabled: settings?.cancellation_policy_enabled ?? false,
    default_cancellation_window_hours: settings?.default_cancellation_window_hours ?? 24,
    default_late_cancellation_fee_percent: settings?.default_late_cancellation_fee_percent ?? 100,
    tiers: settings?.cancellation_policy_tiers ?? [],
  };
}

/**
 * Update cancellation policy settings and tiers
 * This replaces all existing tiers with the new ones
 */
async function updateCancellationPolicySettings(
  data: {
    enabled: boolean;
    default_cancellation_window_hours?: number;
    default_late_cancellation_fee_percent?: number;
    tiers: CancellationPolicyTierInput[];
  },
  tx?: Prisma.TransactionClient
) {
  const client = tx || prisma;

  // Service-layer validation for tiers
  if (data.tiers.length > 0) {
    // Check for valid tier values
    for (const tier of data.tiers) {
      if (tier.hours_before < 1 || tier.hours_before > 8760) {
        throw new BadRequestError(
          `Invalid hours_before value: ${tier.hours_before}. Must be between 1 and 8760.`
        );
      }
      if (tier.fee_percent < 0 || tier.fee_percent > 100) {
        throw new BadRequestError(
          `Invalid fee_percent value: ${tier.fee_percent}. Must be between 0 and 100.`
        );
      }
    }

    // Check for duplicate hours_before values
    const hoursSet = new Set<number>();
    for (const tier of data.tiers) {
      if (hoursSet.has(tier.hours_before)) {
        throw new BadRequestError(
          `Duplicate hours_before value: ${tier.hours_before}. Tier hours must be unique.`
        );
      }
      hoursSet.add(tier.hours_before);
    }

    // Note: We allow any order on input - tiers are sorted by hours_before when queried
  }

  // Get or create the settings record first
  const existingSettings = await getCompanySettings(tx);

  // Update settings
  await client.companySettings.update({
    where: { id: existingSettings.id },
    data: {
      cancellation_policy_enabled: data.enabled,
      default_cancellation_window_hours: data.default_cancellation_window_hours ?? 24,
      default_late_cancellation_fee_percent: data.default_late_cancellation_fee_percent ?? 100,
    },
  });

  // Hard delete all existing tiers (tiers are config data, replaced entirely on update)
  await client.cancellationPolicyTier.deleteMany({
    where: {
      company_settings_id: existingSettings.id,
    },
  });

  // Create new tiers
  if (data.tiers.length > 0) {
    await client.cancellationPolicyTier.createMany({
      data: data.tiers.map(tier => ({
        company_settings_id: existingSettings.id,
        hours_before: tier.hours_before,
        fee_percent: tier.fee_percent,
      })),
    });
  }

  // Return updated settings
  return getCancellationPolicySettings(tx);
}

export {
  getCompanySettings,
  updateCompanySettings,
  updateLogoFile,
  updateFaviconFile,
  getBillingTiming,
  getCostEstimateRetentionDays,
  getSchedulingDefaults,
  getCancellationPolicy,
  getCancellationPolicySettings,
  updateCancellationPolicySettings,
  getVehicleBufferConfig,
};
