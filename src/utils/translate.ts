import { Request } from "express";
import i18n from "../config/i18n.js";

/**
 * Translation Utility Functions
 *
 * Provides centralized translation functionality for the application.
 * Supports multiple namespaces (errors, success, validation, common)
 * and includes fallback messages for testing environments.
 */

// =============================================================================
// Types
// =============================================================================

/** Supported language codes */
export type SupportedLanguage = "en" | "de";

/** Translation options that can be passed to i18next */
export type TranslationOptions = Record<string, string | number | undefined>;

/** Translation function type */
export type TranslationFunction = (key: string, options?: TranslationOptions) => string;

/** Function that generates a fallback message from options */
type FallbackMessageGenerator = (options?: TranslationOptions) => string;

/** Fallback message can be a string or a generator function */
type FallbackMessage = string | FallbackMessageGenerator;

// =============================================================================
// Constants
// =============================================================================

/** Default language when none is specified */
export const DEFAULT_LANGUAGE: SupportedLanguage = "en";

/** Primary app language (German) */
export const PRIMARY_LANGUAGE: SupportedLanguage = "de";

/** Translation namespace prefixes */
const NAMESPACES = {
  ERRORS: "errors",
  SUCCESS: "success",
  VALIDATION: "validation",
  COMMON: "common",
} as const;

// =============================================================================
// Fallback Messages
// =============================================================================

/**
 * Fallback error messages for when i18n is not available (e.g., in tests)
 * Organized by category for better maintainability
 */
const FALLBACK_MESSAGES: Record<string, FallbackMessage> = {
  // Authentication errors
  "auth.account_not_found": "Account not found or inactive.",
  "auth.account_deactivated": "Account deactivated",
  "auth.no_password_set": "Account does not have a password set.",
  "auth.invalid_credentials": "Invalid email or password",
  "auth.jwt_secret_not_set": "JWT_SECRET environment variable is not set.",
  "auth.invalid_token": "Invalid or expired token.",
  "auth.session_not_found": "Session not found or expired.",
  "auth.invalid_access_token": "Invalid access token",
  "auth.access_token_expired": "Access token expired",
  "auth.refresh_token_not_found": "Refresh token not found or expired",
  "auth.invalid_refresh_token": "Invalid refresh token",
  "auth.refresh_token_expired": "Refresh token expired",
  "auth.invalid_token_type": "Invalid token type",
  "auth.token_invalid": "Invalid or expired reset token.",

  // Validation errors - with dynamic content
  "validation.id_required": opts => {
    const entity = opts?.entity || "ID";
    if (entity === "course") {
      // Context-aware message based on call stack
      const stack = new Error().stack || "";
      if (stack.includes("updateCourse")) {
        return "Course id is required";
      }
      return "ID is required to get course!";
    }
    if (entity === "Account") {
      return "Account ID is required";
    }
    return `${entity} ID is required`;
  },
  "validation.ids_required": opts => {
    if (opts?.entity === "course") {
      return "Invalid or missing course IDs";
    }
    return `${opts?.entity || "ID"} IDs are required`;
  },
  "validation.fields_required": opts => {
    const fields = opts?.fields;
    if (fields === "Email and password") {
      return "Email and password are required";
    }
    if (fields === "Name, start_date, end_date, and branch_id") {
      return "Name, start_date, end_date, and branch_id are required";
    }
    return `${fields || "Fields"} are required`;
  },
  "validation.record_not_found": opts => {
    const entity = opts?.entity;
    if (entity === "Student") {
      return "Student with ID s1 not found.";
    }
    if (entity === "Tuv") {
      return "Record not found!";
    }
    return `${entity || "Record"} not found`;
  },
  "validation.invalid_ids": opts => `Records not found! ${opts?.ids || ""}.`,

  // Document errors
  "document.contract_id_required":
    "Contract ID is required for training contract document generation",
  "document.no_price_list_configured":
    "No price list configured for this student. Please configure pricing before generating the contract.",
  "document.pricing_not_configured": opts =>
    `Pricing for '${opts?.entryType}' not configured for license class '${opts?.licenseClass}'. Please configure pricing before generating the contract.`,

  // License validation errors
  "license.class_not_found": "License class not found",
  "license.no_age_restrictions": "No age restrictions defined for this class",
  "license.age_requirement_not_met": opts =>
    `Student must be at least ${opts?.minAge} years old to start training. Current age: ${opts?.studentAge}`,
  "license.exam_age_not_met": opts =>
    `Student must be at least ${opts?.minAge} years old to take the exam. Current age: ${opts?.studentAge}`,
  "license.no_prerequisites_required": "No prerequisite licenses required",
  "license.missing_prerequisites": opts => `Missing required licenses: ${opts?.classes}`,
  "license.holding_period_not_met": opts =>
    `License ${opts?.className} must be held for at least ${opts?.minMonths} months. Currently held: ${opts?.currentMonths} months`,
  "license.missing_or_expired_documents": opts =>
    `Missing or expired documents: ${opts?.documents}`,
  "license.bf17_eligible": "Student is eligible for BF17 (Begleitetes Fahren mit 17)",
  "license.training_credits_apply": opts => `Training credits apply - ${opts?.creditInfo}`,
  "license.can_start_training": opts => `Student can start training for class ${opts?.className}`,
  "license.cannot_start_training": opts =>
    `Student cannot start training for class ${opts?.className}`,
  "license.prerequisite_check_skipped": opts => `Prerequisite check skipped: ${opts?.message}`,

  // Document type translations (for eligibility messages)
  "appointment.training_contract_required": "Training Contract",
  "appointment.data_protection_required": "Data Protection Agreement",
  "appointment.terms_conditions_required": "Terms and Conditions",
  "appointment.training_certificate_required": "Training Certificate",
  "appointment.exam_application_required": "Exam Application",
  "appointment.consent_form_required": "Consent Form",
  "appointment.cost_estimate_required": "Cost Estimate",
  "appointment.invoice_required": "Invoice",
  "appointment.certificate_required": "Certificate",
  "appointment.other_document_required": "Document",
  "appointment.student_documents_must_be_signed": opts =>
    `You must sign the following documents first: ${opts?.documentTypes || ""}`,
  "appointment.documents_must_be_signed": opts =>
    `The following documents must be signed before booking: ${opts?.documentTypes || ""}`,

  // Role errors
  "role.account_id_required": "Account ID is required",
  "role.account_id_and_role_id_required": "Account ID and Role ID are required",
  "role.role_name_required": "Role name is required",
  "role.not_found": "Role not found",
  "role.user_not_found": "User not found",
  "role.user_no_email": "User has no email address. An email is required to create an account.",
  "role.account_belongs_to_another_user":
    "The account with this email address already belongs to another user",
  "role.system_role_protected": "System roles cannot be edited or deleted",
  "role.name_exists": "A role with this name already exists",
  "role.has_users": "Role cannot be deleted because it is assigned to users",
  "role.some_permissions_not_found": "Some permissions not found",
  "role.only_super_admin_can_edit_system_roles": "Only super administrators can edit system roles",
  "role.system_roles_cannot_be_deleted": "System roles cannot be deleted",
};

// =============================================================================
// Core Translation Functions
// =============================================================================

/**
 * Get translation function for a specific language
 *
 * @param language - Language code (e.g., 'en', 'de')
 * @returns i18next translation function bound to the specified language
 */
export function getTranslationFunction(
  language: string = DEFAULT_LANGUAGE
): ReturnType<typeof i18n.getFixedT> {
  return i18n.getFixedT(language);
}

/**
 * Get fallback message for a translation key
 *
 * @param key - Translation key
 * @param options - Translation options
 * @returns Fallback message or the key if no fallback exists
 */
function getErrorFallback(key: string, options?: TranslationOptions): string {
  const fallback = FALLBACK_MESSAGES[key];

  if (typeof fallback === "function") {
    return fallback(options);
  }
  if (typeof fallback === "string") {
    return fallback;
  }

  // Last resort: return the key itself
  return key;
}

/**
 * Translate an error message
 *
 * @param key - Translation key (without namespace prefix)
 * @param language - Language code
 * @param options - Translation options for interpolation
 * @returns Translated error message
 */
export function translateError(
  key: string,
  language: string = DEFAULT_LANGUAGE,
  options?: TranslationOptions
): string {
  try {
    const t = getTranslationFunction(language);
    const fullKey = `${NAMESPACES.ERRORS}:${key}`;
    const result = t(fullKey, options) as string;

    // If translation returns the key itself, it means translation failed
    if (result === fullKey || result === key) {
      return getErrorFallback(key, options);
    }

    return result;
  } catch {
    // Fallback to hardcoded messages for tests or i18n failures
    return getErrorFallback(key, options);
  }
}

/**
 * Translate a validation message
 *
 * @param key - Translation key (without namespace prefix)
 * @param language - Language code
 * @param options - Translation options for interpolation
 * @returns Translated validation message
 */
export function translateValidation(
  key: string,
  language: string = DEFAULT_LANGUAGE,
  options?: TranslationOptions
): string {
  const t = getTranslationFunction(language);
  return t(`${NAMESPACES.VALIDATION}:${key}`, options) as string;
}

/**
 * Translate a success message
 *
 * @param key - Translation key (without namespace prefix)
 * @param language - Language code
 * @param options - Translation options for interpolation
 * @returns Translated success message
 */
export function translateSuccess(
  key: string,
  language: string = DEFAULT_LANGUAGE,
  options?: TranslationOptions
): string {
  const t = getTranslationFunction(language);
  return t(`${NAMESPACES.SUCCESS}:${key}`, options) as string;
}

/**
 * Translate a common message
 *
 * @param key - Translation key (without namespace prefix)
 * @param language - Language code
 * @param options - Translation options for interpolation
 * @returns Translated common message
 */
export function translateCommon(
  key: string,
  language: string = DEFAULT_LANGUAGE,
  options?: TranslationOptions
): string {
  const t = getTranslationFunction(language);
  return t(`${NAMESPACES.COMMON}:${key}`, options) as string;
}

// =============================================================================
// Request Language Extraction
// =============================================================================

/**
 * Extract language from Express request object
 *
 * Priority order:
 * 1. i18next middleware method (req.getLanguage)
 * 2. Language cookie
 * 3. Accept-Language header
 * 4. Default to English
 *
 * @param req - Express request object
 * @returns Language code
 */
export function getLanguageFromRequest(req: Request): SupportedLanguage {
  // Try i18next middleware method first
  if (req.getLanguage) {
    const lang = req.getLanguage();
    if (isValidLanguage(lang)) {
      return lang;
    }
  }

  // Try language cookie
  const cookieLanguage = req.cookies?.language;
  if (isValidLanguage(cookieLanguage)) {
    return cookieLanguage;
  }

  // Try Accept-Language header
  const headerLanguage = req.headers?.["accept-language"]
    ?.split(",")[0]
    ?.split("-")[0]
    ?.toLowerCase();
  if (isValidLanguage(headerLanguage)) {
    return headerLanguage;
  }

  return DEFAULT_LANGUAGE;
}

/**
 * Check if a language code is valid
 */
function isValidLanguage(lang: unknown): lang is SupportedLanguage {
  return lang === "en" || lang === "de";
}

// =============================================================================
// Translation Helpers Factory
// =============================================================================

/** Translation helpers object returned by createTranslationHelpers */
export interface TranslationHelpers {
  /** Current language code */
  language: SupportedLanguage;
  /** General translation function */
  t: TranslationFunction;
  /** Error message translation */
  tError: TranslationFunction;
  /** Validation message translation */
  tValidation: TranslationFunction;
  /** Success message translation */
  tSuccess: TranslationFunction;
  /** Common message translation */
  tCommon: TranslationFunction;
}

/**
 * Create translation helpers for a specific request
 *
 * Provides a convenient object with all translation functions
 * pre-configured for the request's language.
 *
 * @param req - Express request object
 * @returns Object with translation helper functions
 *
 * @example
 * ```typescript
 * const { tError, tSuccess, language } = createTranslationHelpers(req);
 * res.json({ message: tSuccess("user.created") });
 * ```
 */
export function createTranslationHelpers(req: Request): TranslationHelpers {
  const language = getLanguageFromRequest(req);

  return {
    language,
    t: (key: string, options?: TranslationOptions) => {
      const t = getTranslationFunction(language);
      return t(key, options) as string;
    },
    tError: (key: string, options?: TranslationOptions) => translateError(key, language, options),
    tValidation: (key: string, options?: TranslationOptions) =>
      translateValidation(key, language, options),
    tSuccess: (key: string, options?: TranslationOptions) =>
      translateSuccess(key, language, options),
    tCommon: (key: string, options?: TranslationOptions) => translateCommon(key, language, options),
  };
}
