import express from "express";
import {
  getProductsController,
  getProductController,
  createProductController,
  updateProductController,
  deleteProductsController,
  getCategoriesController,
  getCategoryController,
  createCategoryController,
  updateCategoryController,
  deleteCategoryController,
} from "@/controllers/standalone/product-controller.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import {
  createProductValidatorMiddleware,
  updateProductValidatorMiddleware,
  deleteProductsValidatorMiddleware,
  createCategoryValidatorMiddleware,
  updateCategoryValidatorMiddleware,
} from "@/middleware/validators/standalone/product-validation.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const productRoutes = express.Router();

// Fields allowed for product create
const createProductFields = [
  "business_id",
  "name",
  "description",
  "unit_price",
  "currency",
  "tax_rate",
  "sku",
  "unit",
  "category_id",
  "product_type",
  "is_recurring",
  "default_frequency",
];

// Fields allowed for product update (business_id required for validation)
const updateProductFields = [
  "business_id",
  "name",
  "description",
  "unit_price",
  "currency",
  "tax_rate",
  "sku",
  "unit",
  "category_id",
  "product_type",
  "is_recurring",
  "default_frequency",
  "status",
];

// Fields for delete
const deleteProductFields = ["ids", "business_id"];

// Fields allowed for category create
const createCategoryFields = ["business_id", "name", "description", "parent_id"];

// Fields allowed for category update
const updateCategoryFields = ["business_id", "name", "description", "parent_id"];

// ============================================================
// Category Routes (must be before :id routes)
// ============================================================

// GET /products/categories - List all categories
productRoutes.get("/categories", authenticateAccount, getCategoriesController);

// POST /products/categories - Create a new category
productRoutes.post(
  "/categories",
  authenticateAccount,
  validateExactFields(createCategoryFields),
  createCategoryValidatorMiddleware,
  auditLogMiddleware("ProductCategory"),
  createCategoryController
);

// GET /products/categories/:id - Get a single category
productRoutes.get("/categories/:id", authenticateAccount, getCategoryController);

// PATCH /products/categories/:id - Update a category
productRoutes.patch(
  "/categories/:id",
  authenticateAccount,
  validateExactFields(updateCategoryFields),
  updateCategoryValidatorMiddleware,
  auditLogMiddleware("ProductCategory"),
  updateCategoryController
);

// DELETE /products/categories/:id - Delete a category
productRoutes.delete(
  "/categories/:id",
  authenticateAccount,
  auditLogMiddleware("ProductCategory"),
  deleteCategoryController
);

// ============================================================
// Product Routes
// ============================================================

// GET /products - List all products for a business
productRoutes.get("/", authenticateAccount, getProductsController);

// POST /products - Create a new product
productRoutes.post(
  "/",
  authenticateAccount,
  validateExactFields(createProductFields),
  createProductValidatorMiddleware,
  auditLogMiddleware("Product"),
  createProductController
);

// DELETE /products - Soft delete multiple products
productRoutes.delete(
  "/",
  authenticateAccount,
  validateExactFields(deleteProductFields),
  deleteProductsValidatorMiddleware,
  auditLogMiddleware("Product"),
  deleteProductsController
);

// GET /products/:id - Get a single product
productRoutes.get("/:id", authenticateAccount, getProductController);

// PATCH /products/:id - Update a product
productRoutes.patch(
  "/:id",
  authenticateAccount,
  validateExactFields(updateProductFields),
  updateProductValidatorMiddleware,
  auditLogMiddleware("Product"),
  updateProductController
);

export default productRoutes;
