import express from "express";
import fileUpload from "express-fileupload";
import {
  getBrandingController,
  updateBrandingController,
  uploadLogoController,
  removeLogoController,
  getPaymentSettingsController,
  updatePaymentSettingsController,
  testStripeConnectionController,
  testPayPalConnectionController,
} from "@/controllers/standalone/branding-controller.js";

import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";
import { paymentTestLimiter } from "@/middleware/rateLimiterMiddlware.js";
import {
  testStripeValidatorMiddleware,
  testPayPalValidatorMiddleware,
} from "@/middleware/validators/standalone/payment-test-validation.js";

const brandingRoutes = express.Router();

// Enable file upload middleware for this router
brandingRoutes.use(fileUpload());

// Fields allowed for branding update
const brandingFields = [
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
const logoFields: string[] = [];

// Fields for payment settings update
const paymentSettingsFields = [
  "stripe_enabled",
  "stripe_publishable_key",
  "stripe_secret_key",
  "stripe_webhook_secret",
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
brandingRoutes.get("/", getBrandingController);

// PUT /branding - Update branding for a business
brandingRoutes.put(
  "/",

  validateExactFields(brandingFields),
  auditLogMiddleware("BusinessBranding"),
  updateBrandingController
);

// POST /branding/logo - Upload logo
brandingRoutes.post(
  "/logo",

  auditLogMiddleware("BusinessBranding"),
  uploadLogoController
);

// DELETE /branding/logo - Remove logo
brandingRoutes.delete(
  "/logo",

  validateExactFields(logoFields),
  auditLogMiddleware("BusinessBranding"),
  removeLogoController
);

// ============================================================
// Payment Settings Routes
// ============================================================

// GET /branding/payment-settings - Get payment settings
brandingRoutes.get("/payment-settings", getPaymentSettingsController);

// PUT /branding/payment-settings - Update payment settings
brandingRoutes.put(
  "/payment-settings",

  validateExactFields(paymentSettingsFields),
  auditLogMiddleware("BusinessPaymentSettings"),
  updatePaymentSettingsController
);

// POST /branding/payment-settings/test-stripe - Test Stripe connection
brandingRoutes.post(
  "/payment-settings/test-stripe",
  paymentTestLimiter,
  testStripeValidatorMiddleware,
  testStripeConnectionController
);

// POST /branding/payment-settings/test-paypal - Test PayPal connection
brandingRoutes.post(
  "/payment-settings/test-paypal",
  paymentTestLimiter,
  testPayPalValidatorMiddleware,
  testPayPalConnectionController
);

export default brandingRoutes;
