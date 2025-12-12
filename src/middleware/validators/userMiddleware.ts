import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { UserStatus } from "@prisma/client";
import { createValidationMessages } from "../../utils/validation-translation-helper.js";

// Create user validation schemas with dynamic translation
function createUserValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // Base user schema
  const userSchema = z.object({
    first_name: z.string().min(1, vm.name.firstNameRequired()).max(25, vm.name.maxLength(25)),
    last_name: z.string().min(1, vm.name.lastNameRequired()).max(25, vm.name.maxLength(25)),
    middle_name: z.string().max(25, vm.name.middleNameMax(25)).optional(),
    email: z.string().email(vm.email.invalid()).max(50, vm.general.maxLength(50)).optional(),
    phone: z.string().max(20, vm.phone.maxLength(20)).optional(),
    password: z.string().max(200, vm.password.maxLength(200)).optional(),
    temporary_password: z.string().max(200, vm.password.maxLength(200)).optional(),
    salutation: z.string().max(10, vm.general.maxLength(10)).optional(),
    bio: z.string().max(1000, vm.general.maxLength(1000)).optional(),
    postcode: z.string().max(10, vm.general.maxLength(10)).optional(),
    city: z.string().max(50, vm.general.maxLength(50)).optional(),
    address: z.string().max(100, vm.general.maxLength(100)).optional(),
    country: z.string().max(100, vm.general.maxLength(100)).optional(),
    birthday: z.string().datetime(vm.date.invalid()).optional(),
    active_since: z.string().datetime(vm.date.invalid()).optional(),
    status: z
      .enum(Object.values(UserStatus) as [UserStatus, ...UserStatus[]], {
        errorMap: () => ({ message: vm.status.invalid() }),
      })
      .optional(),
    image_id: z.string().min(1, vm.id.required()).max(36, vm.id.invalidFormat()).optional(),
    roles: z.array(z.string().min(1, vm.id.required())).optional(),
  });

  // Update schema (all fields optional with additional fields)
  const userUpdateSchema = userSchema.partial().extend({
    deleted_at: z.string().datetime(vm.date.invalid()).optional(),
    archived_at: z.string().datetime(vm.date.invalid()).optional(),
    updated_at: z.string().datetime(vm.date.invalid()).optional(),
    email_verified: z.string().datetime(vm.date.invalid()).optional(),
    alt_phone: z.string().max(20, vm.phone.maxLength(20)).optional(),
    alt_email: z.string().email(vm.email.invalid()).max(50, vm.general.maxLength(50)).optional(),
  });

  return {
    userSchema,
    userUpdateSchema,
    vm,
  };
}

// Default schemas for backward compatibility (using English)
export const { userSchema, userUpdateSchema } = createUserValidationSchemas("en");

// Export validation middleware functions
export const createUserValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { userSchema, vm } = createUserValidationSchemas(language);

  try {
    userSchema.parse(req.body);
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

export const editUserValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { userUpdateSchema, vm } = createUserValidationSchemas(language);

  try {
    userUpdateSchema.parse(req.body);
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
