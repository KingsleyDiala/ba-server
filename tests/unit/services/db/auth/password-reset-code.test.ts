import { jest, describe, it, expect, beforeEach } from "@jest/globals";

// ============================================================================
// MOCKS
// ============================================================================

const mockAccountFindFirst = jest.fn() as jest.Mock<any>;
const mockAccountUpdate = jest.fn() as jest.Mock<any>;
const mockUserFindUnique = jest.fn() as jest.Mock<any>;
const mockStudentFindUnique = jest.fn() as jest.Mock<any>;
const mockInstructorFindUnique = jest.fn() as jest.Mock<any>;

jest.unstable_mockModule("crypto", () => ({
  __esModule: true,
  default: {
    randomBytes: jest.fn(() => ({
      toString: () => "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
    })),
    randomInt: jest.fn(() => 847293),
  },
}));

jest.unstable_mockModule("bcryptjs", () => ({
  __esModule: true,
  default: {
    hash: jest.fn(() => Promise.resolve("hashed_password")),
    compare: jest.fn(),
  },
}));

jest.unstable_mockModule("@/prismaClient.js", () => ({
  __esModule: true,
  default: {
    account: {
      findFirst: mockAccountFindFirst,
      findUnique: jest.fn(),
      create: jest.fn(),
      update: mockAccountUpdate,
      updateMany: jest.fn(),
    },
    user: { findFirst: jest.fn(), findUnique: mockUserFindUnique },
    student: { findFirst: jest.fn(), findUnique: mockStudentFindUnique },
    drivingInstructor: { findFirst: jest.fn(), findUnique: mockInstructorFindUnique },
    role: { findUnique: jest.fn() },
    accountRole: { create: jest.fn() },
  },
}));

// Mock service translation helpers
jest.unstable_mockModule("@/utils/service-translation-helper.js", () => ({
  serviceMessages: {
    auth: {
      accountNotFound: () => "Account not found",
      tokenInvalid: () => "Invalid or expired token",
    },
    validation: {
      fieldsRequired: (fields: string) => `${fields} are required`,
    },
  },
  createServiceMessages: jest.fn(),
}));

// Mock errors
// Build a mock for every exported error class + ErrorFactory/ErrorUtils
const MockError = class extends Error {
  statusCode: number;
  constructor(msg: string, code = 500) { super(msg); this.statusCode = code; }
};
const errorMock: Record<string, any> = {};
const errorNames = [
  "AppError", "NotFoundError", "ConflictError", "BadRequestError", "UnauthorizedError",
  "ForbiddenError", "InternalServerError", "ValidationError", "RateLimitError",
  "PaymentRequiredError", "MethodNotAllowedError", "NotAcceptableError",
  "RequestTimeoutError", "PayloadTooLargeError", "UnsupportedMediaTypeError",
  "ExpectationFailedError", "LockedError", "PreconditionFailedError",
  "NotImplementedError", "BadGatewayError", "ServiceUnavailableError",
  "GatewayTimeoutError", "DatabaseError", "NetworkError", "AuthenticationError",
  "SessionExpiredError", "TokenError", "PermissionError", "BusinessLogicError",
  "ConfigurationError", "ExternalServiceError", "FileSystemError", "MaintenanceModeError",
];
for (const name of errorNames) {
  errorMock[name] = class extends MockError { constructor(m: string) { super(m); this.name = name; } };
}
errorMock.ErrorFactory = class { static create() { return new MockError("error"); } };
errorMock.ErrorUtils = class { static isAppError() { return false; } };

jest.unstable_mockModule("@/middleware/appError.js", () => errorMock);

// Mock logger
jest.unstable_mockModule("@/utils/logger.js", () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

// ============================================================================
// TESTS
// ============================================================================

describe("Password Reset Code Service", () => {
  let generatePasswordResetCodeService: any;
  let verifyPasswordResetCodeService: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    const mod = await import("@/services/db/auth/account-service.js");
    generatePasswordResetCodeService = mod.generatePasswordResetCodeService;
    verifyPasswordResetCodeService = mod.verifyPasswordResetCodeService;
  });

  describe("generatePasswordResetCodeService", () => {
    it("generates a 6-digit code for a valid account", async () => {
      mockAccountFindFirst.mockResolvedValueOnce({
        id: "acc-1",
        email: "test@example.com",
        entity_type: "USER",
        entity_id: "user-1",
      });
      mockAccountUpdate.mockResolvedValueOnce({});
      mockUserFindUnique.mockResolvedValueOnce({ first_name: "Max" });

      const result = await generatePasswordResetCodeService("test@example.com");

      expect(result.code).toBe("847293");
      expect(result.firstName).toBe("Max");
      expect(mockAccountUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "acc-1" },
          data: expect.objectContaining({
            password_reset_token: "code:847293",
            password_reset_expires: expect.any(Date),
          }),
        })
      );
    });

    it("stores code with 'code:' prefix", async () => {
      mockAccountFindFirst.mockResolvedValueOnce({
        id: "acc-1",
        email: "test@example.com",
        entity_type: "USER",
        entity_id: "user-1",
      });
      mockAccountUpdate.mockResolvedValueOnce({});
      mockUserFindUnique.mockResolvedValueOnce({ first_name: "Max" });

      await generatePasswordResetCodeService("test@example.com");

      const updateCall = mockAccountUpdate.mock.calls[0][0];
      expect(updateCall.data.password_reset_token).toMatch(/^code:\d{6}$/);
    });

    it("sets 15-minute expiry", async () => {
      const beforeCall = Date.now();
      mockAccountFindFirst.mockResolvedValueOnce({
        id: "acc-1",
        email: "test@example.com",
        entity_type: "USER",
        entity_id: "user-1",
      });
      mockAccountUpdate.mockResolvedValueOnce({});
      mockUserFindUnique.mockResolvedValueOnce({ first_name: "Max" });

      await generatePasswordResetCodeService("test@example.com");

      const updateCall = mockAccountUpdate.mock.calls[0][0];
      const expiry = updateCall.data.password_reset_expires.getTime();
      // Should be ~15 minutes from now (allow 5s tolerance)
      expect(expiry).toBeGreaterThanOrEqual(beforeCall + 14 * 60 * 1000);
      expect(expiry).toBeLessThanOrEqual(beforeCall + 16 * 60 * 1000);
    });

    it("throws NotFoundError for non-existent account", async () => {
      mockAccountFindFirst.mockResolvedValueOnce(null);

      await expect(
        generatePasswordResetCodeService("nobody@example.com")
      ).rejects.toThrow("Account not found");
    });

    it("resolves firstName from STUDENT entity", async () => {
      mockAccountFindFirst.mockResolvedValueOnce({
        id: "acc-2",
        email: "student@example.com",
        entity_type: "STUDENT",
        entity_id: "student-1",
      });
      mockAccountUpdate.mockResolvedValueOnce({});
      mockStudentFindUnique.mockResolvedValueOnce({ first_name: "Anna" });

      const result = await generatePasswordResetCodeService("student@example.com");
      expect(result.firstName).toBe("Anna");
    });

    it("resolves firstName from INSTRUCTOR entity", async () => {
      mockAccountFindFirst.mockResolvedValueOnce({
        id: "acc-3",
        email: "instructor@example.com",
        entity_type: "INSTRUCTOR",
        entity_id: "instructor-1",
      });
      mockAccountUpdate.mockResolvedValueOnce({});
      mockInstructorFindUnique.mockResolvedValueOnce({ first_name: "Klaus" });

      const result = await generatePasswordResetCodeService("instructor@example.com");
      expect(result.firstName).toBe("Klaus");
    });

    it("falls back to 'Nutzer' if entity lookup fails", async () => {
      mockAccountFindFirst.mockResolvedValueOnce({
        id: "acc-4",
        email: "test@example.com",
        entity_type: "USER",
        entity_id: "user-missing",
      });
      mockAccountUpdate.mockResolvedValueOnce({});
      mockUserFindUnique.mockResolvedValueOnce(null);

      const result = await generatePasswordResetCodeService("test@example.com");
      expect(result.firstName).toBe("Nutzer");
    });
  });

  describe("verifyPasswordResetCodeService", () => {
    it("returns a reset token for a valid code", async () => {
      mockAccountFindFirst.mockResolvedValueOnce({
        id: "acc-1",
        email: "test@example.com",
      });
      mockAccountUpdate.mockResolvedValueOnce({});

      const token = await verifyPasswordResetCodeService({
        email: "test@example.com",
        code: "847293",
      });

      expect(typeof token).toBe("string");
      expect(token.length).toBeGreaterThan(10); // Should be a hex token
    });

    it("stores the new reset token after verification", async () => {
      mockAccountFindFirst.mockResolvedValueOnce({
        id: "acc-1",
        email: "test@example.com",
      });
      mockAccountUpdate.mockResolvedValueOnce({});

      await verifyPasswordResetCodeService({
        email: "test@example.com",
        code: "847293",
      });

      expect(mockAccountUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "acc-1" },
          data: expect.objectContaining({
            password_reset_token: expect.any(String),
            password_reset_expires: expect.any(Date),
          }),
        })
      );
      // The new token should NOT have the "code:" prefix
      const newToken = mockAccountUpdate.mock.calls[0][0].data.password_reset_token;
      expect(newToken).not.toMatch(/^code:/);
    });

    it("throws UnauthorizedError for wrong code", async () => {
      mockAccountFindFirst.mockResolvedValueOnce(null);

      await expect(
        verifyPasswordResetCodeService({
          email: "test@example.com",
          code: "000000",
        })
      ).rejects.toThrow("Invalid or expired token");
    });

    it("throws UnauthorizedError for expired code", async () => {
      // findFirst returns null because the query includes `password_reset_expires: { gt: new Date() }`
      mockAccountFindFirst.mockResolvedValueOnce(null);

      await expect(
        verifyPasswordResetCodeService({
          email: "test@example.com",
          code: "847293",
        })
      ).rejects.toThrow("Invalid or expired token");
    });

    it("throws BadRequestError when email or code is missing", async () => {
      await expect(
        verifyPasswordResetCodeService({ email: "", code: "123456" })
      ).rejects.toThrow();

      await expect(
        verifyPasswordResetCodeService({ email: "test@example.com", code: "" })
      ).rejects.toThrow();
    });

    it("queries with code: prefix to match stored format", async () => {
      mockAccountFindFirst.mockResolvedValueOnce({
        id: "acc-1",
        email: "test@example.com",
      });
      mockAccountUpdate.mockResolvedValueOnce({});

      await verifyPasswordResetCodeService({
        email: "test@example.com",
        code: "123456",
      });

      expect(mockAccountFindFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            email: "test@example.com",
            password_reset_token: "code:123456",
            password_reset_expires: { gt: expect.any(Date) },
          }),
        })
      );
    });
  });
});
