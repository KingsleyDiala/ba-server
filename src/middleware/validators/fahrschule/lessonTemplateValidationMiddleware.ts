import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "../../../utils/validation-translation-helper.js";

// Create lesson template validation schemas with dynamic translation
function createLessonTemplateValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // Create lesson template schema
  const lessonTemplateSchema = z.object({
    name: z.string().min(1, vm.general.requiredField()).max(200, vm.general.maxLength(200)),
    description: z.string().max(1000, vm.general.maxLength(1000)).optional().nullable(),
    duration_minutes: z
      .number()
      .int()
      .positive(vm.general.numericRequired())
      .max(600, "Duration cannot exceed 600 minutes"),
    chapter_ids: z.array(z.string().min(1, vm.id.required())).optional().nullable(),
    instructor_id: z.string().max(36, vm.id.invalidFormat()).optional().nullable(),
    branch_id: z.string().max(50, vm.id.invalidFormat()).optional().nullable(),
  });

  // Update lesson template schema (all fields optional)
  const updateLessonTemplateSchema = lessonTemplateSchema.partial();

  // Delete lesson template schema
  const deleteLessonTemplateSchema = z.object({
    id: z.string().min(1, vm.id.required()).max(36, vm.id.invalidFormat()),
  });

  return {
    lessonTemplateSchema,
    updateLessonTemplateSchema,
    deleteLessonTemplateSchema,
    vm,
  };
}

// Export validation middleware functions
export const createLessonTemplateValidatorMiddleware = expressAsyncHandler(
  async (req, res, next) => {
    const language = req.getLanguage?.() || "en";
    const { lessonTemplateSchema, vm } = createLessonTemplateValidationSchemas(language);

    try {
      lessonTemplateSchema.parse(req.body);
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
  }
);

export const updateLessonTemplateValidatorMiddleware = expressAsyncHandler(
  async (req, res, next) => {
    const language = req.getLanguage?.() || "en";
    const { updateLessonTemplateSchema, vm } = createLessonTemplateValidationSchemas(language);

    try {
      updateLessonTemplateSchema.parse(req.body);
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
  }
);
