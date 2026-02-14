import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "@/utils/validation-translation-helper.js";

// Reminder type enum
const ReminderTypeEnum = z.enum([
  "FIRST_REMINDER",
  "SECOND_REMINDER",
  "THIRD_REMINDER",
  "FINAL_NOTICE",
]);

// Create Zod schemas with dynamic translation
function createReminderSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  const createReminderSchema = z
    .object({
      reminder_type: ReminderTypeEnum,
    })
    .strict();

  return {
    createReminderSchema,
    vm,
  };
}

// Middleware
const createReminderValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { createReminderSchema } = createReminderSchemas(language);

      createReminderSchema.parse(req.body);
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

export { createReminderValidatorMiddleware };
