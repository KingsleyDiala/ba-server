import { Request, Response, NextFunction } from "express";
import { AppError } from "./appError.js";
import { getLanguageFromRequest, translateError } from "../utils/translate.js";

// Middleware to handle 404 Not Found errors
const notFound = (req: Request, _: Response, next: NextFunction) => {
  const language = getLanguageFromRequest(req);
  const message = translateError("server.not_found", language);
  const error = new AppError(message, 404);
  next(error);
};

// Middleware to handle all errors
const errorHandler = (err: AppError, req: Request, res: Response, __: NextFunction) => {
  const statusCode = err.statusCode || 500;
  const language = getLanguageFromRequest(req);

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
