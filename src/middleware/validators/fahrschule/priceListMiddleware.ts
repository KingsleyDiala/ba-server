import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "../../../utils/validation-translation-helper.js";

// Get validation messages for default language (will be overridden in middleware)
const vm = createValidationMessages("en");

// Zod schemas
const priceListSchema = z.object({
  name: z.string().max(25, vm.name.maxLength(25)),
  is_standard: z.boolean().optional(),
  archived_at: z.string().datetime().optional().or(z.null()),
  deleted_at: z.string().datetime().optional().or(z.null()),
  created_at: z.string().datetime().optional(),
});

const updatePriceListSchema = priceListSchema.partial();

const priceListItemSchema = z.object({
  id: z.string().optional(),
  description: z.string().max(200, vm.description.maxLength(200)),
  main_class_price: z.number(),
  additional_class_price: z.number().optional(),
  upgrade_price: z.number().optional(),
  status: z.string().max(15, vm.status.maxLength(15)).optional(),
  archived_at: z.string().datetime().optional().or(z.null()),
  deleted_at: z.string().datetime().optional().or(z.null()),
  created_at: z.string().datetime().optional(),
  price_list_id: z.string(),
  tax_rate_id: z.string(),
  entry_type_id: z.string(),
  class_id: z.string(),
  print_contract: z.boolean().optional(),
});

const updatePriceListItemSchema = priceListItemSchema.partial();

// Middleware

const createPriceListValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  try {
    // Convert is_standard to boolean if sent as string
    if (req.body.is_standard !== undefined) {
      req.body.is_standard = req.body.is_standard === "true" || req.body.is_standard === true;
    }

    priceListSchema.parse(req.body);
    next();
  } catch (err) {
    if (err instanceof z.ZodError) {
      const language = req.getLanguage ? req.getLanguage() : "en";
      const vm = createValidationMessages(language);
      res.status(400).json({
        success: false,
        message: vm.general.validationFailed(),
        errors: err.errors,
      });
    } else {
      next(err);
    }
  }
});

const updatePriceListValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  try {
    if (req.body.is_standard !== undefined) {
      req.body.is_standard = req.body.is_standard === "true" || req.body.is_standard === true;
    }

    updatePriceListSchema.parse(req.body);
    next();
  } catch (err) {
    if (err instanceof z.ZodError) {
      const language = req.getLanguage ? req.getLanguage() : "en";
      const vm = createValidationMessages(language);
      res.status(400).json({
        success: false,
        message: vm.general.validationFailed(),
        errors: err.errors,
      });
    } else {
      next(err);
    }
  }
});

const createPriceListItemValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  try {
    // Convert numeric fields if sent as string
    ["main_class_price", "additional_class_price", "upgrade_price"].forEach(field => {
      if (req.body[field] !== undefined) {
        req.body[field] = Number(req.body[field]);
      }
    });
    if (req.body.print_contract !== undefined) {
      req.body.print_contract =
        req.body.print_contract === "true" || req.body.print_contract === true;
    }

    priceListItemSchema.parse(req.body);
    next();
  } catch (err) {
    if (err instanceof z.ZodError) {
      const language = req.getLanguage ? req.getLanguage() : "en";
      const vm = createValidationMessages(language);
      res.status(400).json({
        success: false,
        message: vm.general.validationFailed(),
        errors: err.errors,
      });
    } else {
      next(err);
    }
  }
});

const updatePriceListItemValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  try {
    ["main_class_price", "additional_class_price", "upgrade_price"].forEach(field => {
      if (req.body[field] !== undefined) {
        req.body[field] = Number(req.body[field]);
      }
    });
    if (req.body.print_contract !== undefined) {
      req.body.print_contract =
        req.body.print_contract === "true" || req.body.print_contract === true;
    }

    updatePriceListItemSchema.parse(req.body);
    next();
  } catch (err) {
    if (err instanceof z.ZodError) {
      const language = req.getLanguage ? req.getLanguage() : "en";
      const vm = createValidationMessages(language);
      res.status(400).json({
        success: false,
        message: vm.general.validationFailed(),
        errors: err.errors,
      });
    } else {
      next(err);
    }
  }
});

export {
  createPriceListValidatorMiddleware,
  updatePriceListValidatorMiddleware,
  createPriceListItemValidatorMiddleware,
  updatePriceListItemValidatorMiddleware,
};
