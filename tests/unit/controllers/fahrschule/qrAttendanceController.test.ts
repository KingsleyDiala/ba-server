/**
 * QR Attendance Controller Tests
 * Tests for QR token generation and student self-sign endpoints
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { LessonStatus, AttendanceStatus } from "@prisma/client";

// Mock prisma
const mockPrisma = {
  lesson: {
    findUnique: jest.fn() as jest.Mock<any>,
  },
  lessonAttendance: {
    findFirst: jest.fn() as jest.Mock<any>,
  },
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock env
jest.unstable_mockModule("../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    JWT_SECRET: "test-secret-for-qr-attendance-testing",
    AWS_S3_PRIVATE_BUCKET_NAME: "test-private-bucket",
  },
}));

// Mock crypto-utils
const mockGenerateToken = jest.fn() as jest.Mock<any>;
const mockValidateToken = jest.fn() as jest.Mock<any>;

jest.unstable_mockModule("../../../../src/utils/crypto-utils.js", () => ({
  __esModule: true,
  generateAttendanceQrToken: mockGenerateToken,
  validateAttendanceQrToken: mockValidateToken,
}));

// Mock sign attendance service
const mockSignAttendanceService = jest.fn() as jest.Mock<any>;
jest.unstable_mockModule("../../../../src/services/db/fahrschule/lessonAttendanceService.js", () => ({
  __esModule: true,
  signAttendanceService: mockSignAttendanceService,
}));

// Mock file upload service
const mockUploadFileService = jest.fn() as jest.Mock<any>;
jest.unstable_mockModule("../../../../src/services/db/fahrschule/files-service.js", () => ({
  __esModule: true,
  uploadFileService: mockUploadFileService,
}));

// Mock response translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "de"),
  createResponseMessages: jest.fn(() => ({
    error: {
      auth: { accessDenied: () => "Access denied" },
      general: (key: string) => key,
    },
    attendance: {
      signed: () => "Attendance signed successfully",
    },
  })),
}));

// Mock logger
jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  },
}));

// Helper to create mock request/response/next
function createMockReq(overrides: Record<string, any> = {}) {
  return {
    params: {},
    body: {},
    user: { entity_id: "student-entity-1" },
    headers: {},
    ...overrides,
  } as any;
}

function createMockRes() {
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
  return res as any;
}

describe("QR Attendance Controller", () => {
  let qrAttendanceController: typeof import("../../../../src/controllers/fahrschule/qrAttendanceController.js");

  beforeAll(async () => {
    qrAttendanceController = await import(
      "../../../../src/controllers/fahrschule/qrAttendanceController.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // =========================================================================
  // GET /api/v1/fahrschule/lessons/:lessonId/qr-token
  // =========================================================================
  describe("getQrToken", () => {
    it("should generate a QR token for a valid scheduled lesson", async () => {
      const req = createMockReq({
        params: { lessonId: "lesson-1" },
        user: { entity_id: "instructor-1" },
      });
      const res = createMockRes();
      const next = jest.fn();

      mockPrisma.lesson.findUnique.mockResolvedValue({
        id: "lesson-1",
        status: LessonStatus.SCHEDULED,
        start: new Date(Date.now() - 10 * 60 * 1000), // started 10 min ago
        instructor_id: "instructor-1",
      });

      mockGenerateToken.mockReturnValue("a".repeat(64));

      await qrAttendanceController.getQrToken(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: expect.objectContaining({
            token: "a".repeat(64),
            lessonId: "lesson-1",
            expiresInMs: 30000,
          }),
        })
      );
    });

    it("should reject if instructor is not assigned to the lesson", async () => {
      const req = createMockReq({
        params: { lessonId: "lesson-1" },
        user: { entity_id: "wrong-instructor" },
      });
      const res = createMockRes();
      const next = jest.fn();

      mockPrisma.lesson.findUnique.mockResolvedValue({
        id: "lesson-1",
        status: LessonStatus.SCHEDULED,
        start: new Date(Date.now() - 10 * 60 * 1000),
        instructor_id: "instructor-1",
      });

      await qrAttendanceController.getQrToken(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });

    it("should reject if lesson is not SCHEDULED", async () => {
      const req = createMockReq({
        params: { lessonId: "lesson-1" },
        user: { entity_id: "instructor-1" },
      });
      const res = createMockRes();
      const next = jest.fn();

      mockPrisma.lesson.findUnique.mockResolvedValue({
        id: "lesson-1",
        status: LessonStatus.COMPLETED,
        start: new Date(),
        instructor_id: "instructor-1",
      });

      await qrAttendanceController.getQrToken(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });

    it("should reject if lesson has not started yet (beyond early window)", async () => {
      const req = createMockReq({
        params: { lessonId: "lesson-1" },
        user: { entity_id: "instructor-1" },
      });
      const res = createMockRes();
      const next = jest.fn();

      mockPrisma.lesson.findUnique.mockResolvedValue({
        id: "lesson-1",
        status: LessonStatus.SCHEDULED,
        start: new Date(Date.now() + 60 * 60 * 1000), // 1 hour in the future
        instructor_id: "instructor-1",
      });

      await qrAttendanceController.getQrToken(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });

    it("should reject if lesson is not found", async () => {
      const req = createMockReq({
        params: { lessonId: "nonexistent" },
        user: { entity_id: "instructor-1" },
      });
      const res = createMockRes();
      const next = jest.fn();

      mockPrisma.lesson.findUnique.mockResolvedValue(null);

      await qrAttendanceController.getQrToken(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });
  });

  // =========================================================================
  // POST /api/v1/fahrschule/lessons/:lessonId/student-self-sign
  // =========================================================================
  describe("studentSelfSign", () => {
    const validReq = () =>
      createMockReq({
        params: { lessonId: "lesson-1" },
        body: {
          qrToken: "b".repeat(64),
          signatureBase64: "iVBORw0KGgoAAAANSUhEUg==", // dummy base64
        },
        user: { entity_id: "student-1" },
      });

    const mockLessonWithStudents = {
      id: "lesson-1",
      status: LessonStatus.SCHEDULED,
      start: new Date(Date.now() - 10 * 60 * 1000),
      instructor_id: "instructor-1",
      students: [{ id: "student-1" }, { id: "student-2" }],
    };

    it("should sign attendance for a valid QR scan", async () => {
      const req = validReq();
      const res = createMockRes();
      const next = jest.fn();

      mockPrisma.lesson.findUnique.mockResolvedValue(mockLessonWithStudents);
      mockValidateToken.mockReturnValue(true);
      mockPrisma.lessonAttendance.findFirst.mockResolvedValue({
        id: "att-1",
        lesson_id: "lesson-1",
        student_id: "student-1",
        status: AttendanceStatus.PENDING,
        signature_id: null,
      });
      mockUploadFileService.mockResolvedValue({
        fileRecord: { id: "file-1" },
      });
      mockSignAttendanceService.mockResolvedValue({
        id: "att-1",
        status: AttendanceStatus.PRESENT,
        signature_id: "file-1",
      });

      await qrAttendanceController.studentSelfSign(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
        })
      );
      expect(mockSignAttendanceService).toHaveBeenCalledWith("att-1", "file-1");
    });

    it("should reject if QR token is invalid/expired", async () => {
      const req = validReq();
      const res = createMockRes();
      const next = jest.fn();

      mockPrisma.lesson.findUnique.mockResolvedValue(mockLessonWithStudents);
      mockValidateToken.mockReturnValue(false);

      await qrAttendanceController.studentSelfSign(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
      expect(mockSignAttendanceService).not.toHaveBeenCalled();
    });

    it("should reject if student is not enrolled in the lesson", async () => {
      const req = createMockReq({
        params: { lessonId: "lesson-1" },
        body: {
          qrToken: "b".repeat(64),
          signatureBase64: "iVBORw0KGgoAAAANSUhEUg==",
        },
        user: { entity_id: "not-enrolled-student" },
      });
      const res = createMockRes();
      const next = jest.fn();

      mockPrisma.lesson.findUnique.mockResolvedValue(mockLessonWithStudents);
      mockValidateToken.mockReturnValue(true);

      await qrAttendanceController.studentSelfSign(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });

    it("should reject if attendance is already signed", async () => {
      const req = validReq();
      const res = createMockRes();
      const next = jest.fn();

      mockPrisma.lesson.findUnique.mockResolvedValue(mockLessonWithStudents);
      mockValidateToken.mockReturnValue(true);
      mockPrisma.lessonAttendance.findFirst.mockResolvedValue({
        id: "att-1",
        lesson_id: "lesson-1",
        student_id: "student-1",
        status: AttendanceStatus.PRESENT,
        signature_id: "already-signed-file",
      });

      await qrAttendanceController.studentSelfSign(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });

    it("should reject if student is marked ABSENT", async () => {
      const req = validReq();
      const res = createMockRes();
      const next = jest.fn();

      mockPrisma.lesson.findUnique.mockResolvedValue(mockLessonWithStudents);
      mockValidateToken.mockReturnValue(true);
      mockPrisma.lessonAttendance.findFirst.mockResolvedValue({
        id: "att-1",
        lesson_id: "lesson-1",
        student_id: "student-1",
        status: AttendanceStatus.ABSENT,
        signature_id: null,
      });

      await qrAttendanceController.studentSelfSign(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });

    it("should reject if student is marked EXCUSED", async () => {
      const req = validReq();
      const res = createMockRes();
      const next = jest.fn();

      mockPrisma.lesson.findUnique.mockResolvedValue(mockLessonWithStudents);
      mockValidateToken.mockReturnValue(true);
      mockPrisma.lessonAttendance.findFirst.mockResolvedValue({
        id: "att-1",
        lesson_id: "lesson-1",
        student_id: "student-1",
        status: AttendanceStatus.EXCUSED,
        signature_id: null,
      });

      await qrAttendanceController.studentSelfSign(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });

    it("should reject if lesson has not started yet", async () => {
      const req = validReq();
      const res = createMockRes();
      const next = jest.fn();

      mockPrisma.lesson.findUnique.mockResolvedValue({
        ...mockLessonWithStudents,
        start: new Date(Date.now() + 60 * 60 * 1000), // 1 hour in future
      });
      mockValidateToken.mockReturnValue(true);

      await qrAttendanceController.studentSelfSign(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });

    it("should reject if no attendance record exists for the student", async () => {
      const req = validReq();
      const res = createMockRes();
      const next = jest.fn();

      mockPrisma.lesson.findUnique.mockResolvedValue(mockLessonWithStudents);
      mockValidateToken.mockReturnValue(true);
      mockPrisma.lessonAttendance.findFirst.mockResolvedValue(null);

      await qrAttendanceController.studentSelfSign(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });

    it("should handle base64 data URL prefix stripping", async () => {
      const req = createMockReq({
        params: { lessonId: "lesson-1" },
        body: {
          qrToken: "b".repeat(64),
          signatureBase64: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==",
        },
        user: { entity_id: "student-1" },
      });
      const res = createMockRes();
      const next = jest.fn();

      mockPrisma.lesson.findUnique.mockResolvedValue(mockLessonWithStudents);
      mockValidateToken.mockReturnValue(true);
      mockPrisma.lessonAttendance.findFirst.mockResolvedValue({
        id: "att-1",
        lesson_id: "lesson-1",
        student_id: "student-1",
        status: AttendanceStatus.PENDING,
        signature_id: null,
      });
      mockUploadFileService.mockResolvedValue({
        fileRecord: { id: "file-1" },
      });
      mockSignAttendanceService.mockResolvedValue({
        id: "att-1",
        status: AttendanceStatus.PRESENT,
        signature_id: "file-1",
      });

      await qrAttendanceController.studentSelfSign(req, res, next);

      // Should have called uploadFileService with the stripped base64
      expect(mockUploadFileService).toHaveBeenCalledWith(
        expect.objectContaining({
          file: expect.objectContaining({
            name: "signature.png",
            mimetype: "image/png",
          }),
        })
      );
      expect(res.status).toHaveBeenCalledWith(200);
    });
  });
});
