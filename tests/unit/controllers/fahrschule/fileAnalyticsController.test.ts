import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import type { Request, Response, NextFunction } from "express";

// Silence console.warn and console.error during tests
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

// Mock the file analytics service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/file-analytics-service.js", () => ({
  __esModule: true,
  getBucketAnalyticsService: jest.fn() as jest.Mock<any>,
}));

// Mock response translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn().mockReturnValue("de"),
  createResponseMessages: jest.fn().mockReturnValue({
    file: {
      analyticsRetrieved: () => "Dateianalyse abgerufen",
    },
  }),
}));

// Helper to create mock request/response
function createMockReqRes() {
  const req = {
    params: {},
    query: {},
    body: {},
    ip: "127.0.0.1",
    get: jest.fn().mockReturnValue("test-user-agent"),
    headers: { "accept-language": "de" },
  } as unknown as Request;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    send: jest.fn().mockReturnThis(),
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

// ============================================================================
// File Analytics Controller Tests
// ============================================================================

describe("File Analytics Controller", () => {
  let fileAnalyticsService: any;
  let controller: any;

  const mockBucketAnalytics = {
    totalFiles: 150,
    totalSize: 524288000, // 500MB
    byType: [
      { type: "application/pdf", count: 80, size: 262144000 },
      { type: "image/jpeg", count: 50, size: 157286400 },
      { type: "image/png", count: 20, size: 104857600 },
    ],
    byBucket: [
      { bucket: "public-bucket", count: 100, size: 314572800 },
      { bucket: "private-bucket", count: 50, size: 209715200 },
    ],
    recentUploads: 25,
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    fileAnalyticsService = await import(
      "../../../../src/services/db/fahrschule/file-analytics-service.js"
    );
    controller = await import(
      "../../../../src/controllers/fahrschule/file-analytics-controller.js"
    );
  });

  // ==========================================================================
  // GET /files/analytics
  // ==========================================================================

  describe("getFileAnalyticsController", () => {
    it("should return bucket analytics with 200 status", async () => {
      const { req, res } = createMockReqRes();

      (fileAnalyticsService.getBucketAnalyticsService as jest.Mock).mockResolvedValue(
        mockBucketAnalytics
      );

      await controller.getFileAnalyticsController(req, res);

      expect(fileAnalyticsService.getBucketAnalyticsService).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Dateianalyse abgerufen",
        data: mockBucketAnalytics,
      });
    });

    it("should return empty analytics when no files exist", async () => {
      const { req, res } = createMockReqRes();

      const emptyAnalytics = {
        totalFiles: 0,
        totalSize: 0,
        byType: [],
        byBucket: [],
        recentUploads: 0,
      };

      (fileAnalyticsService.getBucketAnalyticsService as jest.Mock).mockResolvedValue(
        emptyAnalytics
      );

      await controller.getFileAnalyticsController(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Dateianalyse abgerufen",
        data: emptyAnalytics,
      });
    });

    it("should handle service errors gracefully", async () => {
      const { req, res } = createMockReqRes();
      const error = new Error("Database error");

      (fileAnalyticsService.getBucketAnalyticsService as jest.Mock).mockRejectedValue(error);

      // The controller doesn't have try/catch or next, so it will throw
      await expect(controller.getFileAnalyticsController(req, res)).rejects.toThrow(
        "Database error"
      );
    });
  });
});
