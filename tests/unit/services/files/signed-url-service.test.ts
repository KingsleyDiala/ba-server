import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Setup S3 mocks BEFORE importing the service
import {
  setupS3Mocks,
  mockS3Send,
  mockGetSignedUrl,
  resetS3Mocks,
  mockS3Responses,
  createMockS3Body,
} from "../../../mocks/aws-s3.mock.js";

setupS3Mocks();

// Mock prisma
const mockFileFindUnique = jest.fn();

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    file: {
      findUnique: mockFileFindUnique,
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

// Mock app error
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  NotFoundError: class NotFoundError extends Error {
    statusCode = 404;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
}));

describe("Signed URL Service", () => {
  let signedUrlService: typeof import("../../../../src/services/files/signedUrlService.js");

  beforeAll(async () => {
    signedUrlService = await import("../../../../src/services/files/signedUrlService.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
    resetS3Mocks();
  });

  describe("getFileSignedUrl", () => {
    const mockFileRecord = {
      id: "file-123",
      bucket: "test-bucket",
      file_name: "test-file.pdf",
      original_name: "original.pdf",
      size: 1024,
      type: "application/pdf",
      url: "https://s3.amazonaws.com/test-bucket/test-file.pdf",
      created_at: new Date(),
    };

    it("should generate a signed URL for an existing file", async () => {
      mockFileFindUnique.mockResolvedValue(mockFileRecord);
      mockGetSignedUrl.mockResolvedValue("https://s3.amazonaws.com/signed-url?token=abc123");

      const result = await signedUrlService.getFileSignedUrl("file-123");

      expect(mockFileFindUnique).toHaveBeenCalledWith({ where: { id: "file-123" } });
      expect(mockGetSignedUrl).toHaveBeenCalled();
      expect(result).toBe("https://s3.amazonaws.com/signed-url?token=abc123");
    });

    it("should use custom expiry time", async () => {
      mockFileFindUnique.mockResolvedValue(mockFileRecord);
      mockGetSignedUrl.mockResolvedValue("https://s3.amazonaws.com/signed-url");

      await signedUrlService.getFileSignedUrl("file-123", 300);

      expect(mockGetSignedUrl).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        { expiresIn: 300 }
      );
    });

    it("should use default expiry of 60 seconds", async () => {
      mockFileFindUnique.mockResolvedValue(mockFileRecord);
      mockGetSignedUrl.mockResolvedValue("https://s3.amazonaws.com/signed-url");

      await signedUrlService.getFileSignedUrl("file-123");

      expect(mockGetSignedUrl).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        { expiresIn: 60 }
      );
    });

    it("should throw NotFoundError when file does not exist", async () => {
      mockFileFindUnique.mockResolvedValue(null);

      await expect(signedUrlService.getFileSignedUrl("non-existent")).rejects.toThrow(
        "File not found"
      );
    });

    it("should throw error when S3 signing fails", async () => {
      mockFileFindUnique.mockResolvedValue(mockFileRecord);
      mockGetSignedUrl.mockRejectedValue(new Error("S3 signing failed"));

      await expect(signedUrlService.getFileSignedUrl("file-123")).rejects.toThrow(
        "S3 signing failed"
      );
    });
  });

  describe("downloadFileFromS3", () => {
    const mockFileRecord = {
      id: "file-123",
      bucket: "test-bucket",
      file_name: "test-file.pdf",
      original_name: "document.pdf",
      size: 2048,
      type: "application/pdf",
      url: "https://s3.amazonaws.com/test-bucket/test-file.pdf",
      created_at: new Date(),
    };

    it("should download file from S3 successfully", async () => {
      const fileContent = Buffer.from("PDF file content here");
      mockFileFindUnique.mockResolvedValue(mockFileRecord);
      mockS3Send.mockResolvedValue({
        Body: createMockS3Body(fileContent),
        ContentType: "application/pdf",
        ContentLength: fileContent.length,
      });

      const result = await signedUrlService.downloadFileFromS3("file-123");

      expect(mockFileFindUnique).toHaveBeenCalledWith({ where: { id: "file-123" } });
      expect(mockS3Send).toHaveBeenCalled();
      expect(result.contentType).toBe("application/pdf");
      expect(result.contentLength).toBe(fileContent.length);
      expect(result.fileName).toBe("document.pdf");
      expect(result.fileRecord).toEqual(mockFileRecord);
    });

    it("should use file_name when original_name is not available", async () => {
      const fileRecordNoOriginal = { ...mockFileRecord, original_name: null };
      mockFileFindUnique.mockResolvedValue(fileRecordNoOriginal);
      mockS3Send.mockResolvedValue({
        Body: createMockS3Body("content"),
        ContentType: "application/pdf",
        ContentLength: 7,
      });

      const result = await signedUrlService.downloadFileFromS3("file-123");

      expect(result.fileName).toBe("test-file.pdf");
    });

    it("should throw NotFoundError when file record does not exist", async () => {
      mockFileFindUnique.mockResolvedValue(null);

      await expect(signedUrlService.downloadFileFromS3("non-existent")).rejects.toThrow(
        "File not found"
      );
    });

    it("should throw NotFoundError when S3 body is empty", async () => {
      mockFileFindUnique.mockResolvedValue(mockFileRecord);
      mockS3Send.mockResolvedValue({
        Body: null,
        ContentType: "application/pdf",
      });

      await expect(signedUrlService.downloadFileFromS3("file-123")).rejects.toThrow(
        "File content not found"
      );
    });

    it("should use default content type when not provided by S3", async () => {
      mockFileFindUnique.mockResolvedValue(mockFileRecord);
      mockS3Send.mockResolvedValue({
        Body: createMockS3Body("content"),
        ContentType: undefined,
        ContentLength: 7,
      });

      const result = await signedUrlService.downloadFileFromS3("file-123");

      expect(result.contentType).toBe("application/octet-stream");
    });

    it("should handle S3 download errors", async () => {
      mockFileFindUnique.mockResolvedValue(mockFileRecord);
      mockS3Send.mockRejectedValue(new Error("S3 download failed"));

      await expect(signedUrlService.downloadFileFromS3("file-123")).rejects.toThrow(
        "S3 download failed"
      );
    });
  });
});
