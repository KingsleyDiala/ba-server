import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { Request, Response, NextFunction } from "express";

// Mock i18next-http-middleware
jest.unstable_mockModule("i18next-http-middleware", () => ({
  __esModule: true,
  default: {
    handle: jest.fn(() => (_req: any, _res: any, next: any) => next()),
  },
  handle: jest.fn(() => (_req: any, _res: any, next: any) => next()),
}));

// Mock i18n config
jest.unstable_mockModule("../../../src/config/i18n.js", () => ({
  __esModule: true,
  default: {
    t: jest.fn((key: string, options?: any) => {
      // Simple mock that returns the key or interpolated value
      if (options) {
        return `${key}:${JSON.stringify(options)}`;
      }
      return key;
    }),
  },
}));

// Import after mocks
const { addTranslationHelpers, setupI18n } = await import(
  "../../../src/middleware/i18n-middleware.js"
);

describe("i18n Middleware", () => {
  let mockRequest: Partial<Request> & {
    t?: any;
    language?: string;
    lng?: string;
    getLanguage?: () => string;
    translateError?: (key: string, options?: any) => string;
    translateValidation?: (key: string, options?: any) => string;
    translateSuccess?: (key: string, options?: any) => string;
  };
  let mockResponse: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    mockRequest = {
      headers: {},
    };
    mockResponse = {};
    mockNext = jest.fn() as NextFunction;
    jest.clearAllMocks();
  });

  describe("addTranslationHelpers", () => {
    it("should add translation function to request object", () => {
      addTranslationHelpers(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockRequest.t).toBeDefined();
      expect(typeof mockRequest.t).toBe("function");
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should not overwrite existing t function", () => {
      const existingT = jest.fn((key: string) => `existing:${key}`);
      mockRequest.t = existingT;

      addTranslationHelpers(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockRequest.t).toBe(existingT);
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should add getLanguage helper", () => {
      addTranslationHelpers(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockRequest.getLanguage).toBeDefined();
      expect(typeof mockRequest.getLanguage).toBe("function");
    });

    it("should return language from request.language when available", () => {
      mockRequest.language = "de";

      addTranslationHelpers(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockRequest.getLanguage!()).toBe("de");
    });

    it("should return language from request.lng when language is not available", () => {
      mockRequest.lng = "fr";

      addTranslationHelpers(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockRequest.getLanguage!()).toBe("fr");
    });

    it("should return 'en' as default language", () => {
      addTranslationHelpers(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockRequest.getLanguage!()).toBe("en");
    });

    it("should add translateError helper", () => {
      addTranslationHelpers(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockRequest.translateError).toBeDefined();
      expect(typeof mockRequest.translateError).toBe("function");
    });

    it("should translateError with errors namespace prefix", () => {
      addTranslationHelpers(mockRequest as Request, mockResponse as Response, mockNext);

      const result = mockRequest.translateError!("auth.invalid_token");

      expect(result).toContain("errors:");
    });

    it("should add translateValidation helper", () => {
      addTranslationHelpers(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockRequest.translateValidation).toBeDefined();
      expect(typeof mockRequest.translateValidation).toBe("function");
    });

    it("should translateValidation with validation namespace prefix", () => {
      addTranslationHelpers(mockRequest as Request, mockResponse as Response, mockNext);

      const result = mockRequest.translateValidation!("email.required");

      expect(result).toContain("validation:");
    });

    it("should add translateSuccess helper", () => {
      addTranslationHelpers(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockRequest.translateSuccess).toBeDefined();
      expect(typeof mockRequest.translateSuccess).toBe("function");
    });

    it("should translateSuccess with success namespace prefix", () => {
      addTranslationHelpers(mockRequest as Request, mockResponse as Response, mockNext);

      const result = mockRequest.translateSuccess!("account.created");

      expect(result).toContain("success:");
    });

    it("should call next after adding helpers", () => {
      addTranslationHelpers(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockNext).toHaveBeenCalledWith();
    });
  });

  describe("setupI18n", () => {
    it("should be an array of middleware functions", () => {
      expect(Array.isArray(setupI18n)).toBe(true);
      expect(setupI18n.length).toBe(2);
    });

    it("should include addTranslationHelpers as second middleware", () => {
      expect(setupI18n[1]).toBe(addTranslationHelpers);
    });

    it("should include i18nMiddleware as first middleware", () => {
      expect(typeof setupI18n[0]).toBe("function");
    });
  });

  describe("Language Detection Priority", () => {
    it("should prefer request.language over request.lng", () => {
      mockRequest.language = "de";
      mockRequest.lng = "fr";

      addTranslationHelpers(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockRequest.getLanguage!()).toBe("de");
    });

    it("should use request.lng when request.language is undefined", () => {
      mockRequest.language = undefined;
      mockRequest.lng = "es";

      addTranslationHelpers(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockRequest.getLanguage!()).toBe("es");
    });

    it("should default to 'en' when neither language nor lng is set", () => {
      mockRequest.language = undefined;
      mockRequest.lng = undefined;

      addTranslationHelpers(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockRequest.getLanguage!()).toBe("en");
    });

    it("should handle empty string language gracefully", () => {
      mockRequest.language = "";
      mockRequest.lng = "de";

      addTranslationHelpers(mockRequest as Request, mockResponse as Response, mockNext);

      // Empty string is falsy, so should fall back to lng
      expect(mockRequest.getLanguage!()).toBe("de");
    });
  });

  describe("Translation Options Handling", () => {
    it("should pass options to translateError", () => {
      addTranslationHelpers(mockRequest as Request, mockResponse as Response, mockNext);

      const result = mockRequest.translateError!("max_length", { max: 100 });

      expect(result).toBeDefined();
    });

    it("should pass options to translateValidation", () => {
      addTranslationHelpers(mockRequest as Request, mockResponse as Response, mockNext);

      const result = mockRequest.translateValidation!("min_length", { min: 8 });

      expect(result).toBeDefined();
    });

    it("should pass options to translateSuccess", () => {
      addTranslationHelpers(mockRequest as Request, mockResponse as Response, mockNext);

      const result = mockRequest.translateSuccess!("items_deleted", { count: 5 });

      expect(result).toBeDefined();
    });

    it("should handle undefined options", () => {
      addTranslationHelpers(mockRequest as Request, mockResponse as Response, mockNext);

      expect(() => mockRequest.translateError!("some.key")).not.toThrow();
      expect(() => mockRequest.translateValidation!("some.key")).not.toThrow();
      expect(() => mockRequest.translateSuccess!("some.key")).not.toThrow();
    });
  });
});
