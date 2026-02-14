import express from "express";
import fileUpload from "express-fileupload";
import {
  getBrandingController,
  updateBrandingController,
  uploadLogoController,
  removeLogoController,
  getPaymentSettingsController,
  updatePaymentSettingsController,
} from "@/controllers/standalone/branding-controller.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const brandingRoutes = express.Router();

// Enable file upload middleware for this router
brandingRoutes.use(fileUpload());

// Fields allowed for branding update
const brandingFields = [
  "business_id",
  "primary_color",
  "secondary_color",
  "accent_color",
  "invoice_header_text",
  "invoice_footer_text",
  "invoice_terms_text",
  "invoice_payment_instructions",
  "email_signature",
];

// Fields for logo operations
const logoFields = ["business_id"];

// Fields for payment settings update
const paymentSettingsFields = [
  "business_id",
  "stripe_enabled",
  "stripe_publishable_key",
  "stripe_secret_key",
  "paypal_enabled",
  "paypal_client_id",
  "paypal_secret",
  "paypal_mode",
  "bank_transfer_enabled",
  "payment_link_expiry_hours",
];

// ============================================================
// Branding Routes
// ============================================================

// GET /branding - Get branding for a business
brandingRoutes.get("/", authenticateAccount, getBrandingController);

// PUT /branding - Update branding for a business
brandingRoutes.put(
  "/",
  authenticateAccount,
  validateExactFields(brandingFields),
  auditLogMiddleware("BusinessBranding"),
  updateBrandingController
);

// POST /branding/logo - Upload logo
brandingRoutes.post(
  "/logo",
  authenticateAccount,
  auditLogMiddleware("BusinessBranding"),
  uploadLogoController
);

// DELETE /branding/logo - Remove logo
brandingRoutes.delete(
  "/logo",
  authenticateAccount,
  validateExactFields(logoFields),
  auditLogMiddleware("BusinessBranding"),
  removeLogoController
);

// ============================================================
// Payment Settings Routes
// ============================================================

// GET /branding/payment-settings - Get payment settings
brandingRoutes.get("/payment-settings", authenticateAccount, getPaymentSettingsController);

// PUT /branding/payment-settings - Update payment settings
brandingRoutes.put(
  "/payment-settings",
  authenticateAccount,
  validateExactFields(paymentSettingsFields),
  auditLogMiddleware("BusinessPaymentSettings"),
  updatePaymentSettingsController
);

export default brandingRoutes;
