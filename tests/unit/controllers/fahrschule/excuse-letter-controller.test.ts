import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import type { Request, Response, NextFunction } from "express";

// ============================================================================
// Excuse Letter Controller Tests
// Tests for excuse letter generation and email functionality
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

// Mock the excuse letter service
const mockGenerateExcuseLetterPDF = jest.fn();
const mockGenerateExcuseLetterPreview = jest.fn();
const mockSendExcuseLetterEmail = jest.fn();
const mockGetStudentAppointmentsForExcuseLetter = jest.fn();

jest.unstable_mockModule("../../../../src/services/db/fahrschule/excuse-letter-service.js", () => ({
  __esModule: true,
  generateExcuseLetterPDF: mockGenerateExcuseLetterPDF,
  generateExcuseLetterPreview: mockGenerateExcuseLetterPreview,
  sendExcuseLetterEmail: mockSendExcuseLetterEmail,
  getStudentAppointmentsForExcuseLetter: mockGetStudentAppointmentsForExcuseLetter,
}));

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

describe("Excuse Letter Controller", () => {
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    controller = await import(
      "../../../../src/controllers/fahrschule/excuse-letter-controller.js"
    );
  });

  // ==========================================================================
  // generateExcuseLetterController Tests
  // ==========================================================================

  describe("generateExcuseLetterController", () => {
    it("should generate PDF for training_appointment and return binary response", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          appointmentType: "training_appointment",
          appointmentId: "apt-1",
          recipient: "Arbeitgeber GmbH",
          branchId: "branch-1",
        },
      });

      const mockBuffer = Buffer.from("fake-pdf-content");
      mockGenerateExcuseLetterPDF.mockResolvedValue({
        buffer: mockBuffer,
        filename: "entschuldigung_max_mustermann.pdf",
      });

      await controller.generateExcuseLetterController(req, res, next);

      expect(mockGenerateExcuseLetterPDF).toHaveBeenCalledWith({
        studentId: "student-1",
        appointmentType: "training_appointment",
        appointmentId: "apt-1",
        recipient: "Arbeitgeber GmbH",
        branchId: "branch-1",
      });
      expect(res.setHeader).toHaveBeenCalledWith("Content-Type", "application/pdf");
      expect(res.setHeader).toHaveBeenCalledWith(
        "Content-Disposition",
        'attachment; filename="entschuldigung_max_mustermann.pdf"'
      );
      expect(res.setHeader).toHaveBeenCalledWith("Content-Length", mockBuffer.length);
      expect(res.send).toHaveBeenCalledWith(mockBuffer);
    });

    it("should generate PDF for lesson appointment type", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          appointmentType: "lesson",
          appointmentId: "lesson-1",
          recipient: "Schule XYZ",
          branchId: "branch-1",
        },
      });

      const mockBuffer = Buffer.from("fake-pdf-content");
      mockGenerateExcuseLetterPDF.mockResolvedValue({
        buffer: mockBuffer,
        filename: "entschuldigung.pdf",
      });

      await controller.generateExcuseLetterController(req, res, next);

      expect(mockGenerateExcuseLetterPDF).toHaveBeenCalledWith({
        studentId: "student-1",
        appointmentType: "lesson",
        appointmentId: "lesson-1",
        recipient: "Schule XYZ",
        branchId: "branch-1",
      });
      expect(res.send).toHaveBeenCalledWith(mockBuffer);
    });

    it("should return error when appointmentType is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          appointmentId: "apt-1",
          branchId: "branch-1",
        },
      });

      await controller.generateExcuseLetterController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when appointmentId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          appointmentType: "training_appointment",
          branchId: "branch-1",
        },
      });

      await controller.generateExcuseLetterController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when branchId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          appointmentType: "training_appointment",
          appointmentId: "apt-1",
        },
      });

      await controller.generateExcuseLetterController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when appointmentType is invalid", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          appointmentType: "invalid_type",
          appointmentId: "apt-1",
          branchId: "branch-1",
        },
      });

      await controller.generateExcuseLetterController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should call next with error when PDF generation fails", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          appointmentType: "training_appointment",
          appointmentId: "apt-1",
          branchId: "branch-1",
        },
      });

      const error = new Error("PDF generation failed");
      mockGenerateExcuseLetterPDF.mockRejectedValue(error);

      await controller.generateExcuseLetterController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // getStudentAppointmentsController Tests
  // ==========================================================================

  describe("getStudentAppointmentsController", () => {
    it("should return appointments with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        query: { branchId: "branch-1" },
      });

      const mockAppointments = {
        training_appointments: [
          { id: "apt-1", type: "THEORY", date: "2025-01-15" },
          { id: "apt-2", type: "PRACTICE", date: "2025-01-16" },
        ],
        lessons: [{ id: "lesson-1", date: "2025-01-17" }],
      };

      mockGetStudentAppointmentsForExcuseLetter.mockResolvedValue(mockAppointments);

      await controller.getStudentAppointmentsController(req, res, next);

      expect(mockGetStudentAppointmentsForExcuseLetter).toHaveBeenCalledWith("student-1", "branch-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockAppointments,
      });
    });

    it("should return error when branchId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        query: {},
      });

      await controller.getStudentAppointmentsController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return empty arrays when no appointments exist", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        query: { branchId: "branch-1" },
      });

      mockGetStudentAppointmentsForExcuseLetter.mockResolvedValue({
        training_appointments: [],
        lessons: [],
      });

      await controller.getStudentAppointmentsController(req, res, next);

      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: {
          training_appointments: [],
          lessons: [],
        },
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        query: { branchId: "branch-1" },
      });

      const error = new Error("Database error");
      mockGetStudentAppointmentsForExcuseLetter.mockRejectedValue(error);

      await controller.getStudentAppointmentsController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // previewExcuseLetterController Tests
  // ==========================================================================

  describe("previewExcuseLetterController", () => {
    it("should return preview data with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          appointmentType: "training_appointment",
          appointmentId: "apt-1",
          recipient: "Arbeitgeber GmbH",
          branchId: "branch-1",
        },
      });

      const mockPreview = {
        base64: "fake-base64-content",
        filename: "preview.pdf",
      };

      mockGenerateExcuseLetterPreview.mockResolvedValue(mockPreview);

      await controller.previewExcuseLetterController(req, res, next);

      expect(mockGenerateExcuseLetterPreview).toHaveBeenCalledWith({
        studentId: "student-1",
        appointmentType: "training_appointment",
        appointmentId: "apt-1",
        recipient: "Arbeitgeber GmbH",
        branchId: "branch-1",
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockPreview,
      });
    });

    it("should return error when appointmentType is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          appointmentId: "apt-1",
          branchId: "branch-1",
        },
      });

      await controller.previewExcuseLetterController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when appointmentId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          appointmentType: "training_appointment",
          branchId: "branch-1",
        },
      });

      await controller.previewExcuseLetterController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when branchId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          appointmentType: "training_appointment",
          appointmentId: "apt-1",
        },
      });

      await controller.previewExcuseLetterController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when appointmentType is invalid", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          appointmentType: "invalid_type",
          appointmentId: "apt-1",
          branchId: "branch-1",
        },
      });

      await controller.previewExcuseLetterController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should call next with error when preview generation fails", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          appointmentType: "training_appointment",
          appointmentId: "apt-1",
          branchId: "branch-1",
        },
      });

      const error = new Error("Preview generation failed");
      mockGenerateExcuseLetterPreview.mockRejectedValue(error);

      await controller.previewExcuseLetterController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // sendExcuseLetterController Tests
  // ==========================================================================

  describe("sendExcuseLetterController", () => {
    it("should send email successfully and return 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          appointmentType: "training_appointment",
          appointmentId: "apt-1",
          recipient: "Arbeitgeber GmbH",
          branchId: "branch-1",
          recipientEmail: "employer@example.com",
        },
      });

      mockSendExcuseLetterEmail.mockResolvedValue({
        success: true,
        messageId: "message-123",
      });

      await controller.sendExcuseLetterController(req, res, next);

      expect(mockSendExcuseLetterEmail).toHaveBeenCalledWith({
        studentId: "student-1",
        appointmentType: "training_appointment",
        appointmentId: "apt-1",
        recipient: "Arbeitgeber GmbH",
        branchId: "branch-1",
        recipientEmail: "employer@example.com",
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.any(String),
        data: { messageId: "message-123" },
      });
    });

    it("should return error when appointmentType is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          appointmentId: "apt-1",
          branchId: "branch-1",
          recipientEmail: "employer@example.com",
        },
      });

      await controller.sendExcuseLetterController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when appointmentId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          appointmentType: "training_appointment",
          branchId: "branch-1",
          recipientEmail: "employer@example.com",
        },
      });

      await controller.sendExcuseLetterController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when branchId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          appointmentType: "training_appointment",
          appointmentId: "apt-1",
          recipientEmail: "employer@example.com",
        },
      });

      await controller.sendExcuseLetterController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when recipientEmail is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          appointmentType: "training_appointment",
          appointmentId: "apt-1",
          branchId: "branch-1",
        },
      });

      await controller.sendExcuseLetterController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when appointmentType is invalid", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          appointmentType: "invalid_type",
          appointmentId: "apt-1",
          branchId: "branch-1",
          recipientEmail: "employer@example.com",
        },
      });

      await controller.sendExcuseLetterController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when email format is invalid", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          appointmentType: "training_appointment",
          appointmentId: "apt-1",
          branchId: "branch-1",
          recipientEmail: "invalid-email",
        },
      });

      await controller.sendExcuseLetterController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when email sending fails", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          appointmentType: "training_appointment",
          appointmentId: "apt-1",
          branchId: "branch-1",
          recipientEmail: "employer@example.com",
        },
      });

      mockSendExcuseLetterEmail.mockResolvedValue({
        success: false,
        error: "SMTP connection failed",
      });

      await controller.sendExcuseLetterController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        body: {
          appointmentType: "training_appointment",
          appointmentId: "apt-1",
          branchId: "branch-1",
          recipientEmail: "employer@example.com",
        },
      });

      const error = new Error("Service error");
      mockSendExcuseLetterEmail.mockRejectedValue(error);

      await controller.sendExcuseLetterController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
