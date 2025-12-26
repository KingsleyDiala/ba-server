import expressAsyncHandler from "express-async-handler";
import { z } from "zod";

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
      approved_lesson_type: z.string().max(50).optional(),
      vehicle_id: z.string().optional(),
      instructor_notes: z.string().max(500, "Notes cannot exceed 500 characters").optional(),
    })
    .strict();

  const rejectBookingRequestSchema = z
    .object({
      reason: z.string().max(500, "Reason cannot exceed 500 characters").optional(),
    })
    .strict();

  return {
    createBookingRequestSchema,
    approveBookingRequestSchema,
    rejectBookingRequestSchema,
  };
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

export {
  createBookingRequestValidatorMiddleware,
  approveBookingRequestValidatorMiddleware,
  rejectBookingRequestValidatorMiddleware,
};
