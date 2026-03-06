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
const deleteProductFields = ["ids"];

// Fields allowed for category create
const createCategoryFields = ["name", "description", "parent_id"];

// Fields allowed for category update
const updateCategoryFields = ["name", "description", "parent_id"];

// ============================================================
// Category Routes (must be before :id routes)
// ============================================================

// GET /products/categories - List all categories
productRoutes.get("/categories", getCategoriesController);

// POST /products/categories - Create a new category
productRoutes.post(
  "/categories",

  validateExactFields(createCategoryFields),
  createCategoryValidatorMiddleware,
  auditLogMiddleware("ProductCategory"),
  createCategoryController
);

// GET /products/categories/:id - Get a single category
productRoutes.get("/categories/:id", getCategoryController);

// PATCH /products/categories/:id - Update a category
productRoutes.patch(
  "/categories/:id",

  validateExactFields(updateCategoryFields),
  updateCategoryValidatorMiddleware,
  auditLogMiddleware("ProductCategory"),
  updateCategoryController
);

// DELETE /products/categories/:id - Delete a category
productRoutes.delete(
  "/categories/:id",

  auditLogMiddleware("ProductCategory"),
  deleteCategoryController
);

// ============================================================
// Product Routes
// ============================================================

// GET /products - List all products for a business
productRoutes.get("/", getProductsController);

// POST /products - Create a new product
productRoutes.post(
  "/",

  validateExactFields(createProductFields),
  createProductValidatorMiddleware,
  auditLogMiddleware("Product"),
  createProductController
);

// DELETE /products - Soft delete multiple products
productRoutes.delete(
  "/",

  validateExactFields(deleteProductFields),
  deleteProductsValidatorMiddleware,
  auditLogMiddleware("Product"),
  deleteProductsController
);

// GET /products/:id - Get a single product
productRoutes.get("/:id", getProductController);

// PATCH /products/:id - Update a product
productRoutes.patch(
  "/:id",

  validateExactFields(updateProductFields),
  updateProductValidatorMiddleware,
  auditLogMiddleware("Product"),
  updateProductController
);

export default productRoutes;
