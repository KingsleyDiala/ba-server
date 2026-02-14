import { Prisma, BankAccountPreset } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, ConflictError, NotFoundError } from "@/middleware/appError.js";
import { createServiceMessages, serviceMessages } from "@/utils/service-translation-helper.js";

// ============================================================
// Types
// ============================================================

export type CreateBankAccountPresetInput = {
  business_id: string;
  name: string;
  bank_name: string;
  iban: string;
  bic?: string | null;
  account_holder: string;
  is_default?: boolean;
};

export type UpdateBankAccountPresetInput = Partial<
  Omit<CreateBankAccountPresetInput, "business_id">
>;

export type BankAccountPresetListParams = {
  business_id: string;
  include_deleted?: boolean;
};

/**
 * Combined bank account option for dropdown (company settings + presets)
 */
export type BankAccountOption = {
  id: string;
  type: "company" | "preset";
  name: string;
  bank_name: string;
  iban: string;
  bic: string | null;
  account_holder: string;
  is_default: boolean;
};

// ============================================================
// Include Objects
// ============================================================

export const bankAccountPresetInclude: Prisma.BankAccountPresetInclude = {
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
 * Get all bank account presets for a business
 */
export async function getBankAccountPresetsService(
  params: BankAccountPresetListParams,
  _language?: string
): Promise<BankAccountPreset[]> {
  const { business_id, include_deleted } = params;

  const where: Prisma.BankAccountPresetWhereInput = {
    business_id,
    ...(include_deleted ? {} : { deleted_at: null }),
  };

  const presets = await prisma.bankAccountPreset.findMany({
    where,
    orderBy: [{ is_default: "desc" }, { name: "asc" }],
  });

  return presets;
}

/**
 * Get a single bank account preset by ID
 */
export async function getBankAccountPresetService(
  id: string,
  business_id: string,
  language?: string
): Promise<BankAccountPreset> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  if (!id) {
    throw new BadRequestError(messages.validation.idRequired("bank account preset"));
  }

  const preset = await prisma.bankAccountPreset.findFirst({
    where: {
      id,
      business_id,
      deleted_at: null,
    },
    include: bankAccountPresetInclude,
  });

  if (!preset) {
    throw new NotFoundError(messages.validation.recordNotFound("Bank account preset"));
  }

  return preset;
}

/**
 * Create a new bank account preset
 */
export async function createBankAccountPresetService(
  data: CreateBankAccountPresetInput,
  language?: string
): Promise<BankAccountPreset> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Verify business exists
  const businessExists = await prisma.business.findFirst({
    where: { id: data.business_id, deleted_at: null },
  });

  if (!businessExists) {
    throw new NotFoundError(messages.validation.recordNotFound("Business"));
  }

  // Check for duplicate name within business
  const nameExists = await prisma.bankAccountPreset.findFirst({
    where: {
      name: data.name,
      business_id: data.business_id,
      deleted_at: null,
    },
  });

  if (nameExists) {
    throw new ConflictError(
      messages.validation.alreadyExists("Bank account preset with this name")
    );
  }

  // If setting as default, unset any existing default
  if (data.is_default) {
    await prisma.bankAccountPreset.updateMany({
      where: {
        business_id: data.business_id,
        is_default: true,
        deleted_at: null,
      },
      data: { is_default: false },
    });
  }

  const preset = await prisma.bankAccountPreset.create({
    data: {
      business_id: data.business_id,
      name: data.name,
      bank_name: data.bank_name,
      iban: data.iban,
      bic: data.bic,
      account_holder: data.account_holder,
      is_default: data.is_default ?? false,
    },
    include: bankAccountPresetInclude,
  });

  return preset;
}

/**
 * Update a bank account preset
 */
export async function updateBankAccountPresetService(
  id: string,
  business_id: string,
  data: UpdateBankAccountPresetInput,
  language?: string
): Promise<BankAccountPreset> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Check if preset exists
  const existingPreset = await prisma.bankAccountPreset.findFirst({
    where: { id, business_id, deleted_at: null },
  });

  if (!existingPreset) {
    throw new NotFoundError(messages.validation.recordNotFound("Bank account preset"));
  }

  // If name is being changed, check for duplicates
  if (data.name && data.name !== existingPreset.name) {
    const nameExists = await prisma.bankAccountPreset.findFirst({
      where: {
        name: data.name,
        business_id,
        id: { not: id },
        deleted_at: null,
      },
    });

    if (nameExists) {
      throw new ConflictError(
        messages.validation.alreadyExists("Bank account preset with this name")
      );
    }
  }

  // If setting as default, unset any existing default
  if (data.is_default && !existingPreset.is_default) {
    await prisma.bankAccountPreset.updateMany({
      where: {
        business_id,
        is_default: true,
        id: { not: id },
        deleted_at: null,
      },
      data: { is_default: false },
    });
  }

  const updated = await prisma.bankAccountPreset.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.bank_name !== undefined && { bank_name: data.bank_name }),
      ...(data.iban !== undefined && { iban: data.iban }),
      ...(data.bic !== undefined && { bic: data.bic }),
      ...(data.account_holder !== undefined && { account_holder: data.account_holder }),
      ...(data.is_default !== undefined && { is_default: data.is_default }),
    },
    include: bankAccountPresetInclude,
  });

  return updated;
}

/**
 * Soft delete a bank account preset
 */
export async function deleteBankAccountPresetService(
  id: string,
  business_id: string,
  language?: string
): Promise<void> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Check if preset exists
  const preset = await prisma.bankAccountPreset.findFirst({
    where: { id, business_id, deleted_at: null },
  });

  if (!preset) {
    throw new NotFoundError(messages.validation.recordNotFound("Bank account preset"));
  }

  // Soft delete
  await prisma.bankAccountPreset.update({
    where: { id },
    data: { deleted_at: new Date() },
  });
}

/**
 * Set a preset as the default
 */
export async function setDefaultBankAccountPresetService(
  id: string,
  business_id: string,
  language?: string
): Promise<BankAccountPreset> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Check if preset exists
  const preset = await prisma.bankAccountPreset.findFirst({
    where: { id, business_id, deleted_at: null },
  });

  if (!preset) {
    throw new NotFoundError(messages.validation.recordNotFound("Bank account preset"));
  }

  // Unset existing default and set new one
  await prisma.$transaction([
    prisma.bankAccountPreset.updateMany({
      where: {
        business_id,
        is_default: true,
        deleted_at: null,
      },
      data: { is_default: false },
    }),
    prisma.bankAccountPreset.update({
      where: { id },
      data: { is_default: true },
    }),
  ]);

  // Return updated preset
  const updated = await prisma.bankAccountPreset.findUnique({
    where: { id },
    include: bankAccountPresetInclude,
  });

  return updated!;
}

/**
 * Get all bank account options for a business (company settings + custom presets)
 * Returns a unified list for the dropdown
 */
export async function getAllBankAccountOptionsService(
  business_id: string,
  _language?: string
): Promise<BankAccountOption[]> {
  // Get business settings (company default bank info)
  const business = await prisma.business.findFirst({
    where: { id: business_id, deleted_at: null },
    select: {
      id: true,
      name: true,
      bank_name: true,
      bank_iban: true,
      bank_bic: true,
      bank_account_holder: true,
    },
  });

  // Get custom presets first to check if any is set as default
  const presets = await prisma.bankAccountPreset.findMany({
    where: {
      business_id,
      deleted_at: null,
    },
    orderBy: [{ is_default: "desc" }, { name: "asc" }],
  });

  // Check if any preset is marked as the default
  const hasPresetDefault = presets.some(preset => preset.is_default);

  const options: BankAccountOption[] = [];

  // Add company settings as default option (only if bank info is configured and no preset is default)
  if (business && business.bank_name && business.bank_iban) {
    options.push({
      id: "company",
      type: "company",
      name: "Firmen-Bankverbindung", // Will be translated in frontend
      bank_name: business.bank_name,
      iban: business.bank_iban,
      bic: business.bank_bic,
      account_holder: business.bank_account_holder || business.name,
      is_default: !hasPresetDefault, // Only default if no preset is set as default
    });
  }

  // Add presets
  for (const preset of presets) {
    options.push({
      id: preset.id,
      type: "preset",
      name: preset.name,
      bank_name: preset.bank_name,
      iban: preset.iban,
      bic: preset.bic,
      account_holder: preset.account_holder,
      is_default: preset.is_default,
    });
  }

  return options;
}
