import { z } from "zod";
import { Request, Response, NextFunction } from "express";
import { BadRequestError } from "../appError.js";

/**
 * Schema for creating a new role
 */
export const createRoleSchema = z.object({
  name: z
    .string()
    .min(2, "Role name must be at least 2 characters")
    .max(50, "Role name must be at most 50 characters")
    .regex(/^[A-Z_]+$/, "Role name must be uppercase with underscores only"),
  description: z.string().max(255, "Description must be at most 255 characters").optional(),
  permission_ids: z
    .array(z.string().uuid("Invalid permission ID"))
    .min(1, "At least one permission is required"),
});

/**
 * Schema for updating a role
 */
export const updateRoleSchema = z.object({
  name: z
    .string()
    .min(2, "Role name must be at least 2 characters")
    .max(50, "Role name must be at most 50 characters")
    .regex(/^[A-Z_]+$/, "Role name must be uppercase with underscores only")
    .optional(),
  description: z.string().max(255, "Description must be at most 255 characters").optional(),
  permission_ids: z.array(z.string().uuid("Invalid permission ID")).optional(),
});

/**
 * Middleware to validate create role request body
 */
export function validateCreateRole(req: Request, _res: Response, next: NextFunction) {
  try {
    const result = createRoleSchema.safeParse(req.body);

    if (!result.success) {
      const errors = result.error.errors.map(err => ({
        field: err.path.join("."),
        message: err.message,
      }));

      throw new BadRequestError("Validation failed", { errors });
    }

    req.body = result.data;
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Middleware to validate update role request body
 */
export function validateUpdateRole(req: Request, _res: Response, next: NextFunction) {
  try {
    const result = updateRoleSchema.safeParse(req.body);

    if (!result.success) {
      const errors = result.error.errors.map(err => ({
        field: err.path.join("."),
        message: err.message,
      }));

      throw new BadRequestError("Validation failed", { errors });
    }

    // Ensure at least one field is being updated
    if (
      result.data.name === undefined &&
      result.data.description === undefined &&
      result.data.permission_ids === undefined
    ) {
      throw new BadRequestError("At least one field must be provided for update");
    }

    req.body = result.data;
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Middleware to validate role ID parameter
 */
export function validateRoleId(req: Request, _res: Response, next: NextFunction) {
  try {
    const { id } = req.params;

    if (!id) {
      throw new BadRequestError("Role ID is required");
    }

    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(id)) {
      throw new BadRequestError("Invalid role ID format");
    }

    next();
  } catch (error) {
    next(error);
  }
}

export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;
