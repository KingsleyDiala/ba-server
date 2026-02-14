import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "@/utils/validation-translation-helper.js";

/**
 * Create validation schemas for customer operations
 */
function createCustomerValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // Create schema
  const createCustomerSchema = z.object({
    business_id: z.string().min(1, vm.id.required()),
    customer_type: z.enum(["INDIVIDUAL", "COMPANY"]).optional(),
    name: z.string().min(1, vm.general.requiredField()).max(200, vm.general.maxLength(200)),
    email: z.string().email(vm.email.invalid()),
    phone: z.string().max(30, vm.phone.maxLength(30)).optional().nullable(),
    address: z.string().max(200, vm.general.maxLength(200)).optional().nullable(),
    city: z.string().max(100, vm.general.maxLength(100)).optional().nullable(),
    postcode: z.string().max(20, vm.general.maxLength(20)).optional().nullable(),
    country: z.string().max(100, vm.general.maxLength(100)).optional().nullable(),
    contact_person: z.string().max(200, vm.general.maxLength(200)).optional().nullable(),
    vat_number: z.string().max(50, vm.general.maxLength(50)).optional().nullable(),
    notes: z.string().max(5000, vm.general.maxLength(5000)).optional().nullable(),
    credit_limit: z.number().min(0).optional().nullable(),
  });

  // Update schema - all fields optional except business_id is not allowed
  const updateCustomerSchema = createCustomerSchema
    .omit({ business_id: true })
    .partial()
    .extend({
      status: z.enum(["ACTIVE", "INACTIVE", "BLOCKED"]).optional(),
    });

  // Delete schema
  const deleteCustomerSchema = z.object({
    ids: z.array(z.string().min(1, vm.id.required())).min(1, vm.id.arrayRequired()),
  });

  // Import schema
  const importCustomerSchema = z.object({
    business_id: z.string().min(1, vm.id.required()),
    source: z.enum(["FS_MANAGER_STUDENT", "FS_MANAGER_BENEFACTOR"]),
    source_entity_id: z.string().min(1, vm.id.required()),
  });

  return {
    createCustomerSchema,
    updateCustomerSchema,
    deleteCustomerSchema,
    importCustomerSchema,
    vm,
  };
}

/**
 * Validate create customer request
 */
export const createCustomerValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = (req as any).getLanguage?.() || "en";
  const { createCustomerSchema, vm } = createCustomerValidationSchemas(language);

  try {
    createCustomerSchema.parse(req.body);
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
 * Validate update customer request
 */
export const updateCustomerValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = (req as any).getLanguage?.() || "en";
  const { updateCustomerSchema, vm } = createCustomerValidationSchemas(language);

  try {
    updateCustomerSchema.parse(req.body);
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
 * Validate delete customers request
 */
export const deleteCustomerValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = (req as any).getLanguage?.() || "en";
  const { deleteCustomerSchema, vm } = createCustomerValidationSchemas(language);

  try {
    deleteCustomerSchema.parse(req.body);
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
 * Validate import customer request
 */
export const importCustomerValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = (req as any).getLanguage?.() || "en";
  const { importCustomerSchema, vm } = createCustomerValidationSchemas(language);

  try {
    importCustomerSchema.parse(req.body);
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
