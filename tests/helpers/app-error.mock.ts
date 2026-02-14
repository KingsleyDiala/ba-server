/**
 * Comprehensive AppError Mock
 * Provides all error classes from @/middleware/appError.js for test mocking
 *
 * Usage with jest.unstable_mockModule:
 * ```typescript
 * import { appErrorMock } from "../helpers/app-error.mock.js";
 *
 * jest.unstable_mockModule("path/to/appError.js", () => appErrorMock);
 * ```
 */

// Base AppError class mock
class AppError extends Error {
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
    this.name = "AppError";
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    this.details = details;
    this.translationKey = translationKey;
    this.translationOptions = translationOptions;
  }

  toJSON() {
    return {
      status: this.statusCode,
      error: this.statusCode >= 400 && this.statusCode < 500 ? "Client Error" : "Server Error",
      message: this.message,
      ...(this.details && { details: this.details }),
    };
  }
}

// 400 Bad Request
class BadRequestError extends AppError {
  constructor(message = "Bad request", details?: Record<string, any>, translationKey?: string) {
    super(message, 400, details, true, translationKey);
    this.name = "BadRequestError";
  }
}

// 401 Unauthorized
class UnauthorizedError extends AppError {
  constructor(message = "Unauthorized access", details?: Record<string, any>, translationKey?: string) {
    super(message, 401, details, true, translationKey);
    this.name = "UnauthorizedError";
  }
}

// 402 Payment Required
class PaymentRequiredError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 402, details);
    this.name = "PaymentRequiredError";
  }
}

// 403 Forbidden
class ForbiddenError extends AppError {
  constructor(message = "Access forbidden", details?: Record<string, any>, translationKey?: string) {
    super(message, 403, details, true, translationKey);
    this.name = "ForbiddenError";
  }
}

// 404 Not Found
class NotFoundError extends AppError {
  constructor(message = "Resource not found", details?: Record<string, any>, translationKey?: string) {
    super(message, 404, details, true, translationKey);
    this.name = "NotFoundError";
  }
}

// 405 Method Not Allowed
class MethodNotAllowedError extends AppError {
  constructor(message = "Method not allowed", details?: Record<string, any>) {
    super(message, 405, details);
    this.name = "MethodNotAllowedError";
  }
}

// 406 Not Acceptable
class NotAcceptableError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 406, details);
    this.name = "NotAcceptableError";
  }
}

// 408 Request Timeout
class RequestTimeoutError extends AppError {
  constructor(message = "Request timeout", details?: Record<string, any>) {
    super(message, 408, details);
    this.name = "RequestTimeoutError";
  }
}

// 409 Conflict
class ConflictError extends AppError {
  constructor(message = "Resource conflict", details?: Record<string, any>, translationKey?: string) {
    super(message, 409, details, true, translationKey);
    this.name = "ConflictError";
  }
}

// 412 Precondition Failed
class PreconditionFailedError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 412, details);
    this.name = "PreconditionFailedError";
  }
}

// 413 Payload Too Large
class PayloadTooLargeError extends AppError {
  constructor(message = "Payload too large", details?: Record<string, any>) {
    super(message, 413, details);
    this.name = "PayloadTooLargeError";
  }
}

// 415 Unsupported Media Type
class UnsupportedMediaTypeError extends AppError {
  constructor(message = "Unsupported media type", details?: Record<string, any>) {
    super(message, 415, details);
    this.name = "UnsupportedMediaTypeError";
  }
}

// 417 Expectation Failed
class ExpectationFailedError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 417, details);
    this.name = "ExpectationFailedError";
  }
}

// 422 Validation Error
class ValidationError extends AppError {
  constructor(
    message: string,
    details?: Record<string, any>,
    translationKey?: string,
    translationOptions?: any
  ) {
    super(message, 422, details, true, translationKey, translationOptions);
    this.name = "ValidationError";
  }
}

// 423 Locked
class LockedError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 423, details);
    this.name = "LockedError";
  }
}

// 429 Rate Limit
class RateLimitError extends AppError {
  constructor(message = "Too many requests", details?: Record<string, any>, translationKey = "server.too_many_requests") {
    super(message, 429, details, true, translationKey);
    this.name = "RateLimitError";
  }
}

// 500 Internal Server Error
class InternalServerError extends AppError {
  constructor(message = "Internal server error", details?: Record<string, any>, translationKey?: string) {
    super(message, 500, details, false, translationKey);
    this.name = "InternalServerError";
  }
}

// 501 Not Implemented
class NotImplementedError extends AppError {
  constructor(message = "Not implemented", details?: Record<string, any>) {
    super(message, 501, details, false);
    this.name = "NotImplementedError";
  }
}

// 502 Bad Gateway
class BadGatewayError extends AppError {
  constructor(message = "Bad gateway", details?: Record<string, any>) {
    super(message, 502, details, false);
    this.name = "BadGatewayError";
  }
}

// 503 Service Unavailable
class ServiceUnavailableError extends AppError {
  constructor(message = "Service unavailable", details?: Record<string, any>) {
    super(message, 503, details, false);
    this.name = "ServiceUnavailableError";
  }
}

// 504 Gateway Timeout
class GatewayTimeoutError extends AppError {
  constructor(message = "Gateway timeout", details?: Record<string, any>) {
    super(message, 504, details, false);
    this.name = "GatewayTimeoutError";
  }
}

// Custom 500 variants
class DatabaseError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 500, { ...details, errorType: "DATABASE_ERROR" }, false);
    this.name = "DatabaseError";
  }
}

class NetworkError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 500, { ...details, errorType: "NETWORK_ERROR" }, false);
    this.name = "NetworkError";
  }
}

// 401 variants
class AuthenticationError extends AppError {
  constructor(message = "Authentication failed", details?: Record<string, any>) {
    super(message, 401, { ...details, errorType: "AUTHENTICATION_ERROR" });
    this.name = "AuthenticationError";
  }
}

class SessionExpiredError extends AppError {
  constructor(message = "Session expired", details?: Record<string, any>) {
    super(message, 401, { ...details, errorType: "SESSION_EXPIRED" });
    this.name = "SessionExpiredError";
  }
}

class TokenError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 401, { ...details, errorType: "TOKEN_ERROR" });
    this.name = "TokenError";
  }
}

// 403 variants
class PermissionError extends AppError {
  constructor(message = "Insufficient permissions", details?: Record<string, any>) {
    super(message, 403, { ...details, errorType: "PERMISSION_ERROR" });
    this.name = "PermissionError";
  }
}

// 400 variants
class BusinessLogicError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 400, { ...details, errorType: "BUSINESS_LOGIC_ERROR" });
    this.name = "BusinessLogicError";
  }
}

// 500 variants
class ConfigurationError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 500, { ...details, errorType: "CONFIGURATION_ERROR" }, false);
    this.name = "ConfigurationError";
  }
}

class ExternalServiceError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 502, { ...details, errorType: "EXTERNAL_SERVICE_ERROR" }, false);
    this.name = "ExternalServiceError";
  }
}

class FileSystemError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 500, { ...details, errorType: "FILE_SYSTEM_ERROR" }, false);
    this.name = "FileSystemError";
  }
}

class MaintenanceModeError extends AppError {
  constructor(message = "System is under maintenance", details?: Record<string, any>) {
    super(message, 503, { ...details, errorType: "MAINTENANCE_MODE" }, false);
    this.name = "MaintenanceModeError";
  }
}

// Error Factory mock
const ErrorFactory = {
  validationError: (field: string, value: any, rule: string, customMessage?: string) => {
    return new ValidationError(customMessage || `Validation failed for field '${field}'`, {
      field,
      value,
      rule,
      errorType: "FIELD_VALIDATION",
    });
  },
  constraintViolation: (constraint: string, details?: Record<string, any>) => {
    return new ConflictError(`Database constraint violation: ${constraint}`, {
      constraint,
      errorType: "CONSTRAINT_VIOLATION",
      ...details,
    });
  },
  resourceExists: (resource: string, identifier: string) => {
    return new ConflictError(`${resource} already exists`, {
      resource,
      identifier,
      errorType: "RESOURCE_EXISTS",
    });
  },
  resourceNotFound: (resource: string, identifier: string) => {
    return new NotFoundError(`${resource} not found`, {
      resource,
      identifier,
      errorType: "RESOURCE_NOT_FOUND",
    });
  },
  invalidCredentials: (details?: Record<string, any>) => {
    return new AuthenticationError("Invalid credentials", {
      errorType: "INVALID_CREDENTIALS",
      ...details,
    });
  },
  accountDeactivated: (accountId: string) => {
    return new ForbiddenError("Account is deactivated", {
      accountId,
      errorType: "ACCOUNT_DEACTIVATED",
    });
  },
  accountLocked: (accountId: string, lockReason?: string) => {
    return new LockedError("Account is locked", {
      accountId,
      lockReason,
      errorType: "ACCOUNT_LOCKED",
    });
  },
  rateLimitExceeded: (limit: number, window: string, retryAfter?: number) => {
    return new RateLimitError("Rate limit exceeded", {
      limit,
      window,
      retryAfter,
      errorType: "RATE_LIMIT_EXCEEDED",
    });
  },
  externalServiceDown: (serviceName: string, status?: number) => {
    return new ExternalServiceError(`External service ${serviceName} is unavailable`, {
      serviceName,
      status,
      errorType: "SERVICE_DOWN",
    });
  },
  fileNotFound: (filePath: string) => {
    return new NotFoundError("File not found", {
      filePath,
      errorType: "FILE_NOT_FOUND",
    });
  },
  fileUploadError: (reason: string, details?: Record<string, any>) => {
    return new BadRequestError(`File upload failed: ${reason}`, {
      reason,
      errorType: "FILE_UPLOAD_ERROR",
      ...details,
    });
  },
  insufficientRole: (requiredRole: string, currentRole: string) => {
    return new PermissionError("Insufficient role permissions", {
      requiredRole,
      currentRole,
      errorType: "INSUFFICIENT_ROLE",
    });
  },
  operationNotAllowed: (operation: string, reason: string) => {
    return new BusinessLogicError(`Operation '${operation}' not allowed: ${reason}`, {
      operation,
      reason,
      errorType: "OPERATION_NOT_ALLOWED",
    });
  },
  withContext: (error: AppError, context: Record<string, any>) => {
    error.details = { ...(error.details || {}), ...context };
    return error;
  },
};

// Error Utilities mock
const ErrorUtils = {
  isOperational: (error: Error) => {
    if (error instanceof AppError) {
      return error.isOperational;
    }
    return false;
  },
  getStatusCode: (error: Error) => {
    if (error instanceof AppError) {
      return error.statusCode;
    }
    return 500;
  },
  formatForLog: (error: Error, context?: Record<string, any>) => {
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
        errorType: (error.details as any)?.errorType || "APP_ERROR",
      };
    }

    return {
      ...baseLog,
      statusCode: 500,
      isOperational: false,
      errorType: "UNKNOWN_ERROR",
    };
  },
  fromStatusCode: (statusCode: number, message?: string, details?: Record<string, any>) => {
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
      case 409:
        return new ConflictError(defaultMessage, details);
      case 422:
        return new ValidationError(defaultMessage, details);
      case 429:
        return new RateLimitError(defaultMessage, details);
      case 500:
        return new InternalServerError(defaultMessage, details);
      default:
        return new AppError(defaultMessage, statusCode, details);
    }
  },
};

/**
 * Complete appError mock object for use with jest.unstable_mockModule
 */
export const appErrorMock = {
  __esModule: true,
  // Base error
  AppError,
  // HTTP 4xx errors
  BadRequestError,
  UnauthorizedError,
  PaymentRequiredError,
  ForbiddenError,
  NotFoundError,
  MethodNotAllowedError,
  NotAcceptableError,
  RequestTimeoutError,
  ConflictError,
  PreconditionFailedError,
  PayloadTooLargeError,
  UnsupportedMediaTypeError,
  ExpectationFailedError,
  ValidationError,
  LockedError,
  RateLimitError,
  // HTTP 5xx errors
  InternalServerError,
  NotImplementedError,
  BadGatewayError,
  ServiceUnavailableError,
  GatewayTimeoutError,
  // Custom errors
  DatabaseError,
  NetworkError,
  AuthenticationError,
  SessionExpiredError,
  TokenError,
  PermissionError,
  BusinessLogicError,
  ConfigurationError,
  ExternalServiceError,
  FileSystemError,
  MaintenanceModeError,
  // Utilities
  ErrorFactory,
  ErrorUtils,
};

// Export individual classes for direct usage if needed
export {
  AppError,
  BadRequestError,
  UnauthorizedError,
  PaymentRequiredError,
  ForbiddenError,
  NotFoundError,
  MethodNotAllowedError,
  NotAcceptableError,
  RequestTimeoutError,
  ConflictError,
  PreconditionFailedError,
  PayloadTooLargeError,
  UnsupportedMediaTypeError,
  ExpectationFailedError,
  ValidationError,
  LockedError,
  RateLimitError,
  InternalServerError,
  NotImplementedError,
  BadGatewayError,
  ServiceUnavailableError,
  GatewayTimeoutError,
  DatabaseError,
  NetworkError,
  AuthenticationError,
  SessionExpiredError,
  TokenError,
  PermissionError,
  BusinessLogicError,
  ConfigurationError,
  ExternalServiceError,
  FileSystemError,
  MaintenanceModeError,
  ErrorFactory,
  ErrorUtils,
};
