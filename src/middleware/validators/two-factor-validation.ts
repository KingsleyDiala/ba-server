/**
 * Two-Factor Authentication Validation Middleware
 * Validates 2FA-related request bodies
 */

import { z } from "zod";
import { Request, Response, NextFunction } from "express";
import { BadRequestError } from "../appError.js";
import { createValidationMessages } from "../../utils/validation-translation-helper.js";
import { getLanguageFromReq } from "../../utils/response-translation-helper.js";

// Create validation schemas with dynamic translation
export function createTwoFactorValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // 6-digit TOTP code
  const totpCodeSchema = z
    .string()
    .length(6, "Code must be exactly 6 digits")
    .regex(/^\d{6}$/, "Code must contain only digits");

  // 8-character backup code
  const backupCodeSchema = z
    .string()
    .min(8, "Backup code must be at least 8 characters")
    .regex(/^[A-Z0-9\s]+$/i, "Invalid backup code format");

  // Password for disabling 2FA
  const passwordSchema = z.string().min(1, vm.password.required());

  return {
    // Verify TOTP code schema
    verifyCodeSchema: z.object({
      code: totpCodeSchema,
    }),

    // Verify backup code schema
    verifyBackupSchema: z.object({
      code: backupCodeSchema,
    }),

    // Disable 2FA schema
    disableTwoFactorSchema: z.object({
      password: passwordSchema,
      code: totpCodeSchema,
    }),
  };
}

/**
 * Validate TOTP code request
 */
export function validateTotpCode(req: Request, _res: Response, next: NextFunction) {
  const language = getLanguageFromReq(req);
  const schemas = createTwoFactorValidationSchemas(language);

  const result = schemas.verifyCodeSchema.safeParse(req.body);

  if (!result.success) {
    const errorMessage = result.error.errors[0]?.message || "Invalid code";
    throw new BadRequestError(errorMessage);
  }

  next();
}

/**
 * Validate backup code request
 */
export function validateBackupCode(req: Request, _res: Response, next: NextFunction) {
  const language = getLanguageFromReq(req);
  const schemas = createTwoFactorValidationSchemas(language);

  const result = schemas.verifyBackupSchema.safeParse(req.body);

  if (!result.success) {
    const errorMessage = result.error.errors[0]?.message || "Invalid backup code";
    throw new BadRequestError(errorMessage);
  }

  next();
}

/**
 * Validate disable 2FA request
 */
export function validateDisableTwoFactor(req: Request, _res: Response, next: NextFunction) {
  const language = getLanguageFromReq(req);
  const schemas = createTwoFactorValidationSchemas(language);

  const result = schemas.disableTwoFactorSchema.safeParse(req.body);

  if (!result.success) {
    const errorMessage = result.error.errors[0]?.message || "Invalid request";
    throw new BadRequestError(errorMessage);
  }

  next();
}
