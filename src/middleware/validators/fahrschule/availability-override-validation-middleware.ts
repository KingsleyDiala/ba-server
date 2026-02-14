import expressAsyncHandler from "express-async-handler";
import { z } from "zod";

// Time format validation (HH:mm)
const timeRegex = /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/;

// BlockReason enum values (must match Prisma enum)
const blockReasonEnum = z.enum([
  // Full day blocking reasons
  "VACATION",
  "SICK_LEAVE",
  "PERSONAL_DAY",
  "TRAINING",
  "PUBLIC_HOLIDAY",
  // Time slot blocking reasons (partial day blocks)
  "LUNCH_BREAK",
  "APPOINTMENT",
  "BREAK",
  // Schedule adjustment reasons (partial day availability)
  "LATE_START",
  "EARLY_FINISH",
  // Lesson type restriction reasons (full day, restricts lesson types)
  "VEHICLE_UNAVAILABLE",
  "THEORY_ONLY",
  "OTHER",
]);

/**
 * Check if a date is in the past (before today)
 */
function isPastDate(dateString: string): boolean {
  const date = new Date(dateString);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  date.setHours(0, 0, 0, 0);
  return date < today;
}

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
      block_reason: blockReasonEnum.optional(),
      from_time: z.string().regex(timeRegex, "Invalid time format. Use HH:mm").optional(),
      till_time: z.string().regex(timeRegex, "Invalid time format. Use HH:mm").optional(),
      reason: z.string().max(500, "Reason cannot exceed 500 characters").optional(),
    })
    .strict()
    .refine(
      data => {
        // Prevent blocking/adding past dates
        return !isPastDate(data.date);
      },
      {
        message: "Vergangene Tage können nicht blockiert werden",
        path: ["date"],
      }
    )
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
    )
    .refine(
      data => {
        // For BLOCK type, block_reason is required
        if (data.type === "BLOCK") {
          return data.block_reason !== undefined && data.block_reason !== null;
        }
        return true;
      },
      {
        message: "block_reason ist für Blockierungen erforderlich",
        path: ["block_reason"],
      }
    )
    .refine(
      data => {
        // For BLOCK type with OTHER reason, custom text is required
        if (data.type === "BLOCK" && data.block_reason === "OTHER") {
          return data.reason && data.reason.trim().length > 0;
        }
        return true;
      },
      {
        message: "Custom reason text is required when block_reason is OTHER",
        path: ["reason"],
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
      block_reason: blockReasonEnum.optional().nullable(),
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

  const bulkCreateOverrideSchema = z
    .object({
      dates: z
        .array(
          z.string().refine(val => !isNaN(Date.parse(val)), {
            message: "Invalid date format",
          })
        )
        .min(1, "At least one date is required")
        .max(90, "Es können maximal 90 Tage auf einmal blockiert werden"),
      type: z.enum(["BLOCK", "ADDITION"]),
      block_reason: blockReasonEnum.optional(),
      from_time: z.string().regex(timeRegex, "Invalid time format. Use HH:mm").optional(),
      till_time: z.string().regex(timeRegex, "Invalid time format. Use HH:mm").optional(),
      reason: z.string().max(500, "Reason cannot exceed 500 characters").optional(),
      recurrence: z
        .object({
          repeatWeekly: z.number().min(1).max(12),
        })
        .optional(),
    })
    .strict()
    .refine(
      data => {
        // Prevent past dates in the array
        return !data.dates.some(date => isPastDate(date));
      },
      {
        message: "Vergangene Tage können nicht blockiert werden",
        path: ["dates"],
      }
    )
    .refine(
      data => {
        // Check that date range doesn't exceed 90 days
        if (data.dates.length < 2) {
          return true;
        }
        const sorted = data.dates.map(d => new Date(d)).sort((a, b) => a.getTime() - b.getTime());
        const diffDays =
          (sorted[sorted.length - 1].getTime() - sorted[0].getTime()) / (1000 * 60 * 60 * 24);
        return diffDays <= 90;
      },
      {
        message: "Der Datumsbereich darf 90 Tage nicht überschreiten",
        path: ["dates"],
      }
    )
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
    )
    .refine(
      data => {
        // For BLOCK type, block_reason is required
        if (data.type === "BLOCK") {
          return data.block_reason !== undefined && data.block_reason !== null;
        }
        return true;
      },
      {
        message: "block_reason ist für Blockierungen erforderlich",
        path: ["block_reason"],
      }
    )
    .refine(
      data => {
        // For BLOCK type with OTHER reason, custom text is required
        if (data.type === "BLOCK" && data.block_reason === "OTHER") {
          return data.reason && data.reason.trim().length > 0;
        }
        return true;
      },
      {
        message: "Custom reason text is required when block_reason is OTHER",
        path: ["reason"],
      }
    );

  return {
    createOverrideSchema,
    updateOverrideSchema,
    bulkCreateOverrideSchema,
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

/**
 * Validation middleware for bulk creating availability overrides
 */
const bulkCreateOverrideValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const { bulkCreateOverrideSchema } = createAvailabilityOverrideSchemas();

      bulkCreateOverrideSchema.parse(req.body);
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
  createOverrideValidatorMiddleware,
  updateOverrideValidatorMiddleware,
  bulkCreateOverrideValidatorMiddleware,
};
