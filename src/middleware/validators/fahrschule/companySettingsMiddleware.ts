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

    // Legal Document URLs (for App Store/Google Play compliance)
    privacy_policy_url: z
      .string()
      .max(500, vm.general.maxLength(500))
      .refine(isValidUrl, { message: vm.url.invalid() })
      .optional()
      .nullable()
      .or(z.literal("")),
    terms_of_service_url: z
      .string()
      .max(500, vm.general.maxLength(500))
      .refine(isValidUrl, { message: vm.url.invalid() })
      .optional()
      .nullable()
      .or(z.literal("")),
    imprint_url: z
      .string()
      .max(500, vm.general.maxLength(500))
      .refine(isValidUrl, { message: vm.url.invalid() })
      .optional()
      .nullable()
      .or(z.literal("")),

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

    // Payment Reminder Settings (Mahnwesen)
    payment_reminder_enabled: z.boolean().optional().nullable(),
    payment_reminder_first_days: z.number().min(1).max(90).optional().nullable(),
    payment_reminder_second_days: z.number().min(1).max(90).optional().nullable(),
    payment_reminder_final_days: z.number().min(1).max(90).optional().nullable(),
    payment_reminder_restrict_booking: z.boolean().optional().nullable(),
    auto_mark_overdue: z.boolean().optional().nullable(),

    // Security Settings
    two_factor_enforcement: z.enum(["OPTIONAL", "REQUIRED_ALL"]).optional().nullable(),

    // Invoice Configuration
    prices_include_tax: z.boolean().optional().nullable(),
    default_tax_rate: z.number().min(0).max(100).optional().nullable(),
    invoice_payment_terms_days: z.number().int().min(0).max(365).optional().nullable(),
    invoice_footer_text: optionalString(2000),
    invoice_terms_conditions: optionalString(5000),
    invoice_legal_disclaimer: optionalString(2000),
    invoice_payment_instructions: optionalString(2000),

    // Invoice Display Toggles
    invoice_show_tax_id: z.boolean().optional().nullable(),
    invoice_show_vat_number: z.boolean().optional().nullable(),
    invoice_show_registration: z.boolean().optional().nullable(),
    invoice_show_court: z.boolean().optional().nullable(),
    invoice_show_directors: z.boolean().optional().nullable(),
    invoice_show_contact: z.boolean().optional().nullable(),
    invoice_hide_bank_when_paid: z.boolean().optional().nullable(),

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

    // Vehicle Buffer Settings
    vehicle_buffer_enabled: z.boolean().optional().nullable(),
    vehicle_buffer_minutes: z.number().int().min(1).max(120).optional(),

    // ADK (Ausbildungsdiagrammkarte)
    adk_enabled: z.boolean().optional().nullable(),
    adk_student_notes_visible: z.boolean().optional().nullable(),
    adk_prompt_after_completion: z.boolean().optional().nullable(),

    // Email Override
    email_override_enabled: z.boolean().optional().nullable(),
    email_override_address: optionalString(200),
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

// ============================================================================
// Cancellation Policy Validation
// ============================================================================

// Create cancellation policy validation schema
function createCancellationPolicyValidationSchema(language: string = "en") {
  const vm = createValidationMessages(language);

  // Individual tier schema
  const cancellationPolicyTierSchema = z.object({
    hours_before: z
      .number({
        required_error: vm.general.requiredField(),
        invalid_type_error: vm.general.invalidFormat(),
      })
      .int(vm.general.invalidFormat())
      .min(1, vm.general.positiveNumber())
      .max(8760, vm.general.maxLength(8760)), // Max 1 year in hours
    fee_percent: z
      .number({
        required_error: vm.general.requiredField(),
        invalid_type_error: vm.general.invalidFormat(),
      })
      .int(vm.general.invalidFormat())
      .min(0, vm.general.positiveNumber())
      .max(100, vm.general.maxLength(100)),
  });

  // Full cancellation policy schema
  const updateCancellationPolicySchema = z
    .object({
      enabled: z.boolean({
        required_error: vm.general.requiredField(),
        invalid_type_error: vm.general.invalidFormat(),
      }),
      default_cancellation_window_hours: z.number().int().min(1).max(8760).optional().nullable(),
      default_late_cancellation_fee_percent: z.number().int().min(0).max(100).optional().nullable(),
      tiers: z.array(cancellationPolicyTierSchema).max(10, vm.general.maxLength(10)),
    })
    .refine(
      data => {
        // Validate that tier hours_before values are unique
        if (!data.tiers || data.tiers.length === 0) {
          return true;
        }
        const hourValues = data.tiers.map(t => t.hours_before);
        const uniqueHours = new Set(hourValues);
        return uniqueHours.size === hourValues.length;
      },
      {
        message:
          language === "de"
            ? "Stundenwerte der Stufen müssen eindeutig sein"
            : "Tier hours_before values must be unique",
        path: ["tiers"],
      }
    )
    .refine(
      data => {
        // Validate that tiers are in ascending order by hours_before
        if (!data.tiers || data.tiers.length <= 1) {
          return true;
        }
        const sortedTiers = [...data.tiers].sort((a, b) => a.hours_before - b.hours_before);
        return JSON.stringify(sortedTiers) === JSON.stringify(data.tiers);
      },
      {
        message:
          language === "de"
            ? "Stufen müssen aufsteigend nach Stunden sortiert sein"
            : "Tiers must be in ascending order by hours_before",
        path: ["tiers"],
      }
    );

  return {
    updateCancellationPolicySchema,
    vm,
  };
}

// Export cancellation policy validation middleware
export const updateCancellationPolicyValidatorMiddleware = expressAsyncHandler(
  async (req, res, next) => {
    const language = req.getLanguage?.() || "en";
    const { updateCancellationPolicySchema, vm } =
      createCancellationPolicyValidationSchema(language);

    try {
      updateCancellationPolicySchema.parse(req.body);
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
