import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "@/utils/validation-translation-helper.js";

// Create Zod schemas with dynamic translation
function createPaymentSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  const topUpSchema = z
    .object({
      amount: z
        .number({ required_error: vm.general.required("amount") })
        .positive(vm.payment.amountPositive()),
      description: z.string().max(500, vm.general.maxLength(500)).optional(),
      gateway_provider: z.string().max(50).optional(),
      gateway_reference: z.string().max(100).optional(),
    })
    .strict();

  const deductionSchema = z
    .object({
      amount: z
        .number({ required_error: vm.general.required("amount") })
        .positive(vm.payment.amountPositive()),
      description: z.string().max(500).optional(),
      invoice_id: z.string().optional(),
    })
    .strict();

  const refundSchema = z
    .object({
      amount: z
        .number({ required_error: vm.general.required("amount") })
        .positive(vm.payment.amountPositive()),
      reason: z.string().max(500).optional(),
    })
    .strict();

  const invoicePaymentSchema = z
    .object({
      amount: z
        .number({ required_error: vm.general.required("amount") })
        .positive(vm.payment.amountPositive()),
      gateway_provider: z.string().max(50).optional(),
      gateway_reference: z.string().max(100).optional(),
    })
    .strict();

  return {
    topUpSchema,
    deductionSchema,
    refundSchema,
    invoicePaymentSchema,
    vm,
  };
}

// Middleware
const topUpValidatorMiddleware = expressAsyncHandler(async (req: any, res: any, next: any) => {
  try {
    const language = req.getLanguage?.() || "en";
    const { topUpSchema } = createPaymentSchemas(language);

    topUpSchema.parse(req.body);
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
});

const deductionValidatorMiddleware = expressAsyncHandler(async (req: any, res: any, next: any) => {
  try {
    const language = req.getLanguage?.() || "en";
    const { deductionSchema } = createPaymentSchemas(language);

    deductionSchema.parse(req.body);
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
});

const refundValidatorMiddleware = expressAsyncHandler(async (req: any, res: any, next: any) => {
  try {
    const language = req.getLanguage?.() || "en";
    const { refundSchema } = createPaymentSchemas(language);

    refundSchema.parse(req.body);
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
});

const invoicePaymentValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { invoicePaymentSchema } = createPaymentSchemas(language);

      invoicePaymentSchema.parse(req.body);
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

export {
  topUpValidatorMiddleware,
  deductionValidatorMiddleware,
  refundValidatorMiddleware,
  invoicePaymentValidatorMiddleware,
};
