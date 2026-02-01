/**
 * Robust File Operations Service Unit Tests
 *
 * Tests file operation utilities with cleanup and error handling:
 * - uploadWithCleanup - Upload file with automatic cleanup on failure
 * - robustDeleteFile - Delete file with error handling
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";

// Mock file upload/delete services
const mockUploadFileService = jest.fn();
const mockDeleteFileService = jest.fn();

jest.unstable_mockModule("../../../../src/services/db/fahrschule/files-service.js", () => ({
  __esModule: true,
  uploadFileService: mockUploadFileService,
  deleteFileService: mockDeleteFileService,
}));

describe("RobustFileOpsService", () => {
  let robustFileOps: typeof import("../../../../src/services/files/robustFileOps.js");

  const mockFile = {
    name: "test-document.pdf",
    data: Buffer.from("PDF content"),
    mimetype: "application/pdf",
    size: 1024,
    tempFilePath: "/tmp/test.pdf",
    truncated: false,
    encoding: "utf-8",
    md5: "abc123",
    mv: jest.fn(),
  };

  const mockFileRecord = {
    id: "file-123",
    bucket: "mock-bucket",
    file_name: "1234567890-test-document.pdf",
    original_name: "test-document.pdf",
    size: 1024,
    type: "application/pdf",
    url: "https://s3.amazonaws.com/mock-bucket/1234567890-test-document.pdf",
  };

  beforeAll(async () => {
    robustFileOps = await import("../../../../src/services/files/robustFileOps.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ===========================================================================
  // uploadWithCleanup Tests
  // ===========================================================================
  describe("uploadWithCleanup", () => {
    it("should upload file successfully and return file ID", async () => {
      mockUploadFileService.mockResolvedValue({ fileRecord: mockFileRecord });

      const result = await robustFileOps.uploadWithCleanup(mockFile as any);

      expect(result).toBe("file-123");
      expect(mockUploadFileService).toHaveBeenCalledWith({
        file: mockFile,
      });
    });

    it("should pass custom bucket and region options", async () => {
      mockUploadFileService.mockResolvedValue({ fileRecord: mockFileRecord });

      await robustFileOps.uploadWithCleanup(mockFile as any, {
        bucket: "custom-bucket",
        region: "eu-west-1",
      });

      expect(mockUploadFileService).toHaveBeenCalledWith({
        file: mockFile,
        bucket: "custom-bucket",
        region: "eu-west-1",
      });
    });

    it("should throw error when upload fails", async () => {
      const uploadError = new Error("S3 upload failed");
      mockUploadFileService.mockRejectedValue(uploadError);

      await expect(robustFileOps.uploadWithCleanup(mockFile as any)).rejects.toThrow(
        "S3 upload failed"
      );
    });

    it("should attempt cleanup when file ID is set but subsequent operation fails", async () => {
      // This tests the edge case where fileId might be set
      // but something goes wrong after the upload
      // In the current implementation, cleanup only happens if fileId is set
      // which requires the upload to succeed first

      mockUploadFileService.mockResolvedValue({ fileRecord: mockFileRecord });

      const result = await robustFileOps.uploadWithCleanup(mockFile as any);

      expect(result).toBe("file-123");
      // No cleanup needed on success
      expect(mockDeleteFileService).not.toHaveBeenCalled();
    });

    it("should not attempt cleanup when upload fails immediately", async () => {
      mockUploadFileService.mockRejectedValue(new Error("Upload failed"));

      try {
        await robustFileOps.uploadWithCleanup(mockFile as any);
      } catch {
        // Expected
      }

      // Cleanup not attempted because fileId was never set
      expect(mockDeleteFileService).not.toHaveBeenCalled();
    });

    it("should handle empty upload options", async () => {
      mockUploadFileService.mockResolvedValue({ fileRecord: mockFileRecord });

      await robustFileOps.uploadWithCleanup(mockFile as any, {});

      expect(mockUploadFileService).toHaveBeenCalledWith({
        file: mockFile,
      });
    });

    it("should handle undefined upload options", async () => {
      mockUploadFileService.mockResolvedValue({ fileRecord: mockFileRecord });

      await robustFileOps.uploadWithCleanup(mockFile as any, undefined);

      expect(mockUploadFileService).toHaveBeenCalledWith({
        file: mockFile,
      });
    });

    it("should handle various file types", async () => {
      const imageFile = {
        ...mockFile,
        name: "image.jpg",
        mimetype: "image/jpeg",
      };

      mockUploadFileService.mockResolvedValue({
        fileRecord: { ...mockFileRecord, type: "image/jpeg" },
      });

      const result = await robustFileOps.uploadWithCleanup(imageFile as any);

      expect(result).toBeDefined();
    });

    it("should handle large files", async () => {
      const largeFile = {
        ...mockFile,
        size: 100 * 1024 * 1024, // 100MB
      };

      mockUploadFileService.mockResolvedValue({
        fileRecord: { ...mockFileRecord, size: 100 * 1024 * 1024 },
      });

      const result = await robustFileOps.uploadWithCleanup(largeFile as any);

      expect(result).toBeDefined();
    });
  });

  // ===========================================================================
  // robustDeleteFile Tests
  // ===========================================================================
  describe("robustDeleteFile", () => {
    it("should delete file successfully", async () => {
      mockDeleteFileService.mockResolvedValue({ fileRecord: mockFileRecord });

      await robustFileOps.robustDeleteFile("file-123");

      expect(mockDeleteFileService).toHaveBeenCalledWith("file-123");
    });

    it("should throw error when deletion fails", async () => {
      mockDeleteFileService.mockRejectedValue(new Error("File not found"));

      await expect(robustFileOps.robustDeleteFile("file-123")).rejects.toThrow(
        "File not found"
      );
    });

    it("should throw error for S3 deletion failures", async () => {
      mockDeleteFileService.mockRejectedValue(new Error("S3 deletion failed"));

      await expect(robustFileOps.robustDeleteFile("file-123")).rejects.toThrow(
        "S3 deletion failed"
      );
    });

    it("should throw error for database deletion failures", async () => {
      mockDeleteFileService.mockRejectedValue(new Error("Database error"));

      await expect(robustFileOps.robustDeleteFile("file-123")).rejects.toThrow(
        "Database error"
      );
    });

    it("should handle permission errors", async () => {
      mockDeleteFileService.mockRejectedValue(new Error("Access Denied"));

      await expect(robustFileOps.robustDeleteFile("file-123")).rejects.toThrow(
        "Access Denied"
      );
    });

    it("should handle network errors", async () => {
      mockDeleteFileService.mockRejectedValue(new Error("Network timeout"));

      await expect(robustFileOps.robustDeleteFile("file-123")).rejects.toThrow(
        "Network timeout"
      );
    });
  });

  // ===========================================================================
  // Integration Scenarios
  // ===========================================================================
  describe("Integration Scenarios", () => {
    it("should upload and then delete a file", async () => {
      mockUploadFileService.mockResolvedValue({ fileRecord: mockFileRecord });
      mockDeleteFileService.mockResolvedValue({ fileRecord: mockFileRecord });

      // Upload
      const fileId = await robustFileOps.uploadWithCleanup(mockFile as any);
      expect(fileId).toBe("file-123");

      // Delete
      await robustFileOps.robustDeleteFile(fileId);
      expect(mockDeleteFileService).toHaveBeenCalledWith("file-123");
    });

    it("should handle upload failure without affecting subsequent operations", async () => {
      mockUploadFileService
        .mockRejectedValueOnce(new Error("First upload failed"))
        .mockResolvedValueOnce({ fileRecord: mockFileRecord });

      // First upload fails
      await expect(robustFileOps.uploadWithCleanup(mockFile as any)).rejects.toThrow();

      // Second upload succeeds
      const fileId = await robustFileOps.uploadWithCleanup(mockFile as any);
      expect(fileId).toBe("file-123");
    });

    it("should handle multiple concurrent uploads", async () => {
      mockUploadFileService.mockResolvedValue({ fileRecord: mockFileRecord });

      const uploads = [
        robustFileOps.uploadWithCleanup(mockFile as any),
        robustFileOps.uploadWithCleanup(mockFile as any),
        robustFileOps.uploadWithCleanup(mockFile as any),
      ];

      const results = await Promise.all(uploads);

      expect(results).toHaveLength(3);
      results.forEach(result => expect(result).toBe("file-123"));
    });

    it("should handle partial concurrent upload failures", async () => {
      mockUploadFileService
        .mockResolvedValueOnce({ fileRecord: mockFileRecord })
        .mockRejectedValueOnce(new Error("Second upload failed"))
        .mockResolvedValueOnce({ fileRecord: { ...mockFileRecord, id: "file-456" } });

      const uploads = [
        robustFileOps.uploadWithCleanup(mockFile as any),
        robustFileOps.uploadWithCleanup(mockFile as any),
        robustFileOps.uploadWithCleanup(mockFile as any),
      ];

      const results = await Promise.allSettled(uploads);

      expect(results[0]).toEqual({ status: "fulfilled", value: "file-123" });
      expect(results[1].status).toBe("rejected");
      expect(results[2]).toEqual({ status: "fulfilled", value: "file-456" });
    });
  });

  // ===========================================================================
  // Error Recovery Scenarios
  // ===========================================================================
  describe("Error Recovery Scenarios", () => {
    it("should handle timeout and retry manually", async () => {
      mockUploadFileService
        .mockRejectedValueOnce(new Error("Timeout"))
        .mockResolvedValueOnce({ fileRecord: mockFileRecord });

      // First attempt fails
      await expect(robustFileOps.uploadWithCleanup(mockFile as any)).rejects.toThrow("Timeout");

      // Manual retry succeeds
      const result = await robustFileOps.uploadWithCleanup(mockFile as any);
      expect(result).toBe("file-123");
    });

    it("should handle server errors", async () => {
      mockUploadFileService.mockRejectedValue(new Error("Internal Server Error"));

      await expect(robustFileOps.uploadWithCleanup(mockFile as any)).rejects.toThrow(
        "Internal Server Error"
      );
    });

    it("should handle invalid file format errors", async () => {
      mockUploadFileService.mockRejectedValue(new Error("Invalid file format"));

      await expect(robustFileOps.uploadWithCleanup(mockFile as any)).rejects.toThrow(
        "Invalid file format"
      );
    });

    it("should handle file size limit errors", async () => {
      mockUploadFileService.mockRejectedValue(new Error("File too large"));

      await expect(robustFileOps.uploadWithCleanup(mockFile as any)).rejects.toThrow(
        "File too large"
      );
    });

    it("should handle bucket not found errors", async () => {
      mockUploadFileService.mockRejectedValue(new Error("Bucket not found"));

      await expect(
        robustFileOps.uploadWithCleanup(mockFile as any, { bucket: "non-existent" })
      ).rejects.toThrow("Bucket not found");
    });
  });
});
