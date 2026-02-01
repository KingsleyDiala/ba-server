import { describe, it, expect, beforeEach, afterEach, jest } from "@jest/globals";

// Mock the env module before importing
const mockEnv = {
  DEV_EMAIL_OVERRIDE: undefined as string | undefined,
};

jest.unstable_mockModule("../../../src/config/env.js", () => ({
  env: mockEnv,
}));

// Import after mocking
let getRecipientEmail: typeof import("../../../src/utils/email-utils").getRecipientEmail;
let isEmailOverrideActive: typeof import("../../../src/utils/email-utils").isEmailOverrideActive;
let getDevEmailOverride: typeof import("../../../src/utils/email-utils").getDevEmailOverride;

beforeAll(async () => {
  const module = await import("../../../src/utils/email-utils.js");
  getRecipientEmail = module.getRecipientEmail;
  isEmailOverrideActive = module.isEmailOverrideActive;
  getDevEmailOverride = module.getDevEmailOverride;
});

describe("email-utils", () => {
  beforeEach(() => {
    // Reset mock between tests
    mockEnv.DEV_EMAIL_OVERRIDE = undefined;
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
  });
});
