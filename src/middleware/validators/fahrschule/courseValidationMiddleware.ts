import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "../../../utils/validation-translation-helper.js";

// Create course validation schemas with dynamic translation
function createCourseValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // Lesson object schema for course lessons
  const lessonSchema = z.object({
    id: z.string().optional(),
    start: z.string().optional(),
    end: z.string().optional(),
    instructor_id: z.string().optional(),
    description: z.string().max(2000, vm.general.maxLength(2000)).optional(),
    chapter_id: z.array(z.string().min(1, vm.id.required())).optional(),
    students_id: z.array(z.string().min(1, vm.id.required())).optional(),
  });

  // Create course schema
  const courseSchema = z.object({
    name: z.string().min(1, vm.general.requiredField()).max(50, vm.name.maxLength(50)),
    branch_id: z.string().min(1, vm.id.required()).max(50, vm.general.maxLength(50)),
    description: z.string().max(2000, vm.general.maxLength(2000)).optional(),
    start_date: z.string().datetime(vm.date.invalid()),
    end_date: z.string().datetime(vm.date.invalid()),
    max_participants: z
      .number()
      .int(vm.general.numericRequired())
      .positive(vm.general.numericRequired()),
    classes: z.array(z.string().min(1, vm.id.required())).min(1, vm.id.arrayRequired()),
    students: z.array(z.string().min(1, vm.id.required())).min(1, vm.id.arrayRequired()),
    overbooking: z.boolean(),
    bookable_online: z.boolean(),
  });

  // Update course schema (all fields optional)
  const updateCourseSchema = courseSchema.partial().extend({
    deleted_at: z.string().datetime(vm.date.invalid()).optional(),
    archived_at: z.string().datetime(vm.date.invalid()).optional(),
    status: z.string().max(15, vm.general.maxLength(15)).optional(),
    lesson: lessonSchema.optional(),
  });

  // Delete course schema
  const deleteCourseSchema = z.object({
    ids: z.array(z.string().min(1, vm.id.required())).min(1, vm.id.arrayRequired()),
  });

  return {
    courseSchema,
    updateCourseSchema,
    deleteCourseSchema,
    vm,
  };
}

// Export validation middleware functions
export const createCourseValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { courseSchema, vm } = createCourseValidationSchemas(language);

  try {
    courseSchema.parse(req.body);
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

export const updateCourseValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { updateCourseSchema, vm } = createCourseValidationSchemas(language);

  try {
    updateCourseSchema.parse(req.body);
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

export const deleteCourseValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { deleteCourseSchema, vm } = createCourseValidationSchemas(language);

  try {
    deleteCourseSchema.parse(req.body);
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
