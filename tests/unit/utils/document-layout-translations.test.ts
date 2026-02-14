import { jest } from "@jest/globals";

// Mock translate module
const mockGetTranslationFunction = jest.fn();

jest.unstable_mockModule("../../../src/utils/translate.js", () => ({
  getTranslationFunction: mockGetTranslationFunction,
}));

let getDocumentLayoutTranslations: typeof import("../../../src/utils/document-layout-translations").getDocumentLayoutTranslations;

beforeAll(async () => {
  const module = await import("../../../src/utils/document-layout-translations.js");
  getDocumentLayoutTranslations = module.getDocumentLayoutTranslations;
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe("document-layout-translations", () => {
  // ==========================================================================
  // Successful translation tests
  // ==========================================================================
  describe("successful translations", () => {
    beforeEach(() => {
      // Mock successful translation function
      mockGetTranslationFunction.mockReturnValue((key: string) => `translated:${key}`);
    });

    it("should return translations for English language", () => {
      const translations = getDocumentLayoutTranslations("en");

      expect(mockGetTranslationFunction).toHaveBeenCalledWith("en");
      expect(translations).toHaveProperty("logo_types_display");
      expect(translations).toHaveProperty("logo_positions_display");
      expect(translations).toHaveProperty("labels");
      expect(translations).toHaveProperty("actions");
      expect(translations).toHaveProperty("status");
      expect(translations).toHaveProperty("messages");
      expect(translations).toHaveProperty("validation");
      expect(translations).toHaveProperty("business_rules");
    });

    it("should return translations for German language", () => {
      const translations = getDocumentLayoutTranslations("de");

      expect(mockGetTranslationFunction).toHaveBeenCalledWith("de");
      expect(translations).toBeDefined();
    });

    it("should default to English when no language provided", () => {
      const translations = getDocumentLayoutTranslations();

      expect(mockGetTranslationFunction).toHaveBeenCalledWith("en");
      expect(translations).toBeDefined();
    });

    it("should translate logo types display values", () => {
      const translations = getDocumentLayoutTranslations("en");

      expect(translations.logo_types_display).toHaveProperty("SQUARE");
      expect(translations.logo_types_display).toHaveProperty("HORIZONTAL");
      expect(translations.logo_types_display).toHaveProperty("VERTICAL");
      expect(translations.logo_types_display.SQUARE).toContain("document-layout:document_layout.logo_types.SQUARE");
    });

    it("should translate logo positions display values", () => {
      const translations = getDocumentLayoutTranslations("en");

      expect(translations.logo_positions_display).toHaveProperty("TOP_LEFT");
      expect(translations.logo_positions_display).toHaveProperty("TOP_CENTER");
      expect(translations.logo_positions_display).toHaveProperty("TOP_RIGHT");
      expect(translations.logo_positions_display).toHaveProperty("HEADER_LEFT");
      expect(translations.logo_positions_display).toHaveProperty("HEADER_CENTER");
      expect(translations.logo_positions_display).toHaveProperty("HEADER_RIGHT");
    });

    it("should translate label values", () => {
      const translations = getDocumentLayoutTranslations("en");

      expect(translations.labels).toHaveProperty("title");
      expect(translations.labels).toHaveProperty("description");
      expect(translations.labels).toHaveProperty("logo_title");
      expect(translations.labels).toHaveProperty("logo_upload");
      expect(translations.labels).toHaveProperty("margins_title");
    });

    it("should translate action values", () => {
      const translations = getDocumentLayoutTranslations("en");

      expect(translations.actions).toHaveProperty("create");
      expect(translations.actions).toHaveProperty("update");
      expect(translations.actions).toHaveProperty("delete");
      expect(translations.actions).toHaveProperty("preview");
      expect(translations.actions).toHaveProperty("reset_to_defaults");
    });

    it("should translate status values", () => {
      const translations = getDocumentLayoutTranslations("en");

      expect(translations.status).toHaveProperty("active");
      expect(translations.status).toHaveProperty("inactive");
      expect(translations.status).toHaveProperty("make_active");
    });

    it("should translate message values", () => {
      const translations = getDocumentLayoutTranslations("en");

      expect(translations.messages).toHaveProperty("created_successfully");
      expect(translations.messages).toHaveProperty("updated_successfully");
      expect(translations.messages).toHaveProperty("deleted_successfully");
      expect(translations.messages).toHaveProperty("activated_successfully");
      expect(translations.messages).toHaveProperty("logo_uploaded_successfully");
      expect(translations.messages).toHaveProperty("no_active_configuration");
      expect(translations.messages).toHaveProperty("configuration_not_found");
    });

    it("should translate validation values", () => {
      const translations = getDocumentLayoutTranslations("en");

      expect(translations.validation).toHaveProperty("branch_required");
      expect(translations.validation).toHaveProperty("logo_position_invalid");
      expect(translations.validation).toHaveProperty("margins_invalid");
      expect(translations.validation).toHaveProperty("file_too_large");
      expect(translations.validation).toHaveProperty("invalid_file_type");
    });

    it("should translate business rules values", () => {
      const translations = getDocumentLayoutTranslations("en");

      expect(translations.business_rules).toHaveProperty("authentication_required");
      expect(translations.business_rules).toHaveProperty("manage_permission_required");
      expect(translations.business_rules).toHaveProperty("read_permission_required");
    });
  });

  // ==========================================================================
  // Fallback translation tests
  // ==========================================================================
  describe("fallback translations", () => {
    it("should fallback to English when translation fails for other language", () => {
      // First call fails, second call (English fallback) succeeds
      mockGetTranslationFunction
        .mockImplementationOnce(() => {
          throw new Error("Translation failed");
        })
        .mockReturnValueOnce((key: string) => `en:${key}`);

      const translations = getDocumentLayoutTranslations("de");

      // Should have attempted German first, then fallen back to English
      expect(mockGetTranslationFunction).toHaveBeenCalledWith("de");
      expect(mockGetTranslationFunction).toHaveBeenCalledWith("en");
    });

    it("should use hardcoded fallback when English translation also fails", () => {
      // Both calls fail
      mockGetTranslationFunction.mockImplementation(() => {
        throw new Error("Translation failed");
      });

      const translations = getDocumentLayoutTranslations("en");

      // Should return fallback translations
      expect(translations.logo_types_display.SQUARE).toBe("Square (1:1 ratio)");
      expect(translations.logo_types_display.HORIZONTAL).toBe("Horizontal (landscape)");
      expect(translations.logo_types_display.VERTICAL).toBe("Vertical (portrait)");
    });

    it("should have complete fallback for logo positions", () => {
      mockGetTranslationFunction.mockImplementation(() => {
        throw new Error("Translation failed");
      });

      const translations = getDocumentLayoutTranslations("en");

      expect(translations.logo_positions_display.TOP_LEFT).toBe("Top Left");
      expect(translations.logo_positions_display.TOP_CENTER).toBe("Top Center");
      expect(translations.logo_positions_display.TOP_RIGHT).toBe("Top Right");
      expect(translations.logo_positions_display.HEADER_LEFT).toBe("Header Left");
      expect(translations.logo_positions_display.HEADER_CENTER).toBe("Header Center");
      expect(translations.logo_positions_display.HEADER_RIGHT).toBe("Header Right");
    });

    it("should have complete fallback for labels", () => {
      mockGetTranslationFunction.mockImplementation(() => {
        throw new Error("Translation failed");
      });

      const translations = getDocumentLayoutTranslations("en");

      expect(translations.labels.title).toBe("Document Layout Configuration");
      expect(translations.labels.description).toBe("Configure how documents look for your branch");
      expect(translations.labels.logo_title).toBe("Logo Settings");
      expect(translations.labels.logo_upload).toBe("Upload Logo");
      expect(translations.labels.margins_title).toBe("Page Margins");
    });

    it("should have complete fallback for actions", () => {
      mockGetTranslationFunction.mockImplementation(() => {
        throw new Error("Translation failed");
      });

      const translations = getDocumentLayoutTranslations("en");

      expect(translations.actions.create).toBe("Create Layout Configuration");
      expect(translations.actions.update).toBe("Update Configuration");
      expect(translations.actions.delete).toBe("Delete Configuration");
      expect(translations.actions.preview).toBe("Preview");
      expect(translations.actions.reset_to_defaults).toBe("Reset to Defaults");
    });

    it("should have complete fallback for status", () => {
      mockGetTranslationFunction.mockImplementation(() => {
        throw new Error("Translation failed");
      });

      const translations = getDocumentLayoutTranslations("en");

      expect(translations.status.active).toBe("Active");
      expect(translations.status.inactive).toBe("Inactive");
      expect(translations.status.make_active).toBe("Make Active");
    });

    it("should have complete fallback for messages", () => {
      mockGetTranslationFunction.mockImplementation(() => {
        throw new Error("Translation failed");
      });

      const translations = getDocumentLayoutTranslations("en");

      expect(translations.messages.created_successfully).toBe("Document layout configuration created successfully");
      expect(translations.messages.updated_successfully).toBe("Document layout configuration updated successfully");
      expect(translations.messages.deleted_successfully).toBe("Document layout configuration deleted successfully");
      expect(translations.messages.configuration_not_found).toBe("Configuration not found");
    });

    it("should have complete fallback for validation", () => {
      mockGetTranslationFunction.mockImplementation(() => {
        throw new Error("Translation failed");
      });

      const translations = getDocumentLayoutTranslations("en");

      expect(translations.validation.logo_position_invalid).toBe("Invalid logo position");
      expect(translations.validation.margins_invalid).toBe("Margins must be between 0 and 500 points");
      expect(translations.validation.file_too_large).toBe("File size must be less than 2MB");
      expect(translations.validation.invalid_file_type).toBe("Only JPEG, PNG, GIF, and WebP files are allowed");
    });

    it("should have complete fallback for business rules", () => {
      mockGetTranslationFunction.mockImplementation(() => {
        throw new Error("Translation failed");
      });

      const translations = getDocumentLayoutTranslations("en");

      expect(translations.business_rules.authentication_required).toBe("Authentication required for all operations");
      expect(translations.business_rules.read_permission_required).toBe("READ_DOCUMENT_TEMPLATE permission required for viewing");
    });
  });

  // ==========================================================================
  // Console warning tests
  // ==========================================================================
  describe("console warnings", () => {
    it("should log warning when translation fails", () => {
      const consoleWarnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});

      mockGetTranslationFunction.mockImplementation(() => {
        throw new Error("Translation failed");
      });

      getDocumentLayoutTranslations("de");

      expect(consoleWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining("Failed to load document layout translations for language: de")
      );

      consoleWarnSpy.mockRestore();
    });
  });
});
