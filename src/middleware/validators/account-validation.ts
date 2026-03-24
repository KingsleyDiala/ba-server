import { z } from "zod";
import { EntityType } from "@prisma/client";
import { createValidationMessages } from "../../utils/validation-translation-helper.js";

// Create validation schemas with dynamic translation
export function createAccountValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // Common validation patterns
  const emailSchema = z
    .string()
    .email(vm.email.invalid())
    .min(1, vm.email.required())
    .max(100, vm.email.invalid());

  const passwordSchema = z
    .string()
    .min(8, vm.password.minLength(8))
    .max(128, vm.password.maxLength(128))
    .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/, vm.password.weak());

  const entityTypeSchema = z.nativeEnum(EntityType, {
    errorMap: () => ({
      message: vm.entity.invalidType(),
    }),
  });

  const cuidSchema = z
    .string()
    .min(1, vm.id.required())
    .regex(/^[a-z0-9]+$/, vm.id.invalidFormat());

  // Account registration schema
  const accountRegistrationSchema = z.object({
    email: emailSchema,
    password: passwordSchema,
    entity_type: entityTypeSchema,
  });

  // Email update schema
  const emailUpdateSchema = z.object({
    email: emailSchema,
  });

  // Profile update schema
  const profileUpdateSchema = z.object({
    data: z.object({
      email: emailSchema.optional(),
      full_name: z.string().min(1, vm.general.requiredField()).optional(),
      new_password: passwordSchema.optional(),
    }),
  });

  // Password update schemas
  const passwordUpdateRequestSchema = z.object({
    email: emailSchema,
  });

  const passwordUpdateSchema = z.object({
    new_password: passwordSchema,
  });

  // Password reset code verification schema (mobile flow — 6-digit code)
  const passwordResetCodeSchema = z.object({
    email: emailSchema,
    code: z
      .string()
      .min(6, vm.general.minLength ? vm.general.minLength(6) : "Code must be 6 characters")
      .max(6, vm.general.maxLength(6)),
  });

  // Login schema - only validate presence, not complexity
  // Password complexity should only be validated during registration/password reset
  const loginSchema = z.object({
    email: emailSchema,
    password: z.string().min(1, vm.password.required()),
    entity_type: entityTypeSchema.optional(),
    // Expected role for mobile app login - validates account type matches before creating session
    login_as: z.enum(["STUDENT", "INSTRUCTOR"]).optional(),
  });

  // Role assignment schema
  const roleAssignmentSchema = z.object({
    entity_type: entityTypeSchema,
  });

  // Bulk role assignment schema
  const bulkRoleAssignmentSchema = z.object({
    user_ids: z
      .array(cuidSchema)
      .min(1, vm.general.requiredField())
      .max(100, vm.general.maxLength(100)),
  });

  // Entity deletion schema
  const entityDeletionSchema = z.object({
    id: cuidSchema,
  });

  // Push token schema (multi-device support)
  const pushTokenSchema = z
    .object({
      push_token: z
        .string()
        .max(200, vm.general.maxLength(200))
        .nullable()
        .refine(
          token => {
            if (!token) {
              return true;
            } // Allow null tokens (for removal)
            // Validate Expo push token format: ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]
            // Must start with 'ExponentPushToken[' or 'ExpoPushToken[' and end with ']'
            const expoTokenRegex = /^Expo(nent)?PushToken\[[a-zA-Z0-9_-]+\]$/;
            return expoTokenRegex.test(token);
          },
          {
            message: vm.general.invalidFormat
              ? vm.general.invalidFormat()
              : "Invalid push token format. Must be a valid Expo push token.",
          }
        ),
      platform: z.enum(["ios", "android"]).optional(),
      device_id: z.string().max(100, vm.general.maxLength(100)).trim().optional(),
    })
    .refine(
      data => {
        // If push_token is provided, platform should also be provided
        if (data.push_token && !data.platform) {
          return false;
        }
        return true;
      },
      {
        message: "Platform is required when registering a push token",
        path: ["platform"],
      }
    );

  return {
    accountRegistrationSchema,
    emailUpdateSchema,
    profileUpdateSchema,
    passwordUpdateRequestSchema,
    passwordUpdateSchema,
    passwordResetCodeSchema,
    loginSchema,
    roleAssignmentSchema,
    bulkRoleAssignmentSchema,
    entityDeletionSchema,
    pushTokenSchema,
    emailSchema,
    passwordSchema,
    entityTypeSchema,
    cuidSchema,
    vm,
  };
}

// Default schemas for backward compatibility (using English)
export const {
  accountRegistrationSchema,
  emailUpdateSchema,
  profileUpdateSchema,
  passwordUpdateRequestSchema,
  passwordUpdateSchema,
  loginSchema,
  roleAssignmentSchema,
  bulkRoleAssignmentSchema,
  entityDeletionSchema,
} = createAccountValidationSchemas("en");

// Export validation functions that can be used in middleware
export const validateAccountRegistration = (req: any, res: any, next: any) => {
  const language = req.getLanguage?.() || "en";
  const { accountRegistrationSchema } = createAccountValidationSchemas(language);

  try {
    accountRegistrationSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        message: error.errors[0]?.message || "Validation failed",
        errors: error.errors,
      });
    }
    next(error);
  }
};

export const validateEmailUpdate = (req: any, res: any, next: any) => {
  const language = req.getLanguage?.() || "en";
  const { emailUpdateSchema } = createAccountValidationSchemas(language);

  try {
    emailUpdateSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        message: error.errors[0]?.message || "Validation failed",
        errors: error.errors,
      });
    }
    next(error);
  }
};

export const validateProfileUpdate = (req: any, res: any, next: any) => {
  const language = req.getLanguage?.() || "en";
  const { profileUpdateSchema } = createAccountValidationSchemas(language);

  try {
    profileUpdateSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        message: error.errors[0]?.message || "Validation failed",
        errors: error.errors,
      });
    }
    next(error);
  }
};

export const validatePasswordUpdateRequest = (req: any, res: any, next: any) => {
  const language = req.getLanguage?.() || "en";
  const { passwordUpdateRequestSchema } = createAccountValidationSchemas(language);

  try {
    passwordUpdateRequestSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        message: error.errors[0]?.message || "Validation failed",
        errors: error.errors,
      });
    }
    next(error);
  }
};

export const validatePasswordUpdate = (req: any, res: any, next: any) => {
  const language = req.getLanguage?.() || "en";
  const { passwordUpdateSchema } = createAccountValidationSchemas(language);

  try {
    passwordUpdateSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        message: error.errors[0]?.message || "Validation failed",
        errors: error.errors,
      });
    }
    next(error);
  }
};

export const validatePasswordResetCode = (req: any, res: any, next: any) => {
  const language = req.getLanguage?.() || "en";
  const { passwordResetCodeSchema } = createAccountValidationSchemas(language);

  try {
    passwordResetCodeSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        message: error.errors[0]?.message || "Validation failed",
        errors: error.errors,
      });
    }
    next(error);
  }
};

export const validateLogin = (req: any, res: any, next: any) => {
  const language = req.getLanguage?.() || "en";
  const { loginSchema } = createAccountValidationSchemas(language);

  try {
    loginSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        message: error.errors[0]?.message || "Validation failed",
        errors: error.errors,
      });
    }
    next(error);
  }
};

export const validateRoleAssignment = (req: any, res: any, next: any) => {
  const language = req.getLanguage?.() || "en";
  const { roleAssignmentSchema } = createAccountValidationSchemas(language);

  try {
    roleAssignmentSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        message: error.errors[0]?.message || "Validation failed",
        errors: error.errors,
      });
    }
    next(error);
  }
};

export const validateBulkRoleAssignment = (req: any, res: any, next: any) => {
  const language = req.getLanguage?.() || "en";
  const { bulkRoleAssignmentSchema } = createAccountValidationSchemas(language);

  try {
    bulkRoleAssignmentSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        message: error.errors[0]?.message || "Validation failed",
        errors: error.errors,
      });
    }
    next(error);
  }
};

export const validateEntityDeletion = (req: any, res: any, next: any) => {
  const language = req.getLanguage?.() || "en";
  const { entityDeletionSchema } = createAccountValidationSchemas(language);

  try {
    entityDeletionSchema.parse(req.params);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        message: error.errors[0]?.message || "Validation failed",
        errors: error.errors,
      });
    }
    next(error);
  }
};

export const validatePushToken = (req: any, res: any, next: any) => {
  const language = req.getLanguage?.() || "en";
  const { pushTokenSchema } = createAccountValidationSchemas(language);

  try {
    pushTokenSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        message: error.errors[0]?.message || "Validation failed",
        errors: error.errors,
      });
    }
    next(error);
  }
};
