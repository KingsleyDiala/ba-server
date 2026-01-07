import express from "express";
import {
  registerPriceList as createPriceList,
  updatePriceList,
  getPriceList,
  getPriceLists,
  deletePriceList,
  registerPriceListItem,
  updatePriceListItem,
  getPriceListItem,
  getPriceListItems,
  deletePriceListItems,
  getPriceListEntryTypes,
  registerPriceListEntryType,
  updatePriceListEntryType,
  deletePriceListEntryType,
} from "@/controllers/fahrschule/priceListController.js";
import { authenticateAccount, requirePermissions } from "@/middleware/account-auth-middleware.js";
import {
  createPriceListValidatorMiddleware as validateCreateBody,
  updatePriceListValidatorMiddleware as validateUpdateBody,
  createPriceListItemValidatorMiddleware as validateCreateItemBody,
  updatePriceListItemValidatorMiddleware as validateUpdateItemBody,
} from "@/middleware/validators/fahrschule/priceListMiddleware.js";
import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const priceListRoutes = express.Router();
const priceListItemsRoutes = express.Router();
const priceListEntryProductsRoutes = express.Router();

// Define allowed fields for price list operations
const allowedFields = [
  "id",
  "name",
  "is_standard",
  "items",
  "students",
  "deleted_at",
  "archived_at",
];

const allowedItemFields = [
  "id",
  "class_id",
  "entry_type_id",
  "description",
  "main_class_price",
  "additional_class_price",
  "upgrade_price",
  "tax_rate_id",
  "deleted_at",
  "archived_at",
  "status",
  "price_list_id",
  "print_contract",
];

// Middleware to handle validation and authentication
const validateFields = validateExactFields(allowedFields);
const validateItemFields = validateExactFields(allowedItemFields);
const validateCreate = [
  authenticateAccount,
  requirePermissions("CREATE_INVOICES"),
  validateFields,
  validateCreateBody,
];
const validateCreateItem = [validateItemFields, validateCreateItemBody];
const validateUpdate = [validateFields, validateUpdateBody];
const validateUpdateItem = [validateItemFields, validateUpdateItemBody];

// Define routes for price lists
priceListRoutes
  .route("/")
  .get(authenticateAccount, requirePermissions("READ_INVOICES"), getPriceLists) // Fetch all price lists
  .post(validateCreate, auditLogMiddleware("PriceList"), createPriceList) // Create a new price list
  .delete(
    authenticateAccount,
    requirePermissions("DELETE_INVOICES"),
    auditLogMiddleware("PriceList"),
    deletePriceList
  ); // Delete a price list (if applicable)

priceListRoutes
  .route("/:id") // Route to handle specific price lists by ID
  .get(authenticateAccount, requirePermissions("READ_INVOICES"), getPriceList) // Get a specific price list by ID
  .patch(
    authenticateAccount,
    requirePermissions("UPDATE_INVOICES"),
    validateUpdate,
    auditLogMiddleware("PriceList"),
    updatePriceList
  ); // Update a specific price list by ID

// Define routes for price list items
priceListItemsRoutes
  .route("/")
  .get(authenticateAccount, requirePermissions("READ_INVOICES"), getPriceListItems) // Fetch all price list items
  .post(
    authenticateAccount,
    requirePermissions("CREATE_INVOICES"),
    validateCreateItem,
    auditLogMiddleware("PriceListItem"),
    registerPriceListItem
  ) // Create a new price list item
  .delete(
    authenticateAccount,
    requirePermissions("DELETE_INVOICES"),
    auditLogMiddleware("PriceListItem"),
    deletePriceListItems
  ); // Delete a price list item (if applicable)

priceListItemsRoutes
  .route("/:id") // Route to handle specific price list items by ID
  .get(authenticateAccount, requirePermissions("READ_INVOICES"), getPriceListItem) // Get a specific price list item by ID
  .patch(
    authenticateAccount,
    requirePermissions("UPDATE_INVOICES"),
    validateUpdateItem,
    auditLogMiddleware("PriceListItem"),
    updatePriceListItem
  ); // Update a specific price list item by ID

// Define routes for price list entry types
priceListEntryProductsRoutes
  .route("/")
  .get(authenticateAccount, requirePermissions("READ_INVOICES"), getPriceListEntryTypes)
  .post(
    authenticateAccount,
    requirePermissions("CREATE_INVOICES"),
    auditLogMiddleware("PriceListEntryType"),
    registerPriceListEntryType
  );

priceListEntryProductsRoutes
  .route("/:id")
  .patch(
    authenticateAccount,
    requirePermissions("UPDATE_INVOICES"),
    auditLogMiddleware("PriceListEntryType"),
    updatePriceListEntryType
  )
  .delete(
    authenticateAccount,
    requirePermissions("DELETE_INVOICES"),
    auditLogMiddleware("PriceListEntryType"),
    deletePriceListEntryType
  );

export default priceListRoutes;

export { priceListItemsRoutes, priceListEntryProductsRoutes };
