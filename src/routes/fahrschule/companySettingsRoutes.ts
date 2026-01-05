import express from "express";
import fileUpload from "express-fileupload";
import {
  getCompanySettings,
  updateCompanySettings,
  uploadLogo,
  deleteLogo,
  uploadFavicon,
  deleteFavicon,
} from "@/controllers/fahrschule/companySettingsController.js";
import { authenticateAccount, requireRoles } from "@/middleware/account-auth-middleware.js";
import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import { updateCompanySettingsValidatorMiddleware } from "@/middleware/validators/fahrschule/companySettingsMiddleware.js";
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

export default companySettingsRoutes;
