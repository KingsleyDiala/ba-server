import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "@/utils/validation-translation-helper.js";

// Coverage category enum
const CoverageCategoryEnum = z.enum([
  "THEORY",
  "PRACTICE",
  "SPECIAL_TRIP",
  "FEE",
  "EXAM",
  "MATERIAL",
  "ALL",
]);

// Create Zod schemas with dynamic translation
function createLineItemSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  const createLineItemSchema = z
    .object({
      description: z
        .string({ required_error: vm.general.required("description") })
        .min(1, vm.general.required("description"))
        .max(500, vm.general.maxLength(500)),
      quantity: z
        .number({ required_error: vm.general.required("quantity") })
        .int()
        .positive(vm.general.positiveNumber("quantity")),
      unit_price: z
        .number({ required_error: vm.general.required("unit_price") })
        .nonnegative(vm.payment.amountPositive()),
      tax_rate: z.number().min(0).max(100).optional(),
      category: CoverageCategoryEnum.optional(),
      price_list_item_id: z.string().optional(),
      lesson_attendance_id: z.string().optional(),
      benefactor_coverage: z.number().nonnegative().optional(),
      benefactor_id: z.string().optional(),
    })
    .strict();

  const updateLineItemSchema = createLineItemSchema.partial().strict();

  return {
    createLineItemSchema,
    updateLineItemSchema,
    vm,
  };
}

// Middleware
const createLineItemValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { createLineItemSchema } = createLineItemSchemas(language);

      createLineItemSchema.parse(req.body);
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

const updateLineItemValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { updateLineItemSchema } = createLineItemSchemas(language);

      updateLineItemSchema.parse(req.body);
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

export { createLineItemValidatorMiddleware, updateLineItemValidatorMiddleware };
