/**
 * Orphan Cleanup Service Unit Tests
 *
 * Tests orphan file cleanup operations:
 * - cleanupOrphanedS3Files - Find and delete orphaned S3 files not in DB
 * - findDbOrphans - Find DB records with missing S3 files
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import {
  setupS3Mocks,
  mockS3Send,
  resetS3Mocks,
} from "../../../mocks/aws-s3.mock.js";

setupS3Mocks();

// Mock Prisma client
const mockPrisma = {
  file: {
    findMany: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock env config
jest.unstable_mockModule("../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    AWS_REGION: "us-east-1",
    AWS_ACCESS_KEY_ID: "mock-access-key",
    AWS_SECRET_ACCESS_KEY: "mock-secret-key",
    AWS_S3_BUCKET_NAME: "mock-public-bucket",
    AWS_S3_PRIVATE_BUCKET_NAME: "mock-private-bucket",
  },
}));

describe("OrphanCleanupService", () => {
  let orphanCleanup: typeof import("../../../../src/services/files/orphanCleanup.js");

  const mockDbFiles = [
    { id: "file-1", file_name: "file1.jpg" },
    { id: "file-2", file_name: "file2.pdf" },
    { id: "file-3", file_name: "file3.mp4" },
  ];

  beforeAll(async () => {
    orphanCleanup = await import("../../../../src/services/files/orphanCleanup.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
    resetS3Mocks();
    // Suppress console.log/error during tests
    jest.spyOn(console, "log").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});
    jest.spyOn(console, "warn").mockImplementation(() => {});
  });

  // ===========================================================================
  // cleanupOrphanedS3Files Tests
  // ===========================================================================
  describe("cleanupOrphanedS3Files", () => {
    it("should delete orphaned files from S3 that are not in DB", async () => {
      mockPrisma.file.findMany.mockResolvedValue(mockDbFiles);

      // First call for public bucket
      mockS3Send
        .mockResolvedValueOnce({
          Contents: [
            { Key: "file1.jpg", Size: 1024 }, // Exists in DB
            { Key: "orphan1.jpg", Size: 512 }, // Orphaned
          ],
          IsTruncated: false,
        })
        // Delete orphan1.jpg
        .mockResolvedValueOnce({ DeleteMarker: true })
        // Second call for private bucket
        .mockResolvedValueOnce({
          Contents: [
            { Key: "file2.pdf", Size: 2048 }, // Exists in DB
            { Key: "orphan2.pdf", Size: 1024 }, // Orphaned
          ],
          IsTruncated: false,
        })
        // Delete orphan2.pdf
        .mockResolvedValueOnce({ DeleteMarker: true });

      await orphanCleanup.cleanupOrphanedS3Files();

      // Should have listed both buckets and deleted orphaned files
      expect(mockS3Send).toHaveBeenCalledTimes(4); // 2 list + 2 delete
    });

    it("should not delete files that exist in DB", async () => {
      mockPrisma.file.findMany.mockResolvedValue(mockDbFiles);

      // All S3 files exist in DB
      mockS3Send
        .mockResolvedValueOnce({
          Contents: [
            { Key: "file1.jpg", Size: 1024 },
            { Key: "file2.pdf", Size: 2048 },
          ],
          IsTruncated: false,
        })
        .mockResolvedValueOnce({
          Contents: [{ Key: "file3.mp4", Size: 4096 }],
          IsTruncated: false,
        });

      await orphanCleanup.cleanupOrphanedS3Files();

      // Only list operations, no deletes
      expect(mockS3Send).toHaveBeenCalledTimes(2);
    });

    it("should handle empty S3 bucket", async () => {
      mockPrisma.file.findMany.mockResolvedValue(mockDbFiles);

      mockS3Send
        .mockResolvedValueOnce({
          Contents: [],
          IsTruncated: false,
        })
        .mockResolvedValueOnce({
          Contents: [],
          IsTruncated: false,
        });

      await orphanCleanup.cleanupOrphanedS3Files();

      expect(mockS3Send).toHaveBeenCalledTimes(2);
    });

    it("should handle paginated S3 responses", async () => {
      mockPrisma.file.findMany.mockResolvedValue(mockDbFiles);

      mockS3Send
        // First page of public bucket
        .mockResolvedValueOnce({
          Contents: [{ Key: "file1.jpg", Size: 1024 }],
          IsTruncated: true,
          NextContinuationToken: "token1",
        })
        // Second page of public bucket
        .mockResolvedValueOnce({
          Contents: [{ Key: "orphan1.jpg", Size: 512 }],
          IsTruncated: false,
        })
        // Delete orphan1.jpg
        .mockResolvedValueOnce({ DeleteMarker: true })
        // Private bucket
        .mockResolvedValueOnce({
          Contents: [],
          IsTruncated: false,
        });

      await orphanCleanup.cleanupOrphanedS3Files();

      expect(mockS3Send).toHaveBeenCalledTimes(4);
    });

    it("should handle empty DB", async () => {
      mockPrisma.file.findMany.mockResolvedValue([]);

      // All S3 files are orphaned
      mockS3Send
        .mockResolvedValueOnce({
          Contents: [{ Key: "orphan1.jpg", Size: 1024 }],
          IsTruncated: false,
        })
        .mockResolvedValueOnce({ DeleteMarker: true })
        .mockResolvedValueOnce({
          Contents: [],
          IsTruncated: false,
        });

      await orphanCleanup.cleanupOrphanedS3Files();

      // List public + delete + list private
      expect(mockS3Send).toHaveBeenCalledTimes(3);
    });

    it("should handle S3 response without Contents", async () => {
      mockPrisma.file.findMany.mockResolvedValue(mockDbFiles);

      mockS3Send
        .mockResolvedValueOnce({ IsTruncated: false })
        .mockResolvedValueOnce({ IsTruncated: false });

      await orphanCleanup.cleanupOrphanedS3Files();

      expect(mockS3Send).toHaveBeenCalledTimes(2);
    });

    it("should handle files without Key property", async () => {
      mockPrisma.file.findMany.mockResolvedValue(mockDbFiles);

      mockS3Send
        .mockResolvedValueOnce({
          Contents: [
            { Key: "file1.jpg", Size: 1024 },
            { Size: 2048 }, // No Key
          ],
          IsTruncated: false,
        })
        .mockResolvedValueOnce({
          Contents: [],
          IsTruncated: false,
        });

      await orphanCleanup.cleanupOrphanedS3Files();

      // Should not try to delete file without Key
      expect(mockS3Send).toHaveBeenCalledTimes(2);
    });
  });

  // ===========================================================================
  // findDbOrphans Tests
  // ===========================================================================
  describe("findDbOrphans", () => {
    it("should return empty array when all DB files exist in S3", async () => {
      mockPrisma.file.findMany.mockResolvedValue(mockDbFiles);

      mockS3Send
        .mockResolvedValue({
          Contents: [{ Key: "file1.jpg" }],
          IsTruncated: false,
        });

      const result = await orphanCleanup.findDbOrphans();

      expect(result).toEqual([]);
    });

    it("should find DB records with missing S3 files", async () => {
      mockPrisma.file.findMany.mockResolvedValue([
        { id: "file-1", file_name: "existing.jpg" },
        { id: "file-2", file_name: "missing.pdf" },
      ]);

      // First file exists in first bucket
      mockS3Send
        .mockResolvedValueOnce({
          Contents: [{ Key: "existing.jpg" }],
          IsTruncated: false,
        })
        // Second file not in first bucket
        .mockResolvedValueOnce({
          Contents: [],
          IsTruncated: false,
        })
        // Second file not in second bucket either
        .mockResolvedValueOnce({
          Contents: [],
          IsTruncated: false,
        });

      const result = await orphanCleanup.findDbOrphans();

      expect(result).toHaveLength(1);
      expect(result[0].file_name).toBe("missing.pdf");
    });

    it("should check all buckets for each file", async () => {
      mockPrisma.file.findMany.mockResolvedValue([
        { id: "file-1", file_name: "test.jpg" },
      ]);

      // Not in public bucket
      mockS3Send
        .mockResolvedValueOnce({
          Contents: [],
          IsTruncated: false,
        })
        // Found in private bucket
        .mockResolvedValueOnce({
          Contents: [{ Key: "test.jpg" }],
          IsTruncated: false,
        });

      const result = await orphanCleanup.findDbOrphans();

      expect(result).toEqual([]);
    });

    it("should handle S3 errors gracefully", async () => {
      mockPrisma.file.findMany.mockResolvedValue([
        { id: "file-1", file_name: "test.jpg" },
      ]);

      // S3 error for first bucket
      mockS3Send
        .mockRejectedValueOnce(new Error("S3 access denied"))
        .mockRejectedValueOnce(new Error("S3 access denied"));

      const result = await orphanCleanup.findDbOrphans();

      // File considered missing since we couldn't verify
      expect(result).toHaveLength(1);
    });

    it("should return empty array when DB is empty", async () => {
      mockPrisma.file.findMany.mockResolvedValue([]);

      const result = await orphanCleanup.findDbOrphans();

      expect(result).toEqual([]);
    });

    it("should handle multiple missing files", async () => {
      mockPrisma.file.findMany.mockResolvedValue([
        { id: "file-1", file_name: "missing1.jpg" },
        { id: "file-2", file_name: "missing2.pdf" },
        { id: "file-3", file_name: "missing3.mp4" },
      ]);

      // All files missing from all buckets
      mockS3Send.mockResolvedValue({
        Contents: [],
        IsTruncated: false,
      });

      const result = await orphanCleanup.findDbOrphans();

      expect(result).toHaveLength(3);
    });
  });

  // ===========================================================================
  // Integration Scenarios
  // ===========================================================================
  describe("Integration Scenarios", () => {
    it("should handle mixed state - some files orphaned in S3, some missing in DB", async () => {
      mockPrisma.file.findMany.mockResolvedValue([
        { id: "file-1", file_name: "exists-both.jpg" },
        { id: "file-2", file_name: "only-in-db.pdf" },
      ]);

      // Cleanup - finds orphan in S3
      mockS3Send
        .mockResolvedValueOnce({
          Contents: [
            { Key: "exists-both.jpg" },
            { Key: "only-in-s3.png" }, // Orphaned
          ],
          IsTruncated: false,
        })
        .mockResolvedValueOnce({ DeleteMarker: true }) // Delete orphan
        .mockResolvedValueOnce({
          Contents: [],
          IsTruncated: false,
        });

      await orphanCleanup.cleanupOrphanedS3Files();

      // Should have deleted the S3 orphan
      expect(mockS3Send).toHaveBeenCalledTimes(3);

      // Now check for DB orphans
      mockS3Send.mockReset();
      mockS3Send
        .mockResolvedValueOnce({
          Contents: [{ Key: "exists-both.jpg" }],
          IsTruncated: false,
        })
        .mockResolvedValueOnce({
          Contents: [],
          IsTruncated: false,
        })
        .mockResolvedValueOnce({
          Contents: [],
          IsTruncated: false,
        });

      const dbOrphans = await orphanCleanup.findDbOrphans();

      expect(dbOrphans).toHaveLength(1);
      expect(dbOrphans[0].file_name).toBe("only-in-db.pdf");
    });

    it("should handle large number of files efficiently", async () => {
      // Create 100 DB files
      const manyDbFiles = Array.from({ length: 100 }, (_, i) => ({
        id: `file-${i}`,
        file_name: `file${i}.jpg`,
      }));
      mockPrisma.file.findMany.mockResolvedValue(manyDbFiles);

      // S3 returns 50 files (half are orphans)
      const s3Files = Array.from({ length: 50 }, (_, i) => ({
        Key: `file${i * 2}.jpg`, // Even numbered files exist
        Size: 1024,
      }));

      mockS3Send
        .mockResolvedValueOnce({
          Contents: s3Files,
          IsTruncated: false,
        })
        .mockResolvedValueOnce({
          Contents: [],
          IsTruncated: false,
        });

      await orphanCleanup.cleanupOrphanedS3Files();

      // Should not delete any files since all S3 files exist in DB
      expect(mockS3Send).toHaveBeenCalledTimes(2);
    });
  });
});
