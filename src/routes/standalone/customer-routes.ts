import express from "express";
import {
  getCustomersController,
  getCustomerController,
  createCustomerController,
  updateCustomerController,
  deleteCustomersController,
  importCustomerController,
  getAvailableImportSourcesController,
  linkCustomerContactController,
  unlinkCustomerContactController,
  getCustomerContactController,
} from "@/controllers/standalone/customer-controller.js";

import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import {
  createCustomerValidatorMiddleware,
  updateCustomerValidatorMiddleware,
  deleteCustomerValidatorMiddleware,
  importCustomerValidatorMiddleware,
} from "@/middleware/validators/standalone/customer-validation.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const customerRoutes = express.Router();

// Fields allowed for create
const createFields = [
  "customer_type",
  "name",
  "email",
  "phone",
  "address",
  "city",
  "postcode",
  "country",
  "contact_person",
  "vat_number",
  "notes",
  "credit_limit",
  "contact_id", // Optional link to contact
];

// Fields for contact linking
const linkContactFields = ["contact_id"];

// Fields allowed for update (business_id not allowed)
const updateFields = createFields.filter(f => f !== "business_id").concat("status");

// Import fields
const importFields = ["source", "source_entity_id"];

// GET /customers - List all customers for a business
customerRoutes.get("/", getCustomersController);

// GET /customers/import-sources - Get available import sources
customerRoutes.get("/import-sources", getAvailableImportSourcesController);

// POST /customers - Create a new customer
customerRoutes.post(
  "/",

  validateExactFields(createFields),
  createCustomerValidatorMiddleware,
  auditLogMiddleware("Customer"),
  createCustomerController
);

// POST /customers/import - Import customer from FS Manager
customerRoutes.post(
  "/import",

  validateExactFields(importFields),
  importCustomerValidatorMiddleware,
  auditLogMiddleware("Customer"),
  importCustomerController
);

// DELETE /customers - Soft delete multiple customers
customerRoutes.delete(
  "/",

  deleteCustomerValidatorMiddleware,
  auditLogMiddleware("Customer"),
  deleteCustomersController
);

// GET /customers/:id - Get a single customer
customerRoutes.get("/:id", getCustomerController);

// PATCH /customers/:id - Update a customer
customerRoutes.patch(
  "/:id",

  validateExactFields(updateFields),
  updateCustomerValidatorMiddleware,
  auditLogMiddleware("Customer"),
  updateCustomerController
);

// GET /customers/:id/contact - Get linked contact
customerRoutes.get("/:id/contact", getCustomerContactController);

// POST /customers/:id/link-contact - Link customer to contact
customerRoutes.post(
  "/:id/link-contact",

  validateExactFields(linkContactFields),
  auditLogMiddleware("Customer"),
  linkCustomerContactController
);

// DELETE /customers/:id/link-contact - Unlink customer from contact
customerRoutes.delete(
  "/:id/link-contact",

  auditLogMiddleware("Customer"),
  unlinkCustomerContactController
);

export default customerRoutes;
