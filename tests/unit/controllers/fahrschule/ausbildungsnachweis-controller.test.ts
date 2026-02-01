import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import type { Request, Response, NextFunction } from "express";

// ============================================================================
// Ausbildungsnachweis Controller Tests
// Tests for training record PDF generation and email functionality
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

// Mock the ausbildungsnachweis service
const mockGenerateAusbildungsnachweisPDF = jest.fn();
const mockGenerateAusbildungsnachweisPreview = jest.fn();
const mockSendAusbildungsnachweisEmail = jest.fn();
const mockGetStudentTrainingData = jest.fn();
const mockGetStudentLicenseClasses = jest.fn();

jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/ausbildungsnachweis-service.js",
  () => ({
    __esModule: true,
    generateAusbildungsnachweisPDF: mockGenerateAusbildungsnachweisPDF,
    generateAusbildungsnachweisPreview: mockGenerateAusbildungsnachweisPreview,
    sendAusbildungsnachweisEmail: mockSendAusbildungsnachweisEmail,
    getStudentTrainingData: mockGetStudentTrainingData,
    getStudentLicenseClasses: mockGetStudentLicenseClasses,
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
  translateError: jest.fn((key, _lang, params) => `${key}${params ? JSON.stringify(params) : ""}`),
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
  } = {}
) {
  const req = {
    params: overrides.params || {},
    query: overrides.query || {},
    body: overrides.body || {},
    headers: { "accept-language": "de" },
  } as unknown as Request;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    send: jest.fn().mockReturnThis(),
    setHeader: jest.fn().mockReturnThis(),
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

describe("Ausbildungsnachweis Controller", () => {
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    controller = await import(
      "../../../../src/controllers/fahrschule/ausbildungsnachweis-controller.js"
    );
  });

  // ==========================================================================
  // getStudentLicenseClassesController Tests
  // ==========================================================================

  describe("getStudentLicenseClassesController", () => {
    it("should return license classes with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        query: { branchId: "branch-1" },
      });

      const mockClasses = [
        { id: "class-1", name: "B" },
        { id: "class-2", name: "BE" },
      ];

      mockGetStudentLicenseClasses.mockResolvedValue(mockClasses);

      await controller.getStudentLicenseClassesController(req, res, next);

      expect(mockGetStudentLicenseClasses).toHaveBeenCalledWith("student-1", "branch-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockClasses,
      });
    });

    it("should return error when branchId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        query: {},
      });

      await controller.getStudentLicenseClassesController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        query: { branchId: "branch-1" },
      });

      const error = new Error("Database error");
      mockGetStudentLicenseClasses.mockRejectedValue(error);

      await controller.getStudentLicenseClassesController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // getStudentTrainingDataController Tests
  // ==========================================================================

  describe("getStudentTrainingDataController", () => {
    it("should return training data with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        query: { classId: "class-1", branchId: "branch-1" },
      });

      const mockData = {
        student: { id: "student-1", name: "Max Mustermann" },
        lessons: [],
        totalHours: 20,
      };

      mockGetStudentTrainingData.mockResolvedValue(mockData);

      await controller.getStudentTrainingDataController(req, res, next);

      expect(mockGetStudentTrainingData).toHaveBeenCalledWith("student-1", "class-1", "branch-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockData,
      });
    });

    it("should return error when branchId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        query: { classId: "class-1" },
      });

      await controller.getStudentTrainingDataController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when classId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        query: { branchId: "branch-1" },
      });

      await controller.getStudentTrainingDataController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        query: { classId: "class-1", branchId: "branch-1" },
      });

      const error = new Error("Database error");
      mockGetStudentTrainingData.mockRejectedValue(error);

      await controller.getStudentTrainingDataController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // generateAusbildungsnachweisController Tests
  // ==========================================================================

  describe("generateAusbildungsnachweisController", () => {
    it("should generate PDF and return binary response", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: { classId: "class-1", branchId: "branch-1" },
      });

      const mockBuffer = Buffer.from("fake-pdf-content");
      mockGenerateAusbildungsnachweisPDF.mockResolvedValue({
        buffer: mockBuffer,
        filename: "ausbildungsnachweis_max_mustermann.pdf",
      });

      await controller.generateAusbildungsnachweisController(req, res, next);

      expect(mockGenerateAusbildungsnachweisPDF).toHaveBeenCalledWith({
        studentId: "student-1",
        classId: "class-1",
        branchId: "branch-1",
      });
      expect(res.setHeader).toHaveBeenCalledWith("Content-Type", "application/pdf");
      expect(res.setHeader).toHaveBeenCalledWith(
        "Content-Disposition",
        'attachment; filename="ausbildungsnachweis_max_mustermann.pdf"'
      );
      expect(res.setHeader).toHaveBeenCalledWith("Content-Length", mockBuffer.length);
      expect(res.send).toHaveBeenCalledWith(mockBuffer);
    });

    it("should return error when classId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: { branchId: "branch-1" },
      });

      await controller.generateAusbildungsnachweisController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when branchId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: { classId: "class-1" },
      });

      await controller.generateAusbildungsnachweisController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should call next with error when PDF generation fails", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: { classId: "class-1", branchId: "branch-1" },
      });

      const error = new Error("PDF generation failed");
      mockGenerateAusbildungsnachweisPDF.mockRejectedValue(error);

      await controller.generateAusbildungsnachweisController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // previewAusbildungsnachweisController Tests
  // ==========================================================================

  describe("previewAusbildungsnachweisController", () => {
    it("should return preview data with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: { classId: "class-1", branchId: "branch-1" },
      });

      const mockPreview = {
        base64: "fake-base64-content",
        filename: "preview.pdf",
      };

      mockGenerateAusbildungsnachweisPreview.mockResolvedValue(mockPreview);

      await controller.previewAusbildungsnachweisController(req, res, next);

      expect(mockGenerateAusbildungsnachweisPreview).toHaveBeenCalledWith({
        studentId: "student-1",
        classId: "class-1",
        branchId: "branch-1",
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockPreview,
      });
    });

    it("should return error when classId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: { branchId: "branch-1" },
      });

      await controller.previewAusbildungsnachweisController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when branchId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: { classId: "class-1" },
      });

      await controller.previewAusbildungsnachweisController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should call next with error when preview generation fails", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: { classId: "class-1", branchId: "branch-1" },
      });

      const error = new Error("Preview generation failed");
      mockGenerateAusbildungsnachweisPreview.mockRejectedValue(error);

      await controller.previewAusbildungsnachweisController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // sendAusbildungsnachweisController Tests
  // ==========================================================================

  describe("sendAusbildungsnachweisController", () => {
    it("should send email successfully and return 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          classId: "class-1",
          branchId: "branch-1",
          recipientEmail: "recipient@example.com",
          recipientName: "Max Mustermann",
        },
      });

      mockSendAusbildungsnachweisEmail.mockResolvedValue({
        success: true,
        messageId: "message-123",
      });

      await controller.sendAusbildungsnachweisController(req, res, next);

      expect(mockSendAusbildungsnachweisEmail).toHaveBeenCalledWith({
        studentId: "student-1",
        classId: "class-1",
        branchId: "branch-1",
        recipientEmail: "recipient@example.com",
        recipientName: "Max Mustermann",
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.any(String),
        data: { messageId: "message-123" },
      });
    });

    it("should return error when classId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          branchId: "branch-1",
          recipientEmail: "recipient@example.com",
        },
      });

      await controller.sendAusbildungsnachweisController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when branchId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          classId: "class-1",
          recipientEmail: "recipient@example.com",
        },
      });

      await controller.sendAusbildungsnachweisController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when recipientEmail is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          classId: "class-1",
          branchId: "branch-1",
        },
      });

      await controller.sendAusbildungsnachweisController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when email format is invalid", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          classId: "class-1",
          branchId: "branch-1",
          recipientEmail: "invalid-email",
        },
      });

      await controller.sendAusbildungsnachweisController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when email sending fails", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          classId: "class-1",
          branchId: "branch-1",
          recipientEmail: "recipient@example.com",
        },
      });

      mockSendAusbildungsnachweisEmail.mockResolvedValue({
        success: false,
        error: "SMTP connection failed",
      });

      await controller.sendAusbildungsnachweisController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          classId: "class-1",
          branchId: "branch-1",
          recipientEmail: "recipient@example.com",
        },
      });

      const error = new Error("Service error");
      mockSendAusbildungsnachweisEmail.mockRejectedValue(error);

      await controller.sendAusbildungsnachweisController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
