import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import type { Request, Response, NextFunction } from "express";
import type { UploadedFile } from "express-fileupload";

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

// Mock environment config
jest.unstable_mockModule("../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    AWS_S3_PRIVATE_BUCKET_NAME: "test-private-bucket",
  },
}));

// Mock file operations
const mockUploadWithCleanup = jest.fn();
const mockRobustDeleteFile = jest.fn();
jest.unstable_mockModule("../../../../src/services/files/robustFileOps.js", () => ({
  __esModule: true,
  uploadWithCleanup: mockUploadWithCleanup,
  robustDeleteFile: mockRobustDeleteFile,
}));

// Mock lesson attendance service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/lessonAttendanceService.js", () => ({
  __esModule: true,
  getAttendancesByLessonService: jest.fn() as jest.Mock<any>,
  getAttendanceService: jest.fn() as jest.Mock<any>,
  signAttendanceService: jest.fn() as jest.Mock<any>,
  updateAndSignAttendanceService: jest.fn() as jest.Mock<any>,
  bulkUpdateAttendancesService: jest.fn() as jest.Mock<any>,
  bulkSignAttendancesService: jest.fn() as jest.Mock<any>,
  BulkAttendanceUpdate: {},
}));

// Mock admin notification helper
jest.unstable_mockModule("../../../../src/utils/admin-notification-helper.js", () => ({
  __esModule: true,
  notifyFileOperationError: jest.fn(),
}));

// Mock response translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn().mockReturnValue("de"),
  createResponseMessages: jest.fn().mockReturnValue({
    attendance: {
      attendancesRetrieved: () => "Anwesenheiten abgerufen",
      retrieved: () => "Anwesenheit abgerufen",
      updated: () => "Anwesenheit aktualisiert",
      signed: () => "Anwesenheit unterschrieben",
      bulkUpdated: () => "Anwesenheiten aktualisiert",
    },
    error: {
      file: {
        noFileUploaded: () => "Keine Datei hochgeladen",
      },
    },
  }),
}));

// Helper to create mock request/response
function createMockReqRes(
  overrides: {
    params?: Record<string, string>;
    body?: Record<string, any>;
    files?: Record<string, UploadedFile | UploadedFile[]>;
  } = {}
) {
  const req = {
    params: overrides.params || {},
    body: overrides.body || {},
    files: overrides.files || null,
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

// Mock uploaded file helper
function createMockFile(name: string = "signature.png"): UploadedFile {
  return {
    name,
    data: Buffer.from("mock-file-data"),
    size: 1024,
    encoding: "utf-8",
    tempFilePath: "/tmp/test-file",
    truncated: false,
    mimetype: "image/png",
    md5: "abc123",
    mv: jest.fn(),
  } as unknown as UploadedFile;
}

// ============================================================================
// Lesson Attendance Controller Tests
// ============================================================================

describe("Lesson Attendance Controller", () => {
  let attendanceService: any;
  let controller: any;

  const mockAttendance = {
    id: "attendance-1",
    lesson_id: "lesson-1",
    student_id: "student-1",
    status: "PRESENT",
    signature_file_id: null,
    signed_at: null,
    student: {
      id: "student-1",
      first_name: "Max",
      last_name: "Mustermann",
    },
    created_at: new Date("2025-01-15T10:00:00Z"),
    updated_at: new Date("2025-01-15T10:00:00Z"),
  };

  const mockAttendance2 = {
    id: "attendance-2",
    lesson_id: "lesson-1",
    student_id: "student-2",
    status: "ABSENT",
    signature_file_id: null,
    signed_at: null,
    student: {
      id: "student-2",
      first_name: "Anna",
      last_name: "Schmidt",
    },
    created_at: new Date("2025-01-15T10:00:00Z"),
    updated_at: new Date("2025-01-15T10:00:00Z"),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    attendanceService = await import(
      "../../../../src/services/db/fahrschule/lessonAttendanceService.js"
    );
    controller = await import(
      "../../../../src/controllers/fahrschule/lessonAttendanceController.js"
    );
  });

  // ==========================================================================
  // GET /lessons/:lessonId/attendances
  // ==========================================================================

  describe("getAttendancesByLesson", () => {
    it("should return all attendances for a lesson with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { lessonId: "lesson-1" },
      });
      const mockAttendances = [mockAttendance, mockAttendance2];

      (attendanceService.getAttendancesByLessonService as jest.Mock).mockResolvedValue(
        mockAttendances
      );

      await controller.getAttendancesByLesson(req, res, next);

      expect(attendanceService.getAttendancesByLessonService).toHaveBeenCalledWith("lesson-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Anwesenheiten abgerufen",
        data: mockAttendances,
      });
      expect(next).not.toHaveBeenCalled();
    });

    it("should return empty array when no attendances exist", async () => {
      const { req, res, next } = createMockReqRes({
        params: { lessonId: "lesson-1" },
      });

      (attendanceService.getAttendancesByLessonService as jest.Mock).mockResolvedValue([]);

      await controller.getAttendancesByLesson(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Anwesenheiten abgerufen",
        data: [],
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { lessonId: "lesson-1" },
      });
      const error = new Error("Database error");

      (attendanceService.getAttendancesByLessonService as jest.Mock).mockRejectedValue(error);

      await controller.getAttendancesByLesson(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /attendances/:attendanceId
  // ==========================================================================

  describe("getAttendance", () => {
    it("should return single attendance with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { attendanceId: "attendance-1" },
      });

      (attendanceService.getAttendanceService as jest.Mock).mockResolvedValue(mockAttendance);

      await controller.getAttendance(req, res, next);

      expect(attendanceService.getAttendanceService).toHaveBeenCalledWith("attendance-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Anwesenheit abgerufen",
        data: mockAttendance,
      });
    });

    it("should call next with error when attendance not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { attendanceId: "non-existent" },
      });
      const error = new Error("Attendance not found");

      (attendanceService.getAttendanceService as jest.Mock).mockRejectedValue(error);

      await controller.getAttendance(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // PATCH /attendances/:attendanceId
  // ==========================================================================

  describe("updateAttendance", () => {
    it("should update attendance status without signature", async () => {
      const { req, res, next } = createMockReqRes({
        params: { attendanceId: "attendance-1" },
        body: { status: "EXCUSED" },
      });
      const updatedAttendance = { ...mockAttendance, status: "EXCUSED" };

      (attendanceService.updateAndSignAttendanceService as jest.Mock).mockResolvedValue(
        updatedAttendance
      );

      await controller.updateAttendance(req, res, next);

      expect(attendanceService.updateAndSignAttendanceService).toHaveBeenCalledWith(
        "attendance-1",
        { status: "EXCUSED" },
        undefined
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Anwesenheit aktualisiert",
        data: updatedAttendance,
      });
    });

    it("should update attendance with signature file", async () => {
      const mockFile = createMockFile();
      const { req, res, next } = createMockReqRes({
        params: { attendanceId: "attendance-1" },
        body: { status: "PRESENT" },
        files: { signature: mockFile },
      });

      const signedAttendance = {
        ...mockAttendance,
        status: "PRESENT",
        signature_file_id: "uploaded-sig-id",
        signed_at: new Date(),
      };

      mockUploadWithCleanup.mockResolvedValue("uploaded-sig-id");
      (attendanceService.updateAndSignAttendanceService as jest.Mock).mockResolvedValue(
        signedAttendance
      );

      await controller.updateAttendance(req, res, next);

      expect(mockUploadWithCleanup).toHaveBeenCalledWith(mockFile, { bucket: "test-private-bucket" });
      expect(attendanceService.updateAndSignAttendanceService).toHaveBeenCalledWith(
        "attendance-1",
        { status: "PRESENT" },
        "uploaded-sig-id"
      );
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should cleanup uploaded file if database update fails", async () => {
      const mockFile = createMockFile();
      const { req, res, next } = createMockReqRes({
        params: { attendanceId: "attendance-1" },
        body: { status: "PRESENT" },
        files: { signature: mockFile },
      });
      const dbError = new Error("Database error");

      mockUploadWithCleanup.mockResolvedValue("uploaded-sig-id");
      (attendanceService.updateAndSignAttendanceService as jest.Mock).mockRejectedValue(dbError);
      mockRobustDeleteFile.mockResolvedValue(undefined);

      await controller.updateAttendance(req, res, next);

      expect(mockRobustDeleteFile).toHaveBeenCalledWith("uploaded-sig-id");
      expect(next).toHaveBeenCalledWith(dbError);
    });

    it("should handle signature as array", async () => {
      const mockFile = createMockFile();
      const { req, res, next } = createMockReqRes({
        params: { attendanceId: "attendance-1" },
        body: { status: "PRESENT" },
        files: { signature: [mockFile] },
      });

      mockUploadWithCleanup.mockResolvedValue("uploaded-sig-id");
      (attendanceService.updateAndSignAttendanceService as jest.Mock).mockResolvedValue(
        mockAttendance
      );

      await controller.updateAttendance(req, res, next);

      expect(mockUploadWithCleanup).toHaveBeenCalledWith(mockFile, { bucket: "test-private-bucket" });
    });
  });

  // ==========================================================================
  // POST /attendances/:attendanceId/sign
  // ==========================================================================

  describe("signAttendance", () => {
    it("should sign attendance with signature file", async () => {
      const mockFile = createMockFile();
      const { req, res, next } = createMockReqRes({
        params: { attendanceId: "attendance-1" },
        files: { signature: mockFile },
      });

      const signedAttendance = {
        ...mockAttendance,
        signature_file_id: "uploaded-sig-id",
        signed_at: new Date(),
      };

      mockUploadWithCleanup.mockResolvedValue("uploaded-sig-id");
      (attendanceService.signAttendanceService as jest.Mock).mockResolvedValue(signedAttendance);

      await controller.signAttendance(req, res, next);

      expect(mockUploadWithCleanup).toHaveBeenCalledWith(mockFile, { bucket: "test-private-bucket" });
      expect(attendanceService.signAttendanceService).toHaveBeenCalledWith(
        "attendance-1",
        "uploaded-sig-id"
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Anwesenheit unterschrieben",
        data: signedAttendance,
      });
    });

    it("should return 400 when no signature file is uploaded", async () => {
      const { req, res, next } = createMockReqRes({
        params: { attendanceId: "attendance-1" },
      });

      await controller.signAttendance(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: "Keine Datei hochgeladen",
      });
      expect(attendanceService.signAttendanceService).not.toHaveBeenCalled();
    });

    it("should cleanup uploaded file if database update fails", async () => {
      const mockFile = createMockFile();
      const { req, res, next } = createMockReqRes({
        params: { attendanceId: "attendance-1" },
        files: { signature: mockFile },
      });
      const dbError = new Error("Database error");

      mockUploadWithCleanup.mockResolvedValue("uploaded-sig-id");
      (attendanceService.signAttendanceService as jest.Mock).mockRejectedValue(dbError);
      mockRobustDeleteFile.mockResolvedValue(undefined);

      await controller.signAttendance(req, res, next);

      expect(mockRobustDeleteFile).toHaveBeenCalledWith("uploaded-sig-id");
      expect(next).toHaveBeenCalledWith(dbError);
    });
  });

  // ==========================================================================
  // PATCH /lessons/:lessonId/attendances/bulk
  // ==========================================================================

  describe("bulkUpdateAttendances", () => {
    it("should bulk update attendances successfully", async () => {
      const { req, res, next } = createMockReqRes({
        params: { lessonId: "lesson-1" },
        body: {
          updates: [
            { attendance_id: "attendance-1", status: "PRESENT" },
            { attendance_id: "attendance-2", status: "ABSENT" },
          ],
        },
      });

      const updatedAttendances = [
        { ...mockAttendance, status: "PRESENT" },
        { ...mockAttendance2, status: "ABSENT" },
      ];

      (attendanceService.bulkUpdateAttendancesService as jest.Mock).mockResolvedValue(
        updatedAttendances
      );

      await controller.bulkUpdateAttendances(req, res, next);

      expect(attendanceService.bulkUpdateAttendancesService).toHaveBeenCalledWith("lesson-1", [
        { attendance_id: "attendance-1", status: "PRESENT" },
        { attendance_id: "attendance-2", status: "ABSENT" },
      ]);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Anwesenheiten aktualisiert",
        data: updatedAttendances,
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { lessonId: "lesson-1" },
        body: {
          updates: [{ attendance_id: "attendance-1", status: "PRESENT" }],
        },
      });
      const error = new Error("Database error");

      (attendanceService.bulkUpdateAttendancesService as jest.Mock).mockRejectedValue(error);

      await controller.bulkUpdateAttendances(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should handle empty updates array", async () => {
      const { req, res, next } = createMockReqRes({
        params: { lessonId: "lesson-1" },
        body: { updates: [] },
      });

      (attendanceService.bulkUpdateAttendancesService as jest.Mock).mockResolvedValue([]);

      await controller.bulkUpdateAttendances(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Anwesenheiten aktualisiert",
        data: [],
      });
    });
  });
});
