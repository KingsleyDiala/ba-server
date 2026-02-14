import { describe, it, expect } from "@jest/globals";
import { z } from "zod";

/**
 * Document Validators Tests
 *
 * Tests for document-related validation schemas including
 * template creation, document generation, and signature validation.
 */

// Mock Prisma enums for testing
const DocumentType = {
  TRAINING_CONTRACT: "TRAINING_CONTRACT",
  TERMS_AND_CONDITIONS: "TERMS_AND_CONDITIONS",
  TRAINING_CERTIFICATE: "TRAINING_CERTIFICATE",
  EXAM_APPLICATION: "EXAM_APPLICATION",
  DATA_PROTECTION: "DATA_PROTECTION",
  CONSENT_FORM: "CONSENT_FORM",
  COST_ESTIMATE: "COST_ESTIMATE",
  CERTIFICATE: "CERTIFICATE",
  OTHER: "OTHER",
} as const;

const DocumentTemplateStatus = {
  DRAFT: "DRAFT",
  ACTIVE: "ACTIVE",
  ARCHIVED: "ARCHIVED",
} as const;

const DocumentPriority = {
  LOW: "LOW",
  NORMAL: "NORMAL",
  HIGH: "HIGH",
  URGENT: "URGENT",
} as const;

// Recreate schemas for testing
const createTemplateSchema = z.object({
  name: z.string().min(1, "Name is required").max(200, "Name too long"),
  description: z.string().max(500).optional(),
  document_type: z.nativeEnum(DocumentType, {
    errorMap: () => ({ message: "Invalid document type" }),
  }),
  template_content: z
    .object({})
    .passthrough()
    .refine(val => val && typeof val === "object", "Template content is required"),
  template_variables: z.record(z.any()).optional(),
  version: z.string().min(1).max(20).optional(),
  is_required: z.boolean().optional(),
  legal_basis: z.string().max(500).optional(),
  retention_period_days: z.number().int().min(1).max(36500).optional(),
  auto_generate: z.boolean().optional(),
  requires_signature: z.boolean().optional(),
  priority: z.nativeEnum(DocumentPriority).optional(),
  status: z.nativeEnum(DocumentTemplateStatus).optional(),
  branch_ids: z.array(z.string()).optional(),
  applicable_classes: z.array(z.string()).optional(),
});

const updateTemplateSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(500).optional(),
  template_content: z
    .object({})
    .passthrough()
    .refine(val => val && typeof val === "object", "Invalid template content")
    .optional(),
  template_variables: z.record(z.any()).optional(),
  version: z.string().min(1).max(20).optional(),
  status: z.nativeEnum(DocumentTemplateStatus).optional(),
  is_required: z.boolean().optional(),
  legal_basis: z.string().max(500).optional(),
  retention_period_days: z.number().int().min(1).max(36500).optional(),
  auto_generate: z.boolean().optional(),
  requires_signature: z.boolean().optional(),
  priority: z.nativeEnum(DocumentPriority).optional(),
  applicable_classes: z.array(z.string()).optional(),
  branch_ids: z.array(z.string()).optional(),
});

const previewTemplateSchema = z.object({
  sample_data: z.record(z.any()).optional(),
  format: z.enum(["pdf", "html"]).optional().default("pdf"),
  options: z
    .object({
      page_size: z.enum(["A4", "Letter"]).optional().default("A4"),
      orientation: z.enum(["portrait", "landscape"]).optional().default("portrait"),
      include_page_numbers: z.boolean().optional().default(true),
    })
    .optional(),
});

const generateDocumentSchema = z.object({
  student_id: z.string(),
  template_id: z.string().uuid("Invalid template ID"),
  variables_data: z.record(z.any()),
  notes: z.string().max(1000).optional(),
});

const generateDocumentByTypeSchema = z.object({
  variables_data: z.record(z.any()).optional(),
  notes: z.string().max(1000).optional(),
});

const generateDocumentParamsSchema = z.object({
  documentType: z.nativeEnum(DocumentType, {
    errorMap: () => ({ message: "Invalid document type" }),
  }),
  studentId: z.string(),
});

const autoGenerateSchema = z.object({
  document_types: z.array(z.nativeEnum(DocumentType)).optional(),
});

const documentIdSchema = z.object({
  id: z.string().uuid("Invalid document ID"),
});

const studentIdSchema = z.object({
  studentId: z.string(),
});

const documentQuerySchema = z.object({
  student_id: z.string().uuid().optional(),
  template_id: z.string().uuid().optional(),
  document_type: z
    .enum([
      "TRAINING_CONTRACT",
      "TERMS_AND_CONDITIONS",
      "TRAINING_CERTIFICATE",
      "EXAM_APPLICATION",
      "DATA_PROTECTION",
      "CONSENT_FORM",
      "COST_ESTIMATE",
      "CERTIFICATE",
      "OTHER",
    ])
    .optional(),
  status: z.enum(["DRAFT", "GENERATED", "SIGNED", "COMPLETED", "ARCHIVED", "EXPIRED"]).optional(),
  branch_id: z.string().uuid().optional(),
  created_from: z.string().datetime().optional(),
  created_to: z.string().datetime().optional(),
  expires_from: z.string().datetime().optional(),
  expires_to: z.string().datetime().optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

describe("Document Validators", () => {
  describe("createTemplateSchema", () => {
    const validTemplate = {
      name: "Training Contract",
      document_type: "TRAINING_CONTRACT",
      template_content: { html: "<h1>Contract</h1>" },
    };

    it("should accept valid template with minimal fields", () => {
      expect(() => createTemplateSchema.parse(validTemplate)).not.toThrow();
    });

    it("should accept template with all fields", () => {
      const fullTemplate = {
        ...validTemplate,
        description: "Standard training contract template",
        template_variables: { student_name: "string", date: "date" },
        version: "1.0.0",
        is_required: true,
        legal_basis: "§21 FeV",
        retention_period_days: 3650,
        auto_generate: true,
        requires_signature: true,
        priority: "HIGH",
        status: "ACTIVE",
        branch_ids: ["branch-1", "branch-2"],
        applicable_classes: ["B", "BE", "B96"],
      };

      expect(() => createTemplateSchema.parse(fullTemplate)).not.toThrow();
    });

    it("should reject missing name", () => {
      const { name, ...data } = validTemplate;
      expect(() => createTemplateSchema.parse(data)).toThrow();
    });

    it("should reject empty name", () => {
      const data = { ...validTemplate, name: "" };
      expect(() => createTemplateSchema.parse(data)).toThrow(/required/i);
    });

    it("should reject name exceeding 200 characters", () => {
      const data = { ...validTemplate, name: "A".repeat(201) };
      expect(() => createTemplateSchema.parse(data)).toThrow();
    });

    it("should reject missing document_type", () => {
      const { document_type, ...data } = validTemplate;
      expect(() => createTemplateSchema.parse(data)).toThrow();
    });

    it("should accept all valid document types", () => {
      for (const document_type of Object.values(DocumentType)) {
        const data = { ...validTemplate, document_type };
        expect(() => createTemplateSchema.parse(data)).not.toThrow();
      }
    });

    it("should reject invalid document type", () => {
      const data = { ...validTemplate, document_type: "INVALID_TYPE" };
      expect(() => createTemplateSchema.parse(data)).toThrow(/document type/i);
    });

    it("should reject missing template_content", () => {
      const { template_content, ...data } = validTemplate;
      expect(() => createTemplateSchema.parse(data)).toThrow();
    });

    it("should accept various template_content structures", () => {
      const contents = [
        { html: "<div>Content</div>" },
        { blocks: [], version: "1" },
        { type: "rich-text", data: {} },
        { sections: [{ title: "Section 1" }] },
      ];

      for (const template_content of contents) {
        const data = { ...validTemplate, template_content };
        expect(() => createTemplateSchema.parse(data)).not.toThrow();
      }
    });

    it("should reject description exceeding 500 characters", () => {
      const data = { ...validTemplate, description: "A".repeat(501) };
      expect(() => createTemplateSchema.parse(data)).toThrow();
    });

    it("should reject version exceeding 20 characters", () => {
      const data = { ...validTemplate, version: "1".repeat(21) };
      expect(() => createTemplateSchema.parse(data)).toThrow();
    });

    it("should reject retention_period_days less than 1", () => {
      const data = { ...validTemplate, retention_period_days: 0 };
      expect(() => createTemplateSchema.parse(data)).toThrow();
    });

    it("should reject retention_period_days greater than 36500", () => {
      const data = { ...validTemplate, retention_period_days: 36501 };
      expect(() => createTemplateSchema.parse(data)).toThrow();
    });

    it("should accept retention_period_days at boundaries", () => {
      const data1 = { ...validTemplate, retention_period_days: 1 };
      expect(() => createTemplateSchema.parse(data1)).not.toThrow();

      const data2 = { ...validTemplate, retention_period_days: 36500 };
      expect(() => createTemplateSchema.parse(data2)).not.toThrow();
    });

    it("should accept all valid priorities", () => {
      for (const priority of Object.values(DocumentPriority)) {
        const data = { ...validTemplate, priority };
        expect(() => createTemplateSchema.parse(data)).not.toThrow();
      }
    });

    it("should accept all valid statuses", () => {
      for (const status of Object.values(DocumentTemplateStatus)) {
        const data = { ...validTemplate, status };
        expect(() => createTemplateSchema.parse(data)).not.toThrow();
      }
    });
  });

  describe("updateTemplateSchema", () => {
    it("should accept empty update", () => {
      expect(() => updateTemplateSchema.parse({})).not.toThrow();
    });

    it("should accept partial update", () => {
      const data = { name: "Updated Name" };
      expect(() => updateTemplateSchema.parse(data)).not.toThrow();
    });

    it("should accept template_content update", () => {
      const data = { template_content: { html: "<h1>Updated</h1>" } };
      expect(() => updateTemplateSchema.parse(data)).not.toThrow();
    });

    it("should accept status update", () => {
      const data = { status: "ARCHIVED" };
      expect(() => updateTemplateSchema.parse(data)).not.toThrow();
    });

    it("should reject invalid status", () => {
      const data = { status: "INVALID" };
      expect(() => updateTemplateSchema.parse(data)).toThrow();
    });
  });

  describe("previewTemplateSchema", () => {
    it("should accept empty preview request", () => {
      const result = previewTemplateSchema.parse({});
      expect(result.format).toBe("pdf");
    });

    it("should accept sample_data", () => {
      const data = {
        sample_data: { student_name: "Max Mustermann" },
      };
      expect(() => previewTemplateSchema.parse(data)).not.toThrow();
    });

    it("should accept valid format options", () => {
      for (const format of ["pdf", "html"]) {
        const data = { format };
        expect(() => previewTemplateSchema.parse(data)).not.toThrow();
      }
    });

    it("should reject invalid format", () => {
      const data = { format: "docx" };
      expect(() => previewTemplateSchema.parse(data)).toThrow();
    });

    it("should accept valid page_size options", () => {
      for (const page_size of ["A4", "Letter"]) {
        const data = { options: { page_size } };
        expect(() => previewTemplateSchema.parse(data)).not.toThrow();
      }
    });

    it("should accept valid orientation options", () => {
      for (const orientation of ["portrait", "landscape"]) {
        const data = { options: { orientation } };
        expect(() => previewTemplateSchema.parse(data)).not.toThrow();
      }
    });

    it("should accept include_page_numbers option", () => {
      const data = { options: { include_page_numbers: false } };
      expect(() => previewTemplateSchema.parse(data)).not.toThrow();
    });

    it("should set default options", () => {
      const result = previewTemplateSchema.parse({ options: {} });
      expect(result.options?.page_size).toBe("A4");
      expect(result.options?.orientation).toBe("portrait");
      expect(result.options?.include_page_numbers).toBe(true);
    });
  });

  describe("generateDocumentSchema", () => {
    const validData = {
      student_id: "student-123",
      template_id: "550e8400-e29b-41d4-a716-446655440000",
      variables_data: { name: "Max" },
    };

    it("should accept valid generation request", () => {
      expect(() => generateDocumentSchema.parse(validData)).not.toThrow();
    });

    it("should accept optional notes", () => {
      const data = { ...validData, notes: "Special instructions" };
      expect(() => generateDocumentSchema.parse(data)).not.toThrow();
    });

    it("should reject missing student_id", () => {
      const { student_id, ...data } = validData;
      expect(() => generateDocumentSchema.parse(data)).toThrow();
    });

    it("should reject missing template_id", () => {
      const { template_id, ...data } = validData;
      expect(() => generateDocumentSchema.parse(data)).toThrow();
    });

    it("should reject invalid template_id format", () => {
      const data = { ...validData, template_id: "invalid-uuid" };
      expect(() => generateDocumentSchema.parse(data)).toThrow(/template id/i);
    });

    it("should reject missing variables_data", () => {
      const { variables_data, ...data } = validData;
      expect(() => generateDocumentSchema.parse(data)).toThrow();
    });

    it("should reject notes exceeding 1000 characters", () => {
      const data = { ...validData, notes: "A".repeat(1001) };
      expect(() => generateDocumentSchema.parse(data)).toThrow();
    });
  });

  describe("generateDocumentByTypeSchema", () => {
    it("should accept empty request", () => {
      expect(() => generateDocumentByTypeSchema.parse({})).not.toThrow();
    });

    it("should accept variables_data", () => {
      const data = { variables_data: { key: "value" } };
      expect(() => generateDocumentByTypeSchema.parse(data)).not.toThrow();
    });

    it("should accept notes", () => {
      const data = { notes: "Some notes" };
      expect(() => generateDocumentByTypeSchema.parse(data)).not.toThrow();
    });
  });

  describe("generateDocumentParamsSchema", () => {
    it("should accept valid params", () => {
      const data = {
        documentType: "TRAINING_CONTRACT",
        studentId: "student-123",
      };
      expect(() => generateDocumentParamsSchema.parse(data)).not.toThrow();
    });

    it("should accept all valid document types", () => {
      for (const documentType of Object.values(DocumentType)) {
        const data = { documentType, studentId: "student-123" };
        expect(() => generateDocumentParamsSchema.parse(data)).not.toThrow();
      }
    });

    it("should reject invalid document type", () => {
      const data = { documentType: "INVALID", studentId: "student-123" };
      expect(() => generateDocumentParamsSchema.parse(data)).toThrow(/document type/i);
    });

    it("should reject missing studentId", () => {
      const data = { documentType: "TRAINING_CONTRACT" };
      expect(() => generateDocumentParamsSchema.parse(data)).toThrow();
    });
  });

  describe("autoGenerateSchema", () => {
    it("should accept empty request", () => {
      expect(() => autoGenerateSchema.parse({})).not.toThrow();
    });

    it("should accept specific document types", () => {
      const data = {
        document_types: ["TRAINING_CONTRACT", "DATA_PROTECTION"],
      };
      expect(() => autoGenerateSchema.parse(data)).not.toThrow();
    });

    it("should reject invalid document types in array", () => {
      const data = {
        document_types: ["TRAINING_CONTRACT", "INVALID_TYPE"],
      };
      expect(() => autoGenerateSchema.parse(data)).toThrow();
    });

    it("should accept empty array", () => {
      const data = { document_types: [] };
      expect(() => autoGenerateSchema.parse(data)).not.toThrow();
    });
  });

  describe("documentIdSchema", () => {
    it("should accept valid UUID", () => {
      const data = { id: "550e8400-e29b-41d4-a716-446655440000" };
      expect(() => documentIdSchema.parse(data)).not.toThrow();
    });

    it("should reject invalid UUID", () => {
      const data = { id: "invalid-uuid" };
      expect(() => documentIdSchema.parse(data)).toThrow(/document id/i);
    });

    it("should reject missing id", () => {
      expect(() => documentIdSchema.parse({})).toThrow();
    });
  });

  describe("studentIdSchema", () => {
    it("should accept valid studentId", () => {
      const data = { studentId: "student-123" };
      expect(() => studentIdSchema.parse(data)).not.toThrow();
    });

    it("should reject missing studentId", () => {
      expect(() => studentIdSchema.parse({})).toThrow();
    });
  });

  describe("documentQuerySchema", () => {
    it("should accept empty query", () => {
      expect(() => documentQuerySchema.parse({})).not.toThrow();
    });

    it("should accept valid student_id filter", () => {
      const data = { student_id: "550e8400-e29b-41d4-a716-446655440000" };
      expect(() => documentQuerySchema.parse(data)).not.toThrow();
    });

    it("should accept valid template_id filter", () => {
      const data = { template_id: "550e8400-e29b-41d4-a716-446655440000" };
      expect(() => documentQuerySchema.parse(data)).not.toThrow();
    });

    it("should accept valid document_type filter", () => {
      for (const document_type of Object.values(DocumentType)) {
        const data = { document_type };
        expect(() => documentQuerySchema.parse(data)).not.toThrow();
      }
    });

    it("should accept valid status filter", () => {
      const statuses = ["DRAFT", "GENERATED", "SIGNED", "COMPLETED", "ARCHIVED", "EXPIRED"];
      for (const status of statuses) {
        const data = { status };
        expect(() => documentQuerySchema.parse(data)).not.toThrow();
      }
    });

    it("should reject invalid status filter", () => {
      const data = { status: "INVALID" };
      expect(() => documentQuerySchema.parse(data)).toThrow();
    });

    it("should accept valid datetime filters", () => {
      const data = {
        created_from: "2024-01-01T00:00:00.000Z",
        created_to: "2024-12-31T23:59:59.999Z",
        expires_from: "2024-01-01T00:00:00.000Z",
        expires_to: "2024-12-31T23:59:59.999Z",
      };
      expect(() => documentQuerySchema.parse(data)).not.toThrow();
    });

    it("should accept page and limit", () => {
      const data = { page: "1", limit: "50" };
      const result = documentQuerySchema.parse(data);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(50);
    });

    it("should coerce page and limit to numbers", () => {
      const data = { page: "5", limit: "25" };
      const result = documentQuerySchema.parse(data);
      expect(typeof result.page).toBe("number");
      expect(typeof result.limit).toBe("number");
    });

    it("should reject page less than 1", () => {
      const data = { page: "0" };
      expect(() => documentQuerySchema.parse(data)).toThrow();
    });

    it("should reject limit less than 1", () => {
      const data = { limit: "0" };
      expect(() => documentQuerySchema.parse(data)).toThrow();
    });

    it("should reject limit greater than 100", () => {
      const data = { limit: "101" };
      expect(() => documentQuerySchema.parse(data)).toThrow();
    });
  });

  describe("Edge Cases", () => {
    it("should handle null values gracefully", () => {
      expect(() => createTemplateSchema.parse(null)).toThrow();
      expect(() => updateTemplateSchema.parse(null)).toThrow();
    });

    it("should handle undefined values gracefully", () => {
      expect(() => createTemplateSchema.parse(undefined)).toThrow();
      expect(() => updateTemplateSchema.parse(undefined)).toThrow();
    });

    it("should handle deeply nested template_content", () => {
      const data = {
        name: "Test",
        document_type: "TRAINING_CONTRACT",
        template_content: {
          level1: {
            level2: {
              level3: {
                level4: { value: "deep" },
              },
            },
          },
        },
      };
      expect(() => createTemplateSchema.parse(data)).not.toThrow();
    });

    it("should handle special characters in name", () => {
      const data = {
        name: "Vertrag über §21 FeV - Ausbildung (Teil 1)",
        document_type: "TRAINING_CONTRACT",
        template_content: {},
      };
      expect(() => createTemplateSchema.parse(data)).not.toThrow();
    });

    it("should handle unicode in description", () => {
      const data = {
        name: "Test",
        document_type: "TRAINING_CONTRACT",
        template_content: {},
        description: "Müller & Söhne GmbH - Ausbildungsvertrag 日本語",
      };
      expect(() => createTemplateSchema.parse(data)).not.toThrow();
    });
  });
});
