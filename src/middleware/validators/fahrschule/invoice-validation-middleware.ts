import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "@/utils/validation-translation-helper.js";

// Enums for PaymentType, InvoiceType, and CoverageCategory
const PaymentTypeEnum = z.enum(["CREDIT", "STANDARD"]);

const InvoiceTypeEnum = z.enum([
  "SERVICE",
  "ADVANCE_PAYMENT",
  "CREDIT_NOTE",
  "STATEMENT",
  "REGISTRATION",
  "RECEIPT",
]);

const CoverageCategoryEnum = z.enum([
  "THEORY",
  "PRACTICE",
  "SPECIAL_TRIP",
  "FEE",
  "EXAM",
  "MATERIAL",
  "ALL",
]);

// Line item schema for invoice creation
const lineItemSchema = z.object({
  description: z.string().min(1, "Description is required"),
  quantity: z.number().positive("Quantity must be positive"),
  unit_price: z
    .union([z.number(), z.string()])
    .transform(val => (typeof val === "string" ? parseFloat(val) : val)),
  tax_rate: z
    .union([z.number(), z.string()])
    .optional()
    .transform(val =>
      val === undefined ? undefined : typeof val === "string" ? parseFloat(val) : val
    ),
  category: CoverageCategoryEnum.optional(),
});

// Create Zod schemas with dynamic translation
function createInvoiceSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  const createInvoiceSchema = z.object({
    student_id: z.string().min(1, vm.id.required()),
    benefactor_id: z.string().nullable().optional(),
    invoice_type: InvoiceTypeEnum.optional(),
    issue_date: z.string().datetime(vm.date.invalid()).optional(),
    due_date: z.string().datetime(vm.date.invalid()).optional(),
    payment_type: PaymentTypeEnum.optional(),
    notes: z.string().max(1000, vm.general.maxLength(1000)).nullable().optional(),
    line_items: z.array(lineItemSchema).min(1, "At least one line item is required"),
  });

  const updateInvoiceSchema = createInvoiceSchema
    .partial()
    .extend({
      id: z.string().min(1, vm.id.required()),
      archived_at: z.string().datetime(vm.date.invalid()).nullable().optional(),
      deleted_at: z.string().datetime(vm.date.invalid()).nullable().optional(),
      updated_at: z.string().datetime(vm.date.invalid()).optional(),
      invoice_number: z.number().optional(),
    })
    .strict();

  const deleteInvoiceSchema = z
    .object({
      ids: z.array(z.string().min(1, vm.id.required())),
    })
    .strict();

  return {
    createInvoiceSchema,
    updateInvoiceSchema,
    deleteInvoiceSchema,
    vm,
  };
}

// Middleware
const createInvoiceValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { createInvoiceSchema } = createInvoiceSchemas(language);

      createInvoiceSchema.parse(req.body);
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

const updateInvoiceValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { updateInvoiceSchema } = createInvoiceSchemas(language);

      updateInvoiceSchema.parse(req.body);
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

const deleteInvoiceValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { deleteInvoiceSchema } = createInvoiceSchemas(language);

      deleteInvoiceSchema.parse(req.body);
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
  createInvoiceValidatorMiddleware,
  updateInvoiceValidatorMiddleware,
  deleteInvoiceValidatorMiddleware,
};
