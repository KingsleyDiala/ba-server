import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "@/utils/validation-translation-helper.js";

// Coverage categories enum from schema
const CoverageCategory = z.enum([
  "THEORY",
  "PRACTICE",
  "SPECIAL_TRIP",
  "FEE",
  "EXAM",
  "MATERIAL",
  "ALL",
]);

// Create Zod schemas with dynamic translation
function createInvoiceLifecycleSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  const voidInvoiceSchema = z
    .object({
      reason: z
        .string({ required_error: vm.general.required("reason") })
        .min(1, vm.general.required("reason"))
        .max(500, vm.general.maxLength(500)),
    })
    .strict();

  const lineItemSchema = z.object({
    description: z
      .string({ required_error: vm.general.required("description") })
      .min(1, vm.general.required("description"))
      .max(500, vm.general.maxLength(500)),
    quantity: z
      .number({ required_error: vm.general.required("quantity") })
      .int(vm.general.numericRequired()),
    unit_price: z
      .number({ required_error: vm.general.required("unit_price") })
      .positive(vm.payment.amountPositive()),
    tax_rate: z.number().min(0).max(1).optional(),
    category: CoverageCategory.optional(),
  });

  const createCreditNoteSchema = z
    .object({
      reason: z
        .string({ required_error: vm.general.required("reason") })
        .min(1, vm.general.required("reason"))
        .max(500, vm.general.maxLength(500)),
      line_items: z.array(lineItemSchema).optional(),
    })
    .strict();

  return { voidInvoiceSchema, createCreditNoteSchema, vm };
}

// Void invoice validator
const voidInvoiceValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { voidInvoiceSchema } = createInvoiceLifecycleSchemas(language);

      voidInvoiceSchema.parse(req.body);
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

// Create credit note validator
const createCreditNoteValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { createCreditNoteSchema } = createInvoiceLifecycleSchemas(language);

      createCreditNoteSchema.parse(req.body);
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

export { voidInvoiceValidatorMiddleware, createCreditNoteValidatorMiddleware };
