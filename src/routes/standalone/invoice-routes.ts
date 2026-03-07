import express from "express";
import {
  getInvoicesController,
  getInvoiceController,
  getInvoicePdfController,
  createInvoiceController,
  updateInvoiceController,
  sendInvoiceController,
  markInvoicePaidController,
  voidInvoiceController,
  deleteInvoicesController,
  getInvoiceStatsController,
} from "@/controllers/standalone/standalone-invoice-controller.js";
import {
  createStripePaymentLinkController,
  createPayPalOrderController,
  capturePayPalOrderController,
  getPayPalOrderStatusController,
  recordPaymentController,
  getPaymentStatusController,
  getPaymentLinkController,
  resendPaymentLinkController,
} from "@/controllers/standalone/standalone-payment-controller.js";

import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import {
  createInvoiceValidatorMiddleware,
  updateInvoiceValidatorMiddleware,
  sendInvoiceValidatorMiddleware,
  markPaidValidatorMiddleware,
  voidInvoiceValidatorMiddleware,
  deleteInvoicesValidatorMiddleware,
} from "@/middleware/validators/standalone/invoice-validation.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";
import { paymentTestLimiter } from "@/middleware/rateLimiterMiddlware.js";

const invoiceRoutes = express.Router();

// Fields allowed for invoice create
const createInvoiceFields = [
  "customer_id",
  "invoice_type",
  "issue_date",
  "due_date",
  "delivery_date",
  "notes",
  "internal_notes",
  "payment_terms",
  "footer_text",
  // Sender information
  "sender_preset_id",
  "sender_name",
  "sender_phone",
  "sender_address",
  // Bank account information
  "bank_account_preset_id",
  "line_items",
];

// Fields allowed for invoice update
const updateInvoiceFields = ["customer_id", "due_date", "notes", "internal_notes", "line_items"];

// Fields for send (with optional custom email)
const sendInvoiceFields = ["email"];

// Fields for void with reason
const voidFields = ["reason"];

// Fields for mark paid
const markPaidFields = ["payment_method", "payment_reference", "amount"];

// Fields for delete
const deleteInvoiceFields = ["ids"];

// ============================================================
// Invoice Routes
// ============================================================

// GET /invoices/stats - Get invoice statistics
invoiceRoutes.get("/stats", getInvoiceStatsController);

// GET /invoices - List all invoices for a business
invoiceRoutes.get("/", getInvoicesController);

// GET /invoices/:id/pdf - Download invoice as PDF
invoiceRoutes.get("/:id/pdf", getInvoicePdfController);

// POST /invoices - Create a new invoice
invoiceRoutes.post(
  "/",

  validateExactFields(createInvoiceFields),
  createInvoiceValidatorMiddleware,
  auditLogMiddleware("StandaloneInvoice"),
  createInvoiceController
);

// DELETE /invoices - Soft delete multiple invoices
invoiceRoutes.delete(
  "/",

  validateExactFields(deleteInvoiceFields),
  deleteInvoicesValidatorMiddleware,
  auditLogMiddleware("StandaloneInvoice"),
  deleteInvoicesController
);

// GET /invoices/:id - Get a single invoice
invoiceRoutes.get("/:id", getInvoiceController);

// PATCH /invoices/:id - Update an invoice
invoiceRoutes.patch(
  "/:id",

  validateExactFields(updateInvoiceFields),
  updateInvoiceValidatorMiddleware,
  auditLogMiddleware("StandaloneInvoice"),
  updateInvoiceController
);

// POST /invoices/:id/send - Send an invoice
invoiceRoutes.post(
  "/:id/send",

  validateExactFields(sendInvoiceFields),
  sendInvoiceValidatorMiddleware,
  auditLogMiddleware("StandaloneInvoice"),
  sendInvoiceController
);

// POST /invoices/:id/mark-paid - Mark invoice as paid
invoiceRoutes.post(
  "/:id/mark-paid",

  validateExactFields(markPaidFields),
  markPaidValidatorMiddleware,
  auditLogMiddleware("StandaloneInvoice"),
  markInvoicePaidController
);

// POST /invoices/:id/void - Void an invoice
invoiceRoutes.post(
  "/:id/void",

  validateExactFields(voidFields),
  voidInvoiceValidatorMiddleware,
  auditLogMiddleware("StandaloneInvoice"),
  voidInvoiceController
);

// ============================================================
// Payment Routes
// ============================================================

// Fields for payment operations
const paymentLinkFields = ["success_url", "cancel_url"];
const paypalFields = ["return_url", "cancel_url"];
const recordPaymentFields = ["amount", "payment_method", "payment_reference"];

// GET /invoices/:id/payment-status - Get payment status
invoiceRoutes.get("/:id/payment-status", getPaymentStatusController);

// GET /invoices/:id/payment-link - Get active payment link
invoiceRoutes.get("/:id/payment-link", getPaymentLinkController);

// POST /invoices/:id/resend-payment-link - Resend payment link (invalidates old, creates new, emails customer)
invoiceRoutes.post(
  "/:id/resend-payment-link",
  paymentTestLimiter,
  auditLogMiddleware("StandaloneInvoice"),
  resendPaymentLinkController
);

// POST /invoices/:id/stripe/create-link - Create Stripe payment link
invoiceRoutes.post(
  "/:id/stripe/create-link",

  validateExactFields(paymentLinkFields),
  auditLogMiddleware("StandaloneInvoice"),
  createStripePaymentLinkController
);

// POST /invoices/:id/paypal/create-order - Create PayPal order
invoiceRoutes.post(
  "/:id/paypal/create-order",

  validateExactFields(paypalFields),
  auditLogMiddleware("StandaloneInvoice"),
  createPayPalOrderController
);

// POST /invoices/paypal/capture/:orderId - Capture PayPal order
invoiceRoutes.post(
  "/paypal/capture/:orderId",

  auditLogMiddleware("StandaloneInvoice"),
  capturePayPalOrderController
);

// GET /invoices/paypal/status/:orderId - Get PayPal order status
invoiceRoutes.get("/paypal/status/:orderId", getPayPalOrderStatusController);

// POST /invoices/:id/record-payment - Record a manual payment
invoiceRoutes.post(
  "/:id/record-payment",

  validateExactFields(recordPaymentFields),
  auditLogMiddleware("StandaloneInvoice"),
  recordPaymentController
);

export default invoiceRoutes;
