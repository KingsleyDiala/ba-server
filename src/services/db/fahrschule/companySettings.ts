import { Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";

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

// Include relations for logo and favicon files
const companySettingsInclude: Prisma.CompanySettingsInclude = {
  logo_file: true,
  favicon_file: true,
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

export {
  getCompanySettings,
  updateCompanySettings,
  updateLogoFile,
  updateFaviconFile,
  getBillingTiming,
};
