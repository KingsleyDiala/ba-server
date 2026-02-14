/**
 * Mobile Access Middleware
 * Enforces instructor mobile feature restrictions on the backend.
 * Only applies to mobile requests from instructor accounts.
 */

import { Request, Response, NextFunction } from "express";
import asyncHandler from "express-async-handler";
import { getInstructorMobileRestrictions } from "@/services/db/fahrschule/instructor-mobile-settings.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
import { ForbiddenError } from "@/middleware/appError.js";

type MobileFeature =
  | "availability_self_edit"
  | "student_contact_visible"
  | "document_access_enabled"
  | "mobile_access_enabled";

/**
 * Middleware factory to check if a specific mobile feature is enabled for the instructor.
 * Only enforced for mobile requests from instructor accounts.
 */
export const requireMobileFeature = (feature: MobileFeature) =>
  asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
    // Only enforce for mobile requests
    if (req.headers["x-client-type"] !== "mobile") {
      return next();
    }

    const account = req.account;
    if (!account || account.entity_type !== "INSTRUCTOR" || !account.entity_id) {
      return next();
    }

    const restrictions = await getInstructorMobileRestrictions(account.entity_id);
    if (!restrictions[feature as keyof typeof restrictions]) {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      throw new ForbiddenError(rm.error.auth.mobileFeatureDisabled());
    }

    next();
  });

/**
 * Middleware to enforce lesson management mode.
 * Blocks write operations (POST, PATCH, DELETE) when lesson_management_mode is READ_ONLY.
 */
export const requireLessonWriteAccess = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    // Only enforce for mobile requests with write methods
    if (req.headers["x-client-type"] !== "mobile") {
      return next();
    }
    if (!["POST", "PATCH", "PUT", "DELETE"].includes(req.method)) {
      return next();
    }

    const account = req.account;
    if (!account || account.entity_type !== "INSTRUCTOR" || !account.entity_id) {
      return next();
    }

    const restrictions = await getInstructorMobileRestrictions(account.entity_id);
    if (restrictions.lesson_management_mode === "READ_ONLY") {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      throw new ForbiddenError(rm.error.auth.mobileFeatureDisabled());
    }

    next();
  }
);
