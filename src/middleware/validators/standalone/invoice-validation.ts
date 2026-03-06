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

  // Create invoice schema (business_id comes from middleware, not request body)
  const createInvoiceSchema = z.object({
    customer_id: z.string().min(1, vm.id.required()),
    invoice_type: z.enum(["STANDARD", "PROFORMA", "CREDIT_NOTE"]).optional(),
    due_date: z.string().optional(),
    notes: z.string().max(2000, vm.general.maxLength(2000)).optional().nullable(),
    internal_notes: z.string().max(2000, vm.general.maxLength(2000)).optional().nullable(),
    payment_terms: z.string().max(500, vm.general.maxLength(500)).optional().nullable(),
    line_items: z.array(lineItemSchema).min(1, "At least one line item is required"),
  });

  // Update invoice schema (business_id comes from middleware, not request body)
  const updateInvoiceSchema = z.object({
    customer_id: z.string().optional(),
    due_date: z.string().optional(),
    notes: z.string().max(2000, vm.general.maxLength(2000)).optional().nullable(),
    internal_notes: z.string().max(2000, vm.general.maxLength(2000)).optional().nullable(),
    payment_terms: z.string().max(500, vm.general.maxLength(500)).optional().nullable(),
    line_items: z.array(lineItemSchema).min(1, "At least one line item is required").optional(),
  });

  // Send invoice schema (business_id comes from middleware, not request body)
  const sendInvoiceSchema = z.object({
    email: z.string().email("Invalid email address").optional(),
  });

  // Mark paid schema (business_id comes from middleware, not request body)
  const markPaidSchema = z.object({
    payment_method: z.string().max(50).optional(),
    payment_reference: z.string().max(100).optional(),
    amount: z.number().min(0.01).optional(),
  });

  // Void invoice schema (business_id comes from middleware, not request body)
  const voidInvoiceSchema = z.object({
    reason: z.string().max(500, vm.general.maxLength(500)).optional(),
  });

  // Delete invoices schema (business_id comes from middleware, not request body)
  const deleteInvoicesSchema = z.object({
    ids: z.array(z.string().min(1, vm.id.required())).min(1, vm.id.arrayRequired()),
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
