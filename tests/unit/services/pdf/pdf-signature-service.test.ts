import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Setup S3 mocks BEFORE importing the service
import {
  setupS3Mocks,
  mockS3Send,
  resetS3Mocks,
  createMockS3Body,
} from "../../../mocks/aws-s3.mock.js";

setupS3Mocks();

// Create a valid minimal PDF buffer (pdf-lib requires valid PDF structure)
const createMockPDFBuffer = () => {
  // This is a minimal valid PDF structure
  const pdfContent = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << >> >>
endobj
xref
0 4
0000000000 65535 f
0000000009 00000 n
0000000058 00000 n
0000000115 00000 n
trailer
<< /Size 4 /Root 1 0 R >>
startxref
206
%%EOF`;
  return Buffer.from(pdfContent);
};

// Mock pdf-lib
const mockPDFPage = {
  getSize: jest.fn().mockReturnValue({ width: 612, height: 792 }),
  drawImage: jest.fn(),
  drawRectangle: jest.fn(),
  drawText: jest.fn(),
  doc: {
    embedFont: jest.fn().mockResolvedValue({
      widthOfTextAtSize: jest.fn().mockReturnValue(100),
    }),
  },
};

const mockPDFDocument = {
  getPages: jest.fn().mockReturnValue([mockPDFPage]),
  embedPng: jest.fn().mockResolvedValue({ width: 150, height: 75 }),
  embedJpg: jest.fn().mockResolvedValue({ width: 150, height: 75 }),
  save: jest.fn().mockResolvedValue(new Uint8Array([1, 2, 3, 4])),
};

jest.unstable_mockModule("pdf-lib", () => ({
  __esModule: true,
  PDFDocument: {
    load: jest.fn().mockResolvedValue(mockPDFDocument),
    create: jest.fn().mockResolvedValue(mockPDFDocument),
  },
  rgb: jest.fn((r: number, g: number, b: number) => ({ r, g, b })),
  StandardFonts: {
    Helvetica: "Helvetica",
  },
}));

// Mock prisma
const mockStudentDocumentFindUnique = jest.fn();
const mockFileFindUnique = jest.fn();
const mockFileUpdate = jest.fn();

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    studentDocument: {
      findUnique: mockStudentDocumentFindUnique,
    },
    file: {
      findUnique: mockFileFindUnique,
      update: mockFileUpdate,
    },
  },
}));

// Mock env config
jest.unstable_mockModule("../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    AWS_REGION: "us-east-1",
    AWS_ACCESS_KEY_ID: "mock-access-key",
    AWS_SECRET_ACCESS_KEY: "mock-secret-key",
    AWS_S3_BUCKET_NAME: "mock-bucket",
  },
}));

// Mock tiptap utils
jest.unstable_mockModule("../../../../src/utils/tiptap-utils.js", () => ({
  __esModule: true,
  validateTipTapJSON: jest.fn().mockReturnValue(true),
  isHTMLTemplate: jest.fn().mockReturnValue(false),
  processHTMLTemplate: jest.fn().mockReturnValue("<html></html>"),
  processTipTapTemplate: jest.fn(),
  jsonToTipTapDocument: jest.fn(),
  convertTipTapToHTML: jest.fn().mockReturnValue("<html></html>"),
}));

describe("PDF Signature Service", () => {
  let pdfSignatureService: typeof import("../../../../src/services/pdf-signature-service.js");

  beforeAll(async () => {
    pdfSignatureService = await import("../../../../src/services/pdf-signature-service.js");
  });

  beforeEach(() => {
    // Reset all mocks including their implementations
    mockStudentDocumentFindUnique.mockReset();
    mockFileFindUnique.mockReset();
    mockFileUpdate.mockReset();
    mockPDFDocument.embedPng.mockClear();
    mockPDFDocument.embedJpg.mockClear();
    mockPDFDocument.save.mockClear().mockResolvedValue(new Uint8Array([1, 2, 3, 4]));
    mockPDFPage.drawImage.mockClear();
    resetS3Mocks();

    // Default S3 mock behavior
    mockS3Send.mockImplementation((command: any) => {
      if (command._commandName === "GetObjectCommand") {
        return Promise.resolve({
          Body: createMockS3Body(createMockPDFBuffer()),
        });
      }
      if (command._commandName === "PutObjectCommand") {
        return Promise.resolve({ ETag: '"mock-etag"' });
      }
      return Promise.resolve({});
    });
  });

  describe("embedSignatureInPDF", () => {
    const mockDocument = {
      id: "doc-123",
      template: {
        id: "template-123",
        template_content: {
          type: "doc",
          content: [
            {
              type: "signaturePlaceholder",
              attrs: { type: "student", width: 150, height: 75 },
            },
          ],
        },
      },
    };

    const mockPDFFile = {
      id: "pdf-123",
      bucket: "mock-bucket",
      file_name: "document.pdf",
      size: 1024,
    };

    const mockSignatureFile = {
      id: "sig-123",
      bucket: "mock-bucket",
      file_name: "signature.png",
      type: "image/png",
    };

    it("should embed signature in PDF successfully", async () => {
      mockStudentDocumentFindUnique.mockResolvedValue(mockDocument);
      mockFileFindUnique
        .mockResolvedValueOnce(mockPDFFile) // PDF file
        .mockResolvedValueOnce(mockSignatureFile); // Signature file
      mockFileUpdate.mockResolvedValue({ ...mockPDFFile, size: 2048 });

      await pdfSignatureService.embedSignatureInPDF(
        "pdf-123",
        "sig-123",
        "doc-123",
        "student"
      );

      expect(mockStudentDocumentFindUnique).toHaveBeenCalledWith({
        where: { id: "doc-123" },
        include: { template: true },
      });
      expect(mockFileFindUnique).toHaveBeenCalledTimes(2);
      expect(mockS3Send).toHaveBeenCalled();
      expect(mockFileUpdate).toHaveBeenCalled();
    });

    it("should throw error when document not found", async () => {
      mockStudentDocumentFindUnique.mockResolvedValue(null);

      await expect(
        pdfSignatureService.embedSignatureInPDF("pdf-123", "sig-123", "doc-123")
      ).rejects.toThrow("Document not found: doc-123");
    });

    it("should throw error when PDF file not found", async () => {
      mockStudentDocumentFindUnique.mockResolvedValue(mockDocument);
      mockFileFindUnique.mockResolvedValueOnce(null);

      await expect(
        pdfSignatureService.embedSignatureInPDF("pdf-123", "sig-123", "doc-123")
      ).rejects.toThrow("PDF file not found: pdf-123");
    });

    it("should throw error when signature file not found", async () => {
      mockStudentDocumentFindUnique.mockResolvedValue(mockDocument);
      mockFileFindUnique
        .mockResolvedValueOnce(mockPDFFile)
        .mockResolvedValueOnce(null);

      await expect(
        pdfSignatureService.embedSignatureInPDF("pdf-123", "sig-123", "doc-123")
      ).rejects.toThrow("Signature file not found: sig-123");
    });

    it("should handle S3 fetch errors", async () => {
      mockStudentDocumentFindUnique.mockResolvedValue(mockDocument);
      mockFileFindUnique
        .mockResolvedValueOnce(mockPDFFile)
        .mockResolvedValueOnce(mockSignatureFile);
      mockS3Send.mockRejectedValue(new Error("S3 fetch failed"));

      await expect(
        pdfSignatureService.embedSignatureInPDF("pdf-123", "sig-123", "doc-123")
      ).rejects.toThrow("S3 fetch failed");
    });

    it("should use JPEG embedding for JPEG signatures", async () => {
      const jpegSignatureFile = {
        id: "sig-123",
        bucket: "mock-bucket",
        file_name: "signature.jpg",
        type: "image/jpeg",
      };
      mockStudentDocumentFindUnique.mockResolvedValue(mockDocument);
      mockFileFindUnique
        .mockResolvedValueOnce(mockPDFFile)
        .mockResolvedValueOnce(jpegSignatureFile);
      mockFileUpdate.mockResolvedValue({ ...mockPDFFile, size: 2048 });

      // Reset the mock to clear previous calls
      mockPDFDocument.embedJpg.mockClear();

      await pdfSignatureService.embedSignatureInPDF(
        "pdf-123",
        "sig-123",
        "doc-123"
      );

      expect(mockPDFDocument.embedJpg).toHaveBeenCalled();
    });
  });

  describe("hasSignaturePlaceholder", () => {
    it("should return true when template has signature placeholder", () => {
      const templateContent = {
        type: "doc",
        content: [
          {
            type: "signaturePlaceholder",
            attrs: { type: "student" },
          },
        ],
      };

      const result = pdfSignatureService.hasSignaturePlaceholder(templateContent as any);

      expect(result).toBe(true);
    });

    it("should return false when template has no signature placeholder", () => {
      const templateContent = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Hello" }],
          },
        ],
      };

      const result = pdfSignatureService.hasSignaturePlaceholder(templateContent as any);

      expect(result).toBe(false);
    });

    it("should find nested signature placeholders", () => {
      const templateContent = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "signaturePlaceholder",
                attrs: { type: "student" },
              },
            ],
          },
        ],
      };

      const result = pdfSignatureService.hasSignaturePlaceholder(templateContent as any);

      expect(result).toBe(true);
    });

    it("should filter by signature type", () => {
      const templateContent = {
        type: "doc",
        content: [
          {
            type: "signaturePlaceholder",
            attrs: { type: "instructor" },
          },
        ],
      };

      const studentResult = pdfSignatureService.hasSignaturePlaceholder(
        templateContent as any,
        "student"
      );
      const instructorResult = pdfSignatureService.hasSignaturePlaceholder(
        templateContent as any,
        "instructor"
      );

      expect(studentResult).toBe(false);
      expect(instructorResult).toBe(true);
    });
  });

  describe("getAllSignaturePlaceholders", () => {
    it("should return all signature placeholders", () => {
      const templateContent = {
        type: "doc",
        content: [
          {
            type: "signaturePlaceholder",
            attrs: { type: "student", width: 150, height: 75, label: "Student Signature" },
          },
          {
            type: "paragraph",
            content: [],
          },
          {
            type: "signaturePlaceholder",
            attrs: { type: "instructor", width: 200, height: 100 },
          },
        ],
      };

      const result = pdfSignatureService.getAllSignaturePlaceholders(templateContent as any);

      expect(result).toHaveLength(2);
      expect(result[0].type).toBe("student");
      expect(result[0].label).toBe("Student Signature");
      expect(result[1].type).toBe("instructor");
    });

    it("should return empty array when no placeholders exist", () => {
      const templateContent = {
        type: "doc",
        content: [
          { type: "paragraph", content: [] },
        ],
      };

      const result = pdfSignatureService.getAllSignaturePlaceholders(templateContent as any);

      expect(result).toHaveLength(0);
    });

    it("should use default dimensions when not specified", () => {
      const templateContent = {
        type: "doc",
        content: [
          {
            type: "signaturePlaceholder",
            attrs: { type: "student" },
          },
        ],
      };

      const result = pdfSignatureService.getAllSignaturePlaceholders(templateContent as any);

      expect(result[0].width).toBe(150); // default
      expect(result[0].height).toBe(75); // default
    });
  });

  describe("embedSchoolSignatureInPreview", () => {
    const mockSignatureFile = {
      id: "school-sig-123",
      bucket: "mock-bucket",
      file_name: "school-signature.png",
      type: "image/png",
    };

    it("should embed school signature in preview PDF", async () => {
      mockFileFindUnique.mockResolvedValue(mockSignatureFile);
      const inputBuffer = createMockPDFBuffer();

      const result = await pdfSignatureService.embedSchoolSignatureInPreview(
        inputBuffer,
        "school-sig-123"
      );

      expect(mockFileFindUnique).toHaveBeenCalledWith({
        where: { id: "school-sig-123" },
      });
      expect(result).toBeInstanceOf(Buffer);
    });

    it("should return original buffer when signature file not found", async () => {
      mockFileFindUnique.mockResolvedValue(null);
      const inputBuffer = createMockPDFBuffer();

      const result = await pdfSignatureService.embedSchoolSignatureInPreview(
        inputBuffer,
        "non-existent"
      );

      expect(result).toBe(inputBuffer);
    });

    it("should extract dimensions from HTML content", async () => {
      mockFileFindUnique.mockResolvedValue(mockSignatureFile);
      const inputBuffer = createMockPDFBuffer();
      const htmlContent = '<div data-type="drivingSchool" data-width="200" data-height="100"></div>';

      await pdfSignatureService.embedSchoolSignatureInPreview(
        inputBuffer,
        "school-sig-123",
        htmlContent
      );

      // The function should parse the HTML and use the dimensions
      expect(mockPDFPage.drawImage).toHaveBeenCalled();
    });

    it("should return original buffer on error", async () => {
      mockFileFindUnique.mockRejectedValue(new Error("Database error"));
      const inputBuffer = createMockPDFBuffer();

      const result = await pdfSignatureService.embedSchoolSignatureInPreview(
        inputBuffer,
        "school-sig-123"
      );

      expect(result).toBe(inputBuffer);
    });

    it("should handle JPEG school signatures", async () => {
      const jpegSignatureFile = {
        id: "school-sig-jpg",
        bucket: "mock-bucket",
        file_name: "school-signature.jpg",
        type: "image/jpeg",
      };
      mockFileFindUnique.mockResolvedValue(jpegSignatureFile);
      mockPDFDocument.embedJpg.mockClear();
      const inputBuffer = createMockPDFBuffer();

      await pdfSignatureService.embedSchoolSignatureInPreview(
        inputBuffer,
        "school-sig-jpg"
      );

      expect(mockPDFDocument.embedJpg).toHaveBeenCalled();
    });

    it("should use default dimensions when HTML has no width/height", async () => {
      mockFileFindUnique.mockResolvedValue(mockSignatureFile);
      const inputBuffer = createMockPDFBuffer();
      const htmlContent = '<div data-type="drivingSchool"></div>';

      await pdfSignatureService.embedSchoolSignatureInPreview(
        inputBuffer,
        "school-sig-123",
        htmlContent
      );

      // Should still draw image with default dimensions
      expect(mockPDFPage.drawImage).toHaveBeenCalled();
    });

    it("should handle S3 fetch errors gracefully", async () => {
      mockFileFindUnique.mockResolvedValue(mockSignatureFile);
      mockS3Send.mockRejectedValue(new Error("S3 connection timeout"));
      const inputBuffer = createMockPDFBuffer();

      const result = await pdfSignatureService.embedSchoolSignatureInPreview(
        inputBuffer,
        "school-sig-123"
      );

      // Should return original buffer on error
      expect(result).toBe(inputBuffer);
    });
  });

  // ===========================================================================
  // Signature Image Format Tests
  // ===========================================================================
  describe("Signature Image Format Handling", () => {
    const mockDocument = {
      id: "doc-123",
      template: {
        id: "template-123",
        template_content: {
          type: "doc",
          content: [
            {
              type: "signaturePlaceholder",
              attrs: { type: "student", width: 150, height: 75 },
            },
          ],
        },
      },
    };

    const mockPDFFile = {
      id: "pdf-123",
      bucket: "mock-bucket",
      file_name: "document.pdf",
      size: 1024,
    };

    it("should handle image/jpg MIME type", async () => {
      const jpgSignatureFile = {
        id: "sig-jpg",
        bucket: "mock-bucket",
        file_name: "signature.jpg",
        type: "image/jpg",
      };
      mockStudentDocumentFindUnique.mockResolvedValue(mockDocument);
      mockFileFindUnique
        .mockResolvedValueOnce(mockPDFFile)
        .mockResolvedValueOnce(jpgSignatureFile);
      mockFileUpdate.mockResolvedValue({ ...mockPDFFile, size: 2048 });
      mockPDFDocument.embedJpg.mockClear();

      await pdfSignatureService.embedSignatureInPDF(
        "pdf-123",
        "sig-jpg",
        "doc-123",
        "student"
      );

      expect(mockPDFDocument.embedJpg).toHaveBeenCalled();
    });

    it("should throw error for unsupported image formats", async () => {
      const gifSignatureFile = {
        id: "sig-gif",
        bucket: "mock-bucket",
        file_name: "signature.gif",
        type: "image/gif",
      };
      mockStudentDocumentFindUnique.mockResolvedValue(mockDocument);
      mockFileFindUnique
        .mockResolvedValueOnce(mockPDFFile)
        .mockResolvedValueOnce(gifSignatureFile);

      await expect(
        pdfSignatureService.embedSignatureInPDF("pdf-123", "sig-gif", "doc-123", "student")
      ).rejects.toThrow("Signature must be PNG or JPEG format");
    });
  });

  // ===========================================================================
  // Multiple Signature Placeholders Tests
  // ===========================================================================
  describe("Multiple Signature Handling", () => {
    it("should find all signature placeholders in deeply nested content", () => {
      const templateContent = {
        type: "doc",
        content: [
          {
            type: "table",
            content: [
              {
                type: "tableRow",
                content: [
                  {
                    type: "tableCell",
                    content: [
                      {
                        type: "signaturePlaceholder",
                        attrs: { type: "student", label: "Student Signature" },
                      },
                    ],
                  },
                  {
                    type: "tableCell",
                    content: [
                      {
                        type: "signaturePlaceholder",
                        attrs: { type: "instructor", label: "Instructor Signature" },
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      };

      const result = pdfSignatureService.getAllSignaturePlaceholders(templateContent as any);

      expect(result).toHaveLength(2);
      expect(result.map((p) => p.type)).toEqual(["student", "instructor"]);
    });

    it("should handle template with no content array", () => {
      const templateContent = {
        type: "doc",
        // No content array
      };

      const result = pdfSignatureService.getAllSignaturePlaceholders(templateContent as any);

      expect(result).toHaveLength(0);
    });

    it("should handle empty content array", () => {
      const templateContent = {
        type: "doc",
        content: [],
      };

      const result = pdfSignatureService.getAllSignaturePlaceholders(templateContent as any);

      expect(result).toHaveLength(0);
    });

    it("should handle signature placeholder without attrs", () => {
      const templateContent = {
        type: "doc",
        content: [
          {
            type: "signaturePlaceholder",
            // No attrs
          },
        ],
      };

      const result = pdfSignatureService.getAllSignaturePlaceholders(templateContent as any);

      expect(result).toHaveLength(1);
      expect(result[0].type).toBe("student"); // Default type
      expect(result[0].width).toBe(150); // Default width
      expect(result[0].height).toBe(75); // Default height
    });
  });

  // ===========================================================================
  // Signature Positioning Tests
  // ===========================================================================
  describe("Signature Positioning", () => {
    const mockDocument = {
      id: "doc-123",
      template: {
        id: "template-123",
        template_content: {
          type: "doc",
          content: [], // No signature placeholder - will use default position
        },
      },
    };

    const mockPDFFile = {
      id: "pdf-123",
      bucket: "mock-bucket",
      file_name: "document.pdf",
      size: 1024,
    };

    const mockSignatureFile = {
      id: "sig-123",
      bucket: "mock-bucket",
      file_name: "signature.png",
      type: "image/png",
    };

    it("should use default position when no placeholder found in template", async () => {
      mockStudentDocumentFindUnique.mockResolvedValue(mockDocument);
      mockFileFindUnique
        .mockResolvedValueOnce(mockPDFFile)
        .mockResolvedValueOnce(mockSignatureFile);
      mockFileUpdate.mockResolvedValue({ ...mockPDFFile, size: 2048 });
      mockPDFPage.drawImage.mockClear();

      await pdfSignatureService.embedSignatureInPDF(
        "pdf-123",
        "sig-123",
        "doc-123",
        "student"
      );

      // Should still draw the image using default position
      expect(mockPDFPage.drawImage).toHaveBeenCalled();
    });
  });
});
