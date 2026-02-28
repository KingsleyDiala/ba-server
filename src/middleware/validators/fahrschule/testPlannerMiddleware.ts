import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { ExamStatus, TrainingTestType } from "@/services/Types/index.js";
import { createValidationMessages } from "../../../utils/validation-translation-helper.js";

// Create Zod schemas with dynamic translation
function createTestPlannerSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  const createTestPlannerSchema = z.object({
    type: z.nativeEnum(TrainingTestType),
    status: z.nativeEnum(ExamStatus).optional(),
    test_center: z.string().min(6, vm.general.minLength(6)),
    date: z.string().refine(val => !isNaN(Date.parse(val)), {
      message: vm.date.validDateRequired(),
    }),
    seats_available: z.number().int().nonnegative(),
    seats_booked: z.number().int().nonnegative().optional(),
    classes: z.array(z.string()).min(1, vm.general.atLeastOneField()),
    notes: z.string().max(500, vm.general.maxLength(500)).optional(),
    branches: z.array(z.string()).optional(),
  });

  const updateTestPlannerSchema = createTestPlannerSchema.partial().extend({
    deleted_at: z
      .string()
      .nullable()
      .optional()
      .refine(val => !val || !isNaN(Date.parse(val)), {
        message: vm.date.invalid(),
      }),
    archived_at: z
      .string()
      .nullable()
      .optional()
      .refine(val => !val || !isNaN(Date.parse(val)), {
        message: vm.date.invalid(),
      }),
  });

  return {
    createTestPlannerSchema,
    updateTestPlannerSchema,
    vm,
  };
}

// Middleware
const createTestPlannerValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { createTestPlannerSchema } = createTestPlannerSchemas(language);

      req.body.seats_available = Number(req.body.seats_available);
      if (req.body.seats_booked !== undefined) {
        req.body.seats_booked = Number(req.body.seats_booked);
      }
      createTestPlannerSchema.parse(req.body);
      next();
    } catch (err) {
      if (err instanceof z.ZodError) {
        res.status(400).json({
          success: false,
          message: err.errors[0]?.message || "Validation failed",
          errors: err.errors,
        });
      } else {
        next(err);
      }
    }
  }
);

const updateTestPlannerValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { updateTestPlannerSchema } = createTestPlannerSchemas(language);

      if (req.body.seats_available !== undefined) {
        req.body.seats_available = Number(req.body.seats_available);
      }
      if (req.body.seats_booked !== undefined) {
        req.body.seats_booked = Number(req.body.seats_booked);
      }
      updateTestPlannerSchema.parse(req.body);
      next();
    } catch (err) {
      if (err instanceof z.ZodError) {
        res.status(400).json({
          success: false,
          message: err.errors[0]?.message || "Validation failed",
          errors: err.errors,
        });
      } else {
        next(err);
      }
    }
  }
);

export { createTestPlannerValidatorMiddleware, updateTestPlannerValidatorMiddleware };
