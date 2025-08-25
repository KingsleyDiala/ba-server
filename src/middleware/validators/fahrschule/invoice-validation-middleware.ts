import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "@/utils/validation-translation-helper.js";

// Enums for InvoiceStatus and PaymentType
const InvoiceStatusEnum = z.enum([
  "PENDING",
  "PAID",
  "CANCELLED",
  "OVERDUE",
  // Add all possible statuses from your Prisma schema
]);
const PaymentTypeEnum = z.enum([
  "CASH",
  "CARD",
  "BANK_TRANSFER",
  // Add all possible payment types from your Prisma schema
]);

// Create Zod schemas with dynamic translation
function createInvoiceSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  const createInvoiceSchema = z
    .object({
      issue_date: z.string().datetime(vm.date.invalid()),
      due_date: z.string().datetime(vm.date.invalid()),
      student_id: z.string().nullable().optional(),
      benefactor_id: z.string().nullable().optional(),
      status: InvoiceStatusEnum,
      payment_type: PaymentTypeEnum,
      note: z.string().max(1000, vm.general.maxLength(1000)).nullable().optional(),
    })
    .strict();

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
