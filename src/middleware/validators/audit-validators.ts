import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { BadRequestError } from "../appError.js";

// Validation schema for entity audit logs
const entityAuditLogsParamsSchema = z.object({
  entity: z
    .string()
    .min(1, "Entity is required")
    .max(50, "Entity name must be 50 characters or less")
    .regex(/^[A-Za-z][A-Za-z0-9]*$/, "Entity must be a valid model name"),
  entity_id: z
    .string()
    .min(1, "Entity ID is required")
    .max(100, "Entity ID must be 100 characters or less"),
});

// Validation schema for account audit logs
const accountAuditLogsParamsSchema = z.object({
  account_id: z
    .string()
    .min(1, "Account ID is required")
    .max(100, "Account ID must be 100 characters or less"),
});

// Validation schema for query parameters
const auditLogsQuerySchema = z.object({
  limit: z
    .string()
    .optional()
    .refine(val => {
      if (!val) {
        return true;
      }
      const num = parseInt(val);
      return !isNaN(num) && num >= 1 && num <= 1000;
    }, "Limit must be a number between 1 and 1000"),
});

// Middleware to validate entity audit logs request
export const validateEntityAuditLogsRequest = (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  try {
    // Validate params
    const paramsResult = entityAuditLogsParamsSchema.safeParse(req.params);
    if (!paramsResult.success) {
      const errors = paramsResult.error.errors.map(err => err.message).join(", ");
      throw new BadRequestError(`Invalid parameters: ${errors}`);
    }

    // Validate query
    const queryResult = auditLogsQuerySchema.safeParse(req.query);
    if (!queryResult.success) {
      const errors = queryResult.error.errors.map(err => err.message).join(", ");
      throw new BadRequestError(`Invalid query parameters: ${errors}`);
    }

    next();
  } catch (error) {
    next(error);
  }
};

// Middleware to validate account audit logs request
export const validateAccountAuditLogsRequest = (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  try {
    // Validate params
    const paramsResult = accountAuditLogsParamsSchema.safeParse(req.params);
    if (!paramsResult.success) {
      const errors = paramsResult.error.errors.map(err => err.message).join(", ");
      throw new BadRequestError(`Invalid parameters: ${errors}`);
    }

    // Validate query
    const queryResult = auditLogsQuerySchema.safeParse(req.query);
    if (!queryResult.success) {
      const errors = queryResult.error.errors.map(err => err.message).join(", ");
      throw new BadRequestError(`Invalid query parameters: ${errors}`);
    }

    next();
  } catch (error) {
    next(error);
  }
};
