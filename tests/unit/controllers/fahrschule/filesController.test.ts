import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import type { Request, Response, NextFunction } from "express";
import { Readable } from "stream";

// Silence console.warn and console.error during tests
const originalWarn = console.warn;
const originalError = console.error;
const originalLog = console.log;
beforeAll(() => {
  console.warn = jest.fn();
  console.error = jest.fn();
  console.log = jest.fn();
});
afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
  console.log = originalLog;
});

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock the files service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/files-service.js", () => ({
  __esModule: true,
  uploadFileService: jest.fn() as jest.Mock<any>,
  updateFileService: jest.fn() as jest.Mock<any>,
  uploadMultipleFilesService: jest.fn() as jest.Mock<any>,
  getFileService: jest.fn() as jest.Mock<any>,
  listFilesService: jest.fn() as jest.Mock<any>,
  deleteFileService: jest.fn() as jest.Mock<any>,
}));

// Mock signed URL service
jest.unstable_mockModule("../../../../src/services/files/signedUrlService.js", () => ({
  __esModule: true,
  getFileSignedUrl: jest.fn() as jest.Mock<any>,
  downloadFileFromS3: jest.fn() as jest.Mock<any>,
}));

// Mock response translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn().mockReturnValue("de"),
  createResponseMessages: jest.fn().mockReturnValue({
    file: {
      fileUploaded: () => "Datei hochgeladen",
      filesUploaded: () => "Dateien hochgeladen",
      fileUpdated: () => "Datei aktualisiert",
      fileRetrieved: () => "Datei abgerufen",
      filesRetrieved: () => "Dateien abgerufen",
      fileDeleted: () => "Datei gelöscht",
      filesDeleted: () => "Dateien gelöscht",
    },
    error: {
      file: {
        noFileUploaded: () => "Keine Datei hochgeladen",
      },
    },
  }),
}));

// Mock env config
jest.unstable_mockModule("../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    AWS_S3_BUCKET_NAME: "test-public-bucket",
    AWS_S3_PRIVATE_BUCKET_NAME: "test-private-bucket",
  },
}));

// Mock BadRequestError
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

// Helper to create mock request/response
function createMockReqRes(
  overrides: {
    params?: Record<string, string>;
    query?: Record<string, string>;
    body?: Record<string, any>;
    files?: Record<string, any>;
  } = {}
) {
  const req = {
    params: overrides.params || {},
    query: overrides.query || {},
    body: overrides.body || {},
    files: overrides.files || {},
    ip: "127.0.0.1",
    get: jest.fn().mockReturnValue("test-user-agent"),
    headers: { "accept-language": "de" },
  } as unknown as Request;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    send: jest.fn().mockReturnThis(),
    setHeader: jest.fn().mockReturnThis(),
    headersSent: false,
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

// ============================================================================
// Files Controller Tests
// ============================================================================

describe("Files Controller", () => {
  let filesService: any;
  let signedUrlService: any;
  let controller: any;

  const mockFileRecord = {
    id: "file-1",
    file_name: "test-file-123.pdf",
    original_name: "document.pdf",
    bucket: "test-public-bucket",
    type: "application/pdf",
    size: 1024,
    created_at: new Date("2025-01-15T10:00:00Z"),
    updated_at: new Date("2025-01-15T10:00:00Z"),
  };

  const mockUploadedFile = {
    name: "document.pdf",
    data: Buffer.from("test content"),
    mimetype: "application/pdf",
    size: 1024,
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    filesService = await import("../../../../src/services/db/fahrschule/files-service.js");
    signedUrlService = await import("../../../../src/services/files/signedUrlService.js");
    controller = await import("../../../../src/controllers/fahrschule/files-controller.js");
  });

  // ==========================================================================
  // GET /files/signed-url/:fileId
  // ==========================================================================

  describe("getSignedFileUrlController", () => {
    it("should return signed URL with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { fileId: "file-1" },
      });

      (signedUrlService.getFileSignedUrl as jest.Mock).mockResolvedValue(
        "https://s3.amazonaws.com/signed-url"
      );

      await controller.getSignedFileUrlController(req, res, next);

      expect(signedUrlService.getFileSignedUrl).toHaveBeenCalledWith("file-1", 600);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Signed URL generated successfully",
        data: {
          download_url: "https://s3.amazonaws.com/signed-url",
          expires_in: 3600,
        },
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { fileId: "non-existent" },
      });
      const error = new Error("File not found");

      (signedUrlService.getFileSignedUrl as jest.Mock).mockRejectedValue(error);

      await controller.getSignedFileUrlController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /files/download/:fileId
  // ==========================================================================

  describe("downloadFileController", () => {
    it("should stream file download with correct headers", async () => {
      const mockStream = new Readable({
        read() {
          this.push(Buffer.from("file content"));
          this.push(null);
        },
      });
      mockStream.on = jest.fn().mockReturnThis() as any;
      mockStream.pipe = jest.fn().mockReturnThis() as any;

      const { req, res, next } = createMockReqRes({
        params: { fileId: "file-1" },
      });

      (signedUrlService.downloadFileFromS3 as jest.Mock).mockResolvedValue({
        stream: mockStream,
        contentType: "application/pdf",
        contentLength: 1024,
        fileName: "document.pdf",
        fileRecord: mockFileRecord,
      });

      await controller.downloadFileController(req, res, next);

      expect(res.setHeader).toHaveBeenCalledWith(
        "Content-Disposition",
        'attachment; filename="document.pdf"'
      );
      expect(res.setHeader).toHaveBeenCalledWith("Content-Type", "application/pdf");
      expect(res.setHeader).toHaveBeenCalledWith("Cache-Control", "no-cache");
      expect(res.setHeader).toHaveBeenCalledWith("Content-Transfer-Encoding", "binary");
      expect(res.setHeader).toHaveBeenCalledWith("Content-Length", "1024");
      expect(mockStream.pipe).toHaveBeenCalledWith(res);
    });

    it("should call next with error when download fails", async () => {
      const { req, res, next } = createMockReqRes({
        params: { fileId: "non-existent" },
      });
      const error = new Error("File not found");

      (signedUrlService.downloadFileFromS3 as jest.Mock).mockRejectedValue(error);

      await controller.downloadFileController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // POST /files
  // ==========================================================================

  describe("uploadFileController", () => {
    it("should upload single file and return 201", async () => {
      const { req, res, next } = createMockReqRes({
        files: { file: mockUploadedFile },
        body: {},
      });

      (filesService.uploadFileService as jest.Mock).mockResolvedValue({
        fileRecord: mockFileRecord,
      });

      await controller.uploadFileController(req, res, next);

      expect(filesService.uploadFileService).toHaveBeenCalledWith({
        file: {
          name: "document.pdf",
          data: mockUploadedFile.data,
          mimetype: "application/pdf",
          size: 1024,
        },
        bucket: "test-public-bucket",
      });
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Datei hochgeladen",
        data: { file: mockFileRecord },
      });
    });

    it("should upload to private bucket when private flag is set", async () => {
      const { req, res, next } = createMockReqRes({
        files: { file: mockUploadedFile },
        body: { private: true },
      });

      (filesService.uploadFileService as jest.Mock).mockResolvedValue({
        fileRecord: mockFileRecord,
      });

      await controller.uploadFileController(req, res, next);

      expect(filesService.uploadFileService).toHaveBeenCalledWith(
        expect.objectContaining({
          bucket: "test-private-bucket",
        })
      );
    });

    it("should upload multiple files", async () => {
      const multipleFiles = [mockUploadedFile, { ...mockUploadedFile, name: "document2.pdf" }];
      const { req, res, next } = createMockReqRes({
        files: { file: multipleFiles },
        body: {},
      });

      (filesService.uploadMultipleFilesService as jest.Mock).mockResolvedValue([
        mockFileRecord,
        { ...mockFileRecord, id: "file-2" },
      ]);

      await controller.uploadFileController(req, res, next);

      expect(filesService.uploadMultipleFilesService).toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Dateien hochgeladen",
        data: expect.objectContaining({ files: expect.any(Array) }),
      });
    });

    it("should return 400 when no file uploaded", async () => {
      const { req, res, next } = createMockReqRes({
        files: {},
        body: {},
      });

      await controller.uploadFileController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: "Keine Datei hochgeladen",
        data: null,
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        files: { file: mockUploadedFile },
        body: {},
      });
      const error = new Error("Upload failed");

      (filesService.uploadFileService as jest.Mock).mockRejectedValue(error);

      await controller.uploadFileController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // PATCH /files/:fileId
  // ==========================================================================

  describe("updateFileController", () => {
    it("should update file and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        params: { fileId: "file-1" },
        files: { file: mockUploadedFile },
      });

      (filesService.updateFileService as jest.Mock).mockResolvedValue({
        fileRecord: mockFileRecord,
      });

      await controller.updateFileController(req, res, next);

      expect(filesService.updateFileService).toHaveBeenCalledWith({
        fileId: "file-1",
        file: {
          name: "document.pdf",
          data: mockUploadedFile.data,
          mimetype: "application/pdf",
          size: 1024,
        },
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Datei aktualisiert",
        data: { file: mockFileRecord },
      });
    });

    it("should return 400 when no file provided", async () => {
      const { req, res, next } = createMockReqRes({
        params: { fileId: "file-1" },
        files: {},
      });

      await controller.updateFileController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: "Keine Datei hochgeladen",
        data: null,
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { fileId: "file-1" },
        files: { file: mockUploadedFile },
      });
      const error = new Error("Update failed");

      (filesService.updateFileService as jest.Mock).mockRejectedValue(error);

      await controller.updateFileController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /files/:fileId
  // ==========================================================================

  describe("getFileController", () => {
    it("should return file record with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { fileId: "file-1" },
      });

      (filesService.getFileService as jest.Mock).mockResolvedValue({
        fileRecord: mockFileRecord,
      });

      await controller.getFileController(req, res, next);

      expect(filesService.getFileService).toHaveBeenCalledWith("file-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Datei abgerufen",
        data: { file: mockFileRecord },
      });
    });

    it("should call next with error when file not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { fileId: "non-existent" },
      });
      const error = new Error("File not found");

      (filesService.getFileService as jest.Mock).mockRejectedValue(error);

      await controller.getFileController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /files
  // ==========================================================================

  describe("listFilesController", () => {
    it("should return list of files with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        query: {},
      });
      const mockFiles = [mockFileRecord, { ...mockFileRecord, id: "file-2" }];

      (filesService.listFilesService as jest.Mock).mockResolvedValue(mockFiles);

      await controller.listFilesController(req, res, next);

      expect(filesService.listFilesService).toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Dateien abgerufen",
        data: { files: mockFiles, count: 2 },
      });
    });

    it("should pass query filters to service", async () => {
      const { req, res, next } = createMockReqRes({
        query: {
          bucket: "test-bucket",
          type: "application/pdf",
          limit: "10",
        },
      });

      (filesService.listFilesService as jest.Mock).mockResolvedValue([]);

      await controller.listFilesController(req, res, next);

      expect(filesService.listFilesService).toHaveBeenCalledWith(
        expect.objectContaining({
          bucket: "test-bucket",
          type: "application/pdf",
          limit: 10,
        })
      );
    });

    it("should parse date filters", async () => {
      const { req, res, next } = createMockReqRes({
        query: {
          created_at_from: "2025-01-01",
          created_at_to: "2025-01-31",
        },
      });

      (filesService.listFilesService as jest.Mock).mockResolvedValue([]);

      await controller.listFilesController(req, res, next);

      expect(filesService.listFilesService).toHaveBeenCalledWith(
        expect.objectContaining({
          created_at_from: new Date("2025-01-01"),
          created_at_to: new Date("2025-01-31"),
        })
      );
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        query: {},
      });
      const error = new Error("Database error");

      (filesService.listFilesService as jest.Mock).mockRejectedValue(error);

      await controller.listFilesController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // DELETE /files
  // ==========================================================================

  describe("deleteFileController", () => {
    it("should delete multiple files and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        body: { fileIds: ["file-1", "file-2"] },
      });

      (filesService.deleteFileService as jest.Mock)
        .mockResolvedValueOnce({ fileRecord: mockFileRecord })
        .mockResolvedValueOnce({ fileRecord: { ...mockFileRecord, id: "file-2" } });

      await controller.deleteFileController(req, res, next);

      expect(filesService.deleteFileService).toHaveBeenCalledTimes(2);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Dateien gelöscht",
        data: expect.objectContaining({ count: 2 }),
      });
    });

    it("should delete single file from params", async () => {
      const { req, res, next } = createMockReqRes({
        params: { fileId: "file-1" },
        body: {},
      });

      (filesService.deleteFileService as jest.Mock).mockResolvedValue({
        fileRecord: mockFileRecord,
      });

      await controller.deleteFileController(req, res, next);

      expect(filesService.deleteFileService).toHaveBeenCalledWith("file-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Datei gelöscht",
        data: expect.objectContaining({ count: 1 }),
      });
    });

    it("should throw BadRequestError when no file IDs provided", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
        body: {},
      });

      await controller.deleteFileController(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: { fileIds: ["file-1"] },
      });
      const error = new Error("Delete failed");

      (filesService.deleteFileService as jest.Mock).mockRejectedValue(error);

      await controller.deleteFileController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
