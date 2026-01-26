/**
 * Document Layout Service Unit Tests
 *
 * Tests for document layout configuration:
 * - uploadLogoService - Upload logo image with type detection
 * - uploadSignatureService - Upload signature image
 * - updateDocumentLayoutConfigService - Update global layout configuration
 * - getDocumentLayoutConfigService - Get layout configuration with signed URLs
 * - getDefaultPageMargins - Get default margin values
 * - Image validation (file size, type, signature bytes)
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Setup S3 mocks BEFORE importing the service
import {
  setupS3Mocks,
  mockS3Send,
  resetS3Mocks,
  mockS3Responses,
} from "../../../../mocks/aws-s3.mock.js";

setupS3Mocks();

// Mock Prisma client
const mockPrisma = {
  documentLayoutConfiguration: {
    findFirst: jest.fn(),
    update: jest.fn(),
  },
  file: {
    create: jest.fn(),
    findUnique: jest.fn(),
    delete: jest.fn(),
  },
  $transaction: jest.fn(),
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock env config
jest.unstable_mockModule("../../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    AWS_REGION: "us-east-1",
    AWS_ACCESS_KEY_ID: "mock-access-key",
    AWS_SECRET_ACCESS_KEY: "mock-secret-key",
    AWS_S3_BUCKET_NAME: "mock-public-bucket",
    AWS_S3_PRIVATE_BUCKET_NAME: "mock-private-bucket",
  },
}));

// Mock error classes
class MockBadRequestError extends Error {
  statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = "BadRequestError";
  }
}

class MockNotFoundError extends Error {
  statusCode = 404;
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

jest.unstable_mockModule("../../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: MockBadRequestError,
  NotFoundError: MockNotFoundError,
}));

// Mock files-service
const mockUploadFileService = jest.fn();
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/files-service.js", () => ({
  __esModule: true,
  uploadFileService: mockUploadFileService,
}));

// Mock signed URL service
const mockGetFileSignedUrl = jest.fn();
jest.unstable_mockModule("../../../../../src/services/files/signedUrlService.js", () => ({
  __esModule: true,
  getFileSignedUrl: mockGetFileSignedUrl,
}));

// Mock sharp for image processing
const mockSharpMetadata = jest.fn();
jest.unstable_mockModule("sharp", () => ({
  __esModule: true,
  default: jest.fn(() => ({
    metadata: mockSharpMetadata,
  })),
}));

describe("DocumentLayoutService", () => {
  let documentLayoutService: typeof import("../../../../../src/services/db/fahrschule/document-layout-service.js");

  // Valid PNG file magic bytes
  const VALID_PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  // Create a valid PNG buffer for testing
  const createValidPngBuffer = (size = 1000): Buffer => {
    const buffer = Buffer.alloc(size);
    VALID_PNG_HEADER.copy(buffer, 0);
    return buffer;
  };

  // Create a corrupted file buffer (UTF-8 replacement character)
  const createCorruptedBuffer = (): Buffer => {
    return Buffer.from([0xef, 0xbf, 0xbd, 0x00, 0x00, 0x00, 0x00, 0x00]);
  };

  // Create an invalid PNG buffer (wrong magic bytes)
  const createInvalidPngBuffer = (): Buffer => {
    return Buffer.from([0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
  };

  const mockLogoFile = {
    name: "logo.png",
    data: createValidPngBuffer(1024),
    mimetype: "image/png",
    size: 1024,
  };

  const mockSignatureFile = {
    name: "signature.png",
    data: createValidPngBuffer(512),
    mimetype: "image/png",
    size: 512,
  };

  const mockFileRecord = {
    id: "file-123",
    bucket: "mock-private-bucket",
    file_name: "logo_1234567890_logo.png",
    original_name: "logo.png",
    size: 1024,
    type: "image/png",
    url: "https://s3.amazonaws.com/mock-private-bucket/logo.png",
    created_at: new Date(),
  };

  const mockConfig = {
    id: "config-1",
    logo_file_id: "file-123",
    logo_type: "SQUARE",
    logo_position: "TOP_LEFT",
    signature_file_id: "sig-file-123",
    page_margins: { top: 72, right: 72, bottom: 72, left: 72 },
    deleted_at: null,
    created_at: new Date(),
    logo_file: mockFileRecord,
    signature_file: {
      id: "sig-file-123",
      bucket: "mock-private-bucket",
      file_name: "school_signature_1234567890.png",
      original_name: "signature.png",
      size: 512,
      type: "image/png",
      url: "https://s3.amazonaws.com/mock-private-bucket/signature.png",
      created_at: new Date(),
    },
  };

  beforeAll(async () => {
    documentLayoutService = await import(
      "../../../../../src/services/db/fahrschule/document-layout-service.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
    resetS3Mocks();
    mockS3Send.mockResolvedValue(mockS3Responses.putObject());
    mockUploadFileService.mockResolvedValue({ fileRecord: mockFileRecord });
    mockGetFileSignedUrl.mockResolvedValue("https://s3.amazonaws.com/signed-url?token=abc123");
    mockSharpMetadata.mockResolvedValue({ width: 100, height: 100 });
  });

  // ===========================================================================
  // Constants and Types Export Tests
  // ===========================================================================
  describe("Exported Constants", () => {
    it("should export LOGO_MAX_FILE_SIZE as 2MB", () => {
      expect(documentLayoutService.LOGO_MAX_FILE_SIZE).toBe(2 * 1024 * 1024);
    });

    it("should export SIGNATURE_MAX_FILE_SIZE as 1MB", () => {
      expect(documentLayoutService.SIGNATURE_MAX_FILE_SIZE).toBe(1 * 1024 * 1024);
    });

    it("should export ALLOWED_IMAGE_TYPES array", () => {
      expect(documentLayoutService.ALLOWED_IMAGE_TYPES).toContain("image/png");
      expect(documentLayoutService.ALLOWED_IMAGE_TYPES).toContain("image/jpeg");
      expect(documentLayoutService.ALLOWED_IMAGE_TYPES).toContain("image/gif");
      expect(documentLayoutService.ALLOWED_IMAGE_TYPES).toContain("image/webp");
      expect(documentLayoutService.ALLOWED_IMAGE_TYPES).toContain("image/svg+xml");
    });

    it("should export LOGO_FORM_FIELD_NAME", () => {
      expect(documentLayoutService.LOGO_FORM_FIELD_NAME).toBe("logo");
    });

    it("should export SIGNATURE_FORM_FIELD_NAME", () => {
      expect(documentLayoutService.SIGNATURE_FORM_FIELD_NAME).toBe("signature");
    });

    it("should export margin validation constants", () => {
      expect(documentLayoutService.MARGIN_MIN_VALUE).toBe(0);
      expect(documentLayoutService.MARGIN_MAX_VALUE).toBe(500);
      expect(documentLayoutService.POINTS_PER_INCH).toBe(72);
    });
  });

  // ===========================================================================
  // getDefaultPageMargins Tests
  // ===========================================================================
  describe("getDefaultPageMargins", () => {
    it("should return default page margins with 72 points (1 inch) on all sides", () => {
      const margins = documentLayoutService.getDefaultPageMargins();

      expect(margins).toEqual({
        top: 72,
        right: 72,
        bottom: 72,
        left: 72,
      });
    });

    it("should return the same constant object reference", () => {
      const margins1 = documentLayoutService.getDefaultPageMargins();
      const margins2 = documentLayoutService.getDefaultPageMargins();

      // The function returns the same constant object reference
      expect(margins1).toBe(margins2);
      expect(margins1).toEqual(margins2);
    });
  });

  // ===========================================================================
  // uploadLogoService Tests
  // ===========================================================================
  describe("uploadLogoService", () => {
    it("should upload a logo successfully with square aspect ratio", async () => {
      mockSharpMetadata.mockResolvedValue({ width: 100, height: 100 });

      const result = await documentLayoutService.uploadLogoService({ file: mockLogoFile });

      expect(result.fileRecord).toBeDefined();
      expect(result.logoType).toBe("SQUARE");
      expect(mockUploadFileService).toHaveBeenCalledWith(
        expect.objectContaining({
          bucket: "mock-private-bucket",
        })
      );
    });

    it("should detect HORIZONTAL logo type for wide images", async () => {
      mockSharpMetadata.mockResolvedValue({ width: 200, height: 100 });

      const result = await documentLayoutService.uploadLogoService({ file: mockLogoFile });

      expect(result.logoType).toBe("HORIZONTAL");
    });

    it("should detect VERTICAL logo type for tall images", async () => {
      mockSharpMetadata.mockResolvedValue({ width: 100, height: 200 });

      const result = await documentLayoutService.uploadLogoService({ file: mockLogoFile });

      expect(result.logoType).toBe("VERTICAL");
    });

    it("should detect SQUARE for nearly square images (within ±20% tolerance)", async () => {
      // 1.2 aspect ratio should still be SQUARE
      mockSharpMetadata.mockResolvedValue({ width: 120, height: 100 });

      const result = await documentLayoutService.uploadLogoService({ file: mockLogoFile });

      expect(result.logoType).toBe("SQUARE");
    });

    it("should throw BadRequestError when file size exceeds 2MB limit", async () => {
      const largeFile = {
        ...mockLogoFile,
        size: 3 * 1024 * 1024, // 3MB
      };

      await expect(documentLayoutService.uploadLogoService({ file: largeFile })).rejects.toThrow(
        /exceeds maximum allowed size/i
      );
    });

    it("should throw BadRequestError for invalid file type", async () => {
      const invalidTypeFile = {
        ...mockLogoFile,
        mimetype: "application/pdf",
      };

      await expect(documentLayoutService.uploadLogoService({ file: invalidTypeFile })).rejects.toThrow(
        /invalid logo file type/i
      );
    });

    it("should throw BadRequestError when file data is empty", async () => {
      const emptyFile = {
        ...mockLogoFile,
        data: Buffer.alloc(0),
      };

      await expect(documentLayoutService.uploadLogoService({ file: emptyFile })).rejects.toThrow(
        /empty/i
      );
    });

    it("should throw BadRequestError for corrupted image (UTF-8 encoding issue)", async () => {
      const corruptedFile = {
        ...mockLogoFile,
        data: createCorruptedBuffer(),
      };

      await expect(documentLayoutService.uploadLogoService({ file: corruptedFile })).rejects.toThrow(
        /corrupted/i
      );
    });

    it("should throw BadRequestError for invalid PNG signature", async () => {
      const invalidPngFile = {
        ...mockLogoFile,
        data: createInvalidPngBuffer(),
        mimetype: "image/png",
      };

      await expect(documentLayoutService.uploadLogoService({ file: invalidPngFile })).rejects.toThrow(
        /invalid png/i
      );
    });

    it("should throw BadRequestError when PNG file is too small", async () => {
      const tooSmallPng = {
        ...mockLogoFile,
        data: Buffer.from([0x89, 0x50, 0x4e]), // Only 3 bytes
        mimetype: "image/png",
        size: 3,
      };

      await expect(documentLayoutService.uploadLogoService({ file: tooSmallPng })).rejects.toThrow(
        /too small/i
      );
    });

    it("should accept JPEG files without PNG signature validation", async () => {
      const jpegFile = {
        name: "logo.jpg",
        data: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]),
        mimetype: "image/jpeg",
        size: 1024,
      };

      await documentLayoutService.uploadLogoService({ file: jpegFile });

      expect(mockUploadFileService).toHaveBeenCalled();
    });

    it("should use transaction client when provided", async () => {
      const mockTx = { file: { create: jest.fn() } };

      await documentLayoutService.uploadLogoService({
        file: mockLogoFile,
        tx: mockTx as any,
      });

      expect(mockUploadFileService).toHaveBeenCalledWith(
        expect.objectContaining({
          tx: mockTx,
        })
      );
    });

    it("should throw BadRequestError when sharp cannot read image dimensions", async () => {
      mockSharpMetadata.mockResolvedValue({ width: undefined, height: undefined });

      await expect(documentLayoutService.uploadLogoService({ file: mockLogoFile })).rejects.toThrow(
        /unable to read image dimensions/i
      );
    });

    it("should handle sharp processing errors", async () => {
      mockSharpMetadata.mockRejectedValue(new Error("Invalid image format"));

      await expect(documentLayoutService.uploadLogoService({ file: mockLogoFile })).rejects.toThrow(
        /invalid image/i
      );
    });
  });

  // ===========================================================================
  // uploadSignatureService Tests
  // ===========================================================================
  describe("uploadSignatureService", () => {
    it("should upload a signature successfully", async () => {
      const result = await documentLayoutService.uploadSignatureService({ file: mockSignatureFile });

      expect(result.fileRecord).toBeDefined();
      expect(mockUploadFileService).toHaveBeenCalledWith(
        expect.objectContaining({
          bucket: "mock-private-bucket",
          file: expect.objectContaining({
            name: expect.stringMatching(/^school_signature_\d+\.png$/),
          }),
        })
      );
    });

    it("should throw BadRequestError when file size exceeds 1MB limit", async () => {
      const largeSignature = {
        ...mockSignatureFile,
        size: 2 * 1024 * 1024, // 2MB
      };

      await expect(
        documentLayoutService.uploadSignatureService({ file: largeSignature })
      ).rejects.toThrow(/exceeds maximum allowed size/i);
    });

    it("should throw BadRequestError for non-PNG files", async () => {
      const jpegSignature = {
        ...mockSignatureFile,
        mimetype: "image/jpeg",
      };

      await expect(
        documentLayoutService.uploadSignatureService({ file: jpegSignature })
      ).rejects.toThrow(/must be png format/i);
    });

    it("should throw BadRequestError when signature data is empty", async () => {
      const emptySignature = {
        ...mockSignatureFile,
        data: Buffer.alloc(0),
      };

      await expect(
        documentLayoutService.uploadSignatureService({ file: emptySignature })
      ).rejects.toThrow(/empty/i);
    });

    it("should throw BadRequestError for corrupted signature image", async () => {
      const corruptedSignature = {
        ...mockSignatureFile,
        data: createCorruptedBuffer(),
      };

      await expect(
        documentLayoutService.uploadSignatureService({ file: corruptedSignature })
      ).rejects.toThrow(/corrupted/i);
    });

    it("should throw BadRequestError for invalid PNG signature bytes", async () => {
      const invalidPngSignature = {
        ...mockSignatureFile,
        data: createInvalidPngBuffer(),
      };

      await expect(
        documentLayoutService.uploadSignatureService({ file: invalidPngSignature })
      ).rejects.toThrow(/invalid png/i);
    });

    it("should use transaction client when provided", async () => {
      const mockTx = { file: { create: jest.fn() } };

      await documentLayoutService.uploadSignatureService({
        file: mockSignatureFile,
        tx: mockTx as any,
      });

      expect(mockUploadFileService).toHaveBeenCalledWith(
        expect.objectContaining({
          tx: mockTx,
        })
      );
    });
  });

  // ===========================================================================
  // updateDocumentLayoutConfigService Tests
  // ===========================================================================
  describe("updateDocumentLayoutConfigService", () => {
    beforeEach(() => {
      // Setup transaction mock to execute the callback
      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          documentLayoutConfiguration: {
            findFirst: mockPrisma.documentLayoutConfiguration.findFirst,
            update: mockPrisma.documentLayoutConfiguration.update,
          },
          file: {
            create: mockPrisma.file.create,
            findUnique: mockPrisma.file.findUnique,
            delete: mockPrisma.file.delete,
          },
        };
        return callback(mockTx);
      });
    });

    it("should update configuration with new logo position", async () => {
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(mockConfig);
      mockPrisma.documentLayoutConfiguration.update.mockResolvedValue({
        ...mockConfig,
        logo_position: "TOP_CENTER",
      });

      const result = await documentLayoutService.updateDocumentLayoutConfigService({
        data: { logo_position: "TOP_CENTER" },
      });

      expect(result.logo_position).toBe("TOP_CENTER");
      expect(mockPrisma.documentLayoutConfiguration.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            logo_position: "TOP_CENTER",
          }),
        })
      );
    });

    it("should update configuration with new page margins", async () => {
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(mockConfig);
      const newMargins = { top: 50, right: 60, bottom: 70, left: 80 };
      mockPrisma.documentLayoutConfiguration.update.mockResolvedValue({
        ...mockConfig,
        page_margins: newMargins,
      });

      const result = await documentLayoutService.updateDocumentLayoutConfigService({
        data: { page_margins: newMargins },
      });

      expect(result.page_margins).toEqual(newMargins);
    });

    it("should update configuration with page margins containing zero values", async () => {
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(mockConfig);
      const marginsWithZero = { top: 0, right: 0, bottom: 72, left: 72 };
      mockPrisma.documentLayoutConfiguration.update.mockResolvedValue({
        ...mockConfig,
        page_margins: marginsWithZero,
      });

      const result = await documentLayoutService.updateDocumentLayoutConfigService({
        data: { page_margins: marginsWithZero },
      });

      expect(result.page_margins).toEqual(marginsWithZero);
    });

    it("should parse JSON string page_margins", async () => {
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(mockConfig);
      const marginsString = '{"top": 50, "right": 60, "bottom": 70, "left": 80}';
      mockPrisma.documentLayoutConfiguration.update.mockResolvedValue({
        ...mockConfig,
        page_margins: JSON.parse(marginsString),
      });

      await documentLayoutService.updateDocumentLayoutConfigService({
        data: { page_margins: marginsString as any },
      });

      expect(mockPrisma.documentLayoutConfiguration.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            page_margins: { top: 50, right: 60, bottom: 70, left: 80 },
          }),
        })
      );
    });

    it("should throw BadRequestError for invalid JSON page_margins string", async () => {
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(mockConfig);

      await expect(
        documentLayoutService.updateDocumentLayoutConfigService({
          data: { page_margins: "invalid-json" as any },
        })
      ).rejects.toThrow(/invalid page_margins format/i);
    });

    it("should upload and update logo when logoFile is provided", async () => {
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(mockConfig);
      mockPrisma.documentLayoutConfiguration.update.mockResolvedValue({
        ...mockConfig,
        logo_file_id: "new-logo-file-id",
        logo_type: "HORIZONTAL",
      });
      mockSharpMetadata.mockResolvedValue({ width: 200, height: 100 });

      const result = await documentLayoutService.updateDocumentLayoutConfigService({
        data: {},
        logoFile: mockLogoFile,
      });

      expect(mockUploadFileService).toHaveBeenCalled();
      expect(result).toBeDefined();
    });

    it("should upload and update signature when signatureFile is provided", async () => {
      const configWithoutSignature = { ...mockConfig, signature_file_id: null, signature_file: null };
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(configWithoutSignature);
      mockPrisma.documentLayoutConfiguration.update.mockResolvedValue({
        ...configWithoutSignature,
        signature_file_id: "new-sig-file-id",
      });

      await documentLayoutService.updateDocumentLayoutConfigService({
        data: {},
        signatureFile: mockSignatureFile,
      });

      expect(mockUploadFileService).toHaveBeenCalled();
    });

    it("should remove existing signature when uploading new one", async () => {
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(mockConfig);
      mockPrisma.file.findUnique.mockResolvedValue(mockConfig.signature_file);
      mockPrisma.file.delete.mockResolvedValue(mockConfig.signature_file);
      mockS3Send.mockResolvedValue(mockS3Responses.deleteObject());
      mockPrisma.documentLayoutConfiguration.update.mockResolvedValue({
        ...mockConfig,
        signature_file_id: "new-sig-file-id",
      });

      await documentLayoutService.updateDocumentLayoutConfigService({
        data: {},
        signatureFile: mockSignatureFile,
      });

      expect(mockPrisma.file.findUnique).toHaveBeenCalledWith({
        where: { id: "sig-file-123" },
      });
    });

    it("should remove signature when removeSignature is true", async () => {
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(mockConfig);
      mockPrisma.file.findUnique.mockResolvedValue(mockConfig.signature_file);
      mockPrisma.file.delete.mockResolvedValue(mockConfig.signature_file);
      mockS3Send.mockResolvedValue(mockS3Responses.deleteObject());
      mockPrisma.documentLayoutConfiguration.update.mockResolvedValue({
        ...mockConfig,
        signature_file_id: null,
      });

      const result = await documentLayoutService.updateDocumentLayoutConfigService({
        data: {},
        removeSignature: true,
      });

      expect(mockS3Send).toHaveBeenCalled();
      expect(mockPrisma.file.delete).toHaveBeenCalled();
      expect(result.signature_file_id).toBeNull();
    });

    it("should not remove signature when removeSignature is true but no signature exists", async () => {
      const configWithoutSignature = { ...mockConfig, signature_file_id: null, signature_file: null };
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(configWithoutSignature);
      mockPrisma.documentLayoutConfiguration.update.mockResolvedValue(configWithoutSignature);

      await documentLayoutService.updateDocumentLayoutConfigService({
        data: {},
        removeSignature: true,
      });

      expect(mockPrisma.file.findUnique).not.toHaveBeenCalled();
      expect(mockPrisma.file.delete).not.toHaveBeenCalled();
    });

    it("should throw NotFoundError when configuration does not exist", async () => {
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(null);

      await expect(
        documentLayoutService.updateDocumentLayoutConfigService({
          data: { logo_position: "TOP_CENTER" },
        })
      ).rejects.toThrow(/not found/i);
    });

    it("should not update logo_position when not provided in data", async () => {
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(mockConfig);
      mockPrisma.documentLayoutConfiguration.update.mockResolvedValue(mockConfig);

      await documentLayoutService.updateDocumentLayoutConfigService({
        data: {},
      });

      const updateCall = mockPrisma.documentLayoutConfiguration.update.mock.calls[0][0];
      expect(updateCall.data.logo_position).toBeUndefined();
    });

    it("should handle S3 deletion failures gracefully", async () => {
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(mockConfig);
      mockPrisma.file.findUnique.mockResolvedValue(mockConfig.signature_file);
      mockS3Send.mockRejectedValue(new Error("S3 deletion failed"));
      mockPrisma.file.delete.mockResolvedValue(mockConfig.signature_file);
      mockPrisma.documentLayoutConfiguration.update.mockResolvedValue({
        ...mockConfig,
        signature_file_id: null,
      });

      // Should not throw even if S3 deletion fails
      await documentLayoutService.updateDocumentLayoutConfigService({
        data: {},
        removeSignature: true,
      });

      expect(mockPrisma.file.delete).toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // getDocumentLayoutConfigService Tests
  // ===========================================================================
  describe("getDocumentLayoutConfigService", () => {
    it("should return configuration with signed URLs for logo and signature", async () => {
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue({ ...mockConfig });

      const result = await documentLayoutService.getDocumentLayoutConfigService();

      expect(result).toBeDefined();
      expect(result!.logo_file.url).toBe("https://s3.amazonaws.com/signed-url?token=abc123");
      expect(result!.signature_file.url).toBe("https://s3.amazonaws.com/signed-url?token=abc123");
      expect(mockGetFileSignedUrl).toHaveBeenCalledTimes(2);
    });

    it("should return null when no configuration exists", async () => {
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(null);

      const result = await documentLayoutService.getDocumentLayoutConfigService();

      expect(result).toBeNull();
    });

    it("should normalize page margins to ensure valid numbers", async () => {
      const configWithStringMargins = {
        ...mockConfig,
        page_margins: { top: "72", right: "72", bottom: "72", left: "72" },
      };
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(configWithStringMargins);

      const result = await documentLayoutService.getDocumentLayoutConfigService();

      expect(result!.page_margins).toEqual({
        top: 72,
        right: 72,
        bottom: 72,
        left: 72,
      });
    });

    it("should use default margins when page_margins is null", async () => {
      const configWithNullMargins = { ...mockConfig, page_margins: null };
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(configWithNullMargins);

      const result = await documentLayoutService.getDocumentLayoutConfigService();

      expect(result!.page_margins).toEqual({
        top: 72,
        right: 72,
        bottom: 72,
        left: 72,
      });
    });

    it("should use default margins when page_margins is not an object", async () => {
      const configWithInvalidMargins = { ...mockConfig, page_margins: "invalid" };
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(configWithInvalidMargins);

      const result = await documentLayoutService.getDocumentLayoutConfigService();

      expect(result!.page_margins).toEqual({
        top: 72,
        right: 72,
        bottom: 72,
        left: 72,
      });
    });

    it("should handle missing individual margin values with defaults", async () => {
      const configWithPartialMargins = {
        ...mockConfig,
        page_margins: { top: 50 }, // Missing right, bottom, left
      };
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(configWithPartialMargins);

      const result = await documentLayoutService.getDocumentLayoutConfigService();

      expect(result!.page_margins).toEqual({
        top: 50,
        right: 72,
        bottom: 72,
        left: 72,
      });
    });

    it("should handle NaN margin values with defaults", async () => {
      const configWithNaNMargins = {
        ...mockConfig,
        page_margins: { top: NaN, right: "invalid", bottom: 72, left: 72 },
      };
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(configWithNaNMargins);

      const result = await documentLayoutService.getDocumentLayoutConfigService();

      expect(result!.page_margins.top).toBe(72);
      expect(result!.page_margins.right).toBe(72);
      expect(result!.page_margins.bottom).toBe(72);
      expect(result!.page_margins.left).toBe(72);
    });

    it("should return configuration without logo URL when logo_file_id is null", async () => {
      const configWithoutLogo = {
        ...mockConfig,
        logo_file_id: null,
        logo_file: null,
      };
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(configWithoutLogo);

      const result = await documentLayoutService.getDocumentLayoutConfigService();

      expect(result!.logo_file).toBeNull();
      expect(mockGetFileSignedUrl).toHaveBeenCalledTimes(1); // Only for signature
    });

    it("should return configuration without signature URL when signature_file_id is null", async () => {
      const configWithoutSignature = {
        ...mockConfig,
        signature_file_id: null,
        signature_file: null,
      };
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(configWithoutSignature);

      const result = await documentLayoutService.getDocumentLayoutConfigService();

      expect(result!.signature_file).toBeNull();
      expect(mockGetFileSignedUrl).toHaveBeenCalledTimes(1); // Only for logo
    });

    it("should handle signed URL generation failure for logo gracefully", async () => {
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue({ ...mockConfig });
      mockGetFileSignedUrl.mockRejectedValueOnce(new Error("URL generation failed"));
      mockGetFileSignedUrl.mockResolvedValueOnce("https://s3.amazonaws.com/signed-signature-url");

      const result = await documentLayoutService.getDocumentLayoutConfigService();

      expect(result).toBeDefined();
      // Original URL should be kept when signed URL fails
      expect(result!.logo_file.url).toBe(mockFileRecord.url);
    });

    it("should handle signed URL generation failure for signature gracefully", async () => {
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue({ ...mockConfig });
      mockGetFileSignedUrl.mockResolvedValueOnce("https://s3.amazonaws.com/signed-logo-url");
      mockGetFileSignedUrl.mockRejectedValueOnce(new Error("URL generation failed"));

      const result = await documentLayoutService.getDocumentLayoutConfigService();

      expect(result).toBeDefined();
      expect(result!.logo_file.url).toBe("https://s3.amazonaws.com/signed-logo-url");
    });

    it("should query configuration ordered by created_at descending", async () => {
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(mockConfig);

      await documentLayoutService.getDocumentLayoutConfigService();

      expect(mockPrisma.documentLayoutConfiguration.findFirst).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: {
          logo_file: true,
          signature_file: true,
        },
        orderBy: { created_at: "desc" },
      });
    });
  });

  // ===========================================================================
  // Edge Cases and Integration Scenarios
  // ===========================================================================
  describe("Edge Cases", () => {
    it("should handle file data that is not a Buffer (string conversion)", async () => {
      const fileWithStringData = {
        ...mockLogoFile,
        data: "string-data-that-should-be-converted" as any,
      };

      // This should not throw when converting string to Buffer
      await expect(
        documentLayoutService.uploadLogoService({ file: fileWithStringData })
      ).rejects.toThrow(); // Will fail on PNG validation, but Buffer conversion should work
    });

    it("should handle empty configuration when getting layout", async () => {
      const emptyConfig = {
        id: "config-1",
        logo_file_id: null,
        logo_type: null,
        logo_position: "TOP_LEFT",
        signature_file_id: null,
        page_margins: null,
        deleted_at: null,
        created_at: new Date(),
        logo_file: null,
        signature_file: null,
      };
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(emptyConfig);

      const result = await documentLayoutService.getDocumentLayoutConfigService();

      expect(result).toBeDefined();
      expect(result!.logo_file).toBeNull();
      expect(result!.signature_file).toBeNull();
      expect(result!.page_margins).toEqual({
        top: 72,
        right: 72,
        bottom: 72,
        left: 72,
      });
    });

    it("should accept all allowed image types for logo upload", async () => {
      const imageTypes = [
        { mimetype: "image/jpeg", name: "logo.jpg" },
        { mimetype: "image/jpg", name: "logo.jpg" },
        { mimetype: "image/gif", name: "logo.gif" },
        { mimetype: "image/webp", name: "logo.webp" },
        { mimetype: "image/svg+xml", name: "logo.svg" },
      ];

      for (const imageType of imageTypes) {
        jest.clearAllMocks();
        const file = {
          name: imageType.name,
          data: Buffer.from("valid-image-data-for-testing"),
          mimetype: imageType.mimetype,
          size: 1024,
        };

        await documentLayoutService.uploadLogoService({ file });
        expect(mockUploadFileService).toHaveBeenCalled();
      }
    });

    it("should handle concurrent update attempts", async () => {
      mockPrisma.documentLayoutConfiguration.findFirst.mockResolvedValue(mockConfig);
      mockPrisma.documentLayoutConfiguration.update.mockResolvedValue(mockConfig);

      // Simulate concurrent updates
      const updates = [
        documentLayoutService.updateDocumentLayoutConfigService({
          data: { logo_position: "TOP_LEFT" },
        }),
        documentLayoutService.updateDocumentLayoutConfigService({
          data: { logo_position: "TOP_CENTER" },
        }),
      ];

      const results = await Promise.all(updates);

      expect(results).toHaveLength(2);
      expect(mockPrisma.$transaction).toHaveBeenCalledTimes(2);
    });
  });

  // ===========================================================================
  // Logo Type Detection Tests
  // ===========================================================================
  describe("Logo Type Detection", () => {
    it("should detect SQUARE for exact 1:1 aspect ratio", async () => {
      mockSharpMetadata.mockResolvedValue({ width: 500, height: 500 });

      const result = await documentLayoutService.uploadLogoService({ file: mockLogoFile });

      expect(result.logoType).toBe("SQUARE");
    });

    it("should detect SQUARE for 0.8 aspect ratio (at lower boundary)", async () => {
      mockSharpMetadata.mockResolvedValue({ width: 80, height: 100 });

      const result = await documentLayoutService.uploadLogoService({ file: mockLogoFile });

      expect(result.logoType).toBe("SQUARE");
    });

    it("should detect SQUARE for 1.2 aspect ratio (at upper boundary)", async () => {
      mockSharpMetadata.mockResolvedValue({ width: 120, height: 100 });

      const result = await documentLayoutService.uploadLogoService({ file: mockLogoFile });

      expect(result.logoType).toBe("SQUARE");
    });

    it("should detect VERTICAL for 0.79 aspect ratio (just below boundary)", async () => {
      mockSharpMetadata.mockResolvedValue({ width: 79, height: 100 });

      const result = await documentLayoutService.uploadLogoService({ file: mockLogoFile });

      expect(result.logoType).toBe("VERTICAL");
    });

    it("should detect HORIZONTAL for 1.21 aspect ratio (just above boundary)", async () => {
      mockSharpMetadata.mockResolvedValue({ width: 121, height: 100 });

      const result = await documentLayoutService.uploadLogoService({ file: mockLogoFile });

      expect(result.logoType).toBe("HORIZONTAL");
    });

    it("should detect HORIZONTAL for very wide images", async () => {
      mockSharpMetadata.mockResolvedValue({ width: 1000, height: 100 });

      const result = await documentLayoutService.uploadLogoService({ file: mockLogoFile });

      expect(result.logoType).toBe("HORIZONTAL");
    });

    it("should detect VERTICAL for very tall images", async () => {
      mockSharpMetadata.mockResolvedValue({ width: 100, height: 1000 });

      const result = await documentLayoutService.uploadLogoService({ file: mockLogoFile });

      expect(result.logoType).toBe("VERTICAL");
    });
  });
});
