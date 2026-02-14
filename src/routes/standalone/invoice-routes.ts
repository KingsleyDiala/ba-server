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
} from "@/controllers/standalone/standalone-payment-controller.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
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

const invoiceRoutes = express.Router();

// Fields allowed for invoice create
const createInvoiceFields = [
  "business_id",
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
const updateInvoiceFields = [
  "business_id",
  "customer_id",
  "due_date",
  "notes",
  "internal_notes",
  "line_items",
];

// Fields for send (with optional custom email)
const sendInvoiceFields = ["business_id", "email"];

// Fields for void with reason
const voidFields = ["business_id", "reason"];

// Fields for mark paid
const markPaidFields = ["business_id", "payment_method", "payment_reference", "amount"];

// Fields for delete
const deleteInvoiceFields = ["ids", "business_id"];

// ============================================================
// Invoice Routes
// ============================================================

// GET /invoices/stats - Get invoice statistics
invoiceRoutes.get("/stats", authenticateAccount, getInvoiceStatsController);

// GET /invoices - List all invoices for a business
invoiceRoutes.get("/", authenticateAccount, getInvoicesController);

// GET /invoices/:id/pdf - Download invoice as PDF
invoiceRoutes.get("/:id/pdf", authenticateAccount, getInvoicePdfController);

// POST /invoices - Create a new invoice
invoiceRoutes.post(
  "/",
  authenticateAccount,
  validateExactFields(createInvoiceFields),
  createInvoiceValidatorMiddleware,
  auditLogMiddleware("StandaloneInvoice"),
  createInvoiceController
);

// DELETE /invoices - Soft delete multiple invoices
invoiceRoutes.delete(
  "/",
  authenticateAccount,
  validateExactFields(deleteInvoiceFields),
  deleteInvoicesValidatorMiddleware,
  auditLogMiddleware("StandaloneInvoice"),
  deleteInvoicesController
);

// GET /invoices/:id - Get a single invoice
invoiceRoutes.get("/:id", authenticateAccount, getInvoiceController);

// PATCH /invoices/:id - Update an invoice
invoiceRoutes.patch(
  "/:id",
  authenticateAccount,
  validateExactFields(updateInvoiceFields),
  updateInvoiceValidatorMiddleware,
  auditLogMiddleware("StandaloneInvoice"),
  updateInvoiceController
);

// POST /invoices/:id/send - Send an invoice
invoiceRoutes.post(
  "/:id/send",
  authenticateAccount,
  validateExactFields(sendInvoiceFields),
  sendInvoiceValidatorMiddleware,
  auditLogMiddleware("StandaloneInvoice"),
  sendInvoiceController
);

// POST /invoices/:id/mark-paid - Mark invoice as paid
invoiceRoutes.post(
  "/:id/mark-paid",
  authenticateAccount,
  validateExactFields(markPaidFields),
  markPaidValidatorMiddleware,
  auditLogMiddleware("StandaloneInvoice"),
  markInvoicePaidController
);

// POST /invoices/:id/void - Void an invoice
invoiceRoutes.post(
  "/:id/void",
  authenticateAccount,
  validateExactFields(voidFields),
  voidInvoiceValidatorMiddleware,
  auditLogMiddleware("StandaloneInvoice"),
  voidInvoiceController
);

// ============================================================
// Payment Routes
// ============================================================

// Fields for payment operations
const paymentLinkFields = ["business_id", "success_url", "cancel_url"];
const paypalFields = ["business_id", "return_url", "cancel_url"];
const recordPaymentFields = ["business_id", "amount", "payment_method", "payment_reference"];

// GET /invoices/:id/payment-status - Get payment status
invoiceRoutes.get("/:id/payment-status", authenticateAccount, getPaymentStatusController);

// GET /invoices/:id/payment-link - Get active payment link
invoiceRoutes.get("/:id/payment-link", authenticateAccount, getPaymentLinkController);

// POST /invoices/:id/stripe/create-link - Create Stripe payment link
invoiceRoutes.post(
  "/:id/stripe/create-link",
  authenticateAccount,
  validateExactFields(paymentLinkFields),
  auditLogMiddleware("StandaloneInvoice"),
  createStripePaymentLinkController
);

// POST /invoices/:id/paypal/create-order - Create PayPal order
invoiceRoutes.post(
  "/:id/paypal/create-order",
  authenticateAccount,
  validateExactFields(paypalFields),
  auditLogMiddleware("StandaloneInvoice"),
  createPayPalOrderController
);

// POST /invoices/paypal/capture/:orderId - Capture PayPal order
invoiceRoutes.post(
  "/paypal/capture/:orderId",
  authenticateAccount,
  validateExactFields(["business_id"]),
  auditLogMiddleware("StandaloneInvoice"),
  capturePayPalOrderController
);

// GET /invoices/paypal/status/:orderId - Get PayPal order status
invoiceRoutes.get("/paypal/status/:orderId", authenticateAccount, getPayPalOrderStatusController);

// POST /invoices/:id/record-payment - Record a manual payment
invoiceRoutes.post(
  "/:id/record-payment",
  authenticateAccount,
  validateExactFields(recordPaymentFields),
  auditLogMiddleware("StandaloneInvoice"),
  recordPaymentController
);

export default invoiceRoutes;
