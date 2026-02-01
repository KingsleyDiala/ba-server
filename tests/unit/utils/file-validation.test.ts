/**
 * File Validation Tests
 * Tests for magic byte validation, MIME type checking, and file size enforcement
 */

import { jest, describe, it, expect, beforeEach } from "@jest/globals";

// Mock fileTypeFromBuffer
const mockFileTypeFromBuffer = jest.fn();

jest.unstable_mockModule("file-type", () => ({
  __esModule: true,
  fileTypeFromBuffer: mockFileTypeFromBuffer,
}));

// Mock app error
jest.unstable_mockModule("../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
}));

// Mock service messages
jest.unstable_mockModule("../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    file: {
      fileTooLarge: () => "File size exceeds the maximum allowed size",
      invalidFileType: () => "Invalid file type",
      mimeTypeMismatch: () => "File content does not match declared MIME type",
    },
  },
}));

// Import after mocking
const {
  validateFileContent,
  validateImageFile,
  validatePdfFile,
  validateFile,
  formatFileSize,
  isImageMimeType,
  isDocumentMimeType,
  ALLOWED_IMAGE_TYPES,
  ALLOWED_DOCUMENT_TYPES,
  ALLOWED_ALL_TYPES,
} = await import("../../../src/utils/file-validation.js");

describe("File Validation Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // Real magic bytes for various file types
  const MAGIC_BYTES = {
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    PNG: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...Buffer.alloc(100)]),
    // JPEG: FF D8 FF
    JPEG: Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...Buffer.alloc(100)]),
    // GIF87a: 47 49 46 38 37 61
    GIF: Buffer.from([0x47, 0x49, 0x46, 0x38, 0x37, 0x61, ...Buffer.alloc(100)]),
    // WebP: 52 49 46 46 ... 57 45 42 50
    WEBP: Buffer.from([
      0x52,
      0x49,
      0x46,
      0x46,
      0x00,
      0x00,
      0x00,
      0x00,
      0x57,
      0x45,
      0x42,
      0x50,
      ...Buffer.alloc(100),
    ]),
    // PDF: 25 50 44 46
    PDF: Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, ...Buffer.alloc(100)]),
    // SVG (text-based)
    SVG: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>'),
    SVG_WITH_XML: Buffer.from('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"></svg>'),
    // Malicious/Invalid
    EXECUTABLE: Buffer.from([0x4d, 0x5a, ...Buffer.alloc(100)]), // MZ header (Windows EXE)
    RANDOM: Buffer.from([0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07]),
    EMPTY: Buffer.alloc(0),
  };

  describe("validateFileContent", () => {
    describe("Image Validation - PNG", () => {
      it("should validate a valid PNG file", async () => {
        mockFileTypeFromBuffer.mockResolvedValue({ mime: "image/png", ext: "png" });

        const result = await validateFileContent(MAGIC_BYTES.PNG, "image/png", ALLOWED_IMAGE_TYPES);

        expect(result.detectedType).toBe("image/png");
        expect(result.claimedType).toBe("image/png");
        expect(result.typesMatch).toBe(true);
      });

      it("should detect type mismatch when claiming PNG but providing JPEG", async () => {
        mockFileTypeFromBuffer.mockResolvedValue({ mime: "image/jpeg", ext: "jpg" });

        const result = await validateFileContent(MAGIC_BYTES.JPEG, "image/png", ALLOWED_IMAGE_TYPES);

        expect(result.detectedType).toBe("image/jpeg");
        expect(result.claimedType).toBe("image/png");
        expect(result.typesMatch).toBe(false);
      });
    });

    describe("Image Validation - JPEG", () => {
      it("should validate a valid JPEG file", async () => {
        mockFileTypeFromBuffer.mockResolvedValue({ mime: "image/jpeg", ext: "jpg" });

        const result = await validateFileContent(MAGIC_BYTES.JPEG, "image/jpeg", ALLOWED_IMAGE_TYPES);

        expect(result.detectedType).toBe("image/jpeg");
        expect(result.typesMatch).toBe(true);
      });

      it("should accept image/jpg as image/jpeg", async () => {
        mockFileTypeFromBuffer.mockResolvedValue({ mime: "image/jpeg", ext: "jpg" });

        const result = await validateFileContent(MAGIC_BYTES.JPEG, "image/jpg", ALLOWED_IMAGE_TYPES);

        expect(result.detectedType).toBe("image/jpeg");
        expect(result.claimedType).toBe("image/jpg");
      });
    });

    describe("Image Validation - GIF", () => {
      it("should validate a valid GIF file", async () => {
        mockFileTypeFromBuffer.mockResolvedValue({ mime: "image/gif", ext: "gif" });

        const result = await validateFileContent(MAGIC_BYTES.GIF, "image/gif", ALLOWED_IMAGE_TYPES);

        expect(result.detectedType).toBe("image/gif");
        expect(result.typesMatch).toBe(true);
      });
    });

    describe("Image Validation - WebP", () => {
      it("should validate a valid WebP file", async () => {
        mockFileTypeFromBuffer.mockResolvedValue({ mime: "image/webp", ext: "webp" });

        const result = await validateFileContent(MAGIC_BYTES.WEBP, "image/webp", ALLOWED_IMAGE_TYPES);

        expect(result.detectedType).toBe("image/webp");
        expect(result.typesMatch).toBe(true);
      });
    });

    describe("SVG Validation (Text-based)", () => {
      it("should validate SVG with <svg> tag", async () => {
        const result = await validateFileContent(
          MAGIC_BYTES.SVG,
          "image/svg+xml",
          ALLOWED_IMAGE_TYPES
        );

        expect(result.detectedType).toBe("image/svg+xml");
        expect(result.typesMatch).toBe(true);
        // fileTypeFromBuffer should not be called for SVG
        expect(mockFileTypeFromBuffer).not.toHaveBeenCalled();
      });

      it("should validate SVG with XML declaration", async () => {
        const result = await validateFileContent(
          MAGIC_BYTES.SVG_WITH_XML,
          "image/svg+xml",
          ALLOWED_IMAGE_TYPES
        );

        expect(result.detectedType).toBe("image/svg+xml");
        expect(result.typesMatch).toBe(true);
      });

      it("should reject invalid SVG content", async () => {
        const invalidSvg = Buffer.from("<html><body>Not an SVG</body></html>");

        await expect(
          validateFileContent(invalidSvg, "image/svg+xml", ALLOWED_IMAGE_TYPES)
        ).rejects.toThrow("Invalid file type");
      });

      it("should handle SVG with leading whitespace", async () => {
        const svgWithWhitespace = Buffer.from('  \n  <?xml version="1.0"?><svg></svg>');

        const result = await validateFileContent(
          svgWithWhitespace,
          "image/svg+xml",
          ALLOWED_IMAGE_TYPES
        );

        expect(result.detectedType).toBe("image/svg+xml");
      });
    });

    describe("PDF Validation", () => {
      it("should validate a valid PDF file", async () => {
        mockFileTypeFromBuffer.mockResolvedValue({ mime: "application/pdf", ext: "pdf" });

        const result = await validateFileContent(
          MAGIC_BYTES.PDF,
          "application/pdf",
          ALLOWED_DOCUMENT_TYPES
        );

        expect(result.detectedType).toBe("application/pdf");
        expect(result.typesMatch).toBe(true);
      });

      it("should reject PDF when only images are allowed", async () => {
        mockFileTypeFromBuffer.mockResolvedValue({ mime: "application/pdf", ext: "pdf" });

        await expect(
          validateFileContent(MAGIC_BYTES.PDF, "application/pdf", ALLOWED_IMAGE_TYPES)
        ).rejects.toThrow("Invalid file type");
      });
    });

    describe("File Size Validation", () => {
      it("should accept file within size limit", async () => {
        mockFileTypeFromBuffer.mockResolvedValue({ mime: "image/png", ext: "png" });
        const smallBuffer = Buffer.alloc(100);

        const result = await validateFileContent(smallBuffer, "image/png", ALLOWED_IMAGE_TYPES, {
          maxSize: 1000,
        });

        expect(result).toBeDefined();
      });

      it("should reject file exceeding size limit", async () => {
        const largeBuffer = Buffer.alloc(2000);

        await expect(
          validateFileContent(largeBuffer, "image/png", ALLOWED_IMAGE_TYPES, { maxSize: 1000 })
        ).rejects.toThrow("File size exceeds the maximum allowed size");
      });

      it("should accept file exactly at size limit", async () => {
        mockFileTypeFromBuffer.mockResolvedValue({ mime: "image/png", ext: "png" });
        const exactBuffer = Buffer.alloc(1000);

        const result = await validateFileContent(exactBuffer, "image/png", ALLOWED_IMAGE_TYPES, {
          maxSize: 1000,
        });

        expect(result).toBeDefined();
      });

      it("should not check size when maxSize not specified", async () => {
        mockFileTypeFromBuffer.mockResolvedValue({ mime: "image/png", ext: "png" });
        const largeBuffer = Buffer.alloc(10000000);

        const result = await validateFileContent(largeBuffer, "image/png", ALLOWED_IMAGE_TYPES);

        expect(result).toBeDefined();
      });
    });

    describe("MIME Type Mismatch Detection", () => {
      it("should detect mismatch and continue when requireTypeMatch is false", async () => {
        mockFileTypeFromBuffer.mockResolvedValue({ mime: "image/jpeg", ext: "jpg" });

        const result = await validateFileContent(MAGIC_BYTES.JPEG, "image/png", ALLOWED_IMAGE_TYPES, {
          requireTypeMatch: false,
        });

        expect(result.typesMatch).toBe(false);
        expect(result.detectedType).toBe("image/jpeg");
        expect(result.claimedType).toBe("image/png");
      });

      it("should throw when mismatch detected and requireTypeMatch is true", async () => {
        mockFileTypeFromBuffer.mockResolvedValue({ mime: "image/jpeg", ext: "jpg" });

        await expect(
          validateFileContent(MAGIC_BYTES.JPEG, "image/png", ALLOWED_IMAGE_TYPES, {
            requireTypeMatch: true,
          })
        ).rejects.toThrow("File content does not match declared MIME type");
      });
    });

    describe("Malicious File Prevention", () => {
      it("should reject executable files disguised as images", async () => {
        mockFileTypeFromBuffer.mockResolvedValue({ mime: "application/x-msdownload", ext: "exe" });

        await expect(
          validateFileContent(MAGIC_BYTES.EXECUTABLE, "image/png", ALLOWED_IMAGE_TYPES)
        ).rejects.toThrow("Invalid file type");
      });

      it("should reject files with unrecognized magic bytes", async () => {
        mockFileTypeFromBuffer.mockResolvedValue(undefined);

        await expect(
          validateFileContent(MAGIC_BYTES.RANDOM, "image/png", ALLOWED_IMAGE_TYPES)
        ).rejects.toThrow("Invalid file type");
      });

      it("should reject empty files", async () => {
        mockFileTypeFromBuffer.mockResolvedValue(undefined);

        await expect(
          validateFileContent(MAGIC_BYTES.EMPTY, "image/png", ALLOWED_IMAGE_TYPES)
        ).rejects.toThrow("Invalid file type");
      });

      it("should reject files claiming to be allowed type but with different content", async () => {
        // File claims to be PNG but has PDF content
        mockFileTypeFromBuffer.mockResolvedValue({ mime: "application/pdf", ext: "pdf" });

        await expect(
          validateFileContent(MAGIC_BYTES.PDF, "image/png", ALLOWED_IMAGE_TYPES)
        ).rejects.toThrow("Invalid file type");
      });
    });

    describe("Edge Cases", () => {
      it("should handle corrupted header (partial magic bytes)", async () => {
        const corruptedPng = Buffer.from([0x89, 0x50, 0x4e]); // Incomplete PNG header
        mockFileTypeFromBuffer.mockResolvedValue(undefined);

        await expect(
          validateFileContent(corruptedPng, "image/png", ALLOWED_IMAGE_TYPES)
        ).rejects.toThrow("Invalid file type");
      });

      it("should handle file with only null bytes", async () => {
        const nullBuffer = Buffer.alloc(100);
        mockFileTypeFromBuffer.mockResolvedValue(undefined);

        await expect(
          validateFileContent(nullBuffer, "image/png", ALLOWED_IMAGE_TYPES)
        ).rejects.toThrow("Invalid file type");
      });
    });
  });

  describe("validateImageFile", () => {
    it("should validate PNG image", async () => {
      mockFileTypeFromBuffer.mockResolvedValue({ mime: "image/png", ext: "png" });

      const result = await validateImageFile(MAGIC_BYTES.PNG, "image/png");

      expect(result.detectedType).toBe("image/png");
    });

    it("should validate JPEG image", async () => {
      mockFileTypeFromBuffer.mockResolvedValue({ mime: "image/jpeg", ext: "jpg" });

      const result = await validateImageFile(MAGIC_BYTES.JPEG, "image/jpeg");

      expect(result.detectedType).toBe("image/jpeg");
    });

    it("should validate GIF image", async () => {
      mockFileTypeFromBuffer.mockResolvedValue({ mime: "image/gif", ext: "gif" });

      const result = await validateImageFile(MAGIC_BYTES.GIF, "image/gif");

      expect(result.detectedType).toBe("image/gif");
    });

    it("should validate WebP image", async () => {
      mockFileTypeFromBuffer.mockResolvedValue({ mime: "image/webp", ext: "webp" });

      const result = await validateImageFile(MAGIC_BYTES.WEBP, "image/webp");

      expect(result.detectedType).toBe("image/webp");
    });

    it("should validate SVG image", async () => {
      const result = await validateImageFile(MAGIC_BYTES.SVG, "image/svg+xml");

      expect(result.detectedType).toBe("image/svg+xml");
    });

    it("should reject PDF as image", async () => {
      mockFileTypeFromBuffer.mockResolvedValue({ mime: "application/pdf", ext: "pdf" });

      await expect(validateImageFile(MAGIC_BYTES.PDF, "application/pdf")).rejects.toThrow(
        "Invalid file type"
      );
    });

    it("should enforce size limit", async () => {
      const largeBuffer = Buffer.alloc(5000000);

      await expect(validateImageFile(largeBuffer, "image/png", 1000000)).rejects.toThrow(
        "File size exceeds the maximum allowed size"
      );
    });
  });

  describe("validatePdfFile", () => {
    it("should validate a valid PDF", async () => {
      mockFileTypeFromBuffer.mockResolvedValue({ mime: "application/pdf", ext: "pdf" });

      const result = await validatePdfFile(MAGIC_BYTES.PDF, "application/pdf");

      expect(result.detectedType).toBe("application/pdf");
    });

    it("should reject images as PDF", async () => {
      mockFileTypeFromBuffer.mockResolvedValue({ mime: "image/png", ext: "png" });

      await expect(validatePdfFile(MAGIC_BYTES.PNG, "application/pdf")).rejects.toThrow(
        "Invalid file type"
      );
    });

    it("should enforce size limit", async () => {
      const largeBuffer = Buffer.alloc(20000000);

      await expect(validatePdfFile(largeBuffer, "application/pdf", 10000000)).rejects.toThrow(
        "File size exceeds the maximum allowed size"
      );
    });
  });

  describe("validateFile (images + documents)", () => {
    it("should accept PNG", async () => {
      mockFileTypeFromBuffer.mockResolvedValue({ mime: "image/png", ext: "png" });

      const result = await validateFile(MAGIC_BYTES.PNG, "image/png");

      expect(result.detectedType).toBe("image/png");
    });

    it("should accept PDF", async () => {
      mockFileTypeFromBuffer.mockResolvedValue({ mime: "application/pdf", ext: "pdf" });

      const result = await validateFile(MAGIC_BYTES.PDF, "application/pdf");

      expect(result.detectedType).toBe("application/pdf");
    });

    it("should accept SVG", async () => {
      const result = await validateFile(MAGIC_BYTES.SVG, "image/svg+xml");

      expect(result.detectedType).toBe("image/svg+xml");
    });

    it("should reject executable", async () => {
      mockFileTypeFromBuffer.mockResolvedValue({ mime: "application/x-msdownload", ext: "exe" });

      await expect(validateFile(MAGIC_BYTES.EXECUTABLE, "image/png")).rejects.toThrow(
        "Invalid file type"
      );
    });
  });

  describe("formatFileSize", () => {
    it("should format bytes", () => {
      expect(formatFileSize(500)).toBe("500.0 B");
    });

    it("should format kilobytes", () => {
      expect(formatFileSize(1024)).toBe("1.0 KB");
      expect(formatFileSize(1536)).toBe("1.5 KB");
    });

    it("should format megabytes", () => {
      expect(formatFileSize(1024 * 1024)).toBe("1.0 MB");
      expect(formatFileSize(1.5 * 1024 * 1024)).toBe("1.5 MB");
    });

    it("should format gigabytes", () => {
      expect(formatFileSize(1024 * 1024 * 1024)).toBe("1.0 GB");
    });

    it("should handle zero", () => {
      expect(formatFileSize(0)).toBe("0.0 B");
    });

    it("should handle large files", () => {
      expect(formatFileSize(5.5 * 1024 * 1024 * 1024)).toBe("5.5 GB");
    });
  });

  describe("isImageMimeType", () => {
    it("should return true for image/jpeg", () => {
      expect(isImageMimeType("image/jpeg")).toBe(true);
    });

    it("should return true for image/jpg", () => {
      expect(isImageMimeType("image/jpg")).toBe(true);
    });

    it("should return true for image/png", () => {
      expect(isImageMimeType("image/png")).toBe(true);
    });

    it("should return true for image/gif", () => {
      expect(isImageMimeType("image/gif")).toBe(true);
    });

    it("should return true for image/webp", () => {
      expect(isImageMimeType("image/webp")).toBe(true);
    });

    it("should return true for image/svg+xml", () => {
      expect(isImageMimeType("image/svg+xml")).toBe(true);
    });

    it("should return false for application/pdf", () => {
      expect(isImageMimeType("application/pdf")).toBe(false);
    });

    it("should return false for text/plain", () => {
      expect(isImageMimeType("text/plain")).toBe(false);
    });

    it("should return false for unknown type", () => {
      expect(isImageMimeType("application/unknown")).toBe(false);
    });
  });

  describe("isDocumentMimeType", () => {
    it("should return true for application/pdf", () => {
      expect(isDocumentMimeType("application/pdf")).toBe(true);
    });

    it("should return false for image/png", () => {
      expect(isDocumentMimeType("image/png")).toBe(false);
    });

    it("should return false for text/plain", () => {
      expect(isDocumentMimeType("text/plain")).toBe(false);
    });
  });

  describe("Allowed Types Constants", () => {
    it("ALLOWED_IMAGE_TYPES should contain expected types", () => {
      expect(ALLOWED_IMAGE_TYPES).toContain("image/jpeg");
      expect(ALLOWED_IMAGE_TYPES).toContain("image/jpg");
      expect(ALLOWED_IMAGE_TYPES).toContain("image/png");
      expect(ALLOWED_IMAGE_TYPES).toContain("image/gif");
      expect(ALLOWED_IMAGE_TYPES).toContain("image/webp");
      expect(ALLOWED_IMAGE_TYPES).toContain("image/svg+xml");
    });

    it("ALLOWED_DOCUMENT_TYPES should contain expected types", () => {
      expect(ALLOWED_DOCUMENT_TYPES).toContain("application/pdf");
    });

    it("ALLOWED_ALL_TYPES should be combination of images and documents", () => {
      expect(ALLOWED_ALL_TYPES.length).toBe(ALLOWED_IMAGE_TYPES.length + ALLOWED_DOCUMENT_TYPES.length);

      for (const type of ALLOWED_IMAGE_TYPES) {
        expect(ALLOWED_ALL_TYPES).toContain(type);
      }

      for (const type of ALLOWED_DOCUMENT_TYPES) {
        expect(ALLOWED_ALL_TYPES).toContain(type);
      }
    });
  });
});
