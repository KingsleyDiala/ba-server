/**
 * File Analytics Service Unit Tests
 *
 * Tests file analytics operations:
 * - getBucketAnalyticsService - Get storage analytics including total storage, by type, and S3 stats
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import {
  setupS3Mocks,
  mockS3Send,
  resetS3Mocks,
} from "../../../../mocks/aws-s3.mock.js";

setupS3Mocks();

// Mock Prisma client
const mockPrisma = {
  file: {
    aggregate: jest.fn(),
    groupBy: jest.fn(),
  },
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
    AWS_S3_BUCKET_NAME: "mock-bucket",
  },
}));

describe("FileAnalyticsService", () => {
  let fileAnalyticsService: typeof import("../../../../../src/services/db/fahrschule/file-analytics-service.js");

  beforeAll(async () => {
    fileAnalyticsService = await import(
      "../../../../../src/services/db/fahrschule/file-analytics-service.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
    resetS3Mocks();
  });

  // ===========================================================================
  // getBucketAnalyticsService Tests
  // ===========================================================================
  describe("getBucketAnalyticsService", () => {
    it("should return complete bucket analytics", async () => {
      // Mock database aggregate for total storage
      mockPrisma.file.aggregate.mockResolvedValue({
        _sum: { size: 1024000 },
      });

      // Mock groupBy for storage by type
      mockPrisma.file.groupBy.mockResolvedValue([
        { type: "image/jpeg", _sum: { size: 512000 }, _count: { type: 10 } },
        { type: "application/pdf", _sum: { size: 256000 }, _count: { type: 5 } },
        { type: "video/mp4", _sum: { size: 256000 }, _count: { type: 2 } },
      ]);

      // Mock S3 ListObjects response
      mockS3Send.mockResolvedValue({
        Contents: [
          { Key: "file1.jpg", Size: 512000 },
          { Key: "file2.pdf", Size: 256000 },
          { Key: "file3.mp4", Size: 256000 },
        ],
        IsTruncated: false,
      });

      const result = await fileAnalyticsService.getBucketAnalyticsService();

      expect(result).toEqual({
        totalStorage: 1024000,
        storageByType: {
          "image/jpeg": 512000,
          "application/pdf": 256000,
          "video/mp4": 256000,
        },
        countByType: {
          "image/jpeg": 10,
          "application/pdf": 5,
          "video/mp4": 2,
        },
        s3ObjectCount: 3,
        s3TotalSize: 1024000,
      });
    });

    it("should handle empty database", async () => {
      mockPrisma.file.aggregate.mockResolvedValue({
        _sum: { size: null },
      });

      mockPrisma.file.groupBy.mockResolvedValue([]);

      mockS3Send.mockResolvedValue({
        Contents: [],
        IsTruncated: false,
      });

      const result = await fileAnalyticsService.getBucketAnalyticsService();

      expect(result.totalStorage).toBe(0);
      expect(result.storageByType).toEqual({});
      expect(result.countByType).toEqual({});
      expect(result.s3ObjectCount).toBe(0);
      expect(result.s3TotalSize).toBe(0);
    });

    it("should handle null size values in groupBy", async () => {
      mockPrisma.file.aggregate.mockResolvedValue({
        _sum: { size: 100 },
      });

      mockPrisma.file.groupBy.mockResolvedValue([
        { type: "image/jpeg", _sum: { size: null }, _count: { type: 0 } },
      ]);

      mockS3Send.mockResolvedValue({
        Contents: [],
        IsTruncated: false,
      });

      const result = await fileAnalyticsService.getBucketAnalyticsService();

      expect(result.storageByType["image/jpeg"]).toBe(0);
      expect(result.countByType["image/jpeg"]).toBe(0);
    });

    it("should handle paginated S3 responses", async () => {
      mockPrisma.file.aggregate.mockResolvedValue({
        _sum: { size: 2048000 },
      });

      mockPrisma.file.groupBy.mockResolvedValue([
        { type: "image/jpeg", _sum: { size: 2048000 }, _count: { type: 20 } },
      ]);

      // First page
      mockS3Send.mockResolvedValueOnce({
        Contents: [
          { Key: "file1.jpg", Size: 512000 },
          { Key: "file2.jpg", Size: 512000 },
        ],
        IsTruncated: true,
        NextContinuationToken: "token1",
      });

      // Second page
      mockS3Send.mockResolvedValueOnce({
        Contents: [
          { Key: "file3.jpg", Size: 512000 },
          { Key: "file4.jpg", Size: 512000 },
        ],
        IsTruncated: false,
      });

      const result = await fileAnalyticsService.getBucketAnalyticsService();

      expect(result.s3ObjectCount).toBe(4);
      expect(result.s3TotalSize).toBe(2048000);
      expect(mockS3Send).toHaveBeenCalledTimes(2);
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        file: {
          aggregate: jest.fn().mockResolvedValue({ _sum: { size: 100 } }),
          groupBy: jest.fn().mockResolvedValue([]),
        },
      };

      mockS3Send.mockResolvedValue({
        Contents: [],
        IsTruncated: false,
      });

      await fileAnalyticsService.getBucketAnalyticsService(mockTx as any);

      expect(mockTx.file.aggregate).toHaveBeenCalled();
      expect(mockTx.file.groupBy).toHaveBeenCalled();
      expect(mockPrisma.file.aggregate).not.toHaveBeenCalled();
      expect(mockPrisma.file.groupBy).not.toHaveBeenCalled();
    });

    it("should handle S3 files with null size", async () => {
      mockPrisma.file.aggregate.mockResolvedValue({
        _sum: { size: 512000 },
      });

      mockPrisma.file.groupBy.mockResolvedValue([]);

      mockS3Send.mockResolvedValue({
        Contents: [
          { Key: "file1.jpg", Size: 512000 },
          { Key: "file2.jpg", Size: null },
          { Key: "file3.jpg" }, // No Size property
        ],
        IsTruncated: false,
      });

      const result = await fileAnalyticsService.getBucketAnalyticsService();

      expect(result.s3ObjectCount).toBe(3);
      expect(result.s3TotalSize).toBe(512000);
    });

    it("should handle S3 response without Contents", async () => {
      mockPrisma.file.aggregate.mockResolvedValue({
        _sum: { size: 0 },
      });

      mockPrisma.file.groupBy.mockResolvedValue([]);

      mockS3Send.mockResolvedValue({
        IsTruncated: false,
      });

      const result = await fileAnalyticsService.getBucketAnalyticsService();

      expect(result.s3ObjectCount).toBe(0);
      expect(result.s3TotalSize).toBe(0);
    });

    it("should correctly aggregate multiple file types", async () => {
      mockPrisma.file.aggregate.mockResolvedValue({
        _sum: { size: 5000000 },
      });

      mockPrisma.file.groupBy.mockResolvedValue([
        { type: "image/jpeg", _sum: { size: 1000000 }, _count: { type: 100 } },
        { type: "image/png", _sum: { size: 500000 }, _count: { type: 50 } },
        { type: "application/pdf", _sum: { size: 2000000 }, _count: { type: 200 } },
        { type: "video/mp4", _sum: { size: 1500000 }, _count: { type: 15 } },
      ]);

      mockS3Send.mockResolvedValue({
        Contents: [],
        IsTruncated: false,
      });

      const result = await fileAnalyticsService.getBucketAnalyticsService();

      expect(Object.keys(result.storageByType)).toHaveLength(4);
      expect(Object.keys(result.countByType)).toHaveLength(4);
      expect(result.storageByType["image/jpeg"]).toBe(1000000);
      expect(result.countByType["application/pdf"]).toBe(200);
    });
  });
});
