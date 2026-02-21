import { Router } from "express";
import {
  getInvoiceLineItemsController,
  getInvoiceLineItemController,
  createInvoiceLineItemController,
  updateInvoiceLineItemController,
  deleteInvoiceLineItemController,
} from "@/controllers/fahrschule/invoice-line-item-controller.js";
import { authenticateAccount, requirePermissions } from "@/middleware/account-auth-middleware.js";
import {
  createLineItemValidatorMiddleware,
  updateLineItemValidatorMiddleware,
} from "@/middleware/validators/fahrschule/invoice-line-item-validation-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

// Invoice-based line item routes (to be mounted under /invoices/:invoiceId)
const invoiceLineItemRoutes = Router({ mergeParams: true });

// Get all line items for an invoice
invoiceLineItemRoutes.get(
  "/line-items",
  authenticateAccount,
  requirePermissions("READ_INVOICES"),
  getInvoiceLineItemsController
);

// Create a line item for an invoice
invoiceLineItemRoutes.post(
  "/line-items",
  authenticateAccount,
  requirePermissions("UPDATE_INVOICES"),
  createLineItemValidatorMiddleware,
  auditLogMiddleware("invoice_line_items"),
  createInvoiceLineItemController
);

// Direct line item routes
const lineItemRoutes = Router();

// Get single line item
lineItemRoutes.get(
  "/:id",
  authenticateAccount,
  requirePermissions("READ_INVOICES"),
  getInvoiceLineItemController
);

// Update line item
lineItemRoutes.put(
  "/:id",
  authenticateAccount,
  requirePermissions("UPDATE_INVOICES"),
  updateLineItemValidatorMiddleware,
  auditLogMiddleware("invoice_line_items"),
  updateInvoiceLineItemController
);

// Delete line item
lineItemRoutes.delete(
  "/:id",
  authenticateAccount,
  requirePermissions("DELETE_INVOICES"),
  auditLogMiddleware("invoice_line_items"),
  deleteInvoiceLineItemController
);

export { invoiceLineItemRoutes, lineItemRoutes };
