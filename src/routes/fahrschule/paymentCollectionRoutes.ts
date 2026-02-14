import { Router } from "express";
import {
  getPayerInfoController,
  getUnpaidInvoicesController,
  getAdvancePaymentPreviewController,
  processPaymentController,
  voidPaymentController,
  getPaymentRecordController,
  listPaymentRecordsController,
  getPaymentCollectionSettingsController,
  getPaymentReceiptPDFController,
  regeneratePaymentReceiptsController,
} from "@/controllers/fahrschule/paymentCollectionController.js";
import { authenticateAccount, requirePermissions } from "@/middleware/account-auth-middleware.js";
import {
  processPaymentValidatorMiddleware,
  voidPaymentValidatorMiddleware,
  getPayerInfoValidatorMiddleware,
} from "@/middleware/validators/fahrschule/paymentCollectionValidationMiddleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const paymentCollectionRoutes = Router();

// GET /payment-collection/settings - Get payment collection settings
paymentCollectionRoutes.get(
  "/settings",
  authenticateAccount,
  requirePermissions("READ_INVOICES"),
  getPaymentCollectionSettingsController
);

// GET /payment-collection/payers/:type/:id - Get payer info (Step 1 of wizard)
paymentCollectionRoutes.get(
  "/payers/:type/:id",
  authenticateAccount,
  requirePermissions("READ_INVOICES"),
  getPayerInfoValidatorMiddleware,
  getPayerInfoController
);

// GET /payment-collection/invoices/:type/:id - Get unpaid invoices for payer (Step 2 of wizard)
paymentCollectionRoutes.get(
  "/invoices/:type/:id",
  authenticateAccount,
  requirePermissions("READ_INVOICES"),
  getPayerInfoValidatorMiddleware,
  getUnpaidInvoicesController
);

// GET /payment-collection/preview/:type/:id - Get advance payment preview (Smart Top-Up)
// Shows how a top-up amount will be allocated to outstanding invoices
paymentCollectionRoutes.get(
  "/preview/:type/:id",
  authenticateAccount,
  requirePermissions("READ_INVOICES"),
  getPayerInfoValidatorMiddleware,
  getAdvancePaymentPreviewController
);

// GET /payment-collection - List payment records with pagination
paymentCollectionRoutes.get(
  "/",
  authenticateAccount,
  requirePermissions("READ_INVOICES"),
  listPaymentRecordsController
);

// GET /payment-collection/:paymentId - Get single payment record
paymentCollectionRoutes.get(
  "/:paymentId",
  authenticateAccount,
  requirePermissions("READ_INVOICES"),
  getPaymentRecordController
);

// GET /payment-collection/:paymentId/receipt-pdf - Get receipt PDF (Quittung)
paymentCollectionRoutes.get(
  "/:paymentId/receipt-pdf",
  authenticateAccount,
  requirePermissions("READ_INVOICES"),
  getPaymentReceiptPDFController
);

// POST /payment-collection/process - Process payment (main wizard submission)
paymentCollectionRoutes.post(
  "/process",
  authenticateAccount,
  requirePermissions("UPDATE_INVOICES"),
  processPaymentValidatorMiddleware,
  auditLogMiddleware("PaymentRecord"),
  processPaymentController
);

// POST /payment-collection/:paymentId/void - Void a payment
paymentCollectionRoutes.post(
  "/:paymentId/void",
  authenticateAccount,
  requirePermissions("DELETE_INVOICES"), // Requires elevated permission
  voidPaymentValidatorMiddleware,
  auditLogMiddleware("PaymentRecord"),
  voidPaymentController
);

// POST /payment-collection/admin/regenerate-receipts - Regenerate all payment receipt PDFs (admin only)
paymentCollectionRoutes.post(
  "/admin/regenerate-receipts",
  authenticateAccount,
  requirePermissions("UPDATE_INVOICES"), // Requires elevated permission
  regeneratePaymentReceiptsController
);

export default paymentCollectionRoutes;
