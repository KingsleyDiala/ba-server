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

// Validation schema for self-service "my logs" query parameters
const VALID_ACTIONS = [
  // CRUD
  "CREATE",
  "UPDATE",
  "DELETE",
  "DOWNLOAD",
  "EXPORT",
  "ACTIVATE",
  "DISABLE",
  "REACTIVATE",
  // Auth
  "LOGIN_SUCCESS",
  "LOGIN_FAILED",
  "LOGIN_FAILED_2FA",
  "LOGIN_FAILED_BACKUP",
  "LOGIN_TRUSTED_DEVICE",
  "LOGIN_2FA_REQUIRED",
  "LOGIN_2FA_SETUP_REQUIRED",
  "LOGOUT_SUCCESS",
  "LOGOUT_OTHER_DEVICES",
  "ACCOUNT_LOCKED",
  "ACCOUNT_UNLOCKED",
  "NEW_DEVICE_LOGIN",
  "NEW_LOCATION_LOGIN",
  "TOKEN_REFRESH_SUCCESS",
  "TOKEN_REFRESH_FAILED",
  "RATE_LIMIT_EXCEEDED",
  // 2FA
  "TWO_FACTOR_VERIFIED",
  "TWO_FACTOR_BACKUP_CODE_USED",
  "TWO_FACTOR_EMAIL_VERIFIED",
  "2FA_SETUP_INITIATED",
  "2FA_ENABLED",
  "2FA_DISABLED",
  "2FA_EMAIL_SENT",
  "2FA_BACKUP_REGENERATED",
  // Account management
  "ACCOUNT_CREATED",
  "ACCOUNT_UPDATED",
  "ACCOUNT_DELETION_REQUESTED",
  "ACCOUNTS_DELETED",
  "ENTITY_ACCOUNT_CREATED",
  "EMAIL_VERIFIED",
  "INITIAL_PASSWORD_SET",
  "PASSWORD_RESET_REQUESTED",
  "PASSWORD_CHANGED",
  "PASSWORD_CHANGE_FAILED",
  "SESSION_REVOKED",
  "TRUSTED_DEVICE_REVOKED",
  "ALL_TRUSTED_DEVICES_REVOKED",
  // Roles
  "ROLE_ASSIGNED",
  "ROLE_REMOVED",
  "ROLE_CREATED",
  "ROLE_UPDATED",
  "ROLE_DELETED",
  // Data management
  "CREATED",
  "UPDATED",
  "DELETED",
  "SOFT_DELETED",
  "HARD_DELETED",
  "RESTORED",
  "ANONYMIZED",
  "BLOCKED",
  // Financial
  "FINALIZED",
  "VOIDED",
  "PAYMENT_RECORDED",
  "STATUS_CHANGED",
  "BULK_UPDATE",
  "BULK_DELETE",
];

const myAuditLogsQuerySchema = z.object({
  limit: z
    .string()
    .optional()
    .refine(val => {
      if (!val) {
        return true;
      }
      const num = parseInt(val);
      return !isNaN(num) && num >= 1 && num <= 200;
    }, "Limit must be a number between 1 and 200"),
  offset: z
    .string()
    .optional()
    .refine(val => {
      if (!val) {
        return true;
      }
      const num = parseInt(val);
      return !isNaN(num) && num >= 0;
    }, "Offset must be a non-negative number"),
  action: z
    .string()
    .optional()
    .refine(
      val => {
        if (!val) {
          return true;
        }
        return VALID_ACTIONS.includes(val);
      },
      `Action must be one of: ${VALID_ACTIONS.join(", ")}`
    ),
  entity: z.string().max(50, "Entity must be 50 characters or less").optional(),
  search: z.string().max(100, "Search must be 100 characters or less").optional(),
  startDate: z
    .string()
    .optional()
    .refine(val => {
      if (!val) {
        return true;
      }
      return !isNaN(Date.parse(val));
    }, "Start date must be a valid date"),
  endDate: z
    .string()
    .optional()
    .refine(val => {
      if (!val) {
        return true;
      }
      return !isNaN(Date.parse(val));
    }, "End date must be a valid date"),
});

// Middleware to validate self-service "my logs" request
export const validateMyAuditLogsRequest = (req: Request, _res: Response, next: NextFunction) => {
  try {
    const queryResult = myAuditLogsQuerySchema.safeParse(req.query);
    if (!queryResult.success) {
      const errors = queryResult.error.errors.map(err => err.message).join(", ");
      throw new BadRequestError(`Invalid query parameters: ${errors}`);
    }

    next();
  } catch (error) {
    next(error);
  }
};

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
