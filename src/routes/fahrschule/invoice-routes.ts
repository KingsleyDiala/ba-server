import { Router } from "express";
import {
  getAllInvoicesController,
  getInvoicePdfController,
  getInvoiceController,
  createInvoiceController,
  updateInvoiceController,
  deleteInvoicesController,
  checkInvoiceExistController,
} from "@/controllers/fahrschule/invoice-controller.js";
import {
  finalizeInvoiceController,
  voidInvoiceController,
  createCreditNoteController,
} from "@/controllers/fahrschule/invoice-lifecycle-controller.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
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

// GET /invoices
invoiceRoutes.get("/", authenticateAccount, getAllInvoicesController);

// GET /invoices/:id/pdf
invoiceRoutes.get("/:id/pdf", authenticateAccount, getInvoicePdfController);

// GET /invoices/:id
invoiceRoutes.get("/:id", authenticateAccount, getInvoiceController);

// POST /invoices
invoiceRoutes.post(
  "/",
  authenticateAccount,
  createInvoiceValidatorMiddleware,
  auditLogMiddleware("TrainingInvoice"),
  createInvoiceController
);

// PUT /invoices/:id
invoiceRoutes.put(
  "/:id",
  authenticateAccount,
  updateInvoiceValidatorMiddleware,
  auditLogMiddleware("TrainingInvoice"),
  updateInvoiceController
);

// DELETE /invoices
invoiceRoutes.delete(
  "/",
  authenticateAccount,
  deleteInvoiceValidatorMiddleware,
  auditLogMiddleware("TrainingInvoice"),
  deleteInvoicesController
);

// GET /invoices/:id/exists
invoiceRoutes.get("/:id/exists", authenticateAccount, checkInvoiceExistController);

// POST /invoices/:id/finalize - Finalize invoice (DRAFT -> SENT)
invoiceRoutes.post(
  "/:id/finalize",
  authenticateAccount,
  auditLogMiddleware("TrainingInvoice"),
  finalizeInvoiceController
);

// POST /invoices/:id/void - Void an invoice
invoiceRoutes.post(
  "/:id/void",
  authenticateAccount,
  voidInvoiceValidatorMiddleware,
  auditLogMiddleware("TrainingInvoice"),
  voidInvoiceController
);

// POST /invoices/:id/credit-note - Create credit note for invoice
invoiceRoutes.post(
  "/:id/credit-note",
  authenticateAccount,
  createCreditNoteValidatorMiddleware,
  auditLogMiddleware("TrainingInvoice"),
  createCreditNoteController
);

export default invoiceRoutes;
