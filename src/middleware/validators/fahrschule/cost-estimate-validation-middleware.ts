import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "@/utils/validation-translation-helper.js";

// =============================================================================
// Enums
// =============================================================================

const CostEstimateTypeEnum = z.enum(["STUDENT", "CUSTOM"]);
const DiscountTypeEnum = z.enum(["PERCENTAGE", "FIXED"]);
const CategoryEnum = z.enum([
  "FEE",
  "THEORY",
  "PRACTICE",
  "SPECIAL_TRIP",
  "EXAM",
  "MATERIAL",
  "OTHER",
]);

// =============================================================================
// Schemas
// =============================================================================

/**
 * Line item schema for cost estimate
 */
const lineItemSchema = z.object({
  description: z.string().min(1, "Description is required"),
  quantity: z
    .union([z.number(), z.string()])
    .transform(val => (typeof val === "string" ? parseFloat(val) : val))
    .refine(val => val > 0, "Quantity must be positive"),
  unit_price: z
    .union([z.number(), z.string()])
    .transform(val => (typeof val === "string" ? parseFloat(val) : val))
    .refine(val => val >= 0, "Unit price must be non-negative"),
  total: z
    .union([z.number(), z.string()])
    .transform(val => (typeof val === "string" ? parseFloat(val) : val))
    .refine(val => val >= 0, "Total must be non-negative"),
  category: CategoryEnum.optional(),
  tax_rate: z
    .union([z.number(), z.string()])
    .optional()
    .transform(val =>
      val === undefined ? undefined : typeof val === "string" ? parseFloat(val) : val
    ),
});

/**
 * Create Zod schemas with dynamic translation
 */
function createCostEstimateSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  const createCostEstimateSchema = z.object({
    type: CostEstimateTypeEnum,
    student_id: z.string().nullable().optional(),
    recipient_name: z.string().min(1, vm.general.required()),
    recipient_email: z.string().email(vm.email.invalid()).nullable().optional(),
    recipient_phone: z.string().nullable().optional(),
    recipient_address: z.string().nullable().optional(),
    recipient_city: z.string().nullable().optional(),
    recipient_postcode: z.string().nullable().optional(),
    class_id: z.string().min(1, vm.id.required()),
    price_list_id: z.string().min(1, vm.id.required()),
    line_items: z.array(lineItemSchema).min(1, "At least one line item is required"),
    discount_type: DiscountTypeEnum.nullable().optional(),
    discount_value: z
      .union([z.number(), z.string()])
      .nullable()
      .optional()
      .transform(val =>
        val === null || val === undefined ? null : typeof val === "string" ? parseFloat(val) : val
      ),
    notes: z.string().max(2000, vm.general.maxLength(2000)).nullable().optional(),
    valid_days: z
      .union([z.number(), z.string()])
      .optional()
      .transform(val =>
        val === undefined ? undefined : typeof val === "string" ? parseInt(val, 10) : val
      )
      .refine(val => val === undefined || val > 0, "Valid days must be positive"),
  });

  const updateCostEstimateSchema = z.object({
    recipient_name: z.string().min(1, vm.general.required()).optional(),
    recipient_email: z.string().email(vm.email.invalid()).nullable().optional(),
    recipient_phone: z.string().nullable().optional(),
    recipient_address: z.string().nullable().optional(),
    recipient_city: z.string().nullable().optional(),
    recipient_postcode: z.string().nullable().optional(),
    line_items: z.array(lineItemSchema).min(1, "At least one line item is required").optional(),
    discount_type: DiscountTypeEnum.nullable().optional(),
    discount_value: z
      .union([z.number(), z.string()])
      .nullable()
      .optional()
      .transform(val =>
        val === null || val === undefined ? null : typeof val === "string" ? parseFloat(val) : val
      ),
    notes: z.string().max(2000, vm.general.maxLength(2000)).nullable().optional(),
  });

  const sendEmailSchema = z.object({
    email: z.string().email(vm.email.invalid()),
    message: z.string().max(2000, vm.general.maxLength(2000)).optional(),
  });

  return {
    createCostEstimateSchema,
    updateCostEstimateSchema,
    sendEmailSchema,
    vm,
  };
}

// =============================================================================
// Middleware
// =============================================================================

/**
 * Validate create cost estimate request body
 */
export const validateCreateCostEstimate = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { createCostEstimateSchema } = createCostEstimateSchemas(language);

      req.body = createCostEstimateSchema.parse(req.body);
      next();
    } catch (err) {
      if (err instanceof z.ZodError) {
        res.status(400).json({
          success: false,
          message: err.errors[0]?.message || "Validation failed",
          errors: err.errors.map(e => ({
            field: e.path.join("."),
            message: e.message,
            code: e.code,
          })),
        });
      } else {
        next(err);
      }
    }
  }
);

/**
 * Validate update cost estimate request body
 */
export const validateUpdateCostEstimate = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { updateCostEstimateSchema } = createCostEstimateSchemas(language);

      req.body = updateCostEstimateSchema.parse(req.body);
      next();
    } catch (err) {
      if (err instanceof z.ZodError) {
        res.status(400).json({
          success: false,
          message: err.errors[0]?.message || "Validation failed",
          errors: err.errors.map(e => ({
            field: e.path.join("."),
            message: e.message,
            code: e.code,
          })),
        });
      } else {
        next(err);
      }
    }
  }
);

/**
 * Validate send email request body
 */
export const validateSendEmail = expressAsyncHandler(async (req: any, res: any, next: any) => {
  try {
    const language = req.getLanguage?.() || "en";
    const { sendEmailSchema } = createCostEstimateSchemas(language);

    req.body = sendEmailSchema.parse(req.body);
    next();
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: err.errors[0]?.message || "Validation failed",
        errors: err.errors.map(e => ({
          field: e.path.join("."),
          message: e.message,
          code: e.code,
        })),
      });
    } else {
      next(err);
    }
  }
});

export default {
  validateCreateCostEstimate,
  validateUpdateCostEstimate,
  validateSendEmail,
};
