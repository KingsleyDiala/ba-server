import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "@/utils/validation-translation-helper.js";

/**
 * Create validation schemas for product operations
 */
function createProductValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // Create product schema
  const createProductSchema = z.object({
    business_id: z.string().min(1, vm.id.required()),
    name: z.string().min(1, vm.general.requiredField()).max(200, vm.general.maxLength(200)),
    description: z.string().max(2000, vm.general.maxLength(2000)).optional().nullable(),
    unit_price: z.number().min(0, vm.general.positiveNumber()),
    currency: z.string().length(3, "Currency must be exactly 3 characters").default("EUR"),
    tax_rate: z.number().min(0).max(1).optional(),
    sku: z.string().max(50, vm.general.maxLength(50)).optional().nullable(),
    unit: z.string().max(50, vm.general.maxLength(50)).optional().nullable(),
    category_id: z.string().optional().nullable(),
    product_type: z.enum(["SERVICE", "PRODUCT"]).optional(),
    is_recurring: z.boolean().optional(),
    default_frequency: z
      .enum(["WEEKLY", "BIWEEKLY", "MONTHLY", "QUARTERLY", "SEMIANNUALLY", "ANNUALLY"])
      .optional()
      .nullable(),
  });

  // Update product schema
  const updateProductSchema = createProductSchema
    .omit({ business_id: true })
    .partial()
    .extend({
      business_id: z.string().min(1, vm.id.required()),
      status: z.enum(["ACTIVE", "INACTIVE", "ARCHIVED"]).optional(),
    });

  // Delete products schema
  const deleteProductsSchema = z.object({
    ids: z.array(z.string().min(1, vm.id.required())).min(1, vm.id.arrayRequired()),
    business_id: z.string().min(1, vm.id.required()),
  });

  return {
    createProductSchema,
    updateProductSchema,
    deleteProductsSchema,
    vm,
  };
}

/**
 * Create validation schemas for category operations
 */
function createCategoryValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // Create category schema
  const createCategorySchema = z.object({
    business_id: z.string().min(1, vm.id.required()),
    name: z.string().min(1, vm.general.requiredField()).max(100, vm.general.maxLength(100)),
    description: z.string().max(500, vm.general.maxLength(500)).optional().nullable(),
    parent_id: z.string().optional().nullable(),
  });

  // Update category schema
  const updateCategorySchema = createCategorySchema
    .omit({ business_id: true })
    .partial()
    .extend({
      business_id: z.string().min(1, vm.id.required()),
    });

  return {
    createCategorySchema,
    updateCategorySchema,
    vm,
  };
}

// ============================================================
// Product Validation Middleware
// ============================================================

/**
 * Validate create product request
 */
export const createProductValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = (req as any).getLanguage?.() || "en";
  const { createProductSchema, vm } = createProductValidationSchemas(language);

  try {
    createProductSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: error.errors[0]?.message || vm.general.validationFailed(),
        errors: error.errors,
      });
      return;
    }
    next(error);
  }
});

/**
 * Validate update product request
 */
export const updateProductValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = (req as any).getLanguage?.() || "en";
  const { updateProductSchema, vm } = createProductValidationSchemas(language);

  try {
    updateProductSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: error.errors[0]?.message || vm.general.validationFailed(),
        errors: error.errors,
      });
      return;
    }
    next(error);
  }
});

/**
 * Validate delete products request
 */
export const deleteProductsValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = (req as any).getLanguage?.() || "en";
  const { deleteProductsSchema, vm } = createProductValidationSchemas(language);

  try {
    deleteProductsSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: error.errors[0]?.message || vm.general.validationFailed(),
        errors: error.errors,
      });
      return;
    }
    next(error);
  }
});

// ============================================================
// Category Validation Middleware
// ============================================================

/**
 * Validate create category request
 */
export const createCategoryValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = (req as any).getLanguage?.() || "en";
  const { createCategorySchema, vm } = createCategoryValidationSchemas(language);

  try {
    createCategorySchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: error.errors[0]?.message || vm.general.validationFailed(),
        errors: error.errors,
      });
      return;
    }
    next(error);
  }
});

/**
 * Validate update category request
 */
export const updateCategoryValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = (req as any).getLanguage?.() || "en";
  const { updateCategorySchema, vm } = createCategoryValidationSchemas(language);

  try {
    updateCategorySchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: error.errors[0]?.message || vm.general.validationFailed(),
        errors: error.errors,
      });
      return;
    }
    next(error);
  }
});
