import expressAsyncHandler from "express-async-handler";
import { z } from "zod";

const testStripeSchema = z.object({
  stripe_secret_key: z.string().optional(),
});

const testPayPalSchema = z.object({
  paypal_client_id: z.string().optional(),
  paypal_secret: z.string().optional(),
  paypal_mode: z.enum(["sandbox", "live"]).optional(),
});

/**
 * Validate test Stripe connection request
 */
export const testStripeValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  try {
    testStripeSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: error.errors[0]?.message || "Validation failed",
        errors: error.errors,
      });
      return;
    }
    next(error);
  }
});

/**
 * Validate test PayPal connection request
 */
export const testPayPalValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  try {
    testPayPalSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: error.errors[0]?.message || "Validation failed",
        errors: error.errors,
      });
      return;
    }
    next(error);
  }
});
