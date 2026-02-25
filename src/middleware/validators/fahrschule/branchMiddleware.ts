import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "../../../utils/validation-translation-helper.js";

// Create branch validation schemas with dynamic translation
function createBranchValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // Create branch schema
  const branchSchema = z.object({
    name: z.string().min(1, vm.general.requiredField()).max(100, vm.name.maxLength(100)),
    address: z.string().min(1, vm.general.requiredField()).max(80, vm.general.maxLength(80)),
    postcode: z.string().min(1, vm.general.requiredField()).max(10, vm.general.maxLength(10)),
    city: z.string().min(1, vm.general.requiredField()).max(30, vm.general.maxLength(30)),
    country: z.string().min(1, vm.general.requiredField()).max(30, vm.general.maxLength(30)),
    email: z
      .string()
      .email(vm.email.invalid())
      .max(80, vm.general.maxLength(80))
      .optional()
      .or(z.literal("")),
    phone: z.string().max(80, vm.general.maxLength(80)).optional().or(z.literal("")),
    owner_name: z.string().max(200, vm.general.maxLength(200)).optional().or(z.literal("")),
    is_active: z.boolean(),
  });

  // Update branch schema (all fields optional)
  const updateBranchSchema = branchSchema.partial().extend({
    deleted_at: z.string().datetime(vm.date.invalid()).optional(),
    archived_at: z.string().datetime(vm.date.invalid()).optional(),
  });

  // Delete branch schema
  const deleteBranchSchema = z.object({
    ids: z.array(z.string().min(1, vm.id.required())).min(1, vm.id.arrayRequired()),
  });

  return {
    branchSchema,
    updateBranchSchema,
    deleteBranchSchema,
    vm,
  };
}

// Export validation middleware functions
export const createBranchValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { branchSchema, vm } = createBranchValidationSchemas(language);

  try {
    branchSchema.parse(req.body);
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

export const updateBranchValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { updateBranchSchema, vm } = createBranchValidationSchemas(language);

  try {
    updateBranchSchema.parse(req.body);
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

export const deleteBranchValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { deleteBranchSchema, vm } = createBranchValidationSchemas(language);

  try {
    deleteBranchSchema.parse(req.body);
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
