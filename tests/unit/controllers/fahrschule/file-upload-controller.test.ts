import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import type { Request, Response, NextFunction } from "express";

// ============================================================================
// File Upload Controller Tests
// Tests for file upload, update, get, list, and delete operations
// ============================================================================

// Silence console output during tests
const originalWarn = console.warn;
const originalError = console.error;
beforeAll(() => {
  console.warn = jest.fn();
  console.error = jest.fn();
});
afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
});

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock the file upload service
const mockUploadFileService = jest.fn();
const mockUpdateFileService = jest.fn();
const mockUploadMultipleFilesService = jest.fn();
const mockGetFileService = jest.fn();
const mockListFilesService = jest.fn();
const mockDeleteFileService = jest.fn();

jest.unstable_mockModule("../../../../src/services/db/fahrschule/file-upload-service.js", () => ({
  __esModule: true,
  uploadFileService: mockUploadFileService,
  updateFileService: mockUpdateFileService,
  uploadMultipleFilesService: mockUploadMultipleFilesService,
  getFileService: mockGetFileService,
  listFilesService: mockListFilesService,
  deleteFileService: mockDeleteFileService,
}));

// Mock signed URL service
const mockGetFileSignedUrl = jest.fn();
jest.unstable_mockModule("../../../../src/services/files/signedUrlService.js", () => ({
  __esModule: true,
  getFileSignedUrl: mockGetFileSignedUrl,
}));

// Mock response translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn().mockReturnValue("de"),
  createResponseMessages: jest.fn().mockReturnValue({
    error: {
      file: {
        noFileUploaded: () => "No file uploaded",
      },
    },
  }),
}));

// Mock app error
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode: number;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
      this.statusCode = 400;
    }
  },
}));

// Helper to create mock request/response
function createMockReqRes(
  overrides: {
    params?: Record<string, string>;
    query?: Record<string, any>;
    body?: Record<string, any>;
    files?: Record<string, any>;
  } = {}
) {
  const req = {
    params: overrides.params || {},
    query: overrides.query || {},
    body: overrides.body || {},
    files: overrides.files,
    headers: { "accept-language": "de" },
  } as unknown as Request;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

describe("File Upload Controller", () => {
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    controller = await import(
      "../../../../src/controllers/fahrschule/file-upload-controller.js"
    );
  });

  // ==========================================================================
  // getSignedFileUrlController Tests
  // ==========================================================================

  describe("getSignedFileUrlController", () => {
    it("should return signed URL with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { fileId: "file-1" },
      });

      const mockUrl = "https://s3.amazonaws.com/bucket/file-1?signature=abc123";
      mockGetFileSignedUrl.mockResolvedValue(mockUrl);

      await controller.getSignedFileUrlController(req, res, next);

      expect(mockGetFileSignedUrl).toHaveBeenCalledWith("file-1", 60);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({ url: mockUrl });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { fileId: "non-existent" },
      });

      const error = new Error("File not found");
      mockGetFileSignedUrl.mockRejectedValue(error);

      await controller.getSignedFileUrlController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // uploadFileController Tests
  // ==========================================================================

  describe("uploadFileController", () => {
    it("should upload single file successfully", async () => {
      const mockFile = {
        name: "document.pdf",
        data: Buffer.from("fake-file-content"),
        mimetype: "application/pdf",
        size: 12345,
      };

      const { req, res, next } = createMockReqRes({
        files: { file: mockFile },
      });

      const mockFileRecord = {
        id: "file-1",
        file_name: "document.pdf",
        original_name: "document.pdf",
        bucket: "test-bucket",
        type: "application/pdf",
        size: 12345,
      };

      mockUploadFileService.mockResolvedValue({ fileRecord: mockFileRecord });

      await controller.uploadFileController(req, res, next);

      expect(mockUploadFileService).toHaveBeenCalledWith({
        file: {
          name: "document.pdf",
          data: expect.any(Buffer),
          mimetype: "application/pdf",
          size: 12345,
        },
      });
      expect(res.json).toHaveBeenCalledWith({ fileRecord: mockFileRecord });
    });

    it("should upload multiple files successfully", async () => {
      const mockFiles = [
        {
          name: "document1.pdf",
          data: Buffer.from("content1"),
          mimetype: "application/pdf",
          size: 1000,
        },
        {
          name: "document2.pdf",
          data: Buffer.from("content2"),
          mimetype: "application/pdf",
          size: 2000,
        },
      ];

      const { req, res, next } = createMockReqRes({
        files: { file: mockFiles },
      });

      const mockResults = [
        { id: "file-1", file_name: "document1.pdf" },
        { id: "file-2", file_name: "document2.pdf" },
      ];

      mockUploadMultipleFilesService.mockResolvedValue(mockResults);

      await controller.uploadFileController(req, res, next);

      expect(mockUploadMultipleFilesService).toHaveBeenCalledWith({
        files: expect.arrayContaining([
          expect.objectContaining({ name: "document1.pdf" }),
          expect.objectContaining({ name: "document2.pdf" }),
        ]),
      });
      expect(res.json).toHaveBeenCalledWith({ files: mockResults });
    });

    it("should return 400 when no file is uploaded", async () => {
      const { req, res, next } = createMockReqRes({
        files: undefined,
      });

      await controller.uploadFileController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ error: expect.any(String) });
    });

    it("should return 400 when files object is empty", async () => {
      const { req, res, next } = createMockReqRes({
        files: {},
      });

      await controller.uploadFileController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should call next with error when upload service throws", async () => {
      const mockFile = {
        name: "document.pdf",
        data: Buffer.from("content"),
        mimetype: "application/pdf",
        size: 1000,
      };

      const { req, res, next } = createMockReqRes({
        files: { file: mockFile },
      });

      const error = new Error("S3 upload failed");
      mockUploadFileService.mockRejectedValue(error);

      await controller.uploadFileController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // updateFileController Tests
  // ==========================================================================

  describe("updateFileController", () => {
    it("should update file successfully", async () => {
      const mockFile = {
        name: "updated-document.pdf",
        data: Buffer.from("updated-content"),
        mimetype: "application/pdf",
        size: 5000,
      };

      const { req, res, next } = createMockReqRes({
        params: { fileId: "file-1" },
        files: { file: mockFile },
      });

      const mockFileRecord = {
        id: "file-1",
        file_name: "updated-document.pdf",
        original_name: "updated-document.pdf",
        size: 5000,
      };

      mockUpdateFileService.mockResolvedValue({ fileRecord: mockFileRecord });

      await controller.updateFileController(req, res, next);

      expect(mockUpdateFileService).toHaveBeenCalledWith({
        fileId: "file-1",
        file: {
          name: "updated-document.pdf",
          data: expect.any(Buffer),
          mimetype: "application/pdf",
          size: 5000,
        },
      });
      expect(res.json).toHaveBeenCalledWith({ fileRecord: mockFileRecord });
    });

    it("should return 400 when no file is uploaded for update", async () => {
      const { req, res, next } = createMockReqRes({
        params: { fileId: "file-1" },
        files: undefined,
      });

      await controller.updateFileController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ error: expect.any(String) });
    });

    it("should call next with error when update service throws", async () => {
      const mockFile = {
        name: "document.pdf",
        data: Buffer.from("content"),
        mimetype: "application/pdf",
        size: 1000,
      };

      const { req, res, next } = createMockReqRes({
        params: { fileId: "file-1" },
        files: { file: mockFile },
      });

      const error = new Error("File not found");
      mockUpdateFileService.mockRejectedValue(error);

      await controller.updateFileController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // getFileController Tests
  // ==========================================================================

  describe("getFileController", () => {
    it("should return file record with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { fileId: "file-1" },
      });

      const mockFileRecord = {
        id: "file-1",
        file_name: "document.pdf",
        original_name: "document.pdf",
        bucket: "test-bucket",
        type: "application/pdf",
        size: 12345,
        created_at: new Date(),
      };

      mockGetFileService.mockResolvedValue({ fileRecord: mockFileRecord });

      await controller.getFileController(req, res, next);

      expect(mockGetFileService).toHaveBeenCalledWith("file-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({ fileRecord: mockFileRecord });
    });

    it("should call next with error when file not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { fileId: "non-existent" },
      });

      const error = new Error("File not found");
      mockGetFileService.mockRejectedValue(error);

      await controller.getFileController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // listFilesController Tests
  // ==========================================================================

  describe("listFilesController", () => {
    it("should return list of files with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        query: {},
      });

      const mockFiles = [
        { id: "file-1", file_name: "doc1.pdf" },
        { id: "file-2", file_name: "doc2.pdf" },
      ];

      mockListFilesService.mockResolvedValue(mockFiles);

      await controller.listFilesController(req, res, next);

      expect(mockListFilesService).toHaveBeenCalledWith({
        id: undefined,
        bucket: undefined,
        file_name: undefined,
        original_name: undefined,
        type: undefined,
        created_at_from: undefined,
        created_at_to: undefined,
        size_min: undefined,
        size_max: undefined,
        limit: undefined,
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({ files: mockFiles });
    });

    it("should handle filter parameters", async () => {
      const { req, res, next } = createMockReqRes({
        query: {
          id: "file-1",
          bucket: "test-bucket",
          file_name: "document.pdf",
          original_name: "original.pdf",
          type: "application/pdf",
          created_at_from: "2025-01-01",
          created_at_to: "2025-01-31",
          size_min: "1000",
          size_max: "10000",
          limit: "50",
        },
      });

      mockListFilesService.mockResolvedValue([]);

      await controller.listFilesController(req, res, next);

      expect(mockListFilesService).toHaveBeenCalledWith({
        id: "file-1",
        bucket: "test-bucket",
        file_name: "document.pdf",
        original_name: "original.pdf",
        type: "application/pdf",
        created_at_from: expect.any(Date),
        created_at_to: expect.any(Date),
        size_min: 1000,
        size_max: 10000,
        limit: 50,
      });
    });

    it("should return empty array when no files match", async () => {
      const { req, res, next } = createMockReqRes({
        query: { type: "non-existent-type" },
      });

      mockListFilesService.mockResolvedValue([]);

      await controller.listFilesController(req, res, next);

      expect(res.json).toHaveBeenCalledWith({ files: [] });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        query: {},
      });

      const error = new Error("Database error");
      mockListFilesService.mockRejectedValue(error);

      await controller.listFilesController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // deleteFileController Tests
  // ==========================================================================

  describe("deleteFileController", () => {
    it("should delete single file from params", async () => {
      const { req, res, next } = createMockReqRes({
        params: { fileId: "file-1" },
        body: {},
      });

      const mockFileRecord = { id: "file-1", deleted_at: new Date() };
      mockDeleteFileService.mockResolvedValue({ fileRecord: mockFileRecord });

      await controller.deleteFileController(req, res, next);

      expect(mockDeleteFileService).toHaveBeenCalledWith("file-1");
      expect(res.status).toHaveBeenCalledWith(204);
      expect(res.json).toHaveBeenCalledWith({ deletedFiles: [mockFileRecord] });
    });

    it("should delete multiple files from body", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
        body: { fileIds: ["file-1", "file-2", "file-3"] },
      });

      const mockFile1 = { id: "file-1", deleted_at: new Date() };
      const mockFile2 = { id: "file-2", deleted_at: new Date() };
      const mockFile3 = { id: "file-3", deleted_at: new Date() };

      mockDeleteFileService
        .mockResolvedValueOnce({ fileRecord: mockFile1 })
        .mockResolvedValueOnce({ fileRecord: mockFile2 })
        .mockResolvedValueOnce({ fileRecord: mockFile3 });

      await controller.deleteFileController(req, res, next);

      expect(mockDeleteFileService).toHaveBeenCalledTimes(3);
      expect(mockDeleteFileService).toHaveBeenCalledWith("file-1");
      expect(mockDeleteFileService).toHaveBeenCalledWith("file-2");
      expect(mockDeleteFileService).toHaveBeenCalledWith("file-3");
      expect(res.status).toHaveBeenCalledWith(204);
      expect(res.json).toHaveBeenCalledWith({
        deletedFiles: [mockFile1, mockFile2, mockFile3],
      });
    });

    it("should return error when no file ids provided", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
        body: {},
      });

      // Will throw BadRequestError
      await controller.deleteFileController(req, res, next).catch(() => {});

      expect(mockDeleteFileService).not.toHaveBeenCalled();
    });

    it("should return error when fileIds array is empty", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
        body: { fileIds: [] },
      });

      // Will throw BadRequestError
      await controller.deleteFileController(req, res, next).catch(() => {});

      expect(mockDeleteFileService).not.toHaveBeenCalled();
    });

    it("should call next with error when delete service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { fileId: "file-1" },
        body: {},
      });

      const error = new Error("File not found");
      mockDeleteFileService.mockRejectedValue(error);

      await controller.deleteFileController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
