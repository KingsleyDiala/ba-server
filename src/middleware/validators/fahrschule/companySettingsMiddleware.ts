import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "../../../utils/validation-translation-helper.js";

// Create company settings validation schemas with dynamic translation
function createCompanySettingsValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // Regex patterns
  const hexColorRegex = /^#[0-9A-Fa-f]{6}$/;
  const urlRegex = /^https?:\/\/.+/;

  // Helper to allow empty strings to be treated as null
  const optionalUrl = z
    .string()
    .regex(urlRegex, vm.url.invalid())
    .max(300, vm.general.maxLength(300))
    .optional()
    .nullable()
    .or(z.literal(""));

  const optionalString = (maxLength: number) =>
    z
      .string()
      .max(maxLength, vm.general.maxLength(maxLength))
      .optional()
      .nullable()
      .or(z.literal(""));

  // Update company settings schema (all fields optional except company_name)
  const updateCompanySettingsSchema = z.object({
    // Basic Company Info
    company_name: z
      .string()
      .min(1, vm.general.requiredField())
      .max(200, vm.general.maxLength(200))
      .optional(),
    company_email: z
      .string()
      .email(vm.email.invalid())
      .max(100, vm.general.maxLength(100))
      .optional()
      .nullable()
      .or(z.literal("")),
    company_website: z
      .string()
      .regex(urlRegex, vm.url.invalid())
      .max(200, vm.general.maxLength(200))
      .optional()
      .nullable()
      .or(z.literal("")),
    company_phone_1: optionalString(30),
    company_phone_2: optionalString(30),

    // Address
    address: optionalString(200),
    city: optionalString(100),
    postcode: optionalString(20),
    country: optionalString(100),

    // Legal Information
    tax_id: optionalString(50),
    vat_number: optionalString(50),
    registration_number: optionalString(100),
    registration_court: optionalString(200),
    managing_directors: optionalString(500),

    // Social Media
    facebook_url: optionalUrl,
    instagram_url: optionalUrl,
    twitter_url: optionalUrl,
    linkedin_url: optionalUrl,
    youtube_url: optionalUrl,
    tiktok_url: optionalUrl,

    // Branding
    primary_color: z
      .string()
      .regex(hexColorRegex, vm.general.invalidFormat())
      .optional()
      .nullable()
      .or(z.literal("")),
    secondary_color: z
      .string()
      .regex(hexColorRegex, vm.general.invalidFormat())
      .optional()
      .nullable()
      .or(z.literal("")),

    // Banking Information
    bank_name: optionalString(100),
    bank_iban: optionalString(34),
    bank_bic: optionalString(11),
    bank_account_holder: optionalString(100),
  });

  return {
    updateCompanySettingsSchema,
    vm,
  };
}

// Export validation middleware
export const updateCompanySettingsValidatorMiddleware = expressAsyncHandler(
  async (req, res, next) => {
    const language = req.getLanguage?.() || "en";
    const { updateCompanySettingsSchema, vm } = createCompanySettingsValidationSchemas(language);

    try {
      updateCompanySettingsSchema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({
          success: false,
          message: error.errors[0]?.message || vm.general.validationFailed(),
          errors: error.errors,
        });
        return;
      }
      next(error);
    }
  }
);
