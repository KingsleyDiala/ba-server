// Define the error response structure
interface ErrorResponse {
  status: number;
  error: string;
  message: string;
  details?: Record<string, any>; // Optional details object
}

// Base AppError class
export class AppError extends Error {
  public statusCode: number;
  public isOperational: boolean;
  public details?: Record<string, any>;

  constructor(
    message: string,
    statusCode: number,
    details?: Record<string, any>,
    isOperational = true
  ) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    this.details = details;

    Error.captureStackTrace(this, this.constructor);
  }

  // Method to format the error as a JSON response
  toJSON(): ErrorResponse {
    return {
      status: this.statusCode,
      error:
        this.statusCode >= 400 && this.statusCode < 500
          ? "Client Error"
          : "Server Error",
      message: this.message,
      ...(this.details && { details: this.details }),
    };
  }
}

// Specific error classes
export class NotFoundError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 404, details);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 409, details);
  }
}

export class BadRequestError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 400, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 401, details);
  }
}

export class ForbiddenError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 403, details);
  }
}

export class InternalServerError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 500, details, false); // isOperational = false for server errors
  }
}
