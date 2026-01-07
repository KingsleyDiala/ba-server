import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { Request, Response, NextFunction } from "express";
import { createValidationMessages } from "../../utils/validation-translation-helper.js";
import { hasAccountPermissions } from "../../services/db/auth/role-service.js";
import { ForbiddenError } from "../appError.js";
import { createResponseMessages } from "../../utils/response-translation-helper.js";
import { PERMISSIONS } from "../../constants/rbac.js";

/**
 * Create analytics validation schemas with dynamic translation
 */
function createAnalyticsValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // ISO date string regex (YYYY-MM-DD)
  const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

  // Analytics query parameters schema
  const analyticsQuerySchema = z
    .object({
      start_date: z
        .string({
          required_error: vm.general.requiredField(),
        })
        .regex(isoDateRegex, vm.date.isoDateRequired())
        .refine(
          val => {
            const date = new Date(val);
            return !isNaN(date.getTime());
          },
          { message: vm.date.invalid() }
        ),
      end_date: z
        .string({
          required_error: vm.general.requiredField(),
        })
        .regex(isoDateRegex, vm.date.isoDateRequired())
        .refine(
          val => {
            const date = new Date(val);
            return !isNaN(date.getTime());
          },
          { message: vm.date.invalid() }
        ),
      branch_id: z.string().uuid().optional(),
      granularity: z.enum(["daily", "weekly", "monthly"]).optional(),
    })
    .refine(
      data => {
        const start = new Date(data.start_date);
        const end = new Date(data.end_date);
        return start <= end;
      },
      {
        message: "Start date must be before or equal to end date",
        path: ["end_date"],
      }
    );

  // Instructor ID parameter schema
  const instructorIdParamSchema = z.object({
    instructorId: z.string().uuid(),
  });

  return {
    analyticsQuerySchema,
    instructorIdParamSchema,
    vm,
  };
}

/**
 * Validate analytics query parameters
 */
export const validateAnalyticsQuery = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    const language = req.getLanguage?.() || "en";
    const { analyticsQuerySchema, vm } = createAnalyticsValidationSchemas(language);

    try {
      // Validate query parameters
      analyticsQuerySchema.parse(req.query);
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
  }
);

/**
 * Validate instructor ID parameter and check permissions
 * Allows access if:
 * 1. User has READ_ANALYTICS permission (can view any instructor)
 * 2. User is the instructor being requested AND has READ_OWN_ANALYTICS permission
 */
export const validateInstructorIdParam = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    const language = req.getLanguage?.() || "en";
    const { instructorIdParamSchema, vm } = createAnalyticsValidationSchemas(language);
    const rm = createResponseMessages(language);

    try {
      // Validate instructor ID parameter
      instructorIdParamSchema.parse(req.params);

      const account = req.account;
      if (!account) {
        throw new ForbiddenError(rm.error.auth.accessDenied());
      }

      const instructorId = req.params.instructorId;

      // Check if user has full analytics permission
      const hasFullAnalytics = await hasAccountPermissions(account.id, [
        PERMISSIONS.READ_ANALYTICS,
      ]);
      if (hasFullAnalytics) {
        return next();
      }

      // Check if this is self-access and user has READ_OWN_ANALYTICS
      const hasOwnAnalytics = await hasAccountPermissions(account.id, [
        PERMISSIONS.READ_OWN_ANALYTICS,
      ]);

      // Get the instructor ID associated with this account (if any)
      // The account's entity_id should match the instructor ID if they're an instructor
      const isOwnData = account.entity_type === "INSTRUCTOR" && account.entity_id === instructorId;

      if (isOwnData && hasOwnAnalytics) {
        return next();
      }

      // Neither has full analytics nor is accessing own data
      throw new ForbiddenError(rm.error.auth.accessDenied());
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({
          success: false,
          message: error.errors[0]?.message || vm.general.validationFailed(),
          errors: error.errors,
        });
        return;
      }
      throw error;
    }
  }
);
