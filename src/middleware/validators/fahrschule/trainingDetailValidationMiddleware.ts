import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "@/utils/validation-translation-helper.js";

// Create Zod schemas with dynamic translation
function createTrainingDetailSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  const createTrainingDetailSchema = z.object({
    class_id: z.string().min(1, vm.id.required()),
    mandatory_hours: z.number().int(vm.general.numericRequired()),
    mins_per_hour: z.number().int(vm.general.numericRequired()),
    type: z.string().max(50, vm.general.maxLength(50)).optional(),
    duplicate_class_details: z.boolean(),
    duplicate_class_id: z.string().optional(),
  });

  const updateTrainingDetailSchema = createTrainingDetailSchema.partial().extend({
    deleted_at: z.string().datetime(vm.date.invalid()).optional(),
    archived_at: z.string().datetime(vm.date.invalid()).nullable().optional(),
  });

  const deleteTrainingDetailSchema = z.object({
    ids: z.array(z.string().min(1, vm.id.required())),
  });

  return {
    createTrainingDetailSchema,
    updateTrainingDetailSchema,
    deleteTrainingDetailSchema,
    vm,
  };
}

// Middleware
const createTrainingDetailValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    const language = req.getLanguage?.() || "en";
    const { createTrainingDetailSchema, vm } = createTrainingDetailSchemas(language);

    try {
      // Convert numeric and boolean fields if sent as string
      if (req.body.mandatory_hours !== undefined) {
        req.body.mandatory_hours = Number(req.body.mandatory_hours);
      }
      if (req.body.mins_per_hour !== undefined) {
        req.body.mins_per_hour = Number(req.body.mins_per_hour);
      }
      if (req.body.duplicate_class_details !== undefined) {
        req.body.duplicate_class_details =
          req.body.duplicate_class_details === "true" || req.body.duplicate_class_details === true;
      }

      createTrainingDetailSchema.parse(req.body);
      next();
    } catch (err) {
      if (err instanceof z.ZodError) {
        res.status(400).json({
          message: err.errors[0]?.message || vm.general.validationFailed(),
          errors: err.errors,
        });
      } else {
        next(err);
      }
    }
  }
);

const updateTrainingDetailValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    const language = req.getLanguage?.() || "en";
    const { updateTrainingDetailSchema, vm } = createTrainingDetailSchemas(language);

    try {
      if (req.body.mandatory_hours !== undefined) {
        req.body.mandatory_hours = Number(req.body.mandatory_hours);
      }
      if (req.body.mins_per_hour !== undefined) {
        req.body.mins_per_hour = Number(req.body.mins_per_hour);
      }
      if (req.body.duplicate_class_details !== undefined) {
        req.body.duplicate_class_details =
          req.body.duplicate_class_details === "true" || req.body.duplicate_class_details === true;
      }

      updateTrainingDetailSchema.parse(req.body);
      next();
    } catch (err) {
      if (err instanceof z.ZodError) {
        res.status(400).json({
          success: false,
          message: err.errors[0]?.message || vm.general.validationFailed(),
          errors: err.errors,
        });
      } else {
        next(err);
      }
    }
  }
);

const deleteTrainingDetailValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    const language = req.getLanguage?.() || "en";
    const { deleteTrainingDetailSchema, vm } = createTrainingDetailSchemas(language);

    try {
      deleteTrainingDetailSchema.parse(req.body);
      next();
    } catch (err) {
      if (err instanceof z.ZodError) {
        res.status(400).json({
          success: false,
          message: err.errors[0]?.message || vm.general.validationFailed(),
          errors: err.errors,
        });
      } else {
        next(err);
      }
    }
  }
);

export {
  createTrainingDetailValidatorMiddleware,
  updateTrainingDetailValidatorMiddleware,
  deleteTrainingDetailValidatorMiddleware,
};
