import { Router } from "express";
import {
  getAllInvoicesController,
  getInvoicePdfController,
  getInvoiceController,
  createInvoiceController,
  updateInvoiceController,
  deleteInvoicesController,
  checkInvoiceExistController,
  regenerateReceiptsController,
  regenerateInvoicesController,
  regenerateCreditNotesController,
  getInvoiceFilterDependenciesController,
} from "@/controllers/fahrschule/invoice-controller.js";
import {
  finalizeInvoiceController,
  voidInvoiceController,
  createCreditNoteController,
} from "@/controllers/fahrschule/invoice-lifecycle-controller.js";
import { authenticateAccount, requirePermissions } from "@/middleware/account-auth-middleware.js";
import {
  createInvoiceValidatorMiddleware,
  updateInvoiceValidatorMiddleware,
  deleteInvoiceValidatorMiddleware,
} from "@/middleware/validators/fahrschule/invoice-validation-middleware.js";
import {
  voidInvoiceValidatorMiddleware,
  createCreditNoteValidatorMiddleware,
} from "@/middleware/validators/fahrschule/invoice-lifecycle-validation-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const invoiceRoutes = Router();

// GET /invoices/filter-dependencies - Get students and benefactors for invoice filtering
invoiceRoutes.get(
  "/filter-dependencies",
  authenticateAccount,
  requirePermissions("READ_INVOICES"),
  getInvoiceFilterDependenciesController
);

// GET /invoices
invoiceRoutes.get(
  "/",
  authenticateAccount,
  requirePermissions("READ_INVOICES"),
  getAllInvoicesController
);

// GET /invoices/:id/pdf
invoiceRoutes.get(
  "/:id/pdf",
  authenticateAccount,
  requirePermissions("READ_INVOICES"),
  getInvoicePdfController
);

// GET /invoices/:id
invoiceRoutes.get(
  "/:id",
  authenticateAccount,
  requirePermissions("READ_INVOICES"),
  getInvoiceController
);

// POST /invoices
invoiceRoutes.post(
  "/",
  authenticateAccount,
  requirePermissions("CREATE_INVOICES"),
  createInvoiceValidatorMiddleware,
  auditLogMiddleware("TrainingInvoice"),
  createInvoiceController
);

// PUT /invoices/:id
invoiceRoutes.put(
  "/:id",
  authenticateAccount,
  requirePermissions("UPDATE_INVOICES"),
  updateInvoiceValidatorMiddleware,
  auditLogMiddleware("TrainingInvoice"),
  updateInvoiceController
);

// DELETE /invoices
invoiceRoutes.delete(
  "/",
  authenticateAccount,
  requirePermissions("DELETE_INVOICES"),
  deleteInvoiceValidatorMiddleware,
  auditLogMiddleware("TrainingInvoice"),
  deleteInvoicesController
);

// GET /invoices/:id/exists
invoiceRoutes.get(
  "/:id/exists",
  authenticateAccount,
  requirePermissions("READ_INVOICES"),
  checkInvoiceExistController
);

// POST /invoices/:id/finalize - Finalize invoice (DRAFT -> SENT)
invoiceRoutes.post(
  "/:id/finalize",
  authenticateAccount,
  requirePermissions("UPDATE_INVOICES"),
  auditLogMiddleware("TrainingInvoice"),
  finalizeInvoiceController
);

// POST /invoices/:id/void - Void an invoice
invoiceRoutes.post(
  "/:id/void",
  authenticateAccount,
  requirePermissions("UPDATE_INVOICES"),
  voidInvoiceValidatorMiddleware,
  auditLogMiddleware("TrainingInvoice"),
  voidInvoiceController
);

// POST /invoices/:id/credit-note - Create credit note for invoice
invoiceRoutes.post(
  "/:id/credit-note",
  authenticateAccount,
  requirePermissions("CREATE_INVOICES"),
  createCreditNoteValidatorMiddleware,
  auditLogMiddleware("TrainingInvoice"),
  createCreditNoteController
);

// POST /invoices/admin/regenerate-receipts - Regenerate all receipt PDFs (admin only)
invoiceRoutes.post(
  "/admin/regenerate-receipts",
  authenticateAccount,
  requirePermissions("UPDATE_INVOICES"),
  regenerateReceiptsController
);

// POST /invoices/admin/regenerate-invoices - Regenerate all invoice PDFs (admin only)
invoiceRoutes.post(
  "/admin/regenerate-invoices",
  authenticateAccount,
  requirePermissions("UPDATE_INVOICES"),
  regenerateInvoicesController
);

// POST /invoices/admin/regenerate-credit-notes - Regenerate all credit note PDFs (admin only)
invoiceRoutes.post(
  "/admin/regenerate-credit-notes",
  authenticateAccount,
  requirePermissions("UPDATE_INVOICES"),
  regenerateCreditNotesController
);

export default invoiceRoutes;
