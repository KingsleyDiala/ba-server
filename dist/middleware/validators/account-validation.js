import { z } from "zod";
import { EntityType } from "@prisma/client";
// Common validation patterns
const emailSchema = z
    .string()
    .email("Please provide a valid email address")
    .min(1, "Email is required")
    .max(100, "Email must be less than 100 characters");
const passwordSchema = z
    .string()
    .min(8, "Password must be at least 8 characters long")
    .max(128, "Password must be less than 128 characters")
    .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/, "Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character");
const entityTypeSchema = z.nativeEnum(EntityType, {
    errorMap: () => ({
        message: "Invalid entity type. Must be USER, STUDENT, or INSTRUCTOR",
    }),
});
const cuidSchema = z
    .string()
    .min(1, "ID is required")
    .regex(/^[a-z0-9]+$/, "Invalid ID format");
// Account Registration Schema
export const registerAccountSchema = z.object({
    body: z.object({
        email: emailSchema,
        password: passwordSchema,
        entity_type: entityTypeSchema,
        entity_id: z.string().min(1, "Entity ID is required"),
    }),
});
// Account Login Schema
export const loginAccountSchema = z.object({
    body: z.object({
        email: emailSchema,
        password: z.string().min(1, "Password is required"),
    }),
});
// Update Account Profile Schema
export const updateAccountProfileSchema = z.object({
    body: z
        .object({
        email: emailSchema.optional(),
        current_password: z
            .string()
            .min(1, "Current password is required")
            .optional(),
        new_password: passwordSchema.optional(),
    })
        .refine((data) => {
        // If new_password is provided, current_password must be provided
        if (data.new_password && !data.current_password) {
            return false;
        }
        return true;
    }, {
        message: "Current password is required when changing password",
        path: ["current_password"],
    }),
});
// Password Reset Request Schema
export const requestPasswordResetSchema = z.object({
    body: z.object({
        email: emailSchema,
    }),
});
// Password Reset Schema
export const resetPasswordSchema = z.object({
    body: z.object({
        token: z.string().min(1, "Reset token is required"),
        new_password: passwordSchema,
    }),
});
// Create Account for Entity Schema
export const createAccountForEntitySchema = z.object({
    body: z.object({
        email: emailSchema,
        password: passwordSchema,
        entity_type: entityTypeSchema,
        entity_id: z.string().min(1, "Entity ID is required"),
    }),
});
// Get Account by Entity Schema
export const getAccountByEntitySchema = z.object({
    params: z.object({
        entity_type: entityTypeSchema,
        entity_id: z.string().min(1, "Entity ID is required"),
    }),
});
// Delete Accounts Schema
export const deleteAccountsSchema = z.object({
    body: z.object({
        account_ids: z
            .array(cuidSchema)
            .min(1, "At least one account ID is required")
            .max(100, "Cannot delete more than 100 accounts at once"),
    }),
});
// Get Account by ID Schema
export const getAccountByIdSchema = z.object({
    params: z.object({
        id: cuidSchema,
    }),
});
// Email Verification Schema
export const verifyEmailSchema = z.object({
    body: z.object({
        verification_token: z.string().min(1, "Verification token is required"),
    }),
});
// Query Parameters for Get All Accounts
export const getAllAccountsQuerySchema = z.object({
    query: z.object({
        page: z
            .string()
            .optional()
            .refine((val) => !val || !isNaN(Number(val)), "Page must be a number")
            .transform((val) => (val ? Number(val) : 1)),
        limit: z
            .string()
            .optional()
            .refine((val) => !val || !isNaN(Number(val)), "Limit must be a number")
            .transform((val) => (val ? Math.min(Number(val), 100) : 10)),
        entity_type: entityTypeSchema.optional(),
        is_active: z
            .string()
            .optional()
            .refine((val) => !val || val === "true" || val === "false", "is_active must be true or false")
            .transform((val) => (val ? val === "true" : undefined)),
        email_verified: z
            .string()
            .optional()
            .refine((val) => !val || val === "true" || val === "false", "email_verified must be true or false")
            .transform((val) => (val ? val === "true" : undefined)),
        search: z.string().optional(),
    }),
});
// Session Management Schemas
export const getActiveSessionsSchema = z.object({
    query: z.object({
        account_id: cuidSchema.optional(),
    }),
});
// Export all schemas
export { emailSchema, passwordSchema, entityTypeSchema, cuidSchema };
//# sourceMappingURL=account-validation.js.map