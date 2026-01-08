import { jest } from "@jest/globals";

// Mock Prisma client
const mockFindMany = jest.fn<() => Promise<Array<{ version: string }>>>();

jest.unstable_mockModule("../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    documentTemplate: {
      findMany: mockFindMany,
    },
  },
}));

// Import types for DocumentType enum
type DocumentType =
  | "TRAINING_CONTRACT"
  | "TERMS_AND_CONDITIONS"
  | "TRAINING_CERTIFICATE"
  | "EXAM_APPLICATION"
  | "DATA_PROTECTION"
  | "CONSENT_FORM"
  | "COST_ESTIMATE"
  | "INVOICE"
  | "CERTIFICATE"
  | "OTHER";

let getDocumentTypeDescription: (type: DocumentType, language?: string) => string;
let getDocumentTypeLabel: (type: DocumentType, language?: string) => string;
let generateNextVersion: (templateName: string, currentVersion?: string) => Promise<string>;
let generateSampleDataForTemplate: (
  templateVariables: Record<string, unknown>,
  userSampleData: Record<string, unknown>
) => Record<string, unknown>;

beforeAll(async () => {
  const module = await import("../../../src/utils/template-utils.js");
  getDocumentTypeDescription = module.getDocumentTypeDescription;
  getDocumentTypeLabel = module.getDocumentTypeLabel;
  generateNextVersion = module.generateNextVersion;
  generateSampleDataForTemplate = module.generateSampleDataForTemplate;
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe("template-utils", () => {
  // ==========================================================================
  // getDocumentTypeDescription tests
  // ==========================================================================
  describe("getDocumentTypeDescription", () => {
    describe("English translations", () => {
      it("should return English description for TRAINING_CONTRACT", () => {
        const result = getDocumentTypeDescription("TRAINING_CONTRACT", "en");
        expect(result).toBe("Training contract between driving school and student");
      });

      it("should return English description for TERMS_AND_CONDITIONS", () => {
        const result = getDocumentTypeDescription("TERMS_AND_CONDITIONS", "en");
        expect(result).toBe("General terms and conditions");
      });

      it("should return English description for TRAINING_CERTIFICATE", () => {
        const result = getDocumentTypeDescription("TRAINING_CERTIFICATE", "en");
        expect(result).toBe("Training record and progress documentation");
      });

      it("should return English description for EXAM_APPLICATION", () => {
        const result = getDocumentTypeDescription("EXAM_APPLICATION", "en");
        expect(result).toBe("Examination application form");
      });

      it("should return English description for DATA_PROTECTION", () => {
        const result = getDocumentTypeDescription("DATA_PROTECTION", "en");
        expect(result).toBe("Data protection and privacy notice");
      });

      it("should return English description for CONSENT_FORM", () => {
        const result = getDocumentTypeDescription("CONSENT_FORM", "en");
        expect(result).toBe("Consent declaration");
      });

      it("should return English description for COST_ESTIMATE", () => {
        const result = getDocumentTypeDescription("COST_ESTIMATE", "en");
        expect(result).toBe("Cost estimate");
      });

      it("should return English description for INVOICE", () => {
        const result = getDocumentTypeDescription("INVOICE", "en");
        expect(result).toBe("Invoice or bill");
      });

      it("should return English description for CERTIFICATE", () => {
        const result = getDocumentTypeDescription("CERTIFICATE", "en");
        expect(result).toBe("Certificate or confirmation");
      });

      it("should return English description for OTHER", () => {
        const result = getDocumentTypeDescription("OTHER", "en");
        expect(result).toBe("Other miscellaneous documents");
      });
    });

    describe("German translations", () => {
      it("should return German description for TRAINING_CONTRACT", () => {
        const result = getDocumentTypeDescription("TRAINING_CONTRACT", "de");
        expect(result).toBe("Ausbildungsvertrag zwischen Fahrschule und Schüler");
      });

      it("should return German description for TERMS_AND_CONDITIONS", () => {
        const result = getDocumentTypeDescription("TERMS_AND_CONDITIONS", "de");
        expect(result).toBe("Allgemeine Geschäftsbedingungen");
      });

      it("should return German description for TRAINING_CERTIFICATE", () => {
        const result = getDocumentTypeDescription("TRAINING_CERTIFICATE", "de");
        expect(result).toBe("Ausbildungsnachweis und Fortschrittsdokumentation");
      });

      it("should return German description for DATA_PROTECTION", () => {
        const result = getDocumentTypeDescription("DATA_PROTECTION", "de");
        expect(result).toBe("Datenschutzerklärung");
      });

      it("should return German description for INVOICE", () => {
        const result = getDocumentTypeDescription("INVOICE", "de");
        expect(result).toBe("Rechnung");
      });

      it("should return German description for OTHER", () => {
        const result = getDocumentTypeDescription("OTHER", "de");
        expect(result).toBe("Sonstige Dokumente");
      });
    });

    describe("Fallback behavior", () => {
      it("should default to English when no language is provided", () => {
        const result = getDocumentTypeDescription("TRAINING_CONTRACT");
        expect(result).toBe("Training contract between driving school and student");
      });

      it("should fall back to English for unsupported languages", () => {
        const result = getDocumentTypeDescription("TRAINING_CONTRACT", "fr");
        expect(result).toBe("Training contract between driving school and student");
      });

      it("should return the type itself for unknown document types", () => {
        const result = getDocumentTypeDescription("UNKNOWN_TYPE" as DocumentType, "en");
        expect(result).toBe("UNKNOWN_TYPE");
      });
    });
  });

  // ==========================================================================
  // getDocumentTypeLabel tests
  // ==========================================================================
  describe("getDocumentTypeLabel", () => {
    describe("English labels", () => {
      it("should return English label for TRAINING_CONTRACT", () => {
        const result = getDocumentTypeLabel("TRAINING_CONTRACT", "en");
        expect(result).toBe("Training Contract");
      });

      it("should return English label for TERMS_AND_CONDITIONS", () => {
        const result = getDocumentTypeLabel("TERMS_AND_CONDITIONS", "en");
        expect(result).toBe("Terms and Conditions");
      });

      it("should return English label for TRAINING_CERTIFICATE", () => {
        const result = getDocumentTypeLabel("TRAINING_CERTIFICATE", "en");
        expect(result).toBe("Training Record");
      });

      it("should return English label for EXAM_APPLICATION", () => {
        const result = getDocumentTypeLabel("EXAM_APPLICATION", "en");
        expect(result).toBe("Exam Application");
      });

      it("should return English label for DATA_PROTECTION", () => {
        const result = getDocumentTypeLabel("DATA_PROTECTION", "en");
        expect(result).toBe("Data Protection Notice");
      });

      it("should return English label for CONSENT_FORM", () => {
        const result = getDocumentTypeLabel("CONSENT_FORM", "en");
        expect(result).toBe("Consent Declaration");
      });

      it("should return English label for CERTIFICATE", () => {
        const result = getDocumentTypeLabel("CERTIFICATE", "en");
        expect(result).toBe("Certificate");
      });

      it("should return English label for OTHER", () => {
        const result = getDocumentTypeLabel("OTHER", "en");
        expect(result).toBe("Other");
      });
    });

    describe("German labels", () => {
      it("should return German label for TRAINING_CONTRACT", () => {
        const result = getDocumentTypeLabel("TRAINING_CONTRACT", "de");
        expect(result).toBe("Ausbildungsvertrag");
      });

      it("should return German label for TERMS_AND_CONDITIONS", () => {
        const result = getDocumentTypeLabel("TERMS_AND_CONDITIONS", "de");
        expect(result).toBe("Allgemeine Geschäftsbedingungen");
      });

      it("should return German label for DATA_PROTECTION", () => {
        const result = getDocumentTypeLabel("DATA_PROTECTION", "de");
        expect(result).toBe("Datenschutzerklärung");
      });

      it("should return German label for CERTIFICATE", () => {
        const result = getDocumentTypeLabel("CERTIFICATE", "de");
        expect(result).toBe("Bescheinigung");
      });

      it("should return German label for OTHER", () => {
        const result = getDocumentTypeLabel("OTHER", "de");
        expect(result).toBe("Sonstiges");
      });
    });

    describe("Fallback behavior", () => {
      it("should default to English when no language is provided", () => {
        const result = getDocumentTypeLabel("TRAINING_CONTRACT");
        expect(result).toBe("Training Contract");
      });

      it("should fall back to English for unsupported languages", () => {
        const result = getDocumentTypeLabel("TRAINING_CONTRACT", "es");
        expect(result).toBe("Training Contract");
      });

      it("should format unknown types with title case", () => {
        const result = getDocumentTypeLabel("UNKNOWN_TYPE_NAME" as DocumentType, "en");
        expect(result).toBe("Unknown Type Name");
      });

      it("should handle single word unknown types", () => {
        const result = getDocumentTypeLabel("DOCUMENT" as DocumentType, "en");
        expect(result).toBe("Document");
      });
    });
  });

  // ==========================================================================
  // generateNextVersion tests
  // ==========================================================================
  describe("generateNextVersion", () => {
    it("should return 1.0 when no existing templates found", async () => {
      mockFindMany.mockResolvedValue([]);

      const result = await generateNextVersion("Test Template");

      expect(result).toBe("1.0");
      expect(mockFindMany).toHaveBeenCalledWith({
        where: {
          name: {
            contains: "Test Template",
            mode: "insensitive",
          },
        },
        select: {
          version: true,
        },
        orderBy: {
          created_at: "desc",
        },
      });
    });

    it("should increment minor version when currentVersion is provided", async () => {
      mockFindMany.mockResolvedValue([{ version: "1.0" }]);

      const result = await generateNextVersion("Test Template", "1.0");

      expect(result).toBe("1.1");
    });

    it("should increment minor version correctly for multi-digit versions", async () => {
      mockFindMany.mockResolvedValue([{ version: "2.9" }]);

      const result = await generateNextVersion("Test Template", "2.9");

      expect(result).toBe("2.10");
    });

    it("should find highest version from existing templates", async () => {
      mockFindMany.mockResolvedValue([
        { version: "1.0" },
        { version: "1.2" },
        { version: "2.1" },
        { version: "1.5" },
      ]);

      const result = await generateNextVersion("Test Template");

      expect(result).toBe("2.2");
    });

    it("should handle templates with same major version", async () => {
      mockFindMany.mockResolvedValue([
        { version: "3.1" },
        { version: "3.5" },
        { version: "3.3" },
      ]);

      const result = await generateNextVersion("Test Template");

      expect(result).toBe("3.6");
    });

    it("should skip invalid version formats in existing templates", async () => {
      mockFindMany.mockResolvedValue([
        { version: "invalid" },
        { version: "1.0" },
        { version: "abc.xyz" },
      ]);

      const result = await generateNextVersion("Test Template");

      expect(result).toBe("1.1");
    });

    it("should return 1.0 when database error occurs", async () => {
      mockFindMany.mockRejectedValue(new Error("Database connection failed"));

      const result = await generateNextVersion("Test Template");

      expect(result).toBe("1.0");
    });

    it("should handle invalid currentVersion format", async () => {
      mockFindMany.mockResolvedValue([{ version: "2.0" }]);

      const result = await generateNextVersion("Test Template", "invalid");

      expect(result).toBe("2.1");
    });

    it("should handle empty string currentVersion", async () => {
      mockFindMany.mockResolvedValue([{ version: "1.5" }]);

      const result = await generateNextVersion("Test Template", "");

      expect(result).toBe("1.6");
    });
  });

  // ==========================================================================
  // generateSampleDataForTemplate tests
  // ==========================================================================
  describe("generateSampleDataForTemplate", () => {
    it("should use user sample data when provided", () => {
      const templateVariables = { name: "Template Name" };
      const userSampleData = { name: "User Name", email: "user@example.com" };

      const result = generateSampleDataForTemplate(templateVariables, userSampleData);

      expect(result.name).toBe("User Name");
      expect(result.email).toBe("user@example.com");
    });

    it("should use template variables when no user sample data", () => {
      const templateVariables = { name: "Template Name", phone: "12345" };
      const userSampleData = {};

      const result = generateSampleDataForTemplate(templateVariables, userSampleData);

      expect(result.name).toBe("Template Name");
      expect(result.phone).toBe("12345");
    });

    it("should always include document metadata", () => {
      const result = generateSampleDataForTemplate({}, {});

      expect(result.document).toBeDefined();
      expect(typeof (result.document as Record<string, unknown>).id).toBe("string");
      expect((result.document as Record<string, unknown>).id).toContain("DOC-");
      expect(typeof (result.document as Record<string, unknown>).generated_date).toBe("string");
      expect(typeof (result.document as Record<string, unknown>).generated_time).toBe("string");
    });

    it("should allow override of document metadata", () => {
      const userSampleData = {
        document: { id: "CUSTOM-ID", custom_field: "value" },
      };

      const result = generateSampleDataForTemplate({}, userSampleData);

      expect((result.document as Record<string, unknown>).id).toBe("CUSTOM-ID");
      expect((result.document as Record<string, unknown>).custom_field).toBe("value");
      // Generated fields should still be present
      expect((result.document as Record<string, unknown>).generated_date).toBeDefined();
    });

    it("should prioritize user sample data over template variables", () => {
      const templateVariables = { name: "Template", value: "from-template" };
      const userSampleData = { name: "User", extra: "user-extra" };

      const result = generateSampleDataForTemplate(templateVariables, userSampleData);

      expect(result.name).toBe("User");
      expect(result.extra).toBe("user-extra");
      // Template-only values are NOT included when user data is provided
      expect(result.value).toBeUndefined();
    });

    it("should handle null-like template variables", () => {
      const result = generateSampleDataForTemplate({}, {});

      expect(result.document).toBeDefined();
    });

    it("should handle complex nested user data", () => {
      const userSampleData = {
        student: {
          name: "John Doe",
          address: {
            street: "Main St",
            city: "Berlin",
          },
        },
      };

      const result = generateSampleDataForTemplate({}, userSampleData);

      expect((result.student as Record<string, unknown>).name).toBe("John Doe");
      expect(((result.student as Record<string, unknown>).address as Record<string, unknown>).city).toBe("Berlin");
    });

    it("should generate document IDs with DOC prefix and timestamp", () => {
      const result = generateSampleDataForTemplate({}, {});

      // ID should have proper format: DOC-{timestamp}
      const id = (result.document as Record<string, unknown>).id as string;
      expect(id).toMatch(/^DOC-\d+$/);

      // Timestamp should be reasonable (within last minute)
      const timestamp = parseInt(id.replace("DOC-", ""));
      const now = Date.now();
      expect(timestamp).toBeLessThanOrEqual(now);
      expect(timestamp).toBeGreaterThan(now - 60000);
    });
  });
});
