import express from "express";
import fileUpload from "express-fileupload";
import {
  getCompanySettings,
  updateCompanySettings,
  uploadLogo,
  deleteLogo,
  uploadFavicon,
  deleteFavicon,
  getCancellationPolicy,
  updateCancellationPolicy,
} from "@/controllers/fahrschule/companySettingsController.js";
import { authenticateAccount, requireRoles } from "@/middleware/account-auth-middleware.js";
import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import {
  updateCompanySettingsValidatorMiddleware,
  updateCancellationPolicyValidatorMiddleware,
} from "@/middleware/validators/fahrschule/companySettingsMiddleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const companySettingsRoutes = express.Router();

// Fields allowed for update
const updateFields = [
  // Basic Info
  "company_name",
  "company_email",
  "company_website",
  "company_phone_1",
  "company_phone_2",
  // Address
  "address",
  "city",
  "postcode",
  "country",
  // Legal Info
  "tax_id",
  "vat_number",
  "registration_number",
  "registration_court",
  "managing_directors",
  // Legal Document URLs (for App Store/Google Play compliance)
  "privacy_policy_url",
  "terms_of_service_url",
  "imprint_url",
  // Social Media
  "facebook_url",
  "instagram_url",
  "twitter_url",
  "linkedin_url",
  "youtube_url",
  "tiktok_url",
  // Branding (colors only - files handled separately)
  "primary_color",
  "secondary_color",
  // Credit Limits
  "default_student_credit_limit",
  "default_benefactor_credit_limit",
  // Banking
  "bank_name",
  "bank_iban",
  "bank_bic",
  "bank_account_holder",
  // Billing Configuration
  "billing_timing",
  // Invoice Configuration
  "default_tax_rate",
  "invoice_payment_terms_days",
  "invoice_footer_text",
  "invoice_terms_conditions",
  "invoice_legal_disclaimer",
  "invoice_payment_instructions",
  // Invoice Display Toggles
  "invoice_show_tax_id",
  "invoice_show_vat_number",
  "invoice_show_registration",
  "invoice_show_court",
  "invoice_show_directors",
  "invoice_show_contact",
  "invoice_hide_bank_when_paid",
  // Payment Reminder Settings (Mahnwesen)
  "payment_reminder_enabled",
  "payment_reminder_first_days",
  "payment_reminder_second_days",
  "payment_reminder_final_days",
  "payment_reminder_restrict_booking",
  "auto_mark_overdue",
  // Security Settings
  "two_factor_enforcement",
  // Opening Hours
  "monday_is_open",
  "monday_open_time",
  "monday_close_time",
  "tuesday_is_open",
  "tuesday_open_time",
  "tuesday_close_time",
  "wednesday_is_open",
  "wednesday_open_time",
  "wednesday_close_time",
  "thursday_is_open",
  "thursday_open_time",
  "thursday_close_time",
  "friday_is_open",
  "friday_open_time",
  "friday_close_time",
  "saturday_is_open",
  "saturday_open_time",
  "saturday_close_time",
  "sunday_is_open",
  "sunday_open_time",
  "sunday_close_time",

  // Vehicle Buffer Settings
  "vehicle_buffer_enabled",
  "vehicle_buffer_minutes",

  // Leave Management
  "leave_types_requiring_approval",

  // ADK (Ausbildungsdiagrammkarte)
  "adk_enabled",
  "adk_student_notes_visible",
  "adk_prompt_after_completion",

  // Email Override
  "email_override_enabled",
  "email_override_address",
];

// GET - Any authenticated user can view company settings
companySettingsRoutes.get("/", authenticateAccount, getCompanySettings);

// Roles allowed to manage company settings
const manageSettingsRoles = ["ADMIN", "SUPER_ADMIN", "OWNER"];

// PUT - Only Admin/SuperAdmin/Owner can update company settings
companySettingsRoutes.put(
  "/",
  authenticateAccount,
  requireRoles(manageSettingsRoles),
  validateExactFields(updateFields),
  updateCompanySettingsValidatorMiddleware,
  auditLogMiddleware("CompanySettings"),
  updateCompanySettings
);

// POST - Upload logo (Admin/SuperAdmin/Owner only)
companySettingsRoutes.post(
  "/logo",
  authenticateAccount,
  requireRoles(manageSettingsRoles),
  fileUpload({ limits: { fileSize: 5 * 1024 * 1024 } }), // 5MB limit
  auditLogMiddleware("CompanySettings"),
  uploadLogo
);

// DELETE - Delete logo (Admin/SuperAdmin/Owner only)
companySettingsRoutes.delete(
  "/logo",
  authenticateAccount,
  requireRoles(manageSettingsRoles),
  auditLogMiddleware("CompanySettings"),
  deleteLogo
);

// POST - Upload favicon (Admin/SuperAdmin/Owner only)
companySettingsRoutes.post(
  "/favicon",
  authenticateAccount,
  requireRoles(manageSettingsRoles),
  fileUpload({ limits: { fileSize: 2 * 1024 * 1024 } }), // 2MB limit for favicon
  auditLogMiddleware("CompanySettings"),
  uploadFavicon
);

// DELETE - Delete favicon (Admin/SuperAdmin/Owner only)
companySettingsRoutes.delete(
  "/favicon",
  authenticateAccount,
  requireRoles(manageSettingsRoles),
  auditLogMiddleware("CompanySettings"),
  deleteFavicon
);

// ============================================================================
// Cancellation Policy Routes
// ============================================================================

// GET - Get cancellation policy settings and tiers
companySettingsRoutes.get(
  "/cancellation-policy",
  authenticateAccount,
  requireRoles(manageSettingsRoles),
  getCancellationPolicy
);

// PUT - Update cancellation policy settings and tiers
companySettingsRoutes.put(
  "/cancellation-policy",
  authenticateAccount,
  requireRoles(manageSettingsRoles),
  updateCancellationPolicyValidatorMiddleware,
  auditLogMiddleware("CompanySettings"),
  updateCancellationPolicy
);

export default companySettingsRoutes;
