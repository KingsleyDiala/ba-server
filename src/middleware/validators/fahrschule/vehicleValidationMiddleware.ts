import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "../../../utils/validation-translation-helper.js";

// Create vehicle validation schemas with dynamic translation
function createVehicleValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);
  const currentYear = new Date().getFullYear();

  // Base vehicle fields (ZodObject — no .refine() here so .partial() works)
  const baseVehicleFields = z.object({
    name: z.string().min(1, vm.general.requiredField()).max(50, vm.name.maxLength(50)),
    license_plate: z
      .string()
      .min(1, vm.general.requiredField())
      .max(30, vm.general.maxLength(30))
      .refine(
        val => /[A-ZÄÖÜ]/i.test(val) && /\d/.test(val),
        "License plate must contain letters and numbers"
      ),
    status: z.string().max(50, vm.general.maxLength(50)).optional(),
    transmission: z.string().max(50, vm.general.maxLength(50)).optional(),
    current_millage: z.string().max(10, vm.general.maxLength(10)).optional(),

    // Essential fields
    brand: z.string().max(50, vm.general.maxLength(50)).optional(),
    model: z.string().max(50, vm.general.maxLength(50)).optional(),
    vehicle_type: z.string().max(30, vm.general.maxLength(30)).optional(),
    year: z
      .string()
      .max(4, vm.general.maxLength(4))
      .regex(/^\d{4}$/, "Year must be a 4-digit number")
      .refine(
        val => {
          const num = parseInt(val, 10);
          return num >= 1900 && num <= currentYear + 1;
        },
        `Year must be between 1900 and ${currentYear + 1}`
      )
      .optional()
      .or(z.literal("")),
    color: z.string().max(30, vm.general.maxLength(30)).optional(),
    vin: z
      .string()
      .max(17, vm.general.maxLength(17))
      .regex(/^[A-HJ-NPR-Z0-9]{17}$/, "Invalid VIN format")
      .optional()
      .or(z.literal("")),

    // Optional fields
    fuel_type: z.string().max(20, vm.general.maxLength(20)).optional(),
    seats: z
      .union([
        z
          .number()
          .int()
          .min(2, "Seats must be between 2 and 9")
          .max(9, "Seats must be between 2 and 9"),
        z
          .string()
          .regex(/^\d+$/, "Seats must be a valid number")
          .refine(val => {
            const num = parseInt(val, 10);
            return num >= 2 && num <= 9;
          }, "Seats must be between 2 and 9"),
        z.literal(""),
      ])
      .optional(),
    registration_date: z.string().datetime(vm.date.invalid()).optional().or(z.literal("")),
    next_inspection_date: z.string().datetime(vm.date.invalid()).optional().or(z.literal("")),

    // Additional fields
    purchase_date: z.string().datetime(vm.date.invalid()).optional().or(z.literal("")),
    purchase_price: z
      .union([
        z.number().positive(),
        z.string().regex(/^\d+(\.\d{1,2})?$/, "Purchase price must be a valid number"),
        z.literal(""),
      ])
      .optional(),
    insurance_expiry: z.string().datetime(vm.date.invalid()).optional().or(z.literal("")),
    maintenance_notes: z.string().max(5000, vm.general.maxLength(5000)).optional(),
    image_id: z.string().max(36, vm.id.invalidFormat()).optional(),

    // Relations
    classes: z.array(z.string()).optional(),
    driving_instructors: z.array(z.string()).optional(),
    appointments: z.array(z.string()).optional(),
    branches: z.array(z.string()).optional(),
  });

  // Cross-field date validation
  const dateCrossValidation = (data: Record<string, unknown>, ctx: z.RefinementCtx) => {
    if (data.purchase_date && data.registration_date) {
      if (new Date(data.purchase_date as string) > new Date(data.registration_date as string)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: vm.vehicle.purchaseDateAfterRegistration(),
          path: ["purchase_date"],
        });
      }
    }

    // Warn if insurance is expired for active vehicles
    if (data.insurance_expiry && data.status) {
      const expiryDate = new Date(data.insurance_expiry as string);
      if (expiryDate < new Date() && (data.status as string).toUpperCase() === "ACTIVE") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: vm.vehicle.insuranceExpiredActive(),
          path: ["insurance_expiry"],
        });
      }
    }
  };

  // Create vehicle schema with cross-field validation
  const vehicleSchema = baseVehicleFields.superRefine(dateCrossValidation);

  // Update vehicle schema (all fields optional, soft-delete fields excluded)
  const updateVehicleSchema = baseVehicleFields
    .partial()
    .extend({
      id: z.string().min(1, vm.id.required()),
    })
    .superRefine(dateCrossValidation);

  // Delete vehicle schema
  const deleteVehicleSchema = z.object({
    id: z.array(z.string().min(1, vm.id.required())).min(1, vm.id.arrayRequired()),
  });

  return {
    vehicleSchema,
    updateVehicleSchema,
    deleteVehicleSchema,
    vm,
  };
}

// Export validation middleware functions
export const createVehicleValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { vehicleSchema, vm } = createVehicleValidationSchemas(language);

  try {
    vehicleSchema.parse(req.body);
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

export const updateVehicleValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { updateVehicleSchema, vm } = createVehicleValidationSchemas(language);

  try {
    updateVehicleSchema.parse(req.body);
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

export const deleteVehicleValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { deleteVehicleSchema, vm } = createVehicleValidationSchemas(language);

  try {
    deleteVehicleSchema.parse(req.body);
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

// Bulk assign classes schema
const bulkAssignClassesSchema = z.object({
  ids: z.array(z.string().min(1)).min(1),
  class_ids: z.array(z.string().min(1)).min(1),
  mode: z.enum(["add", "replace"]).default("add"),
});

export const bulkAssignClassesValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { vm } = createVehicleValidationSchemas(language);
  try {
    bulkAssignClassesSchema.parse(req.body);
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

// Bulk assign instructors schema
const bulkAssignInstructorsSchema = z.object({
  ids: z.array(z.string().min(1)).min(1),
  instructor_ids: z.array(z.string().min(1)).min(1),
  mode: z.enum(["add", "replace"]).default("add"),
});

export const bulkAssignInstructorsValidatorMiddleware = expressAsyncHandler(
  async (req, res, next) => {
    const language = req.getLanguage?.() || "en";
    const { vm } = createVehicleValidationSchemas(language);
    try {
      bulkAssignInstructorsSchema.parse(req.body);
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
  }
);
