import expressAsyncHandler from "express-async-handler";
import { z } from "zod";

/**
 * Create Zod schemas for instructor booking settings
 */
function createBookingSettingsSchemas() {
  const updateBookingSettingsSchema = z
    .object({
      auto_approve: z.boolean().optional(),
      request_expiry_hours: z
        .number()
        .int()
        .min(1, "Request expiry hours must be at least 1")
        .max(168, "Request expiry hours cannot exceed 168 (7 days)")
        .optional(),
      booking_window_days: z
        .number()
        .int()
        .min(1, "Booking window days must be at least 1")
        .max(60, "Booking window days cannot exceed 60")
        .optional(),
      min_notice_hours: z
        .number()
        .int()
        .min(0, "Minimum notice hours cannot be negative")
        .max(48, "Minimum notice hours cannot exceed 48 (2 days)")
        .optional(),
    })
    .strict();

  return {
    updateBookingSettingsSchema,
  };
}

/**
 * Validation middleware for updating booking settings
 */
const updateBookingSettingsValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const { updateBookingSettingsSchema } = createBookingSettingsSchemas();

      updateBookingSettingsSchema.parse(req.body);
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

export { updateBookingSettingsValidatorMiddleware };
