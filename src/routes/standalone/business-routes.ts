import express from "express";
import {
  getBusinessesController,
  getBusinessController,
  getCurrentBusinessController,
  updateCurrentBusinessController,
  createBusinessController,
  updateBusinessController,
  deleteBusinessesController,
  archiveBusinessController,
  getBusinessStatsController,
} from "@/controllers/standalone/business-controller.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import {
  createBusinessValidatorMiddleware,
  updateBusinessValidatorMiddleware,
  deleteBusinessValidatorMiddleware,
} from "@/middleware/validators/standalone/business-validation.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const businessRoutes = express.Router();

// Fields allowed for create
const createFields = [
  "name",
  "legal_name",
  "email",
  "phone",
  "website",
  "address",
  "city",
  "postcode",
  "country",
  "tax_id",
  "vat_number",
  "registration_number",
  "registration_court",
  "managing_directors",
  "bank_name",
  "bank_iban",
  "bank_bic",
  "bank_account_holder",
  "default_tax_rate",
  "invoice_payment_terms_days",
  "invoice_prefix",
  "default_customer_notes",
  "default_payment_terms",
];

// Fields allowed for update
const updateFields = [...createFields, "status"];

// GET /businesses/current - Get the current (single-tenant) business
businessRoutes.get("/current", authenticateAccount, getCurrentBusinessController);

// PATCH /businesses/current - Update the current (single-tenant) business
businessRoutes.patch(
  "/current",
  authenticateAccount,
  validateExactFields(updateFields),
  updateBusinessValidatorMiddleware,
  auditLogMiddleware("Business"),
  updateCurrentBusinessController
);

// GET /businesses - List all businesses
businessRoutes.get("/", authenticateAccount, getBusinessesController);

// POST /businesses - Create a new business
businessRoutes.post(
  "/",
  authenticateAccount,
  validateExactFields(createFields),
  createBusinessValidatorMiddleware,
  auditLogMiddleware("Business"),
  createBusinessController
);

// DELETE /businesses - Soft delete multiple businesses
businessRoutes.delete(
  "/",
  authenticateAccount,
  deleteBusinessValidatorMiddleware,
  auditLogMiddleware("Business"),
  deleteBusinessesController
);

// GET /businesses/:id - Get a single business
businessRoutes.get("/:id", authenticateAccount, getBusinessController);

// PATCH /businesses/:id - Update a business
businessRoutes.patch(
  "/:id",
  authenticateAccount,
  validateExactFields(updateFields),
  updateBusinessValidatorMiddleware,
  auditLogMiddleware("Business"),
  updateBusinessController
);

// POST /businesses/:id/archive - Archive a business
businessRoutes.post(
  "/:id/archive",
  authenticateAccount,
  auditLogMiddleware("Business"),
  archiveBusinessController
);

// GET /businesses/:id/stats - Get business statistics
businessRoutes.get("/:id/stats", authenticateAccount, getBusinessStatsController);

export default businessRoutes;
