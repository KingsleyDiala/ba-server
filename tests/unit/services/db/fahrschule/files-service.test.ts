/**
 * Files Service Unit Tests
 *
 * Tests for file operations with S3:
 * - Upload single file
 * - Update file
 * - Upload multiple files
 * - Get file
 * - List files with filters
 * - Delete file
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { appErrorMock } from "../../../../helpers/app-error.mock.js";

// Mock app errors
jest.unstable_mockModule("@/middleware/appError.js", () => appErrorMock);

// Mock service translation helper
jest.unstable_mockModule("@/utils/service-translation-helper.js", () => ({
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

// Mock env config
jest.unstable_mockModule("@/config/env.js", () => ({
  __esModule: true,
  env: {
    AWS_REGION: "eu-central-1",
    AWS_ACCESS_KEY_ID: "mock-access-key",
    AWS_SECRET_ACCESS_KEY: "mock-secret-key",
    AWS_S3_BUCKET_NAME: "test-bucket",
  },
}));

// Mock S3 utils
jest.unstable_mockModule("@/utils/get-s3-file-url.js", () => ({
  __esModule: true,
  getS3FileUrl: jest.fn(({ bucket, region, fileName }) =>
    `https://${bucket}.s3.${region}.amazonaws.com/${fileName}`
  ),
}));

// Mock AWS S3 client
const mockSend = jest.fn();

jest.unstable_mockModule("@aws-sdk/client-s3", () => ({
  __esModule: true,
  S3Client: jest.fn().mockImplementation(() => ({
    send: mockSend,
  })),
  PutObjectCommand: jest.fn().mockImplementation((params) => ({ type: "PutObject", params })),
  DeleteObjectCommand: jest.fn().mockImplementation((params) => ({ type: "DeleteObject", params })),
}));

// Mock Prisma client
const mockFileCreate = jest.fn();
const mockFileUpdate = jest.fn();
const mockFileFindUnique = jest.fn();
const mockFileFindMany = jest.fn();
const mockFileDelete = jest.fn();

jest.unstable_mockModule("@/prismaClient.js", () => ({
  __esModule: true,
  default: {
    file: {
      create: mockFileCreate,
      update: mockFileUpdate,
      findUnique: mockFileFindUnique,
      findMany: mockFileFindMany,
      delete: mockFileDelete,
    },
  },
}));

describe("Files Service Tests", () => {
  let uploadFileService: typeof import("../../../../../src/services/db/fahrschule/files-service.js").uploadFileService;
  let updateFileService: typeof import("../../../../../src/services/db/fahrschule/files-service.js").updateFileService;
  let uploadMultipleFilesService: typeof import("../../../../../src/services/db/fahrschule/files-service.js").uploadMultipleFilesService;
  let getFileService: typeof import("../../../../../src/services/db/fahrschule/files-service.js").getFileService;
  let listFilesService: typeof import("../../../../../src/services/db/fahrschule/files-service.js").listFilesService;
  let deleteFileService: typeof import("../../../../../src/services/db/fahrschule/files-service.js").deleteFileService;

  const mockFile = {
    name: "test-document.pdf",
    data: Buffer.from("test file content"),
    mimetype: "application/pdf",
    size: 1024,
  };

  const mockFileRecord = {
    id: "file-123",
    bucket: "test-bucket",
    file_name: "1234567890-test-document.pdf",
    original_name: "test-document.pdf",
    size: 1024,
    type: "application/pdf",
    url: "https://test-bucket.s3.eu-central-1.amazonaws.com/1234567890-test-document.pdf",
    created_at: new Date(),
    updated_at: new Date(),
    students: [],
    instructors: [],
    users: [],
    feat_images: [],
  };

  beforeAll(async () => {
    const module = await import("../../../../../src/services/db/fahrschule/files-service.js");
    uploadFileService = module.uploadFileService;
    updateFileService = module.updateFileService;
    uploadMultipleFilesService = module.uploadMultipleFilesService;
    getFileService = module.getFileService;
    listFilesService = module.listFilesService;
    deleteFileService = module.deleteFileService;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockSend.mockResolvedValue({});
  });

  describe("uploadFileService", () => {
    it("should upload a file to S3 and create database record", async () => {
      mockFileCreate.mockResolvedValue(mockFileRecord);

      const result = await uploadFileService({ file: mockFile });

      expect(mockSend).toHaveBeenCalled();
      expect(mockFileCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            bucket: "test-bucket",
            original_name: "test-document.pdf",
            size: 1024,
            type: "application/pdf",
          }),
        })
      );
      expect(result.fileRecord).toEqual(mockFileRecord);
    });

    it("should throw BadRequestError when no file provided", async () => {
      await expect(uploadFileService({ file: null as any })).rejects.toThrow(
        "No file uploaded"
      );
    });

    it("should use custom bucket and region", async () => {
      mockFileCreate.mockResolvedValue(mockFileRecord);

      await uploadFileService({
        file: mockFile,
        bucket: "custom-bucket",
        region: "us-west-2",
      });

      expect(mockFileCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            bucket: "custom-bucket",
          }),
        })
      );
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        file: {
          create: jest.fn().mockResolvedValue(mockFileRecord),
        },
      };

      await uploadFileService({ file: mockFile, tx: mockTx as any });

      expect(mockTx.file.create).toHaveBeenCalled();
      expect(mockFileCreate).not.toHaveBeenCalled();
    });
  });

  describe("updateFileService", () => {
    it("should update an existing file in S3 and database", async () => {
      mockFileFindUnique.mockResolvedValue(mockFileRecord);
      mockFileUpdate.mockResolvedValue({
        ...mockFileRecord,
        original_name: "updated-document.pdf",
      });

      const result = await updateFileService({
        fileId: "file-123",
        file: { ...mockFile, name: "updated-document.pdf" },
      });

      expect(mockFileFindUnique).toHaveBeenCalledWith({
        where: { id: "file-123" },
      });
      expect(mockSend).toHaveBeenCalled();
      expect(mockFileUpdate).toHaveBeenCalled();
      expect(result.fileRecord.original_name).toBe("updated-document.pdf");
    });

    it("should throw BadRequestError when no file provided", async () => {
      await expect(
        updateFileService({ fileId: "file-123", file: null as any })
      ).rejects.toThrow("No file uploaded");
    });

    it("should throw BadRequestError when file not found", async () => {
      mockFileFindUnique.mockResolvedValue(null);

      await expect(
        updateFileService({ fileId: "non-existent", file: mockFile })
      ).rejects.toThrow("File not found");
    });
  });

  describe("uploadMultipleFilesService", () => {
    const mockFiles = [
      { name: "file1.pdf", data: Buffer.from("content1"), mimetype: "application/pdf", size: 100 },
      { name: "file2.pdf", data: Buffer.from("content2"), mimetype: "application/pdf", size: 200 },
    ];

    it("should upload multiple files", async () => {
      mockFileCreate
        .mockResolvedValueOnce({ ...mockFileRecord, id: "file-1", original_name: "file1.pdf" })
        .mockResolvedValueOnce({ ...mockFileRecord, id: "file-2", original_name: "file2.pdf" });

      const result = await uploadMultipleFilesService({ files: mockFiles });

      expect(mockSend).toHaveBeenCalledTimes(2);
      expect(mockFileCreate).toHaveBeenCalledTimes(2);
      expect(result).toHaveLength(2);
      expect(result[0].fileRecord.original_name).toBe("file1.pdf");
      expect(result[1].fileRecord.original_name).toBe("file2.pdf");
    });

    it("should throw BadRequestError when no files provided", async () => {
      await expect(
        uploadMultipleFilesService({ files: [] })
      ).rejects.toThrow("No files provided");
    });

    it("should throw BadRequestError when files is null", async () => {
      await expect(
        uploadMultipleFilesService({ files: null as any })
      ).rejects.toThrow("No files provided");
    });
  });

  describe("getFileService", () => {
    it("should return a file record by ID", async () => {
      mockFileFindUnique.mockResolvedValue(mockFileRecord);

      const result = await getFileService("file-123");

      expect(mockFileFindUnique).toHaveBeenCalledWith({
        where: { id: "file-123", bucket: { equals: "test-bucket" } },
        include: expect.any(Object),
      });
      expect(result.fileRecord).toEqual(mockFileRecord);
    });

    it("should throw BadRequestError when no file ID provided", async () => {
      await expect(getFileService("")).rejects.toThrow(
        "No file ID provided"
      );
    });

    it("should throw BadRequestError when file not found", async () => {
      mockFileFindUnique.mockResolvedValue(null);

      await expect(getFileService("non-existent")).rejects.toThrow(
        "File not found"
      );
    });
  });

  describe("listFilesService", () => {
    const mockFilesList = [
      { ...mockFileRecord, id: "file-1" },
      { ...mockFileRecord, id: "file-2" },
    ];

    it("should return all files with default filters", async () => {
      mockFileFindMany.mockResolvedValue(mockFilesList);

      const result = await listFilesService();

      expect(mockFileFindMany).toHaveBeenCalledWith({
        where: { bucket: { equals: "test-bucket" } },
        take: undefined,
        include: expect.any(Object),
        orderBy: { created_at: "desc" },
      });
      expect(result).toHaveLength(2);
    });

    it("should filter by file type", async () => {
      mockFileFindMany.mockResolvedValue(mockFilesList);

      await listFilesService({ type: "application/pdf" });

      expect(mockFileFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            type: "application/pdf",
          }),
        })
      );
    });

    it("should filter by date range", async () => {
      mockFileFindMany.mockResolvedValue(mockFilesList);
      const fromDate = new Date("2024-01-01");
      const toDate = new Date("2024-12-31");

      await listFilesService({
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
      mockFileFindMany.mockResolvedValue(mockFilesList);

      await listFilesService({
        size_min: 100,
        size_max: 1000,
      });

      expect(mockFileFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            size: {
              gte: 100,
              lte: 1000,
            },
          }),
        })
      );
    });

    it("should apply limit when provided", async () => {
      mockFileFindMany.mockResolvedValue([mockFilesList[0]]);

      await listFilesService({ limit: 1 });

      expect(mockFileFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 1,
        })
      );
    });
  });

  describe("deleteFileService", () => {
    it("should delete file from S3 and database", async () => {
      mockFileFindUnique.mockResolvedValue(mockFileRecord);
      mockFileDelete.mockResolvedValue(mockFileRecord);

      const result = await deleteFileService("file-123");

      expect(mockFileFindUnique).toHaveBeenCalledWith({
        where: { id: "file-123" },
      });
      expect(mockSend).toHaveBeenCalled();
      expect(mockFileDelete).toHaveBeenCalledWith({
        where: { id: "file-123" },
      });
      expect(result.fileRecord).toEqual(mockFileRecord);
    });

    it("should throw BadRequestError when no file ID provided", async () => {
      await expect(deleteFileService("")).rejects.toThrow(
        "No file ID provided"
      );
    });

    it("should throw BadRequestError when file not found", async () => {
      mockFileFindUnique.mockResolvedValue(null);

      await expect(deleteFileService("non-existent")).rejects.toThrow(
        "File not found"
      );
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        file: {
          findUnique: jest.fn().mockResolvedValue(mockFileRecord),
          delete: jest.fn().mockResolvedValue(mockFileRecord),
        },
      };

      await deleteFileService("file-123", mockTx as any);

      expect(mockTx.file.findUnique).toHaveBeenCalled();
      expect(mockTx.file.delete).toHaveBeenCalled();
    });
  });
});
