import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "../../../utils/validation-translation-helper.js";

// Create class validation schemas with dynamic translation
function createClassValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // Create class schema
  const classSchema = z.object({
    name: z.string().min(1, vm.general.requiredField()).max(25, vm.name.maxLength(25)),
    description: z.string().max(100, vm.general.maxLength(100)).optional().nullable(),
    category: z.string().min(1, vm.general.requiredField()).max(25, vm.general.maxLength(25)),
    is_active: z.boolean().optional(),
  });

  // Update class schema (all fields optional)
  const updateClassSchema = classSchema.partial().extend({
    deleted_at: z.string().datetime(vm.date.invalid()).optional().nullable(),
    archived_at: z.string().datetime(vm.date.invalid()).optional().nullable(),
  });

  // Delete class schema
  const deleteClassSchema = z.object({
    ids: z.array(z.string().min(1, vm.id.required())).min(1, vm.id.arrayRequired()),
  });

  return {
    classSchema,
    updateClassSchema,
    deleteClassSchema,
    vm,
  };
}

// Export validation middleware functions
export const createClassValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { classSchema, vm } = createClassValidationSchemas(language);

  try {
    classSchema.parse(req.body);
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

export const updateClassValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { updateClassSchema, vm } = createClassValidationSchemas(language);

  try {
    updateClassSchema.parse(req.body);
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

export const deleteClassValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { deleteClassSchema, vm } = createClassValidationSchemas(language);

  try {
    deleteClassSchema.parse(req.body);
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
