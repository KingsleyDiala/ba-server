import { jest } from "@jest/globals";
import type { Request } from "express";

// Mock i18n config
const mockGetFixedT = jest.fn();
const mockI18n = {
  getFixedT: mockGetFixedT,
};

jest.unstable_mockModule("../../../src/config/i18n.js", () => ({
  default: mockI18n,
}));

let getTranslationFunction: typeof import("../../../src/utils/translate").getTranslationFunction;
let translateError: typeof import("../../../src/utils/translate").translateError;
let translateValidation: typeof import("../../../src/utils/translate").translateValidation;
let translateSuccess: typeof import("../../../src/utils/translate").translateSuccess;
let translateCommon: typeof import("../../../src/utils/translate").translateCommon;
let getLanguageFromRequest: typeof import("../../../src/utils/translate").getLanguageFromRequest;
let createTranslationHelpers: typeof import("../../../src/utils/translate").createTranslationHelpers;
let DEFAULT_LANGUAGE: typeof import("../../../src/utils/translate").DEFAULT_LANGUAGE;
let PRIMARY_LANGUAGE: typeof import("../../../src/utils/translate").PRIMARY_LANGUAGE;

beforeAll(async () => {
  const module = await import("../../../src/utils/translate.js");
  getTranslationFunction = module.getTranslationFunction;
  translateError = module.translateError;
  translateValidation = module.translateValidation;
  translateSuccess = module.translateSuccess;
  translateCommon = module.translateCommon;
  getLanguageFromRequest = module.getLanguageFromRequest;
  createTranslationHelpers = module.createTranslationHelpers;
  DEFAULT_LANGUAGE = module.DEFAULT_LANGUAGE;
  PRIMARY_LANGUAGE = module.PRIMARY_LANGUAGE;
});

beforeEach(() => {
  jest.clearAllMocks();
  mockGetFixedT.mockImplementation((lang) => (key: string, _options?: unknown) => `${lang}:${key}`);
});

describe("translate", () => {
  // ==========================================================================
  // Constants tests
  // ==========================================================================
  describe("constants", () => {
    it('should have DEFAULT_LANGUAGE as "en"', () => {
      expect(DEFAULT_LANGUAGE).toBe("en");
    });

    it('should have PRIMARY_LANGUAGE as "de"', () => {
      expect(PRIMARY_LANGUAGE).toBe("de");
    });
  });

  // ==========================================================================
  // getTranslationFunction tests
  // ==========================================================================
  describe("getTranslationFunction", () => {
    it("should return translation function for specified language", () => {
      const t = getTranslationFunction("de");
      expect(mockGetFixedT).toHaveBeenCalledWith("de");
    });

    it("should default to English when no language specified", () => {
      getTranslationFunction();
      expect(mockGetFixedT).toHaveBeenCalledWith("en");
    });

    it("should return translation function for any language code", () => {
      getTranslationFunction("fr");
      expect(mockGetFixedT).toHaveBeenCalledWith("fr");
    });
  });

  // ==========================================================================
  // translateError tests
  // ==========================================================================
  describe("translateError", () => {
    it("should translate error key with errors namespace", () => {
      mockGetFixedT.mockImplementation(() => (key: string) => `translated:${key}`);

      const result = translateError("auth.invalid_credentials", "en");

      expect(mockGetFixedT).toHaveBeenCalledWith("en");
      expect(result).toBe("translated:errors:auth.invalid_credentials");
    });

    it("should default to English language", () => {
      mockGetFixedT.mockImplementation(() => (key: string) => `en:${key}`);

      translateError("server.internal_error");

      expect(mockGetFixedT).toHaveBeenCalledWith("en");
    });

    it("should pass options to translation function", () => {
      const mockT = jest.fn().mockReturnValue("translated");
      mockGetFixedT.mockReturnValue(mockT);

      translateError("validation.id_required", "en", { entity: "Student" });

      expect(mockT).toHaveBeenCalledWith("errors:validation.id_required", { entity: "Student" });
    });

    it("should use fallback messages when translation returns the key", () => {
      // When translation returns the key itself, it means no translation was found
      mockGetFixedT.mockImplementation(() => (key: string) => key);

      const result = translateError("auth.account_not_found", "en");

      // Should return fallback message
      expect(result).toBe("Account not found or inactive.");
    });

    it("should use fallback for validation.id_required with entity", () => {
      mockGetFixedT.mockImplementation(() => (key: string) => key);

      const result = translateError("validation.id_required", "en", { entity: "Account" });

      expect(result).toBe("Account ID is required");
    });

    it("should handle error in translation gracefully", () => {
      mockGetFixedT.mockImplementation(() => {
        throw new Error("i18n not initialized");
      });

      const result = translateError("auth.invalid_credentials", "en");

      // Should return fallback
      expect(result).toBe("Invalid email or password");
    });
  });

  // ==========================================================================
  // translateValidation tests
  // ==========================================================================
  describe("translateValidation", () => {
    it("should translate validation key with validation namespace", () => {
      mockGetFixedT.mockImplementation(() => (key: string) => `translated:${key}`);

      const result = translateValidation("email.required", "en");

      expect(result).toBe("translated:validation:email.required");
    });

    it("should default to English language", () => {
      translateValidation("password.min_length");
      expect(mockGetFixedT).toHaveBeenCalledWith("en");
    });

    it("should pass options to translation function", () => {
      const mockT = jest.fn().mockReturnValue("translated");
      mockGetFixedT.mockReturnValue(mockT);

      translateValidation("password.min_length", "de", { min: 8 });

      expect(mockT).toHaveBeenCalledWith("validation:password.min_length", { min: 8 });
    });
  });

  // ==========================================================================
  // translateSuccess tests
  // ==========================================================================
  describe("translateSuccess", () => {
    it("should translate success key with success namespace", () => {
      mockGetFixedT.mockImplementation(() => (key: string) => `translated:${key}`);

      const result = translateSuccess("user.created", "en");

      expect(result).toBe("translated:success:user.created");
    });

    it("should default to English language", () => {
      translateSuccess("document.generated");
      expect(mockGetFixedT).toHaveBeenCalledWith("en");
    });

    it("should pass options to translation function", () => {
      const mockT = jest.fn().mockReturnValue("translated");
      mockGetFixedT.mockReturnValue(mockT);

      translateSuccess("student.classes_assigned", "de", { count: 3 });

      expect(mockT).toHaveBeenCalledWith("success:student.classes_assigned", { count: 3 });
    });
  });

  // ==========================================================================
  // translateCommon tests
  // ==========================================================================
  describe("translateCommon", () => {
    it("should translate common key with common namespace", () => {
      mockGetFixedT.mockImplementation(() => (key: string) => `translated:${key}`);

      const result = translateCommon("button.save", "en");

      expect(result).toBe("translated:common:button.save");
    });

    it("should default to English language", () => {
      translateCommon("label.email");
      expect(mockGetFixedT).toHaveBeenCalledWith("en");
    });

    it("should pass options to translation function", () => {
      const mockT = jest.fn().mockReturnValue("translated");
      mockGetFixedT.mockReturnValue(mockT);

      translateCommon("pagination.showing", "de", { start: 1, end: 10, total: 100 });

      expect(mockT).toHaveBeenCalledWith("common:pagination.showing", { start: 1, end: 10, total: 100 });
    });
  });

  // ==========================================================================
  // getLanguageFromRequest tests
  // ==========================================================================
  describe("getLanguageFromRequest", () => {
    it("should get language from i18next getLanguage method", () => {
      const req = {
        getLanguage: () => "de",
      } as unknown as Request;

      const result = getLanguageFromRequest(req);

      expect(result).toBe("de");
    });

    it("should fall back to language cookie", () => {
      const req = {
        cookies: { language: "de" },
      } as unknown as Request;

      const result = getLanguageFromRequest(req);

      expect(result).toBe("de");
    });

    it("should fall back to Accept-Language header", () => {
      const req = {
        headers: { "accept-language": "de-DE,en;q=0.9" },
      } as unknown as Request;

      const result = getLanguageFromRequest(req);

      expect(result).toBe("de");
    });

    it("should parse Accept-Language header correctly", () => {
      const req = {
        headers: { "accept-language": "en-US,en;q=0.9,de;q=0.8" },
      } as unknown as Request;

      const result = getLanguageFromRequest(req);

      expect(result).toBe("en");
    });

    it("should default to English for unsupported languages", () => {
      const req = {
        headers: { "accept-language": "fr-FR,it;q=0.9" },
      } as unknown as Request;

      const result = getLanguageFromRequest(req);

      expect(result).toBe("en");
    });

    it("should default to English when no language source available", () => {
      const req = {
        headers: {},
      } as unknown as Request;

      const result = getLanguageFromRequest(req);

      expect(result).toBe("en");
    });

    it("should handle invalid getLanguage return value", () => {
      const req = {
        getLanguage: () => "invalid",
        headers: {},
      } as unknown as Request;

      const result = getLanguageFromRequest(req);

      expect(result).toBe("en");
    });

    it("should prioritize i18next method over cookies", () => {
      const req = {
        getLanguage: () => "en",
        cookies: { language: "de" },
        headers: { "accept-language": "de" },
      } as unknown as Request;

      const result = getLanguageFromRequest(req);

      expect(result).toBe("en");
    });
  });

  // ==========================================================================
  // createTranslationHelpers tests
  // ==========================================================================
  describe("createTranslationHelpers", () => {
    it("should create helpers with language from request", () => {
      const req = {
        getLanguage: () => "de",
      } as unknown as Request;

      const helpers = createTranslationHelpers(req);

      expect(helpers.language).toBe("de");
    });

    it("should provide t function that calls getTranslationFunction", () => {
      const req = {
        getLanguage: () => "en",
      } as unknown as Request;

      mockGetFixedT.mockImplementation(() => (key: string) => `translated:${key}`);

      const helpers = createTranslationHelpers(req);
      const result = helpers.t("some.key");

      expect(result).toBe("translated:some.key");
    });

    it("should provide tError function", () => {
      const req = {
        getLanguage: () => "de",
      } as unknown as Request;

      mockGetFixedT.mockImplementation(() => (key: string) => `translated:${key}`);

      const helpers = createTranslationHelpers(req);
      const result = helpers.tError("auth.error");

      expect(result).toContain("auth.error");
    });

    it("should provide tValidation function", () => {
      const req = {
        getLanguage: () => "en",
      } as unknown as Request;

      mockGetFixedT.mockImplementation(() => (key: string) => `translated:${key}`);

      const helpers = createTranslationHelpers(req);
      const result = helpers.tValidation("email.invalid");

      expect(result).toBe("translated:validation:email.invalid");
    });

    it("should provide tSuccess function", () => {
      const req = {
        getLanguage: () => "en",
      } as unknown as Request;

      mockGetFixedT.mockImplementation(() => (key: string) => `translated:${key}`);

      const helpers = createTranslationHelpers(req);
      const result = helpers.tSuccess("user.created");

      expect(result).toBe("translated:success:user.created");
    });

    it("should provide tCommon function", () => {
      const req = {
        getLanguage: () => "en",
      } as unknown as Request;

      mockGetFixedT.mockImplementation(() => (key: string) => `translated:${key}`);

      const helpers = createTranslationHelpers(req);
      const result = helpers.tCommon("button.save");

      expect(result).toBe("translated:common:button.save");
    });

    it("should pass options through helper functions", () => {
      const req = {
        getLanguage: () => "en",
      } as unknown as Request;

      const mockT = jest.fn().mockReturnValue("translated");
      mockGetFixedT.mockReturnValue(mockT);

      const helpers = createTranslationHelpers(req);
      helpers.t("key", { param: "value" });

      expect(mockT).toHaveBeenCalledWith("key", { param: "value" });
    });
  });

  // ==========================================================================
  // Fallback messages tests
  // ==========================================================================
  describe("fallback messages", () => {
    beforeEach(() => {
      // Make translation return the key to trigger fallback
      mockGetFixedT.mockImplementation(() => (key: string) => key);
    });

    it("should use fallback for auth.invalid_credentials", () => {
      const result = translateError("auth.invalid_credentials", "en");
      expect(result).toBe("Invalid email or password");
    });

    it("should use fallback for auth.jwt_secret_not_set", () => {
      const result = translateError("auth.jwt_secret_not_set", "en");
      expect(result).toBe("JWT_SECRET environment variable is not set.");
    });

    it("should use fallback for auth.token_invalid", () => {
      const result = translateError("auth.token_invalid", "en");
      expect(result).toBe("Invalid or expired reset token.");
    });

    it("should use fallback for role.system_role_protected", () => {
      const result = translateError("role.system_role_protected", "en");
      expect(result).toBe("System roles cannot be edited or deleted");
    });

    it("should use fallback for role.has_users", () => {
      const result = translateError("role.has_users", "en");
      expect(result).toBe("Role cannot be deleted because it is assigned to users");
    });

    it("should return key when no fallback exists", () => {
      const result = translateError("unknown.key.that.does.not.exist", "en");
      expect(result).toBe("unknown.key.that.does.not.exist");
    });

    it("should handle dynamic fallback for validation.fields_required", () => {
      const result = translateError("validation.fields_required", "en", { fields: "Email and password" });
      expect(result).toBe("Email and password are required");
    });
  });
});
