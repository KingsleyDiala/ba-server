import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "@/utils/validation-translation-helper.js";

// Payment method enum
const PaymentMethodEnum = z.enum(["CASH", "CARD", "BANK_TRANSFER", "ONLINE"]);

// Payment method entry (for split payments)
const paymentMethodEntrySchema = z.object({
  method: PaymentMethodEnum,
  amount: z
    .union([z.number(), z.string()])
    .transform(val => (typeof val === "string" ? parseFloat(val) : val))
    .refine(val => val > 0, "Amount must be positive"),
});

// Calculation data (for cash payments)
const calculationDataSchema = z
  .object({
    amountGiven: z
      .union([z.number(), z.string()])
      .transform(val => (typeof val === "string" ? parseFloat(val) : val))
      .optional(),
    changeDue: z
      .union([z.number(), z.string()])
      .transform(val => (typeof val === "string" ? parseFloat(val) : val))
      .optional(),
    denominationBreakdown: z.record(z.number()).optional(),
  })
  .optional();

// Create Zod schemas with dynamic translation
function createPaymentCollectionSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // Process payment schema (main wizard submission)
  const processPaymentSchema = z.object({
    payerType: z.enum(["student", "benefactor"], {
      errorMap: () => ({ message: "Payer type must be 'student' or 'benefactor'" }),
    }),
    payerId: z.string().min(1, vm.id.required()),
    invoiceIds: z.array(z.string().min(1)).optional(), // Optional for advance payments
    applyCredit: z.boolean().default(true),
    paymentMethods: z
      .array(paymentMethodEntrySchema)
      .min(0) // Can be empty if using credit only
      .optional()
      .default([]),
    isAdvancePayment: z.boolean().default(false),
    advancePaymentAmount: z
      .union([z.number(), z.string()])
      .transform(val => (typeof val === "string" ? parseFloat(val) : val))
      .optional(),
    calculationData: calculationDataSchema,
    notes: z.string().max(500, vm.general.maxLength(500)).nullable().optional(),
    couponCode: z.string().min(1).max(50).optional(),
    couponDiscountAmount: z
      .union([z.number(), z.string()])
      .transform(val => (typeof val === "string" ? parseFloat(val) : val))
      .refine(val => val >= 0, "Discount amount must be non-negative")
      .optional(),
  });

  // Void payment schema
  const voidPaymentSchema = z.object({
    reason: z.string().min(3, vm.general.minLength(3)).max(500, vm.general.maxLength(500)),
  });

  // Payer info params validation
  const payerInfoParamsSchema = z.object({
    type: z.enum(["student", "benefactor"], {
      errorMap: () => ({ message: "Type must be 'student' or 'benefactor'" }),
    }),
    id: z.string().min(1, vm.id.required()),
  });

  return {
    processPaymentSchema,
    voidPaymentSchema,
    payerInfoParamsSchema,
    vm,
  };
}

// Process payment validator
export const processPaymentValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { processPaymentSchema } = createPaymentCollectionSchemas(language);

      processPaymentSchema.parse(req.body);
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

// Void payment validator
export const voidPaymentValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { voidPaymentSchema } = createPaymentCollectionSchemas(language);

      voidPaymentSchema.parse(req.body);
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

// Get payer info validator (validates route params)
export const getPayerInfoValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { payerInfoParamsSchema } = createPaymentCollectionSchemas(language);

      payerInfoParamsSchema.parse(req.params);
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
