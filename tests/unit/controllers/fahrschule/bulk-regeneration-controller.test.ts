import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import type { Request, Response, NextFunction } from "express";

// ============================================================================
// Bulk Regeneration Controller Tests
// Tests for bulk document regeneration functionality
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

// Mock the bulk regeneration service
const mockGetBulkRegenerationPreview = jest.fn();
const mockStartBulkRegeneration = jest.fn();
const mockGetBulkRegenerationStatus = jest.fn();
const mockCancelBulkRegeneration = jest.fn();

jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/bulk-regeneration-service.js",
  () => ({
    __esModule: true,
    getBulkRegenerationPreview: mockGetBulkRegenerationPreview,
    startBulkRegeneration: mockStartBulkRegeneration,
    getBulkRegenerationStatus: mockGetBulkRegenerationStatus,
    cancelBulkRegeneration: mockCancelBulkRegeneration,
  })
);

// Mock response translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn().mockReturnValue("de"),
}));

// Mock translate utility
jest.unstable_mockModule("../../../../src/utils/translate.js", () => ({
  __esModule: true,
  translateError: jest.fn((key, _lang) => key),
  translateSuccess: jest.fn((key, _lang) => key),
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
    query?: Record<string, string>;
    body?: Record<string, any>;
    account?: { id: string };
  } = {}
) {
  const req = {
    params: overrides.params || {},
    query: overrides.query || {},
    body: overrides.body || {},
    account: overrides.account,
    headers: { "accept-language": "de" },
  } as unknown as Request;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

describe("Bulk Regeneration Controller", () => {
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    controller = await import(
      "../../../../src/controllers/fahrschule/bulk-regeneration-controller.js"
    );
  });

  // ==========================================================================
  // getBulkRegenerationPreviewController Tests
  // ==========================================================================

  describe("getBulkRegenerationPreviewController", () => {
    it("should return preview data with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "template-1" },
        body: {
          branchIds: ["branch-1", "branch-2"],
          includeSignedDocuments: false,
          includeUnsignedDocuments: true,
          studentIds: ["student-1"],
        },
      });

      const mockPreview = {
        totalDocuments: 10,
        affectedStudents: 5,
        documents: [],
      };

      mockGetBulkRegenerationPreview.mockResolvedValue(mockPreview);

      await controller.getBulkRegenerationPreviewController(req, res, next);

      expect(mockGetBulkRegenerationPreview).toHaveBeenCalledWith({
        templateId: "template-1",
        includeSignedDocuments: false,
        includeUnsignedDocuments: true,
        studentIds: ["student-1"],
        branchIds: ["branch-1", "branch-2"],
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockPreview,
      });
    });

    it("should use default values for optional parameters", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "template-1" },
        body: {
          branchIds: ["branch-1"],
        },
      });

      mockGetBulkRegenerationPreview.mockResolvedValue({ totalDocuments: 0 });

      await controller.getBulkRegenerationPreviewController(req, res, next);

      expect(mockGetBulkRegenerationPreview).toHaveBeenCalledWith({
        templateId: "template-1",
        includeSignedDocuments: false,
        includeUnsignedDocuments: true,
        studentIds: [],
        branchIds: ["branch-1"],
      });
    });

    it("should throw error when branchIds is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "template-1" },
        body: {},
      });

      await expect(
        controller.getBulkRegenerationPreviewController(req, res, next)
      ).rejects.toThrow();

      expect(mockGetBulkRegenerationPreview).not.toHaveBeenCalled();
    });

    it("should throw error when branchIds is empty array", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "template-1" },
        body: { branchIds: [] },
      });

      await expect(
        controller.getBulkRegenerationPreviewController(req, res, next)
      ).rejects.toThrow();

      expect(mockGetBulkRegenerationPreview).not.toHaveBeenCalled();
    });

    it("should throw error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "template-1" },
        body: { branchIds: ["branch-1"] },
      });

      const error = new Error("Database error");
      mockGetBulkRegenerationPreview.mockRejectedValue(error);

      await expect(
        controller.getBulkRegenerationPreviewController(req, res, next)
      ).rejects.toThrow("Database error");
    });
  });

  // ==========================================================================
  // startBulkRegenerationController Tests
  // ==========================================================================

  describe("startBulkRegenerationController", () => {
    it("should start bulk regeneration and return 201 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "template-1" },
        body: {
          branchIds: ["branch-1"],
          includeSignedDocuments: false,
          includeUnsignedDocuments: true,
        },
        account: { id: "account-1" },
      });

      const mockResult = {
        jobId: "job-123",
        status: "PENDING",
        totalDocuments: 10,
      };

      mockStartBulkRegeneration.mockResolvedValue(mockResult);

      await controller.startBulkRegenerationController(req, res, next);

      expect(mockStartBulkRegeneration).toHaveBeenCalledWith({
        templateId: "template-1",
        includeSignedDocuments: false,
        includeUnsignedDocuments: true,
        studentIds: [],
        initiatedBy: "account-1",
        branchIds: ["branch-1"],
      });
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.any(String),
        data: mockResult,
      });
    });

    it("should throw error when branchIds is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "template-1" },
        body: {},
        account: { id: "account-1" },
      });

      await expect(
        controller.startBulkRegenerationController(req, res, next)
      ).rejects.toThrow();

      expect(mockStartBulkRegeneration).not.toHaveBeenCalled();
    });

    it("should throw error when branchIds is empty array", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "template-1" },
        body: { branchIds: [] },
        account: { id: "account-1" },
      });

      await expect(
        controller.startBulkRegenerationController(req, res, next)
      ).rejects.toThrow();

      expect(mockStartBulkRegeneration).not.toHaveBeenCalled();
    });

    it("should throw error when account is not authenticated", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "template-1" },
        body: { branchIds: ["branch-1"] },
      });

      await expect(
        controller.startBulkRegenerationController(req, res, next)
      ).rejects.toThrow();

      expect(mockStartBulkRegeneration).not.toHaveBeenCalled();
    });

    it("should throw error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "template-1" },
        body: { branchIds: ["branch-1"] },
        account: { id: "account-1" },
      });

      const error = new Error("Database error");
      mockStartBulkRegeneration.mockRejectedValue(error);

      await expect(
        controller.startBulkRegenerationController(req, res, next)
      ).rejects.toThrow("Database error");
    });
  });

  // ==========================================================================
  // getBulkRegenerationStatusController Tests
  // ==========================================================================

  describe("getBulkRegenerationStatusController", () => {
    it("should return job status with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { jobId: "job-123" },
      });

      const mockStatus = {
        jobId: "job-123",
        status: "IN_PROGRESS",
        progress: 50,
        totalDocuments: 10,
        processedDocuments: 5,
        failedDocuments: 0,
      };

      mockGetBulkRegenerationStatus.mockResolvedValue(mockStatus);

      await controller.getBulkRegenerationStatusController(req, res, next);

      expect(mockGetBulkRegenerationStatus).toHaveBeenCalledWith("job-123");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockStatus,
      });
    });

    it("should return completed status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { jobId: "job-123" },
      });

      const mockStatus = {
        jobId: "job-123",
        status: "COMPLETED",
        progress: 100,
        totalDocuments: 10,
        processedDocuments: 10,
        failedDocuments: 0,
      };

      mockGetBulkRegenerationStatus.mockResolvedValue(mockStatus);

      await controller.getBulkRegenerationStatusController(req, res, next);

      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockStatus,
      });
    });

    it("should throw error when job not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { jobId: "non-existent-job" },
      });

      const error = new Error("Job not found");
      mockGetBulkRegenerationStatus.mockRejectedValue(error);

      await expect(
        controller.getBulkRegenerationStatusController(req, res, next)
      ).rejects.toThrow("Job not found");
    });
  });

  // ==========================================================================
  // cancelBulkRegenerationController Tests
  // ==========================================================================

  describe("cancelBulkRegenerationController", () => {
    it("should cancel job and return 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { jobId: "job-123" },
      });

      mockCancelBulkRegeneration.mockResolvedValue(undefined);

      await controller.cancelBulkRegenerationController(req, res, next);

      expect(mockCancelBulkRegeneration).toHaveBeenCalledWith("job-123");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.any(String),
      });
    });

    it("should throw error when job not found on cancel", async () => {
      const { req, res, next } = createMockReqRes({
        params: { jobId: "non-existent-job" },
      });

      const error = new Error("Job not found");
      mockCancelBulkRegeneration.mockRejectedValue(error);

      await expect(
        controller.cancelBulkRegenerationController(req, res, next)
      ).rejects.toThrow("Job not found");
    });

    it("should throw error when job already completed", async () => {
      const { req, res, next } = createMockReqRes({
        params: { jobId: "completed-job" },
      });

      const error = new Error("Cannot cancel completed job");
      mockCancelBulkRegeneration.mockRejectedValue(error);

      await expect(
        controller.cancelBulkRegenerationController(req, res, next)
      ).rejects.toThrow("Cannot cancel completed job");
    });
  });
});
