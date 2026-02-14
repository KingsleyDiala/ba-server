import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import expressAsyncHandler from "express-async-handler";
import { createValidationMessages } from "../../utils/validation-translation-helper.js";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";

// =============================================================================
// SCHEMA FACTORY
// Creates validation schemas with localized messages
// =============================================================================

function createDocumentSignSessionValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  const createSignSessionSchema = z.object({
    student_id: z
      .string({
        required_error: vm.general.requiredField(),
        invalid_type_error: vm.general.invalidFormat(),
      })
      .min(1, vm.general.requiredField()),
    branch_id: z
      .string({
        invalid_type_error: vm.general.invalidFormat(),
      })
      .uuid(vm.general.invalidFormat())
      .optional(),
    document_ids: z
      .array(z.string().uuid(vm.general.invalidFormat()), {
        invalid_type_error: "document_ids must be an array of valid UUIDs",
      })
      .optional(),
  });

  const tokenParamSchema = z.object({
    token: z
      .string({
        required_error: vm.general.requiredField(),
        invalid_type_error: vm.general.invalidFormat(),
      })
      .min(1, vm.general.requiredField()),
  });

  const signDocumentSchema = z.object({
    // student_id is NOT a UUID - it's a VarChar(10) custom ID format (e.g., "STU-123456")
    student_id: z
      .string({
        required_error: vm.general.requiredField(),
        invalid_type_error: vm.general.invalidFormat(),
      })
      .min(1, vm.general.requiredField()),
    document_id: z
      .string({
        required_error: vm.general.requiredField(),
        invalid_type_error: vm.general.invalidFormat(),
      })
      .uuid(vm.general.invalidFormat()),
    signature: z
      .string({
        required_error: vm.general.requiredField(),
        invalid_type_error: vm.general.invalidFormat(),
      })
      .min(1, vm.general.requiredField()),
    signature_type: z.enum(["STUDENT", "GUARDIAN"], {
      required_error: vm.general.requiredField(),
      invalid_type_error: "signature_type must be STUDENT or GUARDIAN",
    }),
    signer_name: z
      .string({
        invalid_type_error: vm.general.invalidFormat(),
      })
      .min(1, vm.general.requiredField()),
    // guardian_id references Contact table which uses UUID
    guardian_id: z
      .string({
        invalid_type_error: vm.general.invalidFormat(),
      })
      .uuid(vm.general.invalidFormat())
      .optional(),
  });

  return {
    createSignSessionSchema,
    tokenParamSchema,
    signDocumentSchema,
  };
}

// =============================================================================
// VALIDATION MIDDLEWARE
// =============================================================================

/**
 * Validate create sign session request body
 */
export const validateCreateSignSession = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    const language = (req as any).getLanguage?.() || "en";
    const schemas = createDocumentSignSessionValidationSchemas(language);

    try {
      req.body = await schemas.createSignSessionSchema.parseAsync(req.body);
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({
          success: false,
          errors: error.errors.map(err => ({
            field: err.path.join("."),
            message: err.message,
          })),
        });
        return;
      }
      next(error);
    }
  }
);

/**
 * Validate sign document request body
 */
export const validateSignDocument = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    const language = (req as any).getLanguage?.() || "en";
    const schemas = createDocumentSignSessionValidationSchemas(language);

    try {
      req.body = await schemas.signDocumentSchema.parseAsync(req.body);
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({
          success: false,
          errors: error.errors.map(err => ({
            field: err.path.join("."),
            message: err.message,
          })),
        });
        return;
      }
      next(error);
    }
  }
);

/**
 * Validate token parameter and verify JWT signature
 */
export const validateToken = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    const language = (req as any).getLanguage?.() || "en";
    const schemas = createDocumentSignSessionValidationSchemas(language);

    try {
      // Validate token param exists
      req.params = await schemas.tokenParamSchema.parseAsync(req.params);

      // Verify JWT signature (basic check - full validation happens in service)
      const { token } = req.params;
      try {
        jwt.verify(token, env.JWT_SECRET);
      } catch (jwtError: any) {
        // Provide user-friendly error messages based on JWT error type
        let message: string;
        if (jwtError?.name === "TokenExpiredError") {
          message =
            "Your signing session has expired. Please scan a new QR code to start a new signing session.";
        } else {
          message =
            "Invalid signing session. Please scan a new QR code to start a new signing session.";
        }
        res.status(401).json({
          success: false,
          message,
        });
        return;
      }

      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({
          success: false,
          errors: error.errors.map(err => ({
            field: err.path.join("."),
            message: err.message,
          })),
        });
        return;
      }
      next(error);
    }
  }
);
