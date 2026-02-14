import { Prisma, InvoiceSenderPreset } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, ConflictError, NotFoundError } from "@/middleware/appError.js";
import { createServiceMessages, serviceMessages } from "@/utils/service-translation-helper.js";

// ============================================================
// Types
// ============================================================

export type CreateSenderPresetInput = {
  business_id: string;
  name: string;
  sender_name: string;
  phone?: string | null;
  address: string;
  is_default?: boolean;
};

export type UpdateSenderPresetInput = Partial<Omit<CreateSenderPresetInput, "business_id">>;

export type SenderPresetListParams = {
  business_id: string;
  include_deleted?: boolean;
};

/**
 * Combined sender option for dropdown (company settings + presets)
 */
export type SenderOption = {
  id: string;
  type: "company" | "preset";
  name: string;
  sender_name: string;
  phone: string | null;
  address: string;
  is_default: boolean;
  logo_url: string | null;
};

// ============================================================
// Include Objects
// ============================================================

export const senderPresetInclude: Prisma.InvoiceSenderPresetInclude = {
  business: {
    select: {
      id: true,
      name: true,
    },
  },
};

// ============================================================
// Service Functions
// ============================================================

/**
 * Get all sender presets for a business
 */
export async function getSenderPresetsService(
  params: SenderPresetListParams,
  _language?: string
): Promise<InvoiceSenderPreset[]> {
  const { business_id, include_deleted } = params;

  const where: Prisma.InvoiceSenderPresetWhereInput = {
    business_id,
    ...(include_deleted ? {} : { deleted_at: null }),
  };

  const presets = await prisma.invoiceSenderPreset.findMany({
    where,
    orderBy: [{ is_default: "desc" }, { name: "asc" }],
  });

  return presets;
}

/**
 * Get a single sender preset by ID
 */
export async function getSenderPresetService(
  id: string,
  business_id: string,
  language?: string
): Promise<InvoiceSenderPreset> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  if (!id) {
    throw new BadRequestError(messages.validation.idRequired("sender preset"));
  }

  const preset = await prisma.invoiceSenderPreset.findFirst({
    where: {
      id,
      business_id,
      deleted_at: null,
    },
    include: senderPresetInclude,
  });

  if (!preset) {
    throw new NotFoundError(messages.validation.recordNotFound("Sender preset"));
  }

  return preset;
}

/**
 * Create a new sender preset
 */
export async function createSenderPresetService(
  data: CreateSenderPresetInput,
  language?: string
): Promise<InvoiceSenderPreset> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Verify business exists
  const businessExists = await prisma.business.findFirst({
    where: { id: data.business_id, deleted_at: null },
  });

  if (!businessExists) {
    throw new NotFoundError(messages.validation.recordNotFound("Business"));
  }

  // Check for duplicate name within business
  const nameExists = await prisma.invoiceSenderPreset.findFirst({
    where: {
      name: data.name,
      business_id: data.business_id,
      deleted_at: null,
    },
  });

  if (nameExists) {
    throw new ConflictError(messages.validation.alreadyExists("Sender preset with this name"));
  }

  // If setting as default, unset any existing default
  if (data.is_default) {
    await prisma.invoiceSenderPreset.updateMany({
      where: {
        business_id: data.business_id,
        is_default: true,
        deleted_at: null,
      },
      data: { is_default: false },
    });
  }

  const preset = await prisma.invoiceSenderPreset.create({
    data: {
      business_id: data.business_id,
      name: data.name,
      sender_name: data.sender_name,
      phone: data.phone,
      address: data.address,
      is_default: data.is_default ?? false,
    },
    include: senderPresetInclude,
  });

  return preset;
}

/**
 * Update a sender preset
 */
export async function updateSenderPresetService(
  id: string,
  business_id: string,
  data: UpdateSenderPresetInput,
  language?: string
): Promise<InvoiceSenderPreset> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Check if preset exists
  const existingPreset = await prisma.invoiceSenderPreset.findFirst({
    where: { id, business_id, deleted_at: null },
  });

  if (!existingPreset) {
    throw new NotFoundError(messages.validation.recordNotFound("Sender preset"));
  }

  // If name is being changed, check for duplicates
  if (data.name && data.name !== existingPreset.name) {
    const nameExists = await prisma.invoiceSenderPreset.findFirst({
      where: {
        name: data.name,
        business_id,
        id: { not: id },
        deleted_at: null,
      },
    });

    if (nameExists) {
      throw new ConflictError(messages.validation.alreadyExists("Sender preset with this name"));
    }
  }

  // If setting as default, unset any existing default
  if (data.is_default && !existingPreset.is_default) {
    await prisma.invoiceSenderPreset.updateMany({
      where: {
        business_id,
        is_default: true,
        id: { not: id },
        deleted_at: null,
      },
      data: { is_default: false },
    });
  }

  const updated = await prisma.invoiceSenderPreset.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.sender_name !== undefined && { sender_name: data.sender_name }),
      ...(data.phone !== undefined && { phone: data.phone }),
      ...(data.address !== undefined && { address: data.address }),
      ...(data.is_default !== undefined && { is_default: data.is_default }),
    },
    include: senderPresetInclude,
  });

  return updated;
}

/**
 * Soft delete a sender preset
 */
export async function deleteSenderPresetService(
  id: string,
  business_id: string,
  language?: string
): Promise<void> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Check if preset exists
  const preset = await prisma.invoiceSenderPreset.findFirst({
    where: { id, business_id, deleted_at: null },
  });

  if (!preset) {
    throw new NotFoundError(messages.validation.recordNotFound("Sender preset"));
  }

  // Soft delete
  await prisma.invoiceSenderPreset.update({
    where: { id },
    data: { deleted_at: new Date() },
  });
}

/**
 * Set a preset as the default
 */
export async function setDefaultSenderPresetService(
  id: string,
  business_id: string,
  language?: string
): Promise<InvoiceSenderPreset> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Check if preset exists
  const preset = await prisma.invoiceSenderPreset.findFirst({
    where: { id, business_id, deleted_at: null },
  });

  if (!preset) {
    throw new NotFoundError(messages.validation.recordNotFound("Sender preset"));
  }

  // Unset existing default and set new one
  await prisma.$transaction([
    prisma.invoiceSenderPreset.updateMany({
      where: {
        business_id,
        is_default: true,
        deleted_at: null,
      },
      data: { is_default: false },
    }),
    prisma.invoiceSenderPreset.update({
      where: { id },
      data: { is_default: true },
    }),
  ]);

  // Return updated preset
  const updated = await prisma.invoiceSenderPreset.findUnique({
    where: { id },
    include: senderPresetInclude,
  });

  return updated!;
}

/**
 * Get all sender options for a business (company settings + custom presets)
 * Returns a unified list for the dropdown
 */
export async function getAllSenderOptionsService(
  business_id: string,
  _language?: string
): Promise<SenderOption[]> {
  // Get business settings (company default) with branding for logo
  const business = await prisma.business.findFirst({
    where: { id: business_id, deleted_at: null },
    select: {
      id: true,
      name: true,
      legal_name: true,
      phone: true,
      address: true,
      city: true,
      postcode: true,
      country: true,
      branding: {
        select: {
          logo_file: {
            select: {
              url: true,
            },
          },
        },
      },
    },
  });

  // Get custom presets first to check if any is set as default
  const presets = await prisma.invoiceSenderPreset.findMany({
    where: {
      business_id,
      deleted_at: null,
    },
    orderBy: [{ is_default: "desc" }, { name: "asc" }],
  });

  // Check if any preset is marked as the default
  const hasPresetDefault = presets.some(preset => preset.is_default);

  const options: SenderOption[] = [];

  // Add company settings as default option (only if no preset is default)
  if (business) {
    const companyAddress = [business.address, business.postcode, business.city, business.country]
      .filter(Boolean)
      .join(", ");

    options.push({
      id: "company",
      type: "company",
      name: "Firmeneinstellungen", // Will be translated in frontend
      sender_name: business.legal_name || business.name,
      phone: business.phone,
      address: companyAddress,
      is_default: !hasPresetDefault, // Only default if no preset is set as default
      logo_url: business.branding?.logo_file?.url || null,
    });
  }

  // Add presets (presets don't have their own logos, they use company logo)
  const companyLogoUrl = business?.branding?.logo_file?.url || null;
  for (const preset of presets) {
    options.push({
      id: preset.id,
      type: "preset",
      name: preset.name,
      sender_name: preset.sender_name,
      phone: preset.phone,
      address: preset.address,
      is_default: preset.is_default,
      logo_url: companyLogoUrl, // All presets use the company logo
    });
  }

  return options;
}
