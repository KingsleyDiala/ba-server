import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "@/utils/validation-translation-helper.js";

// Coverage type enum
const CoverageTypeEnum = z.enum(["FULL", "PERCENTAGE", "FIXED_AMOUNT", "CATEGORY_SPECIFIC"]);

// Coverage category enum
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
function createBenefactorConfigSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  const createBenefactorConfigSchema = z
    .object({
      benefactor_id: z.string({ required_error: vm.general.required("benefactor_id") }),
      coverage_type: CoverageTypeEnum,
      coverage_percentage: z.number().min(0).max(100).optional(),
      fixed_amount: z.number().positive().optional(),
      max_amount: z.number().positive().optional(),
      used_amount: z.number().nonnegative().default(0),
      valid_from: z.string().datetime().optional(),
      valid_until: z.string().datetime().optional(),
      priority: z.number().int().positive().default(1),
      is_active: z.boolean().default(true),
      notes: z.string().max(1000, vm.general.maxLength(1000)).optional(),
    })
    .strict();

  const updateBenefactorConfigSchema = createBenefactorConfigSchema.partial().strict();

  const categoryRuleSchema = z.object({
    category: CoverageCategoryEnum,
    coverage_percentage: z.number().min(0).max(100).optional(),
    max_amount: z.number().positive().optional(),
  });

  const calculateCoverageSchema = z
    .object({
      line_item: z.object({
        category: CoverageCategoryEnum.optional(),
        line_total: z.number({ required_error: vm.general.required("line_total") }).nonnegative(),
      }),
    })
    .strict();

  return {
    createBenefactorConfigSchema,
    updateBenefactorConfigSchema,
    categoryRuleSchema,
    calculateCoverageSchema,
    vm,
  };
}

// Middleware
const createBenefactorConfigValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { createBenefactorConfigSchema } = createBenefactorConfigSchemas(language);

      createBenefactorConfigSchema.parse(req.body);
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

const updateBenefactorConfigValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { updateBenefactorConfigSchema } = createBenefactorConfigSchemas(language);

      updateBenefactorConfigSchema.parse(req.body);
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

const calculateCoverageValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { calculateCoverageSchema } = createBenefactorConfigSchemas(language);

      calculateCoverageSchema.parse(req.body);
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
  createBenefactorConfigValidatorMiddleware,
  updateBenefactorConfigValidatorMiddleware,
  calculateCoverageValidatorMiddleware,
};
