import { describe, it, expect } from "@jest/globals";
import {
  AppError,
  NotFoundError,
  ConflictError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  InternalServerError,
  ValidationError,
  RateLimitError,
  PaymentRequiredError,
  MethodNotAllowedError,
  NotAcceptableError,
  RequestTimeoutError,
  PayloadTooLargeError,
  UnsupportedMediaTypeError,
  ExpectationFailedError,
  LockedError,
  PreconditionFailedError,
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
} from "../../../src/middleware/appError.js";

describe("AppError Classes", () => {
  describe("AppError (Base Class)", () => {
    it("should create an error with all properties", () => {
      const error = new AppError("Test error", 400, { field: "test" }, true, "test.key", { count: 1 });

      expect(error.message).toBe("Test error");
      expect(error.statusCode).toBe(400);
      expect(error.details).toEqual({ field: "test" });
      expect(error.isOperational).toBe(true);
      expect(error.translationKey).toBe("test.key");
      expect(error.translationOptions).toEqual({ count: 1 });
    });

    it("should have isOperational default to true", () => {
      const error = new AppError("Test error", 400);

      expect(error.isOperational).toBe(true);
    });

    it("should be an instance of Error", () => {
      const error = new AppError("Test error", 400);

      expect(error).toBeInstanceOf(Error);
    });

    it("should have a stack trace", () => {
      const error = new AppError("Test error", 400);

      expect(error.stack).toBeDefined();
    });

    describe("toJSON", () => {
      it("should format 4xx error as Client Error", () => {
        const error = new AppError("Bad request", 400);
        const json = error.toJSON();

        expect(json).toEqual({
          status: 400,
          error: "Client Error",
          message: "Bad request",
        });
      });

      it("should format 5xx error as Server Error", () => {
        const error = new AppError("Server error", 500);
        const json = error.toJSON();

        expect(json).toEqual({
          status: 500,
          error: "Server Error",
          message: "Server error",
        });
      });

      it("should include details if provided", () => {
        const error = new AppError("Error with details", 400, { field: "email", reason: "invalid" });
        const json = error.toJSON();

        expect(json.details).toEqual({ field: "email", reason: "invalid" });
      });

      it("should not include details if not provided", () => {
        const error = new AppError("Error without details", 400);
        const json = error.toJSON();

        expect(json.details).toBeUndefined();
      });
    });
  });

  describe("NotFoundError (404)", () => {
    it("should create a 404 error with default message", () => {
      const error = new NotFoundError();

      expect(error.statusCode).toBe(404);
      expect(error.message).toBe("Resource not found");
      expect(error.translationKey).toBe("server.not_found");
      expect(error.isOperational).toBe(true);
    });

    it("should create a 404 error with custom message", () => {
      const error = new NotFoundError("Student not found");

      expect(error.message).toBe("Student not found");
    });

    it("should include details", () => {
      const error = new NotFoundError("Student not found", { studentId: "123" });

      expect(error.details).toEqual({ studentId: "123" });
    });

    it("should use custom translation key if message is not default", () => {
      const error = new NotFoundError("Custom message", undefined, "custom.key");

      expect(error.translationKey).toBe("custom.key");
    });
  });

  describe("ConflictError (409)", () => {
    it("should create a 409 error with default message", () => {
      const error = new ConflictError();

      expect(error.statusCode).toBe(409);
      expect(error.message).toBe("Resource conflict");
      expect(error.translationKey).toBe("server.conflict");
    });

    it("should create a 409 error with custom message", () => {
      const error = new ConflictError("Email already exists");

      expect(error.message).toBe("Email already exists");
    });
  });

  describe("BadRequestError (400)", () => {
    it("should create a 400 error with default message", () => {
      const error = new BadRequestError();

      expect(error.statusCode).toBe(400);
      expect(error.message).toBe("Bad request");
      expect(error.translationKey).toBe("server.bad_request");
    });

    it("should create a 400 error with custom message", () => {
      const error = new BadRequestError("Invalid input data");

      expect(error.message).toBe("Invalid input data");
    });
  });

  describe("UnauthorizedError (401)", () => {
    it("should create a 401 error with default message", () => {
      const error = new UnauthorizedError();

      expect(error.statusCode).toBe(401);
      expect(error.message).toBe("Unauthorized access");
      expect(error.translationKey).toBe("server.unauthorized");
    });
  });

  describe("ForbiddenError (403)", () => {
    it("should create a 403 error with default message", () => {
      const error = new ForbiddenError();

      expect(error.statusCode).toBe(403);
      expect(error.message).toBe("Access forbidden");
      expect(error.translationKey).toBe("server.forbidden");
    });
  });

  describe("InternalServerError (500)", () => {
    it("should create a 500 error with default message", () => {
      const error = new InternalServerError();

      expect(error.statusCode).toBe(500);
      expect(error.message).toBe("Internal server error");
      expect(error.translationKey).toBe("server.internal_error");
      expect(error.isOperational).toBe(false); // Server errors are not operational
    });
  });

  describe("ValidationError (422)", () => {
    it("should create a 422 error", () => {
      const error = new ValidationError("Validation failed", { field: "email" });

      expect(error.statusCode).toBe(422);
      expect(error.message).toBe("Validation failed");
      expect(error.details).toEqual({ field: "email" });
      expect(error.isOperational).toBe(true);
    });

    it("should accept translation options", () => {
      const error = new ValidationError("Validation failed", {}, "validation.error", { fieldName: "email" });

      expect(error.translationKey).toBe("validation.error");
      expect(error.translationOptions).toEqual({ fieldName: "email" });
    });
  });

  describe("RateLimitError (429)", () => {
    it("should create a 429 error with default message", () => {
      const error = new RateLimitError();

      expect(error.statusCode).toBe(429);
      expect(error.message).toBe("Too many requests");
      expect(error.translationKey).toBe("server.too_many_requests");
    });

    it("should create a 429 error with custom message and details", () => {
      const error = new RateLimitError("Rate limit exceeded", { retryAfter: 60 });

      expect(error.message).toBe("Rate limit exceeded");
      expect(error.details).toEqual({ retryAfter: 60 });
    });
  });

  describe("Other HTTP Error Classes", () => {
    it("PaymentRequiredError should create a 402 error", () => {
      const error = new PaymentRequiredError("Payment required", { amount: 100 });

      expect(error.statusCode).toBe(402);
      expect(error.message).toBe("Payment required");
    });

    it("MethodNotAllowedError should create a 405 error with default message", () => {
      const error = new MethodNotAllowedError();

      expect(error.statusCode).toBe(405);
      expect(error.message).toBe("Method not allowed");
    });

    it("NotAcceptableError should create a 406 error", () => {
      const error = new NotAcceptableError("Not acceptable");

      expect(error.statusCode).toBe(406);
    });

    it("RequestTimeoutError should create a 408 error with default message", () => {
      const error = new RequestTimeoutError();

      expect(error.statusCode).toBe(408);
      expect(error.message).toBe("Request timeout");
    });

    it("PayloadTooLargeError should create a 413 error with default message", () => {
      const error = new PayloadTooLargeError();

      expect(error.statusCode).toBe(413);
      expect(error.message).toBe("Payload too large");
    });

    it("UnsupportedMediaTypeError should create a 415 error with default message", () => {
      const error = new UnsupportedMediaTypeError();

      expect(error.statusCode).toBe(415);
      expect(error.message).toBe("Unsupported media type");
    });

    it("ExpectationFailedError should create a 417 error", () => {
      const error = new ExpectationFailedError("Expectation failed");

      expect(error.statusCode).toBe(417);
    });

    it("LockedError should create a 423 error", () => {
      const error = new LockedError("Resource is locked");

      expect(error.statusCode).toBe(423);
    });

    it("PreconditionFailedError should create a 412 error", () => {
      const error = new PreconditionFailedError("Precondition failed");

      expect(error.statusCode).toBe(412);
    });
  });

  describe("Server Error Classes (5xx)", () => {
    it("NotImplementedError should create a 501 error and not be operational", () => {
      const error = new NotImplementedError();

      expect(error.statusCode).toBe(501);
      expect(error.message).toBe("Not implemented");
      expect(error.isOperational).toBe(false);
    });

    it("BadGatewayError should create a 502 error and not be operational", () => {
      const error = new BadGatewayError();

      expect(error.statusCode).toBe(502);
      expect(error.message).toBe("Bad gateway");
      expect(error.isOperational).toBe(false);
    });

    it("ServiceUnavailableError should create a 503 error and not be operational", () => {
      const error = new ServiceUnavailableError();

      expect(error.statusCode).toBe(503);
      expect(error.message).toBe("Service unavailable");
      expect(error.isOperational).toBe(false);
    });

    it("GatewayTimeoutError should create a 504 error and not be operational", () => {
      const error = new GatewayTimeoutError();

      expect(error.statusCode).toBe(504);
      expect(error.message).toBe("Gateway timeout");
      expect(error.isOperational).toBe(false);
    });
  });

  describe("Custom Error Type Classes", () => {
    it("DatabaseError should include DATABASE_ERROR type", () => {
      const error = new DatabaseError("Database connection failed");

      expect(error.statusCode).toBe(500);
      expect(error.details?.errorType).toBe("DATABASE_ERROR");
      expect(error.isOperational).toBe(false);
    });

    it("NetworkError should include NETWORK_ERROR type", () => {
      const error = new NetworkError("Network unreachable");

      expect(error.statusCode).toBe(500);
      expect(error.details?.errorType).toBe("NETWORK_ERROR");
      expect(error.isOperational).toBe(false);
    });

    it("AuthenticationError should include AUTHENTICATION_ERROR type", () => {
      const error = new AuthenticationError();

      expect(error.statusCode).toBe(401);
      expect(error.message).toBe("Authentication failed");
      expect(error.details?.errorType).toBe("AUTHENTICATION_ERROR");
    });

    it("SessionExpiredError should include SESSION_EXPIRED type", () => {
      const error = new SessionExpiredError();

      expect(error.statusCode).toBe(401);
      expect(error.message).toBe("Session expired");
      expect(error.details?.errorType).toBe("SESSION_EXPIRED");
    });

    it("TokenError should include TOKEN_ERROR type", () => {
      const error = new TokenError("Invalid token");

      expect(error.statusCode).toBe(401);
      expect(error.details?.errorType).toBe("TOKEN_ERROR");
    });

    it("PermissionError should include PERMISSION_ERROR type", () => {
      const error = new PermissionError();

      expect(error.statusCode).toBe(403);
      expect(error.message).toBe("Insufficient permissions");
      expect(error.details?.errorType).toBe("PERMISSION_ERROR");
    });

    it("BusinessLogicError should include BUSINESS_LOGIC_ERROR type", () => {
      const error = new BusinessLogicError("Business rule violated");

      expect(error.statusCode).toBe(400);
      expect(error.details?.errorType).toBe("BUSINESS_LOGIC_ERROR");
    });

    it("ConfigurationError should include CONFIGURATION_ERROR type", () => {
      const error = new ConfigurationError("Invalid configuration");

      expect(error.statusCode).toBe(500);
      expect(error.details?.errorType).toBe("CONFIGURATION_ERROR");
      expect(error.isOperational).toBe(false);
    });

    it("ExternalServiceError should include EXTERNAL_SERVICE_ERROR type", () => {
      const error = new ExternalServiceError("External API failed");

      expect(error.statusCode).toBe(502);
      expect(error.details?.errorType).toBe("EXTERNAL_SERVICE_ERROR");
      expect(error.isOperational).toBe(false);
    });

    it("FileSystemError should include FILE_SYSTEM_ERROR type", () => {
      const error = new FileSystemError("File not accessible");

      expect(error.statusCode).toBe(500);
      expect(error.details?.errorType).toBe("FILE_SYSTEM_ERROR");
      expect(error.isOperational).toBe(false);
    });

    it("MaintenanceModeError should include MAINTENANCE_MODE type", () => {
      const error = new MaintenanceModeError();

      expect(error.statusCode).toBe(503);
      expect(error.message).toBe("System is under maintenance");
      expect(error.details?.errorType).toBe("MAINTENANCE_MODE");
      expect(error.isOperational).toBe(false);
    });
  });
});

describe("ErrorFactory", () => {
  describe("validationError", () => {
    it("should create a validation error with field details", () => {
      const error = ErrorFactory.validationError("email", "invalid@", "email", "Invalid email format");

      expect(error).toBeInstanceOf(ValidationError);
      expect(error.statusCode).toBe(422);
      expect(error.message).toBe("Invalid email format");
      expect(error.details).toEqual({
        field: "email",
        value: "invalid@",
        rule: "email",
        errorType: "FIELD_VALIDATION",
      });
    });

    it("should use default message if not provided", () => {
      const error = ErrorFactory.validationError("name", "", "required");

      expect(error.message).toBe("Validation failed for field 'name'");
    });
  });

  describe("constraintViolation", () => {
    it("should create a conflict error for constraint violation", () => {
      const error = ErrorFactory.constraintViolation("unique_email");

      expect(error).toBeInstanceOf(ConflictError);
      expect(error.statusCode).toBe(409);
      expect(error.message).toBe("Database constraint violation: unique_email");
      expect(error.details?.errorType).toBe("CONSTRAINT_VIOLATION");
    });
  });

  describe("resourceExists", () => {
    it("should create a conflict error for existing resource", () => {
      const error = ErrorFactory.resourceExists("User", "user@example.com");

      expect(error).toBeInstanceOf(ConflictError);
      expect(error.message).toBe("User already exists");
      expect(error.details).toEqual({
        resource: "User",
        identifier: "user@example.com",
        errorType: "RESOURCE_EXISTS",
      });
    });
  });

  describe("resourceNotFound", () => {
    it("should create a not found error for missing resource", () => {
      const error = ErrorFactory.resourceNotFound("Student", "student-123");

      expect(error).toBeInstanceOf(NotFoundError);
      expect(error.message).toBe("Student not found");
      expect(error.details).toEqual({
        resource: "Student",
        identifier: "student-123",
        errorType: "RESOURCE_NOT_FOUND",
      });
    });
  });

  describe("invalidCredentials", () => {
    it("should create an authentication error for invalid credentials", () => {
      const error = ErrorFactory.invalidCredentials({ attemptedEmail: "test@example.com" });

      expect(error).toBeInstanceOf(AuthenticationError);
      expect(error.message).toBe("Invalid credentials");
      // AuthenticationError sets AUTHENTICATION_ERROR, factory adds INVALID_CREDENTIALS
      expect(error.details?.errorType).toBe("AUTHENTICATION_ERROR");
      expect(error.details?.attemptedEmail).toBe("test@example.com");
    });
  });

  describe("accountDeactivated", () => {
    it("should create a forbidden error for deactivated account", () => {
      const error = ErrorFactory.accountDeactivated("account-123");

      expect(error).toBeInstanceOf(ForbiddenError);
      expect(error.message).toBe("Account is deactivated");
      expect(error.details?.accountId).toBe("account-123");
    });
  });

  describe("accountLocked", () => {
    it("should create a locked error for locked account", () => {
      const error = ErrorFactory.accountLocked("account-123", "Too many failed attempts");

      expect(error).toBeInstanceOf(LockedError);
      expect(error.message).toBe("Account is locked");
      expect(error.details?.accountId).toBe("account-123");
      expect(error.details?.lockReason).toBe("Too many failed attempts");
    });
  });

  describe("rateLimitExceeded", () => {
    it("should create a rate limit error", () => {
      const error = ErrorFactory.rateLimitExceeded(100, "1 hour", 3600);

      expect(error).toBeInstanceOf(RateLimitError);
      expect(error.message).toBe("Rate limit exceeded");
      expect(error.details).toEqual({
        limit: 100,
        window: "1 hour",
        retryAfter: 3600,
        errorType: "RATE_LIMIT_EXCEEDED",
      });
    });
  });

  describe("externalServiceDown", () => {
    it("should create an external service error", () => {
      const error = ErrorFactory.externalServiceDown("Payment Gateway", 503);

      expect(error).toBeInstanceOf(ExternalServiceError);
      expect(error.message).toBe("External service Payment Gateway is unavailable");
      expect(error.details?.serviceName).toBe("Payment Gateway");
      expect(error.details?.status).toBe(503);
    });
  });

  describe("fileNotFound", () => {
    it("should create a not found error for missing file", () => {
      const error = ErrorFactory.fileNotFound("/uploads/document.pdf");

      expect(error).toBeInstanceOf(NotFoundError);
      expect(error.message).toBe("File not found");
      expect(error.details?.filePath).toBe("/uploads/document.pdf");
    });
  });

  describe("fileUploadError", () => {
    it("should create a bad request error for file upload failure", () => {
      const error = ErrorFactory.fileUploadError("File too large", { maxSize: "10MB" });

      expect(error).toBeInstanceOf(BadRequestError);
      expect(error.message).toBe("File upload failed: File too large");
      expect(error.details?.maxSize).toBe("10MB");
    });
  });

  describe("insufficientRole", () => {
    it("should create a permission error for insufficient role", () => {
      const error = ErrorFactory.insufficientRole("admin", "user");

      expect(error).toBeInstanceOf(PermissionError);
      expect(error.message).toBe("Insufficient role permissions");
      expect(error.details?.requiredRole).toBe("admin");
      expect(error.details?.currentRole).toBe("user");
    });
  });

  describe("operationNotAllowed", () => {
    it("should create a business logic error for disallowed operation", () => {
      const error = ErrorFactory.operationNotAllowed("delete_invoice", "Invoice is already paid");

      expect(error).toBeInstanceOf(BusinessLogicError);
      expect(error.message).toBe("Operation 'delete_invoice' not allowed: Invoice is already paid");
    });
  });

  describe("withContext", () => {
    it("should add context to an existing error", () => {
      const error = new BadRequestError("Original error");
      const enrichedError = ErrorFactory.withContext(error, { requestId: "req-123" });

      expect(enrichedError.details?.requestId).toBe("req-123");
    });

    it("should merge with existing details", () => {
      const error = new BadRequestError("Error", { field: "email" });
      const enrichedError = ErrorFactory.withContext(error, { requestId: "req-123" });

      expect(enrichedError.details).toEqual({ field: "email", requestId: "req-123" });
    });
  });
});

describe("ErrorUtils", () => {
  describe("isOperational", () => {
    it("should return true for operational AppErrors", () => {
      const error = new BadRequestError("Bad request");

      expect(ErrorUtils.isOperational(error)).toBe(true);
    });

    it("should return false for non-operational AppErrors", () => {
      const error = new InternalServerError("Server error");

      expect(ErrorUtils.isOperational(error)).toBe(false);
    });

    it("should return false for regular Error objects", () => {
      const error = new Error("Regular error");

      expect(ErrorUtils.isOperational(error)).toBe(false);
    });
  });

  describe("getStatusCode", () => {
    it("should return status code from AppError", () => {
      const error = new NotFoundError("Not found");

      expect(ErrorUtils.getStatusCode(error)).toBe(404);
    });

    it("should return 500 for regular Error objects", () => {
      const error = new Error("Regular error");

      expect(ErrorUtils.getStatusCode(error)).toBe(500);
    });
  });

  describe("formatForLog", () => {
    it("should format AppError for logging", () => {
      const error = new BadRequestError("Bad request", { field: "email" });
      const logged = ErrorUtils.formatForLog(error);

      expect(logged.message).toBe("Bad request");
      expect(logged.statusCode).toBe(400);
      expect(logged.isOperational).toBe(true);
      expect(logged.details).toEqual({ field: "email" });
      expect(logged.timestamp).toBeDefined();
    });

    it("should format regular Error for logging", () => {
      const error = new Error("Regular error");
      const logged = ErrorUtils.formatForLog(error);

      expect(logged.message).toBe("Regular error");
      expect(logged.statusCode).toBe(500);
      expect(logged.isOperational).toBe(false);
      expect(logged.errorType).toBe("UNKNOWN_ERROR");
    });

    it("should include additional context", () => {
      const error = new BadRequestError("Error");
      const logged = ErrorUtils.formatForLog(error, { requestId: "req-123" });

      expect(logged.requestId).toBe("req-123");
    });
  });

  describe("fromStatusCode", () => {
    const statusCases = [
      { code: 400, expected: BadRequestError },
      { code: 401, expected: UnauthorizedError },
      { code: 402, expected: PaymentRequiredError },
      { code: 403, expected: ForbiddenError },
      { code: 404, expected: NotFoundError },
      { code: 405, expected: MethodNotAllowedError },
      { code: 406, expected: NotAcceptableError },
      { code: 408, expected: RequestTimeoutError },
      { code: 409, expected: ConflictError },
      { code: 412, expected: PreconditionFailedError },
      { code: 413, expected: PayloadTooLargeError },
      { code: 415, expected: UnsupportedMediaTypeError },
      { code: 417, expected: ExpectationFailedError },
      { code: 422, expected: ValidationError },
      { code: 423, expected: LockedError },
      { code: 429, expected: RateLimitError },
      { code: 500, expected: InternalServerError },
      { code: 501, expected: NotImplementedError },
      { code: 502, expected: BadGatewayError },
      { code: 503, expected: ServiceUnavailableError },
      { code: 504, expected: GatewayTimeoutError },
    ];

    it.each(statusCases)("should create $expected.name for status code $code", ({ code, expected }) => {
      const error = ErrorUtils.fromStatusCode(code, "Test message");

      expect(error).toBeInstanceOf(expected);
      expect(error.statusCode).toBe(code);
      expect(error.message).toBe("Test message");
    });

    it("should create generic AppError for unknown status codes", () => {
      const error = ErrorUtils.fromStatusCode(418, "I'm a teapot");

      expect(error).toBeInstanceOf(AppError);
      expect(error.statusCode).toBe(418);
      expect(error.message).toBe("I'm a teapot");
    });

    it("should use default message if not provided", () => {
      const error = ErrorUtils.fromStatusCode(400);

      expect(error.message).toBe("An error occurred");
    });

    it("should include details if provided", () => {
      const error = ErrorUtils.fromStatusCode(400, "Bad request", { field: "email" });

      expect(error.details).toEqual({ field: "email" });
    });
  });
});
