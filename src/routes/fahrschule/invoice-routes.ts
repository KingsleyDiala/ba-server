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
import { protect } from "@/middleware/account-auth-middleware.js";
import {
  createInvoiceValidatorMiddleware,
  updateInvoiceValidatorMiddleware,
  deleteInvoiceValidatorMiddleware,
} from "@/middleware/validators/fahrschule/invoice-validation-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const invoiceRoutes = Router();

// GET /invoices
invoiceRoutes.get("/", protect, getAllInvoicesController);

// GET /invoices/:id/pdf
invoiceRoutes.get("/:id/pdf", protect, getInvoicePdfController);

// GET /invoices/:id
invoiceRoutes.get("/:id", protect, getInvoiceController);

// POST /invoices
invoiceRoutes.post(
  "/",
  protect,
  createInvoiceValidatorMiddleware,
  auditLogMiddleware("TrainingInvoice"),
  createInvoiceController
);

// PUT /invoices/:id
invoiceRoutes.put(
  "/:id",
  protect,
  updateInvoiceValidatorMiddleware,
  auditLogMiddleware("TrainingInvoice"),
  updateInvoiceController
);

// DELETE /invoices
invoiceRoutes.delete(
  "/",
  protect,
  deleteInvoiceValidatorMiddleware,
  auditLogMiddleware("TrainingInvoice"),
  deleteInvoicesController
);

// GET /invoices/:id/exists
invoiceRoutes.get("/:id/exists", protect, checkInvoiceExistController);

export default invoiceRoutes;
