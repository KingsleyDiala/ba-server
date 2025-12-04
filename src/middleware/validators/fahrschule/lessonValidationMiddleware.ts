import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "../../../utils/validation-translation-helper.js";

// Create lesson validation schemas with dynamic translation
function createLessonValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // Create lesson schema
  const lessonSchema = z.object({
    training_course_id: z.string().min(1, vm.id.required()).max(36, vm.id.invalidFormat()),
    start: z.string().datetime(vm.date.invalid()),
    end: z.string().datetime(vm.date.invalid()),
    instructor_id: z.string().min(1, vm.id.required()).max(36, vm.id.invalidFormat()),
    chapter_id: z.array(z.string().min(1, vm.id.required())).min(1, vm.id.arrayRequired()),
    description: z.string().max(2000, vm.general.maxLength(2000)).optional(),
    students_id: z.array(z.string().min(1, vm.id.required())).optional(),
    status: z.string().max(50, vm.general.maxLength(50)).optional(),
  });

  // Edit lesson schema (all fields optional)
  const editLessonSchema = lessonSchema.partial();

  // Delete lesson schema
  const deleteLessonSchema = z.object({
    ids: z.array(z.string().min(1, vm.id.required())).min(1, vm.id.arrayRequired()),
  });

  return {
    lessonSchema,
    editLessonSchema,
    deleteLessonSchema,
    vm,
  };
}

// Export validation middleware functions
export const createLessonValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { lessonSchema, vm } = createLessonValidationSchemas(language);

  try {
    lessonSchema.parse(req.body);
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

export const editLessonValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { editLessonSchema, vm } = createLessonValidationSchemas(language);

  try {
    editLessonSchema.parse(req.body);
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

export const deleteLessonValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { deleteLessonSchema, vm } = createLessonValidationSchemas(language);

  try {
    deleteLessonSchema.parse(req.body);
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
