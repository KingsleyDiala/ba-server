import { jest } from "@jest/globals";

// Mock service-translation-helper
const mockCustom = jest.fn<(key: string, options?: Record<string, unknown>) => string>();

jest.unstable_mockModule("../../../src/utils/service-translation-helper.js", () => ({
  createServiceMessages: jest.fn(() => ({
    custom: mockCustom,
  })),
}));

// Mock document-service
const mockCanStudentBookAppointments = jest.fn<
  () => Promise<{ canBook: boolean; missingDocuments: Array<{ document_type: string }> }>
>();

jest.unstable_mockModule("../../../src/services/document-service.js", () => ({
  canStudentBookAppointments: mockCanStudentBookAppointments,
}));

// Mock Prisma client
const mockPrismaFindUnique = jest.fn<
  () => Promise<{ first_name: string; last_name: string } | null>
>();

jest.unstable_mockModule("../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    student: {
      findUnique: mockPrismaFindUnique,
    },
  },
}));

// Mock appError
class MockBadRequestError extends Error {
  statusCode: number;
  constructor(message: string) {
    super(message);
    this.name = "BadRequestError";
    this.statusCode = 400;
  }
}

jest.unstable_mockModule("../../../src/middleware/appError.js", () => ({
  BadRequestError: MockBadRequestError,
}));

let translateDocumentTypes: typeof import("../../../src/utils/document-validation-helper").translateDocumentTypes;
let validateStudentDocumentsForActivity: typeof import("../../../src/utils/document-validation-helper").validateStudentDocumentsForActivity;
let validateMultipleStudentsDocumentsForActivity: typeof import("../../../src/utils/document-validation-helper").validateMultipleStudentsDocumentsForActivity;

beforeAll(async () => {
  const module = await import("../../../src/utils/document-validation-helper.js");
  translateDocumentTypes = module.translateDocumentTypes;
  validateStudentDocumentsForActivity = module.validateStudentDocumentsForActivity;
  validateMultipleStudentsDocumentsForActivity = module.validateMultipleStudentsDocumentsForActivity;
});

beforeEach(() => {
  jest.clearAllMocks();
  mockCustom.mockImplementation((key) => `translated:${key}`);
});

describe("document-validation-helper", () => {
  // ==========================================================================
  // translateDocumentTypes tests
  // ==========================================================================
  describe("translateDocumentTypes", () => {
    describe("English document types", () => {
      it("should translate TRAINING_CONTRACT", () => {
        const serviceMessages = { custom: mockCustom } as any;
        const missingDocs = [{ document_type: "TRAINING_CONTRACT" }];

        translateDocumentTypes(missingDocs, serviceMessages);

        expect(mockCustom).toHaveBeenCalledWith("appointment.training_contract_required");
      });

      it("should translate DATA_PROTECTION", () => {
        const serviceMessages = { custom: mockCustom } as any;
        const missingDocs = [{ document_type: "DATA_PROTECTION" }];

        translateDocumentTypes(missingDocs, serviceMessages);

        expect(mockCustom).toHaveBeenCalledWith("appointment.data_protection_required");
      });

      it("should translate TERMS_AND_CONDITIONS", () => {
        const serviceMessages = { custom: mockCustom } as any;
        const missingDocs = [{ document_type: "TERMS_AND_CONDITIONS" }];

        translateDocumentTypes(missingDocs, serviceMessages);

        expect(mockCustom).toHaveBeenCalledWith("appointment.terms_conditions_required");
      });

      it("should translate TRAINING_CERTIFICATE", () => {
        const serviceMessages = { custom: mockCustom } as any;
        const missingDocs = [{ document_type: "TRAINING_CERTIFICATE" }];

        translateDocumentTypes(missingDocs, serviceMessages);

        expect(mockCustom).toHaveBeenCalledWith("appointment.training_certificate_required");
      });

      it("should translate EXAM_APPLICATION", () => {
        const serviceMessages = { custom: mockCustom } as any;
        const missingDocs = [{ document_type: "EXAM_APPLICATION" }];

        translateDocumentTypes(missingDocs, serviceMessages);

        expect(mockCustom).toHaveBeenCalledWith("appointment.exam_application_required");
      });

      it("should translate CONSENT_FORM", () => {
        const serviceMessages = { custom: mockCustom } as any;
        const missingDocs = [{ document_type: "CONSENT_FORM" }];

        translateDocumentTypes(missingDocs, serviceMessages);

        expect(mockCustom).toHaveBeenCalledWith("appointment.consent_form_required");
      });

      it("should translate COST_ESTIMATE", () => {
        const serviceMessages = { custom: mockCustom } as any;
        const missingDocs = [{ document_type: "COST_ESTIMATE" }];

        translateDocumentTypes(missingDocs, serviceMessages);

        expect(mockCustom).toHaveBeenCalledWith("appointment.cost_estimate_required");
      });

      it("should translate INVOICE", () => {
        const serviceMessages = { custom: mockCustom } as any;
        const missingDocs = [{ document_type: "INVOICE" }];

        translateDocumentTypes(missingDocs, serviceMessages);

        expect(mockCustom).toHaveBeenCalledWith("appointment.invoice_required");
      });

      it("should translate CERTIFICATE", () => {
        const serviceMessages = { custom: mockCustom } as any;
        const missingDocs = [{ document_type: "CERTIFICATE" }];

        translateDocumentTypes(missingDocs, serviceMessages);

        expect(mockCustom).toHaveBeenCalledWith("appointment.certificate_required");
      });

      it("should translate OTHER", () => {
        const serviceMessages = { custom: mockCustom } as any;
        const missingDocs = [{ document_type: "OTHER" }];

        translateDocumentTypes(missingDocs, serviceMessages);

        expect(mockCustom).toHaveBeenCalledWith("appointment.other_document_required");
      });
    });

    describe("Legacy German document types", () => {
      it("should translate AUSBILDUNGSVERTRAG (legacy)", () => {
        const serviceMessages = { custom: mockCustom } as any;
        const missingDocs = [{ document_type: "AUSBILDUNGSVERTRAG" }];

        translateDocumentTypes(missingDocs, serviceMessages);

        expect(mockCustom).toHaveBeenCalledWith("appointment.training_contract_required");
      });

      it("should translate DATENSCHUTZ (legacy)", () => {
        const serviceMessages = { custom: mockCustom } as any;
        const missingDocs = [{ document_type: "DATENSCHUTZ" }];

        translateDocumentTypes(missingDocs, serviceMessages);

        expect(mockCustom).toHaveBeenCalledWith("appointment.data_protection_required");
      });

      it("should translate AGB (legacy)", () => {
        const serviceMessages = { custom: mockCustom } as any;
        const missingDocs = [{ document_type: "AGB" }];

        translateDocumentTypes(missingDocs, serviceMessages);

        expect(mockCustom).toHaveBeenCalledWith("appointment.terms_conditions_required");
      });
    });

    describe("Multiple document handling", () => {
      it("should translate multiple document types", () => {
        mockCustom
          .mockReturnValueOnce("Training Contract")
          .mockReturnValueOnce("Data Protection");

        const serviceMessages = { custom: mockCustom } as any;
        const missingDocs = [
          { document_type: "TRAINING_CONTRACT" },
          { document_type: "DATA_PROTECTION" },
        ];

        const result = translateDocumentTypes(missingDocs, serviceMessages);

        expect(result).toBe("Training Contract, Data Protection");
        expect(mockCustom).toHaveBeenCalledTimes(2);
      });

      it("should join translations with comma separator", () => {
        mockCustom
          .mockReturnValueOnce("Doc1")
          .mockReturnValueOnce("Doc2")
          .mockReturnValueOnce("Doc3");

        const serviceMessages = { custom: mockCustom } as any;
        const missingDocs = [
          { document_type: "TRAINING_CONTRACT" },
          { document_type: "DATA_PROTECTION" },
          { document_type: "CONSENT_FORM" },
        ];

        const result = translateDocumentTypes(missingDocs, serviceMessages);

        expect(result).toBe("Doc1, Doc2, Doc3");
      });

      it("should handle empty array", () => {
        const serviceMessages = { custom: mockCustom } as any;
        const missingDocs: Array<{ document_type: string }> = [];

        const result = translateDocumentTypes(missingDocs, serviceMessages);

        expect(result).toBe("");
        expect(mockCustom).not.toHaveBeenCalled();
      });
    });

    describe("Fallback behavior", () => {
      it("should return raw value for unknown document types", () => {
        const serviceMessages = { custom: mockCustom } as any;
        const missingDocs = [{ document_type: "UNKNOWN_DOC_TYPE" }];

        const result = translateDocumentTypes(missingDocs, serviceMessages);

        expect(result).toBe("UNKNOWN_DOC_TYPE");
        expect(mockCustom).not.toHaveBeenCalled();
      });

      it("should mix known and unknown document types", () => {
        mockCustom.mockReturnValueOnce("Training Contract");

        const serviceMessages = { custom: mockCustom } as any;
        const missingDocs = [
          { document_type: "TRAINING_CONTRACT" },
          { document_type: "CUSTOM_TYPE" },
        ];

        const result = translateDocumentTypes(missingDocs, serviceMessages);

        expect(result).toBe("Training Contract, CUSTOM_TYPE");
      });
    });
  });

  // ==========================================================================
  // validateStudentDocumentsForActivity tests
  // ==========================================================================
  describe("validateStudentDocumentsForActivity", () => {
    it("should not throw when student can book (all documents signed)", async () => {
      mockCanStudentBookAppointments.mockResolvedValue({
        canBook: true,
        missingDocuments: [],
      });

      await expect(
        validateStudentDocumentsForActivity("student-123", "appointment")
      ).resolves.not.toThrow();
    });

    it("should throw BadRequestError when documents are missing", async () => {
      mockCanStudentBookAppointments.mockResolvedValue({
        canBook: false,
        missingDocuments: [{ document_type: "TRAINING_CONTRACT" }],
      });
      mockCustom.mockReturnValue("Translated error message");

      await expect(
        validateStudentDocumentsForActivity("student-123", "appointment")
      ).rejects.toThrow(MockBadRequestError);
    });

    it("should use correct error key for appointment activity", async () => {
      mockCanStudentBookAppointments.mockResolvedValue({
        canBook: false,
        missingDocuments: [{ document_type: "TRAINING_CONTRACT" }],
      });

      try {
        await validateStudentDocumentsForActivity("student-123", "appointment");
      } catch {
        // Expected to throw
      }

      expect(mockCustom).toHaveBeenCalledWith(
        "appointment.documents_must_be_signed",
        expect.objectContaining({ documentTypes: expect.any(String) })
      );
    });

    it("should use correct error key for test_appointment activity", async () => {
      mockCanStudentBookAppointments.mockResolvedValue({
        canBook: false,
        missingDocuments: [{ document_type: "EXAM_APPLICATION" }],
      });

      try {
        await validateStudentDocumentsForActivity("student-123", "test_appointment");
      } catch {
        // Expected to throw
      }

      expect(mockCustom).toHaveBeenCalledWith(
        "appointment.test_documents_must_be_signed",
        expect.objectContaining({ documentTypes: expect.any(String) })
      );
    });

    it("should use correct error key for lesson activity", async () => {
      mockCanStudentBookAppointments.mockResolvedValue({
        canBook: false,
        missingDocuments: [{ document_type: "TRAINING_CONTRACT" }],
      });

      try {
        await validateStudentDocumentsForActivity("student-123", "lesson");
      } catch {
        // Expected to throw
      }

      expect(mockCustom).toHaveBeenCalledWith(
        "appointment.lesson_documents_must_be_signed",
        expect.objectContaining({ documentTypes: expect.any(String) })
      );
    });

    it("should include student name when includeStudentName is true", async () => {
      mockCanStudentBookAppointments.mockResolvedValue({
        canBook: false,
        missingDocuments: [{ document_type: "TRAINING_CONTRACT" }],
      });
      mockPrismaFindUnique.mockResolvedValue({
        first_name: "John",
        last_name: "Doe",
      });
      mockCustom.mockReturnValue("Error message");

      try {
        await validateStudentDocumentsForActivity("student-123", "appointment", {
          includeStudentName: true,
        });
      } catch (error: any) {
        expect(error.message).toContain("(Student: John Doe)");
      }

      expect(mockPrismaFindUnique).toHaveBeenCalledWith({
        where: { id: "student-123" },
        select: { first_name: true, last_name: true },
      });
    });

    it("should not fetch student when includeStudentName is false", async () => {
      mockCanStudentBookAppointments.mockResolvedValue({
        canBook: false,
        missingDocuments: [{ document_type: "TRAINING_CONTRACT" }],
      });

      try {
        await validateStudentDocumentsForActivity("student-123", "appointment", {
          includeStudentName: false,
        });
      } catch {
        // Expected to throw
      }

      expect(mockPrismaFindUnique).not.toHaveBeenCalled();
    });

    it("should add custom error suffix when provided", async () => {
      mockCanStudentBookAppointments.mockResolvedValue({
        canBook: false,
        missingDocuments: [{ document_type: "TRAINING_CONTRACT" }],
      });
      mockCustom.mockReturnValue("Base error");

      try {
        await validateStudentDocumentsForActivity("student-123", "appointment", {
          customErrorSuffix: " - Custom suffix",
        });
      } catch (error: any) {
        expect(error.message).toContain(" - Custom suffix");
      }
    });

    it("should use provided language for translations", async () => {
      mockCanStudentBookAppointments.mockResolvedValue({
        canBook: false,
        missingDocuments: [{ document_type: "TRAINING_CONTRACT" }],
      });

      try {
        await validateStudentDocumentsForActivity("student-123", "appointment", {
          language: "en",
        });
      } catch {
        // Expected to throw
      }

      // The createServiceMessages should be called with the language
      const { createServiceMessages } = await import(
        "../../../src/utils/service-translation-helper.js"
      );
      expect(createServiceMessages).toHaveBeenCalledWith("en");
    });

    it("should default to German language", async () => {
      mockCanStudentBookAppointments.mockResolvedValue({
        canBook: false,
        missingDocuments: [{ document_type: "TRAINING_CONTRACT" }],
      });

      try {
        await validateStudentDocumentsForActivity("student-123", "appointment");
      } catch {
        // Expected to throw
      }

      const { createServiceMessages } = await import(
        "../../../src/utils/service-translation-helper.js"
      );
      expect(createServiceMessages).toHaveBeenCalledWith("de");
    });

    it("should handle student not found gracefully", async () => {
      mockCanStudentBookAppointments.mockResolvedValue({
        canBook: false,
        missingDocuments: [{ document_type: "TRAINING_CONTRACT" }],
      });
      mockPrismaFindUnique.mockResolvedValue(null);
      mockCustom.mockReturnValue("Error message");

      try {
        await validateStudentDocumentsForActivity("student-123", "appointment", {
          includeStudentName: true,
        });
      } catch (error: any) {
        // Should not include student name suffix when student not found
        expect(error.message).not.toContain("(Student:");
      }
    });

    it("should handle multiple missing documents", async () => {
      mockCanStudentBookAppointments.mockResolvedValue({
        canBook: false,
        missingDocuments: [
          { document_type: "TRAINING_CONTRACT" },
          { document_type: "DATA_PROTECTION" },
          { document_type: "CONSENT_FORM" },
        ],
      });

      await expect(
        validateStudentDocumentsForActivity("student-123", "appointment")
      ).rejects.toThrow(MockBadRequestError);
    });
  });

  // ==========================================================================
  // validateMultipleStudentsDocumentsForActivity tests
  // ==========================================================================
  describe("validateMultipleStudentsDocumentsForActivity", () => {
    it("should not throw when all students can book", async () => {
      mockCanStudentBookAppointments.mockResolvedValue({
        canBook: true,
        missingDocuments: [],
      });

      await expect(
        validateMultipleStudentsDocumentsForActivity(
          ["student-1", "student-2", "student-3"],
          "appointment"
        )
      ).resolves.not.toThrow();

      expect(mockCanStudentBookAppointments).toHaveBeenCalledTimes(3);
    });

    it("should throw on first student with missing documents", async () => {
      mockCanStudentBookAppointments
        .mockResolvedValueOnce({ canBook: true, missingDocuments: [] })
        .mockResolvedValueOnce({
          canBook: false,
          missingDocuments: [{ document_type: "TRAINING_CONTRACT" }],
        });

      mockPrismaFindUnique.mockResolvedValue({
        first_name: "Jane",
        last_name: "Smith",
      });

      await expect(
        validateMultipleStudentsDocumentsForActivity(
          ["student-1", "student-2", "student-3"],
          "appointment"
        )
      ).rejects.toThrow(MockBadRequestError);

      // Should stop at second student and include student name
      expect(mockCanStudentBookAppointments).toHaveBeenCalledTimes(2);
    });

    it("should validate each student individually", async () => {
      mockCanStudentBookAppointments.mockResolvedValue({
        canBook: true,
        missingDocuments: [],
      });

      await validateMultipleStudentsDocumentsForActivity(
        ["s1", "s2"],
        "lesson"
      );

      expect(mockCanStudentBookAppointments).toHaveBeenCalledWith("s1");
      expect(mockCanStudentBookAppointments).toHaveBeenCalledWith("s2");
    });

    it("should use provided language", async () => {
      mockCanStudentBookAppointments.mockResolvedValue({
        canBook: false,
        missingDocuments: [{ document_type: "TRAINING_CONTRACT" }],
      });
      mockPrismaFindUnique.mockResolvedValue({
        first_name: "Test",
        last_name: "User",
      });

      try {
        await validateMultipleStudentsDocumentsForActivity(
          ["student-1"],
          "appointment",
          "en"
        );
      } catch {
        // Expected to throw
      }

      const { createServiceMessages } = await import(
        "../../../src/utils/service-translation-helper.js"
      );
      expect(createServiceMessages).toHaveBeenCalledWith("en");
    });

    it("should default to German language", async () => {
      mockCanStudentBookAppointments.mockResolvedValue({
        canBook: false,
        missingDocuments: [{ document_type: "TRAINING_CONTRACT" }],
      });
      mockPrismaFindUnique.mockResolvedValue({
        first_name: "Test",
        last_name: "User",
      });

      try {
        await validateMultipleStudentsDocumentsForActivity(
          ["student-1"],
          "lesson"
        );
      } catch {
        // Expected to throw
      }

      const { createServiceMessages } = await import(
        "../../../src/utils/service-translation-helper.js"
      );
      expect(createServiceMessages).toHaveBeenCalledWith("de");
    });

    it("should handle empty student array", async () => {
      await expect(
        validateMultipleStudentsDocumentsForActivity([], "appointment")
      ).resolves.not.toThrow();

      expect(mockCanStudentBookAppointments).not.toHaveBeenCalled();
    });

    it("should include student name in error for multiple students", async () => {
      mockCanStudentBookAppointments.mockResolvedValue({
        canBook: false,
        missingDocuments: [{ document_type: "DATA_PROTECTION" }],
      });
      mockPrismaFindUnique.mockResolvedValue({
        first_name: "Bob",
        last_name: "Builder",
      });
      mockCustom.mockReturnValue("Documents required");

      try {
        await validateMultipleStudentsDocumentsForActivity(
          ["student-1"],
          "test_appointment"
        );
      } catch (error: any) {
        expect(error.message).toContain("(Student: Bob Builder)");
      }
    });
  });
});
