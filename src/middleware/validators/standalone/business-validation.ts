import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "@/utils/validation-translation-helper.js";

/**
 * Create validation schemas for business operations
 */
function createBusinessValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // Create schema
  const createBusinessSchema = z.object({
    name: z.string().min(1, vm.general.requiredField()).max(200, vm.general.maxLength(200)),
    legal_name: z.string().max(200, vm.general.maxLength(200)).optional().nullable(),
    email: z.string().email(vm.email.invalid()),
    phone: z.string().max(30, vm.phone.maxLength(30)).optional().nullable(),
    website: z.string().max(200, vm.general.maxLength(200)).optional().nullable(),
    address: z.string().max(200, vm.general.maxLength(200)).optional().nullable(),
    city: z.string().max(100, vm.general.maxLength(100)).optional().nullable(),
    postcode: z.string().max(20, vm.general.maxLength(20)).optional().nullable(),
    country: z.string().max(3, vm.general.maxLength(3)).optional().nullable(),
    tax_id: z.string().max(50, vm.general.maxLength(50)).optional().nullable(),
    vat_number: z.string().max(50, vm.general.maxLength(50)).optional().nullable(),
    registration_number: z.string().max(100, vm.general.maxLength(100)).optional().nullable(),
    registration_court: z.string().max(200, vm.general.maxLength(200)).optional().nullable(),
    managing_directors: z.string().max(500, vm.general.maxLength(500)).optional().nullable(),
    bank_name: z.string().max(100, vm.general.maxLength(100)).optional().nullable(),
    bank_iban: z.string().max(34, vm.general.maxLength(34)).optional().nullable(),
    bank_bic: z.string().max(11, vm.general.maxLength(11)).optional().nullable(),
    bank_account_holder: z.string().max(100, vm.general.maxLength(100)).optional().nullable(),
    default_tax_rate: z.number().min(0).max(1).optional(),
    invoice_payment_terms_days: z.number().int().min(1).max(365).optional(),
    invoice_prefix: z.string().max(10, vm.general.maxLength(10)).optional(),
    // Invoice default notes (auto-populate in new invoices)
    default_customer_notes: z.string().max(2000, vm.general.maxLength(2000)).optional().nullable(),
    default_payment_terms: z.string().max(2000, vm.general.maxLength(2000)).optional().nullable(),
  });

  // Update schema - all fields optional
  const updateBusinessSchema = createBusinessSchema.partial().extend({
    status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]).optional(),
  });

  // Delete schema
  const deleteBusinessSchema = z.object({
    ids: z.array(z.string().min(1, vm.id.required())).min(1, vm.id.arrayRequired()),
  });

  return {
    createBusinessSchema,
    updateBusinessSchema,
    deleteBusinessSchema,
    vm,
  };
}

/**
 * Validate create business request
 */
export const createBusinessValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = (req as any).getLanguage?.() || "en";
  const { createBusinessSchema, vm } = createBusinessValidationSchemas(language);

  try {
    createBusinessSchema.parse(req.body);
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
 * Validate update business request
 */
export const updateBusinessValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = (req as any).getLanguage?.() || "en";
  const { updateBusinessSchema, vm } = createBusinessValidationSchemas(language);

  try {
    updateBusinessSchema.parse(req.body);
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
 * Validate delete businesses request
 */
export const deleteBusinessValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = (req as any).getLanguage?.() || "en";
  const { deleteBusinessSchema, vm } = createBusinessValidationSchemas(language);

  try {
    deleteBusinessSchema.parse(req.body);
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
