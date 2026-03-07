import { describe, it, expect, beforeEach, jest } from "@jest/globals";

// Mock the env module before importing
const mockEnv = {
  DEV_EMAIL_OVERRIDE: undefined as string | undefined,
};

jest.unstable_mockModule("../../../src/config/env.js", () => ({
  env: mockEnv,
}));

// Mock the logger module
jest.unstable_mockModule("../../../src/utils/logger.js", () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

// Mock Prisma client
const mockPrisma = {
  companySettings: {
    findFirst: jest.fn(),
  },
  businessBranding: {
    findUnique: jest.fn(),
  },
};

jest.unstable_mockModule("../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Import after mocking
const {
  getRecipientEmail,
  isEmailOverrideActive,
  getDevEmailOverride,
  getFahrschuleRecipientEmail,
  getStandaloneRecipientEmail,
  clearEmailOverrideCache,
} = await import("../../../src/utils/email-utils.js");

describe("email-utils", () => {
  beforeEach(() => {
    // Reset mock between tests
    mockEnv.DEV_EMAIL_OVERRIDE = undefined;
    jest.clearAllMocks();
    // Clear all caches between tests
    clearEmailOverrideCache("fahrschule");
    clearEmailOverrideCache("standalone", "biz-123");
    clearEmailOverrideCache("standalone", "biz-aaa");
    clearEmailOverrideCache("standalone", "biz-bbb");
  });

  // ==========================================================================
  // getRecipientEmail tests
  // ==========================================================================
  describe("getRecipientEmail", () => {
    it("should return original email when DEV_EMAIL_OVERRIDE is not set", () => {
      mockEnv.DEV_EMAIL_OVERRIDE = undefined;

      const result = getRecipientEmail("user@example.com");

      expect(result).toBe("user@example.com");
    });

    it("should return original email when DEV_EMAIL_OVERRIDE is empty string", () => {
      mockEnv.DEV_EMAIL_OVERRIDE = "";

      const result = getRecipientEmail("customer@company.com");

      expect(result).toBe("customer@company.com");
    });

    it("should return override email when DEV_EMAIL_OVERRIDE is set", () => {
      mockEnv.DEV_EMAIL_OVERRIDE = "dev@test.com";

      const result = getRecipientEmail("actual-user@production.com");

      expect(result).toBe("dev@test.com");
    });

    it("should redirect all emails to override when set", () => {
      mockEnv.DEV_EMAIL_OVERRIDE = "test-inbox@dev.local";

      const emails = ["user1@example.com", "user2@company.com", "admin@system.org"];

      emails.forEach(email => {
        expect(getRecipientEmail(email)).toBe("test-inbox@dev.local");
      });
    });

    it("should handle various email formats correctly", () => {
      mockEnv.DEV_EMAIL_OVERRIDE = undefined;

      expect(getRecipientEmail("simple@email.com")).toBe("simple@email.com");
      expect(getRecipientEmail("user.name@domain.co.uk")).toBe("user.name@domain.co.uk");
      expect(getRecipientEmail("user+tag@gmail.com")).toBe("user+tag@gmail.com");
    });
  });

  // ==========================================================================
  // isEmailOverrideActive tests
  // ==========================================================================
  describe("isEmailOverrideActive", () => {
    it("should return false when DEV_EMAIL_OVERRIDE is not set", () => {
      mockEnv.DEV_EMAIL_OVERRIDE = undefined;

      expect(isEmailOverrideActive()).toBe(false);
    });

    it("should return false when DEV_EMAIL_OVERRIDE is empty string", () => {
      mockEnv.DEV_EMAIL_OVERRIDE = "";

      expect(isEmailOverrideActive()).toBe(false);
    });

    it("should return true when DEV_EMAIL_OVERRIDE is set", () => {
      mockEnv.DEV_EMAIL_OVERRIDE = "dev@test.com";

      expect(isEmailOverrideActive()).toBe(true);
    });

    it("should return true for any non-empty override value", () => {
      mockEnv.DEV_EMAIL_OVERRIDE = "any-email@any-domain.com";

      expect(isEmailOverrideActive()).toBe(true);
    });
  });

  // ==========================================================================
  // getDevEmailOverride tests
  // ==========================================================================
  describe("getDevEmailOverride", () => {
    it("should return null when DEV_EMAIL_OVERRIDE is not set", () => {
      mockEnv.DEV_EMAIL_OVERRIDE = undefined;

      expect(getDevEmailOverride()).toBeNull();
    });

    it("should return null when DEV_EMAIL_OVERRIDE is empty string", () => {
      mockEnv.DEV_EMAIL_OVERRIDE = "";

      expect(getDevEmailOverride()).toBeNull();
    });

    it("should return the override email when set", () => {
      mockEnv.DEV_EMAIL_OVERRIDE = "override@example.com";

      expect(getDevEmailOverride()).toBe("override@example.com");
    });

    it("should return exact value of DEV_EMAIL_OVERRIDE", () => {
      const testEmails = [
        "dev@localhost",
        "test.user@company.co.uk",
        "admin+testing@example.org",
      ];

      testEmails.forEach(email => {
        mockEnv.DEV_EMAIL_OVERRIDE = email;
        expect(getDevEmailOverride()).toBe(email);
      });
    });
  });

  // ==========================================================================
  // getFahrschuleRecipientEmail tests
  // ==========================================================================
  describe("getFahrschuleRecipientEmail", () => {
    it("should return ENV override when DEV_EMAIL_OVERRIDE is set", async () => {
      mockEnv.DEV_EMAIL_OVERRIDE = "dev-override@test.com";

      const result = await getFahrschuleRecipientEmail("student@fahrschule.de");

      expect(result).toEqual({
        email: "dev-override@test.com",
        overridden: true,
        originalEmail: "student@fahrschule.de",
      });
      // Should NOT query the database when ENV override is set
      expect(mockPrisma.companySettings.findFirst).not.toHaveBeenCalled();
    });

    it("should return DB override when CompanySettings has override enabled with address", async () => {
      mockEnv.DEV_EMAIL_OVERRIDE = undefined;
      (mockPrisma.companySettings.findFirst as jest.Mock).mockResolvedValue({
        email_override_enabled: true,
        email_override_address: "admin@fahrschule.de",
      });

      const result = await getFahrschuleRecipientEmail("student@example.com");

      expect(result).toEqual({
        email: "admin@fahrschule.de",
        overridden: true,
        originalEmail: "student@example.com",
      });
      expect(mockPrisma.companySettings.findFirst).toHaveBeenCalledWith({
        select: { email_override_enabled: true, email_override_address: true },
      });
    });

    it("should return original email when no override is configured", async () => {
      mockEnv.DEV_EMAIL_OVERRIDE = undefined;
      (mockPrisma.companySettings.findFirst as jest.Mock).mockResolvedValue({
        email_override_enabled: false,
        email_override_address: null,
      });

      const result = await getFahrschuleRecipientEmail("student@example.com");

      expect(result).toEqual({
        email: "student@example.com",
        overridden: false,
        originalEmail: "student@example.com",
      });
    });

    it("should return original email when override is enabled but no address is set", async () => {
      mockEnv.DEV_EMAIL_OVERRIDE = undefined;
      (mockPrisma.companySettings.findFirst as jest.Mock).mockResolvedValue({
        email_override_enabled: true,
        email_override_address: null,
      });

      const result = await getFahrschuleRecipientEmail("student@example.com");

      expect(result).toEqual({
        email: "student@example.com",
        overridden: false,
        originalEmail: "student@example.com",
      });
    });

    it("should return original email when CompanySettings record does not exist", async () => {
      mockEnv.DEV_EMAIL_OVERRIDE = undefined;
      (mockPrisma.companySettings.findFirst as jest.Mock).mockResolvedValue(null);

      const result = await getFahrschuleRecipientEmail("student@example.com");

      expect(result).toEqual({
        email: "student@example.com",
        overridden: false,
        originalEmail: "student@example.com",
      });
    });

    it("should return original email when database query throws an error", async () => {
      mockEnv.DEV_EMAIL_OVERRIDE = undefined;
      (mockPrisma.companySettings.findFirst as jest.Mock).mockRejectedValue(
        new Error("Database connection failed"),
      );

      const result = await getFahrschuleRecipientEmail("student@example.com");

      expect(result).toEqual({
        email: "student@example.com",
        overridden: false,
        originalEmail: "student@example.com",
      });
    });

    it("should cache the DB result and not query again on subsequent calls", async () => {
      mockEnv.DEV_EMAIL_OVERRIDE = undefined;
      (mockPrisma.companySettings.findFirst as jest.Mock).mockResolvedValue({
        email_override_enabled: true,
        email_override_address: "cached@fahrschule.de",
      });

      // First call - should query DB
      await getFahrschuleRecipientEmail("user1@example.com");
      expect(mockPrisma.companySettings.findFirst).toHaveBeenCalledTimes(1);

      // Second call - should use cache
      const result = await getFahrschuleRecipientEmail("user2@example.com");
      expect(mockPrisma.companySettings.findFirst).toHaveBeenCalledTimes(1);
      expect(result).toEqual({
        email: "cached@fahrschule.de",
        overridden: true,
        originalEmail: "user2@example.com",
      });
    });

    it("should re-query DB after cache is cleared", async () => {
      mockEnv.DEV_EMAIL_OVERRIDE = undefined;
      (mockPrisma.companySettings.findFirst as jest.Mock).mockResolvedValue({
        email_override_enabled: true,
        email_override_address: "first@fahrschule.de",
      });

      // First call - populates cache
      await getFahrschuleRecipientEmail("user@example.com");
      expect(mockPrisma.companySettings.findFirst).toHaveBeenCalledTimes(1);

      // Clear cache
      clearEmailOverrideCache("fahrschule");

      // Update mock to return different data
      (mockPrisma.companySettings.findFirst as jest.Mock).mockResolvedValue({
        email_override_enabled: true,
        email_override_address: "second@fahrschule.de",
      });

      // Should query DB again
      const result = await getFahrschuleRecipientEmail("user@example.com");
      expect(mockPrisma.companySettings.findFirst).toHaveBeenCalledTimes(2);
      expect(result.email).toBe("second@fahrschule.de");
    });
  });

  // ==========================================================================
  // getStandaloneRecipientEmail tests
  // ==========================================================================
  describe("getStandaloneRecipientEmail", () => {
    const businessId = "biz-123";

    it("should return ENV override when DEV_EMAIL_OVERRIDE is set", async () => {
      mockEnv.DEV_EMAIL_OVERRIDE = "dev-override@test.com";

      const result = await getStandaloneRecipientEmail("user@standalone.com", businessId);

      expect(result).toEqual({
        email: "dev-override@test.com",
        overridden: true,
        originalEmail: "user@standalone.com",
      });
      // Should NOT query the database when ENV override is set
      expect(mockPrisma.businessBranding.findUnique).not.toHaveBeenCalled();
    });

    it("should return DB override when BusinessBranding has override enabled with address", async () => {
      mockEnv.DEV_EMAIL_OVERRIDE = undefined;
      (mockPrisma.businessBranding.findUnique as jest.Mock).mockResolvedValue({
        email_override_enabled: true,
        email_override_address: "admin@standalone-school.de",
      });

      const result = await getStandaloneRecipientEmail("student@example.com", businessId);

      expect(result).toEqual({
        email: "admin@standalone-school.de",
        overridden: true,
        originalEmail: "student@example.com",
      });
      expect(mockPrisma.businessBranding.findUnique).toHaveBeenCalledWith({
        where: { business_id: businessId },
        select: { email_override_enabled: true, email_override_address: true },
      });
    });

    it("should return original email when no override is configured", async () => {
      mockEnv.DEV_EMAIL_OVERRIDE = undefined;
      (mockPrisma.businessBranding.findUnique as jest.Mock).mockResolvedValue({
        email_override_enabled: false,
        email_override_address: null,
      });

      const result = await getStandaloneRecipientEmail("student@example.com", businessId);

      expect(result).toEqual({
        email: "student@example.com",
        overridden: false,
        originalEmail: "student@example.com",
      });
    });

    it("should return original email when override is enabled but no address is set", async () => {
      mockEnv.DEV_EMAIL_OVERRIDE = undefined;
      (mockPrisma.businessBranding.findUnique as jest.Mock).mockResolvedValue({
        email_override_enabled: true,
        email_override_address: null,
      });

      const result = await getStandaloneRecipientEmail("student@example.com", businessId);

      expect(result).toEqual({
        email: "student@example.com",
        overridden: false,
        originalEmail: "student@example.com",
      });
    });

    it("should return original email when BusinessBranding record does not exist", async () => {
      mockEnv.DEV_EMAIL_OVERRIDE = undefined;
      (mockPrisma.businessBranding.findUnique as jest.Mock).mockResolvedValue(null);

      const result = await getStandaloneRecipientEmail("student@example.com", businessId);

      expect(result).toEqual({
        email: "student@example.com",
        overridden: false,
        originalEmail: "student@example.com",
      });
    });

    it("should return original email when database query throws an error", async () => {
      mockEnv.DEV_EMAIL_OVERRIDE = undefined;
      (mockPrisma.businessBranding.findUnique as jest.Mock).mockRejectedValue(
        new Error("Database connection failed"),
      );

      const result = await getStandaloneRecipientEmail("student@example.com", businessId);

      expect(result).toEqual({
        email: "student@example.com",
        overridden: false,
        originalEmail: "student@example.com",
      });
    });

    it("should cache per business ID and not query again on subsequent calls", async () => {
      mockEnv.DEV_EMAIL_OVERRIDE = undefined;
      (mockPrisma.businessBranding.findUnique as jest.Mock).mockResolvedValue({
        email_override_enabled: true,
        email_override_address: "cached@standalone.de",
      });

      // First call - should query DB
      await getStandaloneRecipientEmail("user1@example.com", businessId);
      expect(mockPrisma.businessBranding.findUnique).toHaveBeenCalledTimes(1);

      // Second call with same businessId - should use cache
      const result = await getStandaloneRecipientEmail("user2@example.com", businessId);
      expect(mockPrisma.businessBranding.findUnique).toHaveBeenCalledTimes(1);
      expect(result).toEqual({
        email: "cached@standalone.de",
        overridden: true,
        originalEmail: "user2@example.com",
      });
    });

    it("should maintain separate caches per business ID", async () => {
      mockEnv.DEV_EMAIL_OVERRIDE = undefined;
      const businessIdA = "biz-aaa";
      const businessIdB = "biz-bbb";

      (mockPrisma.businessBranding.findUnique as jest.Mock)
        .mockResolvedValueOnce({
          email_override_enabled: true,
          email_override_address: "override-a@school.de",
        })
        .mockResolvedValueOnce({
          email_override_enabled: true,
          email_override_address: "override-b@school.de",
        });

      const resultA = await getStandaloneRecipientEmail("user@example.com", businessIdA);
      const resultB = await getStandaloneRecipientEmail("user@example.com", businessIdB);

      expect(resultA.email).toBe("override-a@school.de");
      expect(resultB.email).toBe("override-b@school.de");
      expect(mockPrisma.businessBranding.findUnique).toHaveBeenCalledTimes(2);
    });

    it("should re-query DB after cache is cleared for a specific business", async () => {
      mockEnv.DEV_EMAIL_OVERRIDE = undefined;
      (mockPrisma.businessBranding.findUnique as jest.Mock).mockResolvedValue({
        email_override_enabled: true,
        email_override_address: "first@standalone.de",
      });

      // First call - populates cache
      await getStandaloneRecipientEmail("user@example.com", businessId);
      expect(mockPrisma.businessBranding.findUnique).toHaveBeenCalledTimes(1);

      // Clear cache for this business
      clearEmailOverrideCache("standalone", businessId);

      // Update mock to return different data
      (mockPrisma.businessBranding.findUnique as jest.Mock).mockResolvedValue({
        email_override_enabled: true,
        email_override_address: "second@standalone.de",
      });

      // Should query DB again
      const result = await getStandaloneRecipientEmail("user@example.com", businessId);
      expect(mockPrisma.businessBranding.findUnique).toHaveBeenCalledTimes(2);
      expect(result.email).toBe("second@standalone.de");
    });
  });

  // ==========================================================================
  // clearEmailOverrideCache tests
  // ==========================================================================
  describe("clearEmailOverrideCache", () => {
    it("should clear fahrschule cache so next call queries DB", async () => {
      mockEnv.DEV_EMAIL_OVERRIDE = undefined;
      (mockPrisma.companySettings.findFirst as jest.Mock).mockResolvedValue({
        email_override_enabled: true,
        email_override_address: "cached@fahrschule.de",
      });

      // Populate cache
      await getFahrschuleRecipientEmail("user@example.com");
      expect(mockPrisma.companySettings.findFirst).toHaveBeenCalledTimes(1);

      // Clear fahrschule cache
      clearEmailOverrideCache("fahrschule");

      // Next call should query DB again
      await getFahrschuleRecipientEmail("user@example.com");
      expect(mockPrisma.companySettings.findFirst).toHaveBeenCalledTimes(2);
    });

    it("should clear specific standalone business cache", async () => {
      mockEnv.DEV_EMAIL_OVERRIDE = undefined;
      const bizA = "biz-clear-a";
      const bizB = "biz-clear-b";

      (mockPrisma.businessBranding.findUnique as jest.Mock).mockResolvedValue({
        email_override_enabled: true,
        email_override_address: "override@school.de",
      });

      // Populate caches for two businesses
      await getStandaloneRecipientEmail("user@example.com", bizA);
      await getStandaloneRecipientEmail("user@example.com", bizB);
      expect(mockPrisma.businessBranding.findUnique).toHaveBeenCalledTimes(2);

      // Clear only bizA cache
      clearEmailOverrideCache("standalone", bizA);

      // bizA should query DB again
      await getStandaloneRecipientEmail("user@example.com", bizA);
      expect(mockPrisma.businessBranding.findUnique).toHaveBeenCalledTimes(3);

      // bizB should still use cache (no additional query)
      await getStandaloneRecipientEmail("user@example.com", bizB);
      expect(mockPrisma.businessBranding.findUnique).toHaveBeenCalledTimes(3);
    });

    it("should not throw when clearing standalone cache without businessId", () => {
      // Calling with type "standalone" but no businessId should be a no-op
      expect(() => clearEmailOverrideCache("standalone")).not.toThrow();
    });
  });

  // ==========================================================================
  // Integration scenarios
  // ==========================================================================
  describe("integration scenarios", () => {
    it("should work together consistently - override active", () => {
      mockEnv.DEV_EMAIL_OVERRIDE = "dev-team@test.local";

      expect(isEmailOverrideActive()).toBe(true);
      expect(getDevEmailOverride()).toBe("dev-team@test.local");
      expect(getRecipientEmail("any@email.com")).toBe("dev-team@test.local");
    });

    it("should work together consistently - override inactive", () => {
      mockEnv.DEV_EMAIL_OVERRIDE = undefined;

      expect(isEmailOverrideActive()).toBe(false);
      expect(getDevEmailOverride()).toBeNull();
      expect(getRecipientEmail("user@production.com")).toBe("user@production.com");
    });

    it("ENV override should take priority over DB override for fahrschule", async () => {
      mockEnv.DEV_EMAIL_OVERRIDE = "env-override@test.com";
      (mockPrisma.companySettings.findFirst as jest.Mock).mockResolvedValue({
        email_override_enabled: true,
        email_override_address: "db-override@fahrschule.de",
      });

      const result = await getFahrschuleRecipientEmail("student@example.com");

      expect(result.email).toBe("env-override@test.com");
      expect(mockPrisma.companySettings.findFirst).not.toHaveBeenCalled();
    });

    it("ENV override should take priority over DB override for standalone", async () => {
      mockEnv.DEV_EMAIL_OVERRIDE = "env-override@test.com";
      (mockPrisma.businessBranding.findUnique as jest.Mock).mockResolvedValue({
        email_override_enabled: true,
        email_override_address: "db-override@standalone.de",
      });

      const result = await getStandaloneRecipientEmail("student@example.com", "biz-priority");

      expect(result.email).toBe("env-override@test.com");
      expect(mockPrisma.businessBranding.findUnique).not.toHaveBeenCalled();
    });
  });
});
