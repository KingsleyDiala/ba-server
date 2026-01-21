/**
 * Stripe Routes
 * API endpoints for Stripe payment integration
 */

import express from "express";
import {
  // Configuration
  getConfig,
  saveConfig,
  getPublishableKeyEndpoint,
  // Customers
  getOrCreateStudentCustomer,
  getOrCreateBenefactorCustomer,
  getStudentCustomer,
  // Payment Intents
  createPaymentIntentEndpoint,
  getPaymentIntent,
  cancelPaymentIntentEndpoint,
  getPaymentIntentRefunds,
  // Setup Intents (Save Card)
  createSetupIntentEndpoint,
  syncSetupIntentEndpoint,
  // Terminal
  createTerminalConnectionToken,
  createTerminalPaymentIntentEndpoint,
  captureTerminalPaymentEndpoint,
  cancelTerminalPaymentEndpoint,
  getTerminalConfigEndpoint,
  createTerminalLocationEndpoint,
  listTerminalLocationsEndpoint,
  // Refunds
  createRefundEndpoint,
  getRefund,
  getRecentRefundsEndpoint,
  // Payment Links
  createPayNowLinkEndpoint,
  getCheckoutSessionEndpoint,
  // Student Payments
  getPayableInvoicesEndpoint,
  getStudentPaymentMethodsEndpoint,
  payStudentInvoiceEndpoint,
  // Payment Methods
  deletePaymentMethodEndpoint,
  setDefaultPaymentMethodEndpoint,
  // Webhooks
  handleWebhook,
} from "../controllers/stripe-controller.js";
import { authenticateAccount, requirePermissions } from "../middleware/account-auth-middleware.js";
import { PERMISSIONS } from "../constants/rbac.js";

const router = express.Router();

// ============================================================
// Configuration Routes
// ============================================================

// GET /api/stripe/config - Get public config (requires auth)
router.get("/config", authenticateAccount, getConfig);

// POST /api/stripe/config - Save config (requires MANAGE_COMPANY_SETTINGS permission)
router.post(
  "/config",
  authenticateAccount,
  requirePermissions(PERMISSIONS.MANAGE_COMPANY_SETTINGS),
  saveConfig
);

// GET /api/stripe/publishable-key - Get publishable key for SDK (requires auth)
router.get("/publishable-key", authenticateAccount, getPublishableKeyEndpoint);

// ============================================================
// Customer Routes
// ============================================================

// POST /api/stripe/customers/student/:studentId - Get or create customer for student
router.post("/customers/student/:studentId", authenticateAccount, getOrCreateStudentCustomer);

// GET /api/stripe/customers/student/:studentId - Get customer for student
router.get("/customers/student/:studentId", authenticateAccount, getStudentCustomer);

// POST /api/stripe/customers/benefactor/:benefactorId - Get or create customer for benefactor
router.post(
  "/customers/benefactor/:benefactorId",
  authenticateAccount,
  getOrCreateBenefactorCustomer
);

// ============================================================
// Payment Intent Routes
// ============================================================

// POST /api/stripe/payment-intents - Create payment intent
router.post("/payment-intents", authenticateAccount, createPaymentIntentEndpoint);

// GET /api/stripe/payment-intents/:id - Get payment intent
router.get("/payment-intents/:id", authenticateAccount, getPaymentIntent);

// POST /api/stripe/payment-intents/:id/cancel - Cancel payment intent
router.post("/payment-intents/:id/cancel", authenticateAccount, cancelPaymentIntentEndpoint);

// GET /api/stripe/payment-intents/:id/refunds - Get refunds for payment intent
router.get("/payment-intents/:id/refunds", authenticateAccount, getPaymentIntentRefunds);

// ============================================================
// Setup Intent Routes (Save Card)
// ============================================================

// POST /api/stripe/setup-intents - Create setup intent to save a card
router.post("/setup-intents", authenticateAccount, createSetupIntentEndpoint);

// POST /api/stripe/setup-intents/:setupIntentId/sync - Sync setup intent payment method to database
router.post("/setup-intents/:setupIntentId/sync", authenticateAccount, syncSetupIntentEndpoint);

// ============================================================
// Terminal / Tap to Pay Routes
// ============================================================

// POST /api/stripe/terminal/connection-token - Get Terminal SDK connection token
router.post("/terminal/connection-token", authenticateAccount, createTerminalConnectionToken);

// GET /api/stripe/terminal/config - Get Terminal configuration
router.get("/terminal/config", authenticateAccount, getTerminalConfigEndpoint);

// POST /api/stripe/terminal/payment-intents - Create Terminal payment intent
router.post("/terminal/payment-intents", authenticateAccount, createTerminalPaymentIntentEndpoint);

// POST /api/stripe/terminal/payment-intents/:id/capture - Capture Terminal payment
router.post(
  "/terminal/payment-intents/:id/capture",
  authenticateAccount,
  captureTerminalPaymentEndpoint
);

// POST /api/stripe/terminal/payment-intents/:id/cancel - Cancel Terminal payment
router.post(
  "/terminal/payment-intents/:id/cancel",
  authenticateAccount,
  cancelTerminalPaymentEndpoint
);

// POST /api/stripe/terminal/locations - Create Terminal location (requires MANAGE_COMPANY_SETTINGS permission)
router.post(
  "/terminal/locations",
  authenticateAccount,
  requirePermissions(PERMISSIONS.MANAGE_COMPANY_SETTINGS),
  createTerminalLocationEndpoint
);

// GET /api/stripe/terminal/locations - List Terminal locations
router.get("/terminal/locations", authenticateAccount, listTerminalLocationsEndpoint);

// ============================================================
// Refund Routes
// ============================================================

// POST /api/stripe/refunds - Create refund (requires MANAGE_PAYMENTS permission)
router.post(
  "/refunds",
  authenticateAccount,
  requirePermissions(PERMISSIONS.MANAGE_PAYMENTS),
  createRefundEndpoint
);

// GET /api/stripe/refunds - Get recent refunds (requires MANAGE_PAYMENTS permission)
router.get(
  "/refunds",
  authenticateAccount,
  requirePermissions(PERMISSIONS.MANAGE_PAYMENTS),
  getRecentRefundsEndpoint
);

// GET /api/stripe/refunds/:id - Get refund by ID
router.get("/refunds/:id", authenticateAccount, getRefund);

// ============================================================
// Payment Link Routes
// ============================================================

// POST /api/stripe/pay-now-links - Create Pay Now link
router.post("/pay-now-links", authenticateAccount, createPayNowLinkEndpoint);

// GET /api/stripe/checkout-sessions/:sessionId - Get checkout session status
router.get("/checkout-sessions/:sessionId", authenticateAccount, getCheckoutSessionEndpoint);

// ============================================================
// Student Payment Routes
// ============================================================

// GET /api/stripe/students/:studentId/invoices/payable - Get payable invoices for student
router.get(
  "/students/:studentId/invoices/payable",
  authenticateAccount,
  getPayableInvoicesEndpoint
);

// GET /api/stripe/students/:studentId/payment-methods - Get saved payment methods for student
router.get(
  "/students/:studentId/payment-methods",
  authenticateAccount,
  getStudentPaymentMethodsEndpoint
);

// POST /api/stripe/students/:studentId/pay-invoice - Pay invoices with saved card
router.post("/students/:studentId/pay-invoice", authenticateAccount, payStudentInvoiceEndpoint);

// POST /api/stripe/students/:studentId/default-payment-method - Set default payment method
router.post(
  "/students/:studentId/default-payment-method",
  authenticateAccount,
  setDefaultPaymentMethodEndpoint
);

// ============================================================
// Payment Method Routes
// ============================================================

// DELETE /api/stripe/payment-methods/:paymentMethodId - Delete a saved payment method
router.delete(
  "/payment-methods/:paymentMethodId",
  authenticateAccount,
  deletePaymentMethodEndpoint
);

// ============================================================
// Webhook Route
// ============================================================

// POST /api/stripe/webhooks - Stripe webhook handler
// NOTE: This route must be configured with raw body parsing at the server level
router.post("/webhooks", handleWebhook);

export default router;
