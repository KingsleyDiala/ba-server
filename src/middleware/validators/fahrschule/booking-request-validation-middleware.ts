import expressAsyncHandler from "express-async-handler";
import { z } from "zod";

/**
 * Valid rejection reason enum values
 */
const RejectionReasonEnum = z.enum([
  "NOT_AVAILABLE",
  "CHOOSE_DIFFERENT_TIME",
  "VEHICLE_NOT_AVAILABLE",
  "OTHER_PRIORITY",
  "STUDENT_NOT_READY",
  "WEATHER_CONDITIONS",
  "PERSONAL_REASONS",
  "OTHER",
]);

/**
 * Valid lesson type values for the booking system
 */
const LessonTypeEnum = z.enum([
  "NORMAL",
  "HIGHWAY",
  "OVERLAND",
  "NIGHT",
  "SPECIAL",
  "EXAM",
  "THEORY",
  "SIMULATOR",
]);

/**
 * Create Zod schemas for booking requests
 */
function createBookingRequestSchemas() {
  const createBookingRequestSchema = z
    .object({
      instructor_id: z.string().min(1, "Instructor ID is required"),
      class_id: z.string().min(1, "Class ID is required"),
      product_id: z.string().optional(),
      lesson_type: z.string().min(1, "Lesson type is required"),
      requested_start: z.string().refine(val => !isNaN(Date.parse(val)), {
        message: "Invalid start date format",
      }),
      requested_end: z.string().refine(val => !isNaN(Date.parse(val)), {
        message: "Invalid end date format",
      }),
      pickup_location: z
        .string()
        .max(200, "Pickup location cannot exceed 200 characters")
        .optional(),
      notes: z.string().max(500, "Notes cannot exceed 500 characters").optional(),
      price: z.number().positive("Price must be a positive number"),
    })
    .strict()
    .refine(
      data => {
        const start = new Date(data.requested_start);
        const end = new Date(data.requested_end);
        return start < end;
      },
      {
        message: "Start time must be before end time",
        path: ["requested_end"],
      }
    );

  // Schema for instructor-initiated lesson offers
  const createLessonOfferSchema = z
    .object({
      student_id: z.string().min(1, "Student ID is required"),
      class_id: z.string().min(1, "Class ID is required"),
      product_id: z.string().min(1, "Product ID is required"), // Required - used to derive lesson_type
      lesson_type: z.string().optional(), // Optional - derived from product category if not provided
      requested_start: z.string().refine(val => !isNaN(Date.parse(val)), {
        message: "Invalid start date format",
      }),
      requested_end: z.string().refine(val => !isNaN(Date.parse(val)), {
        message: "Invalid end date format",
      }),
      pickup_location: z
        .string()
        .max(200, "Pickup location cannot exceed 200 characters")
        .optional(),
      notes: z.string().max(500, "Notes cannot exceed 500 characters").optional(),
      price: z.number().positive("Price must be a positive number"),
      vehicle_id: z.string().optional(),
    })
    .strict()
    .refine(
      data => {
        const start = new Date(data.requested_start);
        const end = new Date(data.requested_end);
        return start < end;
      },
      {
        message: "Start time must be before end time",
        path: ["requested_end"],
      }
    )
    .refine(
      data => {
        // Start time must be in the future (at least 1 hour from now)
        const start = new Date(data.requested_start);
        const oneHourFromNow = new Date(Date.now() + 60 * 60 * 1000);
        return start >= oneHourFromNow;
      },
      {
        message: "Lesson must start at least 1 hour from now",
        path: ["requested_start"],
      }
    );

  // Schema for declining a lesson offer
  const declineLessonOfferSchema = z.object({
    reason: z.string().max(500, "Reason cannot exceed 500 characters").optional(),
  });

  const approveBookingRequestSchema = z
    .object({
      approved_start: z
        .string()
        .refine(val => !isNaN(Date.parse(val)), {
          message: "Invalid start date format",
        })
        .optional(),
      approved_end: z
        .string()
        .refine(val => !isNaN(Date.parse(val)), {
          message: "Invalid end date format",
        })
        .optional(),
      approved_lesson_type: LessonTypeEnum.optional(),
      vehicle_id: z.string().optional(),
      instructor_notes: z.string().max(500, "Notes cannot exceed 500 characters").optional(),
    })
    .strict()
    .refine(
      data => {
        // If one time is provided, both must be provided
        if (
          (data.approved_start && !data.approved_end) ||
          (!data.approved_start && data.approved_end)
        ) {
          return false;
        }
        return true;
      },
      {
        message: "Both approved_start and approved_end must be provided together",
        path: ["approved_start"],
      }
    )
    .refine(
      data => {
        // Validate end is after start
        if (data.approved_start && data.approved_end) {
          return new Date(data.approved_end) > new Date(data.approved_start);
        }
        return true;
      },
      {
        message: "approved_end must be after approved_start",
        path: ["approved_end"],
      }
    );

  /**
   * Rejection schema with enum-based reason
   * - rejection_reason_enum is required
   * - rejection_reason (custom text) is required when enum is OTHER
   */
  const rejectBookingRequestSchema = z
    .object({
      rejection_reason_enum: RejectionReasonEnum,
      rejection_reason: z.string().max(500, "Reason cannot exceed 500 characters").optional(),
    })
    .strict()
    .refine(
      data => {
        // Custom reason required when enum is OTHER
        if (data.rejection_reason_enum === "OTHER") {
          return data.rejection_reason && data.rejection_reason.trim().length >= 10;
        }
        return true;
      },
      {
        message: "Custom reason required (min 10 characters) when selecting 'Other'",
        path: ["rejection_reason"],
      }
    );

  return {
    createBookingRequestSchema,
    approveBookingRequestSchema,
    rejectBookingRequestSchema,
    createLessonOfferSchema,
    declineLessonOfferSchema,
  };
}

/**
 * Export schemas for testing
 */
export function getBookingRequestSchemas() {
  return createBookingRequestSchemas();
}

/**
 * Validation middleware for creating booking request
 */
const createBookingRequestValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const { createBookingRequestSchema } = createBookingRequestSchemas();

      createBookingRequestSchema.parse(req.body);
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
 * Validation middleware for approving booking request
 */
const approveBookingRequestValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const { approveBookingRequestSchema } = createBookingRequestSchemas();

      approveBookingRequestSchema.parse(req.body);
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
 * Validation middleware for rejecting booking request
 */
const rejectBookingRequestValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const { rejectBookingRequestSchema } = createBookingRequestSchemas();

      rejectBookingRequestSchema.parse(req.body);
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
 * Validation middleware for creating lesson offer (instructor)
 */
const createLessonOfferValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const { createLessonOfferSchema } = createBookingRequestSchemas();

      createLessonOfferSchema.parse(req.body);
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
 * Validation middleware for declining lesson offer (student)
 */
const declineLessonOfferValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const { declineLessonOfferSchema } = createBookingRequestSchemas();

      declineLessonOfferSchema.parse(req.body);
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
  createBookingRequestValidatorMiddleware,
  approveBookingRequestValidatorMiddleware,
  rejectBookingRequestValidatorMiddleware,
  createLessonOfferValidatorMiddleware,
  declineLessonOfferValidatorMiddleware,
};
