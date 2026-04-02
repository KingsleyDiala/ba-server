import { Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";

export type WebsiteSettingsData = {
  whatsapp_number?: string | null;
  whatsapp_message?: string | null;
  whatsapp_enabled?: boolean;
  ga4_measurement_id?: string | null;
  default_contact_email?: string | null;
  default_contact_phone?: string | null;
  meta_title_suffix?: string | null;
  // Department-specific contact details
  registration_phone?: string | null;
  registration_email?: string | null;
  billing_phone?: string | null;
  billing_email?: string | null;
  general_phone?: string | null;
  general_email?: string | null;
  // Office hours
  office_hours_weekday?: string | null;
  office_hours_saturday?: string | null;
  office_hours_sunday?: string | null;
};

/**
 * Get website settings (singleton — creates default record if none exists)
 */
async function getWebsiteSettings(tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  let settings = await client.websiteSettings.findFirst();

  if (!settings) {
    settings = await client.websiteSettings.create({
      data: {
        whatsapp_enabled: true,
        meta_title_suffix: " | BA Fahrschule",
      },
    });
  }

  return settings;
}

/**
 * Update website settings (always updates the existing singleton record)
 */
async function updateWebsiteSettings(
  data: Partial<WebsiteSettingsData>,
  tx?: Prisma.TransactionClient
) {
  const client = tx || prisma;
  const existing = await getWebsiteSettings(tx);

  return client.websiteSettings.update({
    where: { id: existing.id },
    data,
  });
}

export { getWebsiteSettings, updateWebsiteSettings };
