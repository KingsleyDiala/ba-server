import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "../../../utils/validation-translation-helper.js";
import { CreditTransactionType } from "@prisma/client";

// Create credit transaction validation schemas with dynamic translation
function createCreditTransactionValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // Create credit transaction schema
  const creditTransactionSchema = z.object({
    student_id: z.string().optional(),
    benefactor_id: z.string().optional(),
    amount: z.number().positive(vm.general.numericRequired()),
    type: z.nativeEnum(CreditTransactionType),
    description: z
      .string()
      .min(1, vm.general.requiredField())
      .max(500, vm.description.maxLength(500)),
    appointment_id: z.string().optional(),
    payment_method_id: z.string().min(1, vm.payment.paymentMethodRequired()),
    invoice_id: z.string().optional(),
    email_invoice: z.boolean(),
    date: z.string().datetime(vm.date.invalid()),
  });

  // Update credit transaction schema (all fields optional)
  const updateCreditTransactionSchema = creditTransactionSchema.partial().extend({
    deleted_at: z.string().datetime(vm.date.invalid()).optional(),
    archived_at: z.string().datetime(vm.date.invalid()).optional(),
  });

  // Delete credit transaction schema
  const deleteCreditTransactionSchema = z.object({
    ids: z.array(z.string().min(1, vm.id.required())).min(1, vm.id.arrayRequired()),
  });

  return {
    creditTransactionSchema,
    updateCreditTransactionSchema,
    deleteCreditTransactionSchema,
    vm,
  };
}

// Export validation middleware functions
export const createCreditTransactionValidatorMiddleware = expressAsyncHandler(
  async (req, res, next) => {
    const language = req.getLanguage?.() || "en";
    const { creditTransactionSchema, vm } = createCreditTransactionValidationSchemas(language);

    try {
      creditTransactionSchema.parse(req.body);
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

export const updateCreditTransactionValidatorMiddleware = expressAsyncHandler(
  async (req, res, next) => {
    const language = req.getLanguage?.() || "en";
    const { updateCreditTransactionSchema, vm } =
      createCreditTransactionValidationSchemas(language);

    try {
      updateCreditTransactionSchema.parse(req.body);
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

export const deleteCreditTransactionValidatorMiddleware = expressAsyncHandler(
  async (req, res, next) => {
    const language = req.getLanguage?.() || "en";
    const { deleteCreditTransactionSchema, vm } =
      createCreditTransactionValidationSchemas(language);

    try {
      deleteCreditTransactionSchema.parse(req.body);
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
