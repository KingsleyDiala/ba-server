import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Setup S3 mocks BEFORE importing the service
import {
  setupS3Mocks,
  mockS3Send,
  resetS3Mocks,
  mockS3Responses,
} from "../../../mocks/aws-s3.mock.js";

setupS3Mocks();

// Mock prisma
const mockFileCreate = jest.fn();
const mockFileFindUnique = jest.fn();
const mockFileFindMany = jest.fn();
const mockFileUpdate = jest.fn();
const mockFileDelete = jest.fn();

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    file: {
      create: mockFileCreate,
      findUnique: mockFileFindUnique,
      findMany: mockFileFindMany,
      update: mockFileUpdate,
      delete: mockFileDelete,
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
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
}));

// Mock service messages
jest.unstable_mockModule("../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    file: {
      noFileUploaded: () => "No file uploaded",
      noFilesProvided: () => "No files provided",
      noFileIdProvided: () => "No file ID provided",
      fileNotFound: () => "File not found",
    },
  },
}));

// Mock get-s3-file-url utility
jest.unstable_mockModule("../../../../src/utils/get-s3-file-url.js", () => ({
  __esModule: true,
  getS3FileUrl: jest.fn(({ bucket, region, fileName }: { bucket: string; region: string; fileName: string }) =>
    `https://${bucket}.s3.${region}.amazonaws.com/${fileName}`
  ),
}));

describe("File Upload Service", () => {
  let fileUploadService: typeof import("../../../../src/services/db/fahrschule/file-upload-service.js");

  beforeAll(async () => {
    fileUploadService = await import("../../../../src/services/db/fahrschule/file-upload-service.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
    resetS3Mocks();
    mockS3Send.mockResolvedValue(mockS3Responses.putObject());
  });

  describe("uploadFileService", () => {
    const mockFile = {
      name: "test-document.pdf",
      data: Buffer.from("PDF content here"),
      mimetype: "application/pdf",
      size: 1024,
    };

    const mockCreatedFile = {
      id: "file-123",
      bucket: "mock-bucket",
      file_name: expect.any(String),
      original_name: "test-document.pdf",
      size: 1024,
      type: "application/pdf",
      url: expect.any(String),
      created_at: new Date(),
      students: [],
      instructors: [],
      users: [],
      feat_images: [],
    };

    it("should upload a file successfully", async () => {
      mockFileCreate.mockResolvedValue(mockCreatedFile);

      const result = await fileUploadService.uploadFileService({ file: mockFile });

      expect(mockS3Send).toHaveBeenCalled();
      expect(mockFileCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          bucket: "mock-bucket",
          original_name: "test-document.pdf",
          size: 1024,
          type: "application/pdf",
        }),
        include: expect.any(Object),
      });
      expect(result.fileRecord).toBeDefined();
    });

    it("should use custom bucket and region", async () => {
      mockFileCreate.mockResolvedValue(mockCreatedFile);

      await fileUploadService.uploadFileService({
        file: mockFile,
        bucket: "custom-bucket",
        region: "eu-west-1",
      });

      expect(mockFileCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            bucket: "custom-bucket",
          }),
        })
      );
    });

    it("should throw BadRequestError when file is not provided", async () => {
      await expect(
        fileUploadService.uploadFileService({ file: null as any })
      ).rejects.toThrow("No file uploaded");
    });

    it("should handle S3 upload errors", async () => {
      mockS3Send.mockRejectedValue(new Error("S3 upload failed"));

      await expect(
        fileUploadService.uploadFileService({ file: mockFile })
      ).rejects.toThrow("S3 upload failed");
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        file: {
          create: jest.fn().mockResolvedValue(mockCreatedFile),
        },
      };

      await fileUploadService.uploadFileService({
        file: mockFile,
        tx: mockTx as any,
      });

      expect(mockTx.file.create).toHaveBeenCalled();
      expect(mockFileCreate).not.toHaveBeenCalled();
    });
  });

  describe("updateFileService", () => {
    const mockFile = {
      name: "updated-document.pdf",
      data: Buffer.from("Updated PDF content"),
      mimetype: "application/pdf",
      size: 2048,
    };

    const existingFileRecord = {
      id: "file-123",
      bucket: "mock-bucket",
      file_name: "existing-file.pdf",
      original_name: "old-document.pdf",
      size: 1024,
      type: "application/pdf",
    };

    it("should update an existing file", async () => {
      mockFileFindUnique.mockResolvedValue(existingFileRecord);
      mockFileUpdate.mockResolvedValue({ ...existingFileRecord, ...mockFile });

      const result = await fileUploadService.updateFileService({
        fileId: "file-123",
        file: mockFile,
      });

      expect(mockFileFindUnique).toHaveBeenCalledWith({ where: { id: "file-123" } });
      expect(mockS3Send).toHaveBeenCalled();
      expect(mockFileUpdate).toHaveBeenCalled();
      expect(result.fileRecord).toBeDefined();
    });

    it("should throw BadRequestError when file is not provided", async () => {
      await expect(
        fileUploadService.updateFileService({ fileId: "file-123", file: null as any })
      ).rejects.toThrow("No file uploaded");
    });

    it("should throw BadRequestError when existing file not found", async () => {
      mockFileFindUnique.mockResolvedValue(null);

      await expect(
        fileUploadService.updateFileService({ fileId: "file-123", file: mockFile })
      ).rejects.toThrow("File not found");
    });
  });

  describe("uploadMultipleFilesService", () => {
    const mockFiles = [
      {
        name: "document1.pdf",
        data: Buffer.from("PDF 1 content"),
        mimetype: "application/pdf",
        size: 1024,
      },
      {
        name: "document2.pdf",
        data: Buffer.from("PDF 2 content"),
        mimetype: "application/pdf",
        size: 2048,
      },
    ];

    it("should upload multiple files", async () => {
      mockFileCreate.mockResolvedValue({
        id: "file-123",
        bucket: "mock-bucket",
        file_name: "test-file.pdf",
        original_name: "document.pdf",
        size: 1024,
        type: "application/pdf",
      });

      const result = await fileUploadService.uploadMultipleFilesService({
        files: mockFiles,
      });

      expect(mockS3Send).toHaveBeenCalledTimes(2);
      expect(mockFileCreate).toHaveBeenCalledTimes(2);
      expect(result).toHaveLength(2);
    });

    it("should throw BadRequestError when files array is empty", async () => {
      await expect(
        fileUploadService.uploadMultipleFilesService({ files: [] })
      ).rejects.toThrow("No files provided");
    });

    it("should throw BadRequestError when files is undefined", async () => {
      await expect(
        fileUploadService.uploadMultipleFilesService({ files: undefined as any })
      ).rejects.toThrow("No files provided");
    });
  });

  describe("getFileService", () => {
    const mockFileRecord = {
      id: "file-123",
      bucket: "mock-bucket",
      file_name: "test-file.pdf",
      original_name: "document.pdf",
      size: 1024,
      type: "application/pdf",
    };

    it("should get a file by ID", async () => {
      mockFileFindUnique.mockResolvedValue(mockFileRecord);

      const result = await fileUploadService.getFileService("file-123");

      expect(mockFileFindUnique).toHaveBeenCalledWith({
        where: { id: "file-123", bucket: { equals: "mock-bucket" } },
        include: expect.any(Object),
      });
      expect(result.fileRecord).toEqual(mockFileRecord);
    });

    it("should throw BadRequestError when file ID is not provided", async () => {
      await expect(
        fileUploadService.getFileService("")
      ).rejects.toThrow("No file ID provided");
    });

    it("should throw BadRequestError when file not found", async () => {
      mockFileFindUnique.mockResolvedValue(null);

      await expect(
        fileUploadService.getFileService("non-existent")
      ).rejects.toThrow("File not found");
    });
  });

  describe("listFilesService", () => {
    const mockFiles = [
      { id: "file-1", bucket: "mock-bucket", file_name: "file1.pdf" },
      { id: "file-2", bucket: "mock-bucket", file_name: "file2.pdf" },
    ];

    it("should list all files", async () => {
      mockFileFindMany.mockResolvedValue(mockFiles);

      const result = await fileUploadService.listFilesService();

      expect(mockFileFindMany).toHaveBeenCalledWith({
        where: { bucket: { equals: "mock-bucket" } },
        take: undefined,
        include: expect.any(Object),
        orderBy: { created_at: "desc" },
      });
      expect(result).toHaveLength(2);
    });

    it("should filter by file type", async () => {
      mockFileFindMany.mockResolvedValue(mockFiles);

      await fileUploadService.listFilesService({ type: "application/pdf" });

      expect(mockFileFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            type: "application/pdf",
          }),
        })
      );
    });

    it("should filter by date range", async () => {
      mockFileFindMany.mockResolvedValue(mockFiles);
      const fromDate = new Date("2024-01-01");
      const toDate = new Date("2024-12-31");

      await fileUploadService.listFilesService({
        created_at_from: fromDate,
        created_at_to: toDate,
      });

      expect(mockFileFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            created_at: {
              gte: fromDate,
              lte: toDate,
            },
          }),
        })
      );
    });

    it("should filter by size range", async () => {
      mockFileFindMany.mockResolvedValue(mockFiles);

      await fileUploadService.listFilesService({
        size_min: 1024,
        size_max: 10240,
      });

      expect(mockFileFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            size: {
              gte: 1024,
              lte: 10240,
            },
          }),
        })
      );
    });

    it("should apply limit", async () => {
      mockFileFindMany.mockResolvedValue(mockFiles);

      await fileUploadService.listFilesService({ limit: 10 });

      expect(mockFileFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 10,
        })
      );
    });
  });

  describe("deleteFileService", () => {
    const mockFileRecord = {
      id: "file-123",
      bucket: "mock-bucket",
      file_name: "test-file.pdf",
      original_name: "document.pdf",
      size: 1024,
      type: "application/pdf",
    };

    it("should delete a file successfully", async () => {
      mockFileFindUnique.mockResolvedValue(mockFileRecord);
      mockS3Send.mockResolvedValue(mockS3Responses.deleteObject());
      mockFileDelete.mockResolvedValue(mockFileRecord);

      const result = await fileUploadService.deleteFileService("file-123");

      expect(mockFileFindUnique).toHaveBeenCalledWith({ where: { id: "file-123" } });
      expect(mockS3Send).toHaveBeenCalled();
      expect(mockFileDelete).toHaveBeenCalledWith({ where: { id: "file-123" } });
      expect(result.fileRecord).toEqual(mockFileRecord);
    });

    it("should throw BadRequestError when file ID is not provided", async () => {
      await expect(
        fileUploadService.deleteFileService("")
      ).rejects.toThrow("No file ID provided");
    });

    it("should throw BadRequestError when file not found", async () => {
      mockFileFindUnique.mockResolvedValue(null);

      await expect(
        fileUploadService.deleteFileService("non-existent")
      ).rejects.toThrow("File not found");
    });

    it("should handle S3 deletion errors", async () => {
      mockFileFindUnique.mockResolvedValue(mockFileRecord);
      mockS3Send.mockRejectedValue(new Error("S3 deletion failed"));

      await expect(
        fileUploadService.deleteFileService("file-123")
      ).rejects.toThrow("S3 deletion failed");
    });
  });
});
