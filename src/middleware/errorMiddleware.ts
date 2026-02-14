import { Request, Response, NextFunction } from "express";
import { AppError } from "./appError.js";
import { getLanguageFromRequest, translateError } from "../utils/translate.js";
import { logger } from "../utils/logger.js";

// Middleware to handle 404 Not Found errors
const notFound = (req: Request, _: Response, next: NextFunction) => {
  const language = getLanguageFromRequest(req);
  const message = translateError("server.not_found", language);
  const error = new AppError(message, 404);
  next(error);
};

// Helper to send admin notification for critical errors
async function notifyAdminsOfCriticalError(err: AppError, req: Request) {
  // Only notify for 5xx errors (server errors)
  if (err.statusCode >= 500) {
    try {
      // Dynamic import to avoid circular dependencies
      const { createNotification } = await import("@/services/notification-service.js");
      const { createSystemErrorNotification } = await import("@/utils/notification-templates.js");
      const prisma = (await import("@/prismaClient.js")).default;

      // Get all admin accounts (users with admin roles)
      const adminAccounts = await prisma.account.findMany({
        where: {
          deleted_at: null,
          account_roles: {
            some: {
              role: {
                name: {
                  in: ["ADMIN", "SUPER_ADMIN", "SYSTEM_ADMIN"],
                },
                deleted_at: null,
              },
              deleted_at: null,
            },
          },
        },
        select: { id: true },
      });

      // Send notification to each admin
      for (const admin of adminAccounts) {
        const notificationData = createSystemErrorNotification({
          account_id: admin.id,
          errorType: err.constructor.name,
          errorMessage: err.message,
          stackTrace: err.stack,
          affectedResource: `${req.method} ${req.path}`,
          entity_id: `error-${Date.now()}`,
          metadata: {
            method: req.method,
            path: req.path,
            statusCode: err.statusCode,
            userAgent: req.get("user-agent"),
            ip: req.ip,
          },
        });

        await createNotification(notificationData);
      }
    } catch (notificationError) {
      // Log but don't fail the request if notification fails
      logger.error("Failed to send error notification", notificationError as Error);
    }
  }
}

// Middleware to handle all errors
const errorHandler = async (err: AppError, req: Request, res: Response, _: NextFunction) => {
  const statusCode = err.statusCode || 500;
  const language = getLanguageFromRequest(req);

  // Notify admins of critical errors (non-blocking, skip in test environment)
  if (process.env.NODE_ENV !== "test") {
    notifyAdminsOfCriticalError(err, req).catch(e => logger.error("Admin notification failed", e));
  }

  // Use translated message if available, otherwise use original message
  let message = err.message || translateError("server.internal_error", language);

  // Check if the error message is a translation key and translate it
  if (err.translationKey) {
    message = translateError(err.translationKey, language, err.translationOptions);
  } else if (statusCode === 500 && err.message === "Internal Server Error") {
    message = translateError("server.internal_error", language);
  }

  const details = err.details || {};

  // Send the error response
  res.status(statusCode).json({
    success: false,
    details: details,
    message: message,
    stack: process.env.NODE_ENV === "production" ? null : err.stack,
  });
};

export { notFound, errorHandler };
