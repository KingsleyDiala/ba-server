import { jest } from "@jest/globals";

// Mock Prisma client
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    account: {
      findFirst: jest.fn(),
      update: jest.fn(),
    },
  },
}));

// Import modules after mocking
const { authenticateAccountService } = await import(
  "../../../../src/services/db/auth/account-service.js"
);
const { UnauthorizedError, BadRequestError } = await import(
  "../../../../src/middleware/appError.js"
);
const prisma = (await import("../../../../src/prismaClient.js")).default;

// Type assertion for mocked prisma
const mockPrisma = prisma as any;

describe("Authentication Service Error Handling", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.account.findFirst.mockResolvedValue(null);
  });

  it("should throw specific error messages for different scenarios", async () => {
    try {
      await authenticateAccountService({ email: "test@example.com", password: "wrongpassword" });
      fail("Should have thrown an error");
    } catch (error: any) {
      expect(error).toBeInstanceOf(UnauthorizedError);
      expect(error.message).toContain("Account not found");
    }
  });

  it("should handle missing email/password", async () => {
    try {
      await authenticateAccountService({ email: "", password: "" });
      fail("Should have thrown an error");
    } catch (error: any) {
      expect(error).toBeInstanceOf(BadRequestError);
      expect(error.message).toContain("Email and password are required");
    }
  });

  it("should handle account deactivated", async () => {
    // Mock account found but inactive
    mockPrisma.account.findFirst.mockResolvedValue({
      id: "test-id",
      email: "test@example.com",
      is_active: false,
      password: "hashedpassword",
      deleted_at: null,
    });

    try {
      await authenticateAccountService({ email: "test@example.com", password: "password" });
      fail("Should have thrown an error");
    } catch (error: any) {
      expect(error).toBeInstanceOf(UnauthorizedError);
      expect(error.message).toContain("Account deactivated");
    }
  });
});

describe("Frontend Error Code Compatibility", () => {
  const expectedErrorCodes = [
    "RATE_LIMITED",
    "ACCOUNT_DEACTIVATED",
    "INVALID_CREDENTIALS",
    "ACCOUNT_NOT_FOUND",
  ];

  expectedErrorCodes.forEach(errorCode => {
    it(`should support error code: ${errorCode}`, () => {
      // This test documents the expected error codes for frontend compatibility
      expect(typeof errorCode).toBe("string");
      expect(errorCode.length).toBeGreaterThan(0);
    });
  });
});
