import expressAsyncHandler from "express-async-handler";
import { z } from "zod";

// Time format validation (HH:mm)
const timeRegex = /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/;

/**
 * Create Zod schemas for availability overrides
 */
function createAvailabilityOverrideSchemas() {
  const createOverrideSchema = z
    .object({
      date: z.string().refine(val => !isNaN(Date.parse(val)), {
        message: "Invalid date format",
      }),
      type: z.enum(["BLOCK", "ADDITION"]),
      from_time: z.string().regex(timeRegex, "Invalid time format. Use HH:mm").optional(),
      till_time: z.string().regex(timeRegex, "Invalid time format. Use HH:mm").optional(),
      reason: z.string().max(500, "Reason cannot exceed 500 characters").optional(),
    })
    .strict()
    .refine(
      data => {
        // For ADDITION type, from_time and till_time are required
        if (data.type === "ADDITION") {
          return data.from_time && data.till_time;
        }
        return true;
      },
      {
        message: "from_time and till_time are required for ADDITION type",
        path: ["from_time"],
      }
    )
    .refine(
      data => {
        // Ensure from_time is before till_time
        if (data.from_time && data.till_time) {
          return data.from_time < data.till_time;
        }
        return true;
      },
      {
        message: "from_time must be before till_time",
        path: ["till_time"],
      }
    );

  const updateOverrideSchema = z
    .object({
      date: z
        .string()
        .refine(val => !isNaN(Date.parse(val)), {
          message: "Invalid date format",
        })
        .optional(),
      type: z.enum(["BLOCK", "ADDITION"]).optional(),
      from_time: z
        .string()
        .regex(timeRegex, "Invalid time format. Use HH:mm")
        .optional()
        .nullable(),
      till_time: z
        .string()
        .regex(timeRegex, "Invalid time format. Use HH:mm")
        .optional()
        .nullable(),
      reason: z.string().max(500, "Reason cannot exceed 500 characters").optional().nullable(),
    })
    .strict();

  return {
    createOverrideSchema,
    updateOverrideSchema,
  };
}

/**
 * Validation middleware for creating availability override
 */
const createOverrideValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const { createOverrideSchema } = createAvailabilityOverrideSchemas();

      createOverrideSchema.parse(req.body);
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

/**
 * Validation middleware for updating availability override
 */
const updateOverrideValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const { updateOverrideSchema } = createAvailabilityOverrideSchemas();

      updateOverrideSchema.parse(req.body);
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

export { createOverrideValidatorMiddleware, updateOverrideValidatorMiddleware };
