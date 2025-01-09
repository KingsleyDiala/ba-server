import { Request, Response, NextFunction } from "express";
import { AppError } from "./appError.js";

// Middleware to handle 404 Not Found errors
const notFound = (req: Request, _: Response, next: NextFunction) => {
  const error = new AppError(`Not Found - ${req.originalUrl}`, 404);
  next(error);
};

// Middleware to handle all errors
const errorHandler = (
  err: AppError,
  _: Request,
  res: Response,
  __: NextFunction
) => {
  const statusCode = err.statusCode || 500;
  const message = err.message || "Internal Server Error";

  // Log the error stack in development mode
  if (process.env.NODE_ENV !== "production") {
    console.error(err.stack);
  }

  // Send the error response
  res.status(statusCode).json({
    success: false,
    message: message,
    stack: process.env.NODE_ENV === "production" ? null : err.stack,
  });
};

export { notFound, errorHandler };
