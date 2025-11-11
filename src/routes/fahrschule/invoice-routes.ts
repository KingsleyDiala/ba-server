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
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import {
  createInvoiceValidatorMiddleware,
  updateInvoiceValidatorMiddleware,
  deleteInvoiceValidatorMiddleware,
} from "@/middleware/validators/fahrschule/invoice-validation-middleware.js";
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

export default invoiceRoutes;
