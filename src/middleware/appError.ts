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
  public translationKey?: string;
  public translationOptions?: any;

  constructor(
    message: string,
    statusCode: number,
    details?: Record<string, any>,
    isOperational = true,
    translationKey?: string,
    translationOptions?: any
  ) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    this.details = details;
    this.translationKey = translationKey;
    this.translationOptions = translationOptions;

    Error.captureStackTrace(this, this.constructor);
  }

  // Method to format the error as a JSON response
  toJSON(): ErrorResponse {
    return {
      status: this.statusCode,
      error: this.statusCode >= 400 && this.statusCode < 500 ? "Client Error" : "Server Error",
      message: this.message,
      ...(this.details && { details: this.details }),
    };
  }
}

// Specific error classes
export class NotFoundError extends AppError {
  constructor(
    message: string = "Resource not found",
    details?: Record<string, any>,
    translationKey?: string
  ) {
    // Only use translation key if message is the default "Resource not found"
    const useTranslationKey =
      message === "Resource not found" ? "server.not_found" : translationKey;
    super(message, 404, details, true, useTranslationKey);
  }
}

export class ConflictError extends AppError {
  constructor(
    message: string = "Resource conflict",
    details?: Record<string, any>,
    translationKey?: string
  ) {
    // Only use translation key if message is the default "Resource conflict"
    const useTranslationKey = message === "Resource conflict" ? "server.conflict" : translationKey;
    super(message, 409, details, true, useTranslationKey);
  }
}

export class BadRequestError extends AppError {
  constructor(
    message: string = "Bad request",
    details?: Record<string, any>,
    translationKey?: string
  ) {
    // Only use translation key if message is the default "Bad request"
    const useTranslationKey = message === "Bad request" ? "server.bad_request" : translationKey;
    super(message, 400, details, true, useTranslationKey);
  }
}

export class UnauthorizedError extends AppError {
  constructor(
    message: string = "Unauthorized access",
    details?: Record<string, any>,
    translationKey?: string
  ) {
    // Only use translation key if message is the default "Unauthorized access"
    const useTranslationKey =
      message === "Unauthorized access" ? "server.unauthorized" : translationKey;
    super(message, 401, details, true, useTranslationKey);
  }
}

export class ForbiddenError extends AppError {
  constructor(
    message: string = "Access forbidden",
    details?: Record<string, any>,
    translationKey?: string
  ) {
    // Only use translation key if message is the default "Access forbidden"
    const useTranslationKey = message === "Access forbidden" ? "server.forbidden" : translationKey;
    super(message, 403, details, true, useTranslationKey);
  }
}

export class InternalServerError extends AppError {
  constructor(
    message: string = "Internal server error",
    details?: Record<string, any>,
    translationKey?: string
  ) {
    // Only use translation key if message is the default "Internal server error"
    const useTranslationKey =
      message === "Internal server error" ? "server.internal_error" : translationKey;
    super(message, 500, details, false, useTranslationKey); // isOperational = false for server errors
  }
}

// Validation Error (422 Unprocessable Entity)
export class ValidationError extends AppError {
  constructor(
    message: string,
    details?: Record<string, any>,
    translationKey?: string,
    translationOptions?: any
  ) {
    super(message, 422, details, true, translationKey, translationOptions);
  }
}

// Rate Limit Error (429 Too Many Requests)
export class RateLimitError extends AppError {
  constructor(
    message: string = "Too many requests",
    details?: Record<string, any>,
    translationKey: string = "server.too_many_requests"
  ) {
    super(message, 429, details, true, translationKey);
  }
}

// Payment Required Error (402)
export class PaymentRequiredError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 402, details);
  }
}

// Method Not Allowed Error (405)
export class MethodNotAllowedError extends AppError {
  constructor(message: string = "Method not allowed", details?: Record<string, any>) {
    super(message, 405, details);
  }
}

// Not Acceptable Error (406)
export class NotAcceptableError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 406, details);
  }
}

// Request Timeout Error (408)
export class RequestTimeoutError extends AppError {
  constructor(message: string = "Request timeout", details?: Record<string, any>) {
    super(message, 408, details);
  }
}

// Payload Too Large Error (413)
export class PayloadTooLargeError extends AppError {
  constructor(message: string = "Payload too large", details?: Record<string, any>) {
    super(message, 413, details);
  }
}

// Unsupported Media Type Error (415)
export class UnsupportedMediaTypeError extends AppError {
  constructor(message: string = "Unsupported media type", details?: Record<string, any>) {
    super(message, 415, details);
  }
}

// Expectation Failed Error (417)
export class ExpectationFailedError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 417, details);
  }
}

// Locked Error (423) - useful for resource locking
export class LockedError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 423, details);
  }
}

// Precondition Failed Error (412)
export class PreconditionFailedError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 412, details);
  }
}

// Not Implemented Error (501)
export class NotImplementedError extends AppError {
  constructor(message: string = "Not implemented", details?: Record<string, any>) {
    super(message, 501, details, false);
  }
}

// Bad Gateway Error (502)
export class BadGatewayError extends AppError {
  constructor(message: string = "Bad gateway", details?: Record<string, any>) {
    super(message, 502, details, false);
  }
}

// Service Unavailable Error (503)
export class ServiceUnavailableError extends AppError {
  constructor(message: string = "Service unavailable", details?: Record<string, any>) {
    super(message, 503, details, false);
  }
}

// Gateway Timeout Error (504)
export class GatewayTimeoutError extends AppError {
  constructor(message: string = "Gateway timeout", details?: Record<string, any>) {
    super(message, 504, details, false);
  }
}

// Database Error (custom 500 variant)
export class DatabaseError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 500, { ...details, errorType: "DATABASE_ERROR" }, false);
  }
}

// Network Error (custom 500 variant)
export class NetworkError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 500, { ...details, errorType: "NETWORK_ERROR" }, false);
  }
}

// Authentication Error (401 variant with specific context)
export class AuthenticationError extends AppError {
  constructor(message: string = "Authentication failed", details?: Record<string, any>) {
    super(message, 401, { ...details, errorType: "AUTHENTICATION_ERROR" });
  }
}

// Session Expired Error (401 variant)
export class SessionExpiredError extends AppError {
  constructor(message: string = "Session expired", details?: Record<string, any>) {
    super(message, 401, { ...details, errorType: "SESSION_EXPIRED" });
  }
}

// Token Error (401 variant)
export class TokenError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 401, { ...details, errorType: "TOKEN_ERROR" });
  }
}

// Permission Error (403 variant)
export class PermissionError extends AppError {
  constructor(message: string = "Insufficient permissions", details?: Record<string, any>) {
    super(message, 403, { ...details, errorType: "PERMISSION_ERROR" });
  }
}

// Business Logic Error (400 variant)
export class BusinessLogicError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 400, { ...details, errorType: "BUSINESS_LOGIC_ERROR" });
  }
}

// Configuration Error (500 variant)
export class ConfigurationError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 500, { ...details, errorType: "CONFIGURATION_ERROR" }, false);
  }
}

// External Service Error (502 variant)
export class ExternalServiceError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 502, { ...details, errorType: "EXTERNAL_SERVICE_ERROR" }, false);
  }
}

// File System Error (500 variant)
export class FileSystemError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 500, { ...details, errorType: "FILE_SYSTEM_ERROR" }, false);
  }
}

// Maintenance Mode Error (503 variant)
export class MaintenanceModeError extends AppError {
  constructor(message: string = "System is under maintenance", details?: Record<string, any>) {
    super(message, 503, { ...details, errorType: "MAINTENANCE_MODE" }, false);
  }
}

// Error factory functions for common scenarios
export class ErrorFactory {
  // Validation errors with field-specific details
  static validationError(
    field: string,
    value: any,
    rule: string,
    customMessage?: string
  ): ValidationError {
    const message = customMessage || `Validation failed for field '${field}'`;
    return new ValidationError(message, {
      field,
      value,
      rule,
      errorType: "FIELD_VALIDATION",
    });
  }

  // Database constraint violation
  static constraintViolation(constraint: string, details?: Record<string, any>): ConflictError {
    return new ConflictError(`Database constraint violation: ${constraint}`, {
      constraint,
      errorType: "CONSTRAINT_VIOLATION",
      ...details,
    });
  }

  // Resource already exists
  static resourceExists(resource: string, identifier: string): ConflictError {
    return new ConflictError(`${resource} already exists`, {
      resource,
      identifier,
      errorType: "RESOURCE_EXISTS",
    });
  }

  // Resource not found with specific context
  static resourceNotFound(resource: string, identifier: string): NotFoundError {
    return new NotFoundError(`${resource} not found`, {
      resource,
      identifier,
      errorType: "RESOURCE_NOT_FOUND",
    });
  }

  // Invalid credentials
  static invalidCredentials(details?: Record<string, any>): AuthenticationError {
    return new AuthenticationError("Invalid credentials", {
      errorType: "INVALID_CREDENTIALS",
      ...details,
    });
  }

  // Account related errors
  static accountDeactivated(accountId: string): ForbiddenError {
    return new ForbiddenError("Account is deactivated", {
      accountId,
      errorType: "ACCOUNT_DEACTIVATED",
    });
  }

  static accountLocked(accountId: string, lockReason?: string): LockedError {
    return new LockedError("Account is locked", {
      accountId,
      lockReason,
      errorType: "ACCOUNT_LOCKED",
    });
  }

  // Rate limiting
  static rateLimitExceeded(limit: number, window: string, retryAfter?: number): RateLimitError {
    return new RateLimitError("Rate limit exceeded", {
      limit,
      window,
      retryAfter,
      errorType: "RATE_LIMIT_EXCEEDED",
    });
  }

  // External service errors
  static externalServiceDown(serviceName: string, status?: number): ExternalServiceError {
    return new ExternalServiceError(`External service ${serviceName} is unavailable`, {
      serviceName,
      status,
      errorType: "SERVICE_DOWN",
    });
  }

  // File operation errors
  static fileNotFound(filePath: string): NotFoundError {
    return new NotFoundError("File not found", {
      filePath,
      errorType: "FILE_NOT_FOUND",
    });
  }

  static fileUploadError(reason: string, details?: Record<string, any>): BadRequestError {
    return new BadRequestError(`File upload failed: ${reason}`, {
      reason,
      errorType: "FILE_UPLOAD_ERROR",
      ...details,
    });
  }

  // Permission errors
  static insufficientRole(requiredRole: string, currentRole: string): PermissionError {
    return new PermissionError("Insufficient role permissions", {
      requiredRole,
      currentRole,
      errorType: "INSUFFICIENT_ROLE",
    });
  }

  // Business logic errors
  static operationNotAllowed(operation: string, reason: string): BusinessLogicError {
    return new BusinessLogicError(`Operation '${operation}' not allowed: ${reason}`, {
      operation,
      reason,
      errorType: "OPERATION_NOT_ALLOWED",
    });
  }

  // Generic error with context
  static withContext(error: AppError, context: Record<string, any>): AppError {
    error.details = { ...(error.details || {}), ...context };
    return error;
  }
}

// Utility functions
export class ErrorUtils {
  // Check if error is operational (safe to show to client)
  static isOperational(error: Error): boolean {
    if (error instanceof AppError) {
      return error.isOperational;
    }
    return false;
  }

  // Get error status code
  static getStatusCode(error: Error): number {
    if (error instanceof AppError) {
      return error.statusCode;
    }
    return 500; // Default to internal server error
  }

  // Format error for logging
  static formatForLog(error: Error, context?: Record<string, any>): Record<string, any> {
    const baseLog = {
      message: error.message,
      stack: error.stack,
      timestamp: new Date().toISOString(),
      ...context,
    };

    if (error instanceof AppError) {
      return {
        ...baseLog,
        statusCode: error.statusCode,
        isOperational: error.isOperational,
        details: error.details,
        errorType: error.details?.errorType || "APP_ERROR",
      };
    }

    return {
      ...baseLog,
      statusCode: 500,
      isOperational: false,
      errorType: "UNKNOWN_ERROR",
    };
  }

  // Create error from HTTP status code
  static fromStatusCode(
    statusCode: number,
    message?: string,
    details?: Record<string, any>
  ): AppError {
    const defaultMessage = message || "An error occurred";

    switch (statusCode) {
      case 400:
        return new BadRequestError(defaultMessage, details);
      case 401:
        return new UnauthorizedError(defaultMessage, details);
      case 402:
        return new PaymentRequiredError(defaultMessage, details);
      case 403:
        return new ForbiddenError(defaultMessage, details);
      case 404:
        return new NotFoundError(defaultMessage, details);
      case 405:
        return new MethodNotAllowedError(defaultMessage, details);
      case 406:
        return new NotAcceptableError(defaultMessage, details);
      case 408:
        return new RequestTimeoutError(defaultMessage, details);
      case 409:
        return new ConflictError(defaultMessage, details);
      case 412:
        return new PreconditionFailedError(defaultMessage, details);
      case 413:
        return new PayloadTooLargeError(defaultMessage, details);
      case 415:
        return new UnsupportedMediaTypeError(defaultMessage, details);
      case 417:
        return new ExpectationFailedError(defaultMessage, details);
      case 422:
        return new ValidationError(defaultMessage, details);
      case 423:
        return new LockedError(defaultMessage, details);
      case 429:
        return new RateLimitError(defaultMessage, details);
      case 500:
        return new InternalServerError(defaultMessage, details);
      case 501:
        return new NotImplementedError(defaultMessage, details);
      case 502:
        return new BadGatewayError(defaultMessage, details);
      case 503:
        return new ServiceUnavailableError(defaultMessage, details);
      case 504:
        return new GatewayTimeoutError(defaultMessage, details);
      default:
        return new AppError(defaultMessage, statusCode, details);
    }
  }
}
