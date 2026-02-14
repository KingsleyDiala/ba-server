import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "@/utils/validation-translation-helper.js";

// Discount type enum
const DiscountTypeEnum = z.enum(["PERCENTAGE", "FIXED_AMOUNT"]);

// Coverage category enum for applicable_categories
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
function createCouponSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  const createCouponSchema = z
    .object({
      code: z
        .string({ required_error: vm.general.required("code") })
        .min(3, vm.general.minLength(3))
        .max(50, vm.general.maxLength(50)),
      name: z
        .string({ required_error: vm.general.required("name") })
        .min(1, vm.general.required("name"))
        .max(100, vm.general.maxLength(100)),
      description: z.string().max(500, vm.general.maxLength(500)).optional(),
      discount_type: DiscountTypeEnum,
      discount_value: z
        .number({ required_error: vm.general.required("discount_value") })
        .positive(vm.payment.amountPositive()),
      max_discount_amount: z.number().positive().optional(),
      min_purchase_amount: z.number().nonnegative().optional(),
      valid_from: z.string().datetime().optional(),
      valid_until: z.string().datetime().optional(),
      max_uses: z.number().int().positive().optional(),
      max_uses_per_student: z.number().int().positive().optional(),
      applicable_categories: z.array(CoverageCategoryEnum).optional(),
      is_active: z.boolean().default(true),
    })
    .strict();

  const updateCouponSchema = createCouponSchema.partial().strict();

  const validateCouponSchema = z
    .object({
      code: z.string({ required_error: vm.general.required("code") }),
      student_id: z.string({ required_error: vm.general.required("student_id") }),
      purchase_amount: z.number().nonnegative().optional(),
      category: CoverageCategoryEnum.optional(),
    })
    .strict();

  const redeemCouponSchema = z
    .object({
      coupon_id: z.string({ required_error: vm.general.required("coupon_id") }),
      student_id: z.string({ required_error: vm.general.required("student_id") }),
      transaction_id: z.string({ required_error: vm.general.required("transaction_id") }),
      discount_applied: z
        .number({ required_error: vm.general.required("discount_applied") })
        .nonnegative(),
    })
    .strict();

  return {
    createCouponSchema,
    updateCouponSchema,
    validateCouponSchema,
    redeemCouponSchema,
    vm,
  };
}

// Middleware
const createCouponValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { createCouponSchema } = createCouponSchemas(language);

      createCouponSchema.parse(req.body);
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

const updateCouponValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { updateCouponSchema } = createCouponSchemas(language);

      updateCouponSchema.parse(req.body);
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

const validateCouponValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { validateCouponSchema } = createCouponSchemas(language);

      validateCouponSchema.parse(req.body);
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

const redeemCouponValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { redeemCouponSchema } = createCouponSchemas(language);

      redeemCouponSchema.parse(req.body);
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
  createCouponValidatorMiddleware,
  updateCouponValidatorMiddleware,
  validateCouponValidatorMiddleware,
  redeemCouponValidatorMiddleware,
};
