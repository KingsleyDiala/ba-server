import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "../../../utils/validation-translation-helper.js";

// Create company settings validation schemas with dynamic translation
function createCompanySettingsValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // Regex patterns
  const hexColorRegex = /^#[0-9A-Fa-f]{6}$/;
  const timeFormatRegex = /^([01]\d|2[0-3]):([0-5]\d)$/; // HH:MM in 24-hour format

  // URL validation helper that allows URLs with or without protocol
  const isValidUrl = (val: string): boolean => {
    if (!val || val === "") {
      return true;
    }
    try {
      // If no protocol, try adding https://
      const urlToTest =
        val.startsWith("http://") || val.startsWith("https://") ? val : `https://${val}`;
      new URL(urlToTest);
      return true;
    } catch {
      return false;
    }
  };

  // Helper to allow empty strings to be treated as null
  const optionalUrl = z
    .string()
    .max(300, vm.general.maxLength(300))
    .refine(isValidUrl, { message: vm.url.invalid() })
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
      .max(200, vm.general.maxLength(200))
      .refine(isValidUrl, { message: vm.url.invalid() })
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

    // Credit Limits (defaults for new students/benefactors)
    default_student_credit_limit: z
      .number()
      .min(0, vm.general.positiveNumber())
      .max(999999.99)
      .optional()
      .nullable(),
    default_benefactor_credit_limit: z
      .number()
      .min(0, vm.general.positiveNumber())
      .max(999999.99)
      .optional()
      .nullable(),

    // Banking Information
    bank_name: optionalString(100),
    bank_iban: optionalString(34),
    bank_bic: optionalString(11),
    bank_account_holder: optionalString(100),

    // Billing Configuration
    billing_timing: z.enum(["IMMEDIATE", "ON_COMPLETION"]).optional().nullable(),

    // Opening Hours - Time fields (HH:MM format)
    monday_is_open: z.boolean().optional(),
    monday_open_time: z
      .string()
      .regex(timeFormatRegex, vm.general.invalidFormat())
      .optional()
      .nullable()
      .or(z.literal("")),
    monday_close_time: z
      .string()
      .regex(timeFormatRegex, vm.general.invalidFormat())
      .optional()
      .nullable()
      .or(z.literal("")),

    tuesday_is_open: z.boolean().optional(),
    tuesday_open_time: z
      .string()
      .regex(timeFormatRegex, vm.general.invalidFormat())
      .optional()
      .nullable()
      .or(z.literal("")),
    tuesday_close_time: z
      .string()
      .regex(timeFormatRegex, vm.general.invalidFormat())
      .optional()
      .nullable()
      .or(z.literal("")),

    wednesday_is_open: z.boolean().optional(),
    wednesday_open_time: z
      .string()
      .regex(timeFormatRegex, vm.general.invalidFormat())
      .optional()
      .nullable()
      .or(z.literal("")),
    wednesday_close_time: z
      .string()
      .regex(timeFormatRegex, vm.general.invalidFormat())
      .optional()
      .nullable()
      .or(z.literal("")),

    thursday_is_open: z.boolean().optional(),
    thursday_open_time: z
      .string()
      .regex(timeFormatRegex, vm.general.invalidFormat())
      .optional()
      .nullable()
      .or(z.literal("")),
    thursday_close_time: z
      .string()
      .regex(timeFormatRegex, vm.general.invalidFormat())
      .optional()
      .nullable()
      .or(z.literal("")),

    friday_is_open: z.boolean().optional(),
    friday_open_time: z
      .string()
      .regex(timeFormatRegex, vm.general.invalidFormat())
      .optional()
      .nullable()
      .or(z.literal("")),
    friday_close_time: z
      .string()
      .regex(timeFormatRegex, vm.general.invalidFormat())
      .optional()
      .nullable()
      .or(z.literal("")),

    saturday_is_open: z.boolean().optional(),
    saturday_open_time: z
      .string()
      .regex(timeFormatRegex, vm.general.invalidFormat())
      .optional()
      .nullable()
      .or(z.literal("")),
    saturday_close_time: z
      .string()
      .regex(timeFormatRegex, vm.general.invalidFormat())
      .optional()
      .nullable()
      .or(z.literal("")),

    sunday_is_open: z.boolean().optional(),
    sunday_open_time: z
      .string()
      .regex(timeFormatRegex, vm.general.invalidFormat())
      .optional()
      .nullable()
      .or(z.literal("")),
    sunday_close_time: z
      .string()
      .regex(timeFormatRegex, vm.general.invalidFormat())
      .optional()
      .nullable()
      .or(z.literal("")),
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
