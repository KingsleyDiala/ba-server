import { Request, Response, NextFunction } from "express";
import { ZodSchema, ZodError } from "zod";
import { BadRequestError } from "../appError.js";
import { translateValidation } from "../../utils/translate.js";

// Generic Zod validation middleware
export const validateZod = (schema: ZodSchema) => {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      // Validate the request against the schema
      const result = schema.parse({
        body: req.body,
        params: req.params,
        query: req.query,
      });

      // Update request with validated and transformed data
      req.body = result.body || req.body;
      req.params = result.params || req.params;
      req.query = result.query || req.query;

      next();
    } catch (error) {
      if (error instanceof ZodError) {
        // Get language for translation
        const language = req.getLanguage ? req.getLanguage() : "en";

        // Format Zod errors into a user-friendly format
        const formattedErrors = error.errors.map(err => ({
          field: err.path.join("."),
          message: err.message,
          code: err.code,
        }));

        // Create detailed error message
        const errorMessage = translateValidation("general.validation_failed", language);

        throw new BadRequestError(errorMessage, {
          errors: formattedErrors,
          details: error.errors,
        });
      }

      // Re-throw other errors
      throw error;
    }
  };
};

// Specific validation middlewares for common patterns
export const validateBody = (schema: ZodSchema) => {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        // Get language for translation
        const language = req.getLanguage ? req.getLanguage() : "en";

        const formattedErrors = error.errors.map(err => ({
          field: err.path.join("."),
          message: err.message,
          code: err.code,
        }));

        const errorMessage = translateValidation("general.validation_failed", language);

        throw new BadRequestError(errorMessage, {
          errors: formattedErrors,
          details: error.errors,
        });
      }
      throw error;
    }
  };
};

export const validateParams = (schema: ZodSchema) => {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      req.params = schema.parse(req.params);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        // Get language for translation
        const language = req.getLanguage ? req.getLanguage() : "en";

        const formattedErrors = error.errors.map(err => ({
          field: err.path.join("."),
          message: err.message,
          code: err.code,
        }));

        const errorMessage = translateValidation("general.validation_failed", language);

        throw new BadRequestError(errorMessage, {
          errors: formattedErrors,
          details: error.errors,
        });
      }
      throw error;
    }
  };
};

export const validateQuery = (schema: ZodSchema) => {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      req.query = schema.parse(req.query);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        // Get language for translation
        const language = req.getLanguage ? req.getLanguage() : "en";

        const formattedErrors = error.errors.map(err => ({
          field: err.path.join("."),
          message: err.message,
          code: err.code,
        }));

        const errorMessage = translateValidation("general.validation_failed", language);

        throw new BadRequestError(errorMessage, {
          errors: formattedErrors,
          details: error.errors,
        });
      }
      throw error;
    }
  };
};

// Helper to create typed request handlers
export type ValidatedRequest<T = any> = Request & T;

// Custom error formatter for API responses
export const formatZodError = (error: ZodError) => {
  return {
    success: false,
    message: "Validation failed",
    errors: error.errors.map(err => ({
      field: err.path.join("."),
      message: err.message,
      code: err.code,
    })),
  };
};
