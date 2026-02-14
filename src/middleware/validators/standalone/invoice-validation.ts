import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "@/utils/validation-translation-helper.js";

/**
 * Create validation schemas for invoice operations
 */
function createInvoiceValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // Line item schema
  const lineItemSchema = z.object({
    product_id: z.string().optional().nullable(),
    description: z.string().max(500, vm.general.maxLength(500)).optional().nullable(),
    quantity: z.number().min(0.01, vm.general.positiveNumber()),
    unit_price: z.number().min(0, vm.general.positiveNumber()),
    tax_rate: z.number().min(0).max(1).optional(),
    discount_percent: z.number().min(0).max(100).optional(),
  });

  // Create invoice schema
  const createInvoiceSchema = z.object({
    business_id: z.string().min(1, vm.id.required()),
    customer_id: z.string().min(1, vm.id.required()),
    invoice_type: z.enum(["STANDARD", "PROFORMA", "CREDIT_NOTE"]).optional(),
    due_date: z.string().optional(),
    notes: z.string().max(2000, vm.general.maxLength(2000)).optional().nullable(),
    internal_notes: z.string().max(2000, vm.general.maxLength(2000)).optional().nullable(),
    payment_terms: z.string().max(500, vm.general.maxLength(500)).optional().nullable(),
    line_items: z.array(lineItemSchema).min(1, "At least one line item is required"),
  });

  // Update invoice schema
  const updateInvoiceSchema = z.object({
    business_id: z.string().min(1, vm.id.required()),
    customer_id: z.string().optional(),
    due_date: z.string().optional(),
    notes: z.string().max(2000, vm.general.maxLength(2000)).optional().nullable(),
    internal_notes: z.string().max(2000, vm.general.maxLength(2000)).optional().nullable(),
    payment_terms: z.string().max(500, vm.general.maxLength(500)).optional().nullable(),
    line_items: z.array(lineItemSchema).min(1, "At least one line item is required").optional(),
  });

  // Send invoice schema
  const sendInvoiceSchema = z.object({
    business_id: z.string().min(1, vm.id.required()),
    email: z.string().email("Invalid email address").optional(),
  });

  // Mark paid schema
  const markPaidSchema = z.object({
    business_id: z.string().min(1, vm.id.required()),
    payment_method: z.string().max(50).optional(),
    payment_reference: z.string().max(100).optional(),
    amount: z.number().min(0.01).optional(),
  });

  // Void invoice schema
  const voidInvoiceSchema = z.object({
    business_id: z.string().min(1, vm.id.required()),
    reason: z.string().max(500, vm.general.maxLength(500)).optional(),
  });

  // Delete invoices schema
  const deleteInvoicesSchema = z.object({
    ids: z.array(z.string().min(1, vm.id.required())).min(1, vm.id.arrayRequired()),
    business_id: z.string().min(1, vm.id.required()),
  });

  return {
    createInvoiceSchema,
    updateInvoiceSchema,
    sendInvoiceSchema,
    markPaidSchema,
    voidInvoiceSchema,
    deleteInvoicesSchema,
    vm,
  };
}

/**
 * Validate create invoice request
 */
export const createInvoiceValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = (req as any).getLanguage?.() || "en";
  const { createInvoiceSchema, vm } = createInvoiceValidationSchemas(language);

  try {
    createInvoiceSchema.parse(req.body);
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

/**
 * Validate update invoice request
 */
export const updateInvoiceValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = (req as any).getLanguage?.() || "en";
  const { updateInvoiceSchema, vm } = createInvoiceValidationSchemas(language);

  try {
    updateInvoiceSchema.parse(req.body);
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

/**
 * Validate send invoice request
 */
export const sendInvoiceValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = (req as any).getLanguage?.() || "en";
  const { sendInvoiceSchema, vm } = createInvoiceValidationSchemas(language);

  try {
    sendInvoiceSchema.parse(req.body);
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

/**
 * Validate mark paid request
 */
export const markPaidValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = (req as any).getLanguage?.() || "en";
  const { markPaidSchema, vm } = createInvoiceValidationSchemas(language);

  try {
    markPaidSchema.parse(req.body);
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

/**
 * Validate void invoice request
 */
export const voidInvoiceValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = (req as any).getLanguage?.() || "en";
  const { voidInvoiceSchema, vm } = createInvoiceValidationSchemas(language);

  try {
    voidInvoiceSchema.parse(req.body);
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

/**
 * Validate delete invoices request
 */
export const deleteInvoicesValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = (req as any).getLanguage?.() || "en";
  const { deleteInvoicesSchema, vm } = createInvoiceValidationSchemas(language);

  try {
    deleteInvoicesSchema.parse(req.body);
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
