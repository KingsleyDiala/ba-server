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
  default: jest.fn((fn) => fn),
}));

// Mock the training appointment service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/trainingAppointment.js", () => ({
  __esModule: true,
  getAllTrainingAppointments: jest.fn() as jest.Mock<any>,
  getTrainingAppointment: jest.fn() as jest.Mock<any>,
  createTestAppointment: jest.fn() as jest.Mock<any>,
  deleteTrainingAppointments: jest.fn() as jest.Mock<any>,
  createDriveAppointment: jest.fn() as jest.Mock<any>,
  updateTestAppointment: jest.fn() as jest.Mock<any>,
  updateDriveAppointment: jest.fn() as jest.Mock<any>,
  startLesson: jest.fn() as jest.Mock<any>,
  completeLesson: jest.fn() as jest.Mock<any>,
  markNoShow: jest.fn() as jest.Mock<any>,
  cancelAppointment: jest.fn() as jest.Mock<any>,
}));

// Mock file operations
jest.unstable_mockModule("../../../../src/services/files/robustFileOps.js", () => ({
  __esModule: true,
  uploadWithCleanup: jest.fn() as jest.Mock<any>,
  robustDeleteFile: jest.fn() as jest.Mock<any>,
}));

// Mock env
jest.unstable_mockModule("../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    AWS_S3_PRIVATE_BUCKET_NAME: "test-private-bucket",
  },
}));

// Mock translation helpers
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({
    appointment: {
      deleted: () => "Appointment deleted successfully",
      deletedMultiple: () => "Appointments deleted successfully",
    },
    general: {
      dataSaved: () => "Data saved successfully",
      dataDeleted: () => "Data deleted successfully",
    },
    error: {
      auth: {
        authenticationRequired: () => "Authentication required",
        accessDenied: () => "Instructor access required",
      },
      general: (key: string) => `Error: ${key}`,
    },
  })),
  createTranslationHelpers: jest.fn(() => ({
    tSuccess: (key: string) => `Success: ${key}`,
    tError: (key: string) => `Error: ${key}`,
  })),
}));

// Helper to create mock request/response
function createMockReqRes(overrides: {
  account?: { id?: string; entity_id?: string };
  instructor?: { id?: string };
  user?: { id?: string };
  params?: Record<string, string>;
  query?: Record<string, string>;
  body?: Record<string, any>;
  headers?: Record<string, string>;
  files?: Record<string, any>;
} = {}) {
  const req = {
    params: overrides.params || {},
    query: overrides.query || {},
    body: overrides.body || {},
    account: overrides.account || { id: "account-1", entity_id: "instructor-1" },
    instructor: overrides.instructor,
    user: overrides.user,
    headers: overrides.headers || {},
    files: overrides.files,
    ip: "127.0.0.1",
    get: jest.fn().mockReturnValue("test-user-agent"),
  } as unknown as Request;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    send: jest.fn().mockReturnThis(),
    set: jest.fn().mockReturnThis(),
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

// ============================================================================
// Appointment Controller Tests
// ============================================================================

describe("Appointment Controller", () => {
  let appointmentService: any;
  let fileOpsService: any;
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    appointmentService = await import(
      "../../../../src/services/db/fahrschule/trainingAppointment.js"
    );
    fileOpsService = await import("../../../../src/services/files/robustFileOps.js");
    controller = await import("../../../../src/controllers/fahrschule/appointmentController.js");
  });

  // ==========================================================================
  // getAppointments
  // ==========================================================================

  describe("getAppointments", () => {
    it("should return all appointments", async () => {
      const { req, res, next } = createMockReqRes();

      const mockAppointments = [
        {
          id: "appointment-1",
          start: new Date("2025-01-20T10:00:00Z"),
          end: new Date("2025-01-20T11:00:00Z"),
          status: "SCHEDULED",
        },
        {
          id: "appointment-2",
          start: new Date("2025-01-21T10:00:00Z"),
          end: new Date("2025-01-21T11:00:00Z"),
          status: "COMPLETED",
        },
      ];

      (appointmentService.getAllTrainingAppointments as jest.Mock<any>).mockResolvedValue(
        mockAppointments
      );

      await controller.getAppointments(req, res, next);

      expect(appointmentService.getAllTrainingAppointments).toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockAppointments);
    });

    it("should call next on error", async () => {
      const { req, res, next } = createMockReqRes();

      const error = new Error("Database error");
      (appointmentService.getAllTrainingAppointments as jest.Mock<any>).mockRejectedValue(error);

      await controller.getAppointments(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // getAppointment
  // ==========================================================================

  describe("getAppointment", () => {
    it("should return a single appointment by ID", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "appointment-1" },
      });

      const mockAppointment = {
        id: "appointment-1",
        start: new Date("2025-01-20T10:00:00Z"),
        end: new Date("2025-01-20T11:00:00Z"),
        status: "SCHEDULED",
        student: {
          id: "student-1",
          first_name: "Max",
          last_name: "Mustermann",
        },
        instructor: {
          id: "instructor-1",
          first_name: "Hans",
          last_name: "Fahrer",
        },
      };

      (appointmentService.getTrainingAppointment as jest.Mock<any>).mockResolvedValue(
        mockAppointment
      );

      await controller.getAppointment(req, res, next);

      expect(appointmentService.getTrainingAppointment).toHaveBeenCalledWith("appointment-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockAppointment);
    });

    it("should call next on error", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
      });

      const error = new Error("Appointment not found");
      (appointmentService.getTrainingAppointment as jest.Mock<any>).mockRejectedValue(error);

      await controller.getAppointment(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // createTestAppointmentController
  // ==========================================================================

  describe("createTestAppointmentController", () => {
    it("should create a test appointment successfully", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          type: "THEORY_EXAM",
          start: "2025-01-20T10:00:00Z",
          end: "2025-01-20T11:00:00Z",
          student: "student-1",
          class: "class-1",
          instructor: "instructor-1",
          price: 150,
          notes: "Theory exam appointment",
        },
      });

      const mockCreatedAppointment = {
        id: "test-appointment-1",
        type: "THEORY_EXAM",
        status: "SCHEDULED",
      };

      (appointmentService.createTestAppointment as jest.Mock<any>).mockResolvedValue(
        mockCreatedAppointment
      );

      await controller.createTestAppointmentController(req, res, next);

      expect(appointmentService.createTestAppointment).toHaveBeenCalledWith(req.body, "en");
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(mockCreatedAppointment);
    });

    it("should call next on error", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          type: "THEORY_EXAM",
          start: "2025-01-20T10:00:00Z",
          end: "2025-01-20T11:00:00Z",
          student: "student-1",
          class: "class-1",
        },
      });

      const error = new Error("Invalid appointment data");
      (appointmentService.createTestAppointment as jest.Mock<any>).mockRejectedValue(error);

      await controller.createTestAppointmentController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // createDriveAppointmentController
  // ==========================================================================

  describe("createDriveAppointmentController", () => {
    it("should create a drive appointment successfully", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          product_id: "product-1",
          start: "2025-01-20T10:00:00Z",
          end: "2025-01-20T11:00:00Z",
          student: "student-1",
          instructor: "instructor-1",
          vehicle: "vehicle-1",
          class: "class-1",
          units: 2,
          price: 100,
          email_invoice: true,
        },
      });

      const mockCreatedAppointment = {
        isOverlapping: false,
        data: {
          id: "drive-appointment-1",
          type: "NORMAL",
          status: "SCHEDULED",
        },
      };

      (appointmentService.createDriveAppointment as jest.Mock<any>).mockResolvedValue(
        mockCreatedAppointment
      );

      await controller.createDriveAppointmentController(req, res, next);

      expect(appointmentService.createDriveAppointment).toHaveBeenCalledWith(req.body, "en");
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(mockCreatedAppointment.data);
    });

    it("should return 409 when there is an overlapping appointment", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          product_id: "product-1",
          start: "2025-01-20T10:00:00Z",
          end: "2025-01-20T11:00:00Z",
          student: "student-1",
          instructor: "instructor-1",
          vehicle: "vehicle-1",
          class: "class-1",
          units: 2,
        },
      });

      const mockOverlappingResult = {
        isOverlapping: true,
        data: {
          message: "Time slot conflict detected",
          conflictingAppointments: [{ id: "existing-1" }],
        },
      };

      (appointmentService.createDriveAppointment as jest.Mock<any>).mockResolvedValue(
        mockOverlappingResult
      );

      await controller.createDriveAppointmentController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(res.json).toHaveBeenCalledWith(mockOverlappingResult.data);
    });

    it("should call next on error", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          product_id: "product-1",
          start: "2025-01-20T10:00:00Z",
          end: "2025-01-20T11:00:00Z",
          student: "student-1",
        },
      });

      const error = new Error("Invalid appointment data");
      (appointmentService.createDriveAppointment as jest.Mock<any>).mockRejectedValue(error);

      await controller.createDriveAppointmentController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // updateTestAppointmentController
  // ==========================================================================

  describe("updateTestAppointmentController", () => {
    it("should update a test appointment successfully", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "test-appointment-1" },
        body: {
          start: "2025-01-21T10:00:00Z",
          end: "2025-01-21T11:00:00Z",
          notes: "Updated notes",
        },
      });

      const mockUpdatedAppointment = {
        id: "test-appointment-1",
        start: new Date("2025-01-21T10:00:00Z"),
        end: new Date("2025-01-21T11:00:00Z"),
        notes: "Updated notes",
      };

      (appointmentService.updateTestAppointment as jest.Mock<any>).mockResolvedValue(
        mockUpdatedAppointment
      );

      await controller.updateTestAppointmentController(req, res, next);

      expect(appointmentService.updateTestAppointment).toHaveBeenCalledWith(
        "test-appointment-1",
        req.body
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockUpdatedAppointment);
    });

    it("should call next on error", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "test-appointment-1" },
        body: { notes: "Updated notes" },
      });

      const error = new Error("Appointment not found");
      (appointmentService.updateTestAppointment as jest.Mock<any>).mockRejectedValue(error);

      await controller.updateTestAppointmentController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // updateDriveAppointmentController
  // ==========================================================================

  describe("updateDriveAppointmentController", () => {
    it("should update a drive appointment successfully without file upload", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "drive-appointment-1" },
        body: {
          start: "2025-01-21T10:00:00Z",
          end: "2025-01-21T11:00:00Z",
          notes: "Updated notes",
        },
      });

      const mockUpdatedAppointment = {
        isOverlapping: false,
        data: {
          id: "drive-appointment-1",
          notes: "Updated notes",
        },
      };

      (appointmentService.updateDriveAppointment as jest.Mock<any>).mockResolvedValue(
        mockUpdatedAppointment
      );

      await controller.updateDriveAppointmentController(req, res, next);

      expect(appointmentService.updateDriveAppointment).toHaveBeenCalledWith(
        "drive-appointment-1",
        expect.any(Object),
        "en"
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockUpdatedAppointment.data);
    });

    it("should return 409 when update causes overlap", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "drive-appointment-1" },
        body: {
          start: "2025-01-21T10:00:00Z",
          end: "2025-01-21T11:00:00Z",
        },
      });

      const mockOverlappingResult = {
        isOverlapping: true,
        data: {
          message: "Time slot conflict detected",
        },
      };

      (appointmentService.updateDriveAppointment as jest.Mock<any>).mockResolvedValue(
        mockOverlappingResult
      );

      await controller.updateDriveAppointmentController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(res.json).toHaveBeenCalledWith(mockOverlappingResult.data);
    });

    it("should upload signature and update appointment", async () => {
      const mockFile = {
        name: "signature.png",
        data: Buffer.from("mock-signature-data"),
        mimetype: "image/png",
      };

      const { req, res, next } = createMockReqRes({
        params: { id: "drive-appointment-1" },
        body: { notes: "Signed lesson" },
        files: { signature: mockFile },
      });

      (fileOpsService.uploadWithCleanup as jest.Mock<any>).mockResolvedValue("signature-file-id");

      const mockUpdatedAppointment = {
        isOverlapping: false,
        data: {
          id: "drive-appointment-1",
          signature_id: "signature-file-id",
        },
      };

      (appointmentService.updateDriveAppointment as jest.Mock<any>).mockResolvedValue(
        mockUpdatedAppointment
      );

      await controller.updateDriveAppointmentController(req, res, next);

      expect(fileOpsService.uploadWithCleanup).toHaveBeenCalledWith(mockFile, {
        bucket: "test-private-bucket",
      });
      expect(appointmentService.updateDriveAppointment).toHaveBeenCalledWith(
        "drive-appointment-1",
        expect.objectContaining({ signatureId: "signature-file-id" }),
        "en"
      );
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should cleanup uploaded file if update fails", async () => {
      const mockFile = {
        name: "signature.png",
        data: Buffer.from("mock-signature-data"),
        mimetype: "image/png",
      };

      const { req, res, next } = createMockReqRes({
        params: { id: "drive-appointment-1" },
        body: { notes: "Signed lesson" },
        files: { signature: mockFile },
      });

      (fileOpsService.uploadWithCleanup as jest.Mock<any>).mockResolvedValue("signature-file-id");

      const error = new Error("Update failed");
      (appointmentService.updateDriveAppointment as jest.Mock<any>).mockRejectedValue(error);

      await controller.updateDriveAppointmentController(req, res, next);

      expect(fileOpsService.robustDeleteFile).toHaveBeenCalledWith("signature-file-id");
      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // deleteAppointmentController
  // ==========================================================================

  describe("deleteAppointmentController", () => {
    it("should delete a single appointment", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["appointment-1"] },
      });

      (appointmentService.deleteTrainingAppointments as jest.Mock<any>).mockResolvedValue(
        undefined
      );

      await controller.deleteAppointmentController(req, res, next);

      expect(appointmentService.deleteTrainingAppointments).toHaveBeenCalledWith(["appointment-1"]);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        deleted: ["appointment-1"],
        message: "Appointment deleted successfully",
      });
    });

    it("should delete multiple appointments", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["appointment-1", "appointment-2", "appointment-3"] },
      });

      (appointmentService.deleteTrainingAppointments as jest.Mock<any>).mockResolvedValue(
        undefined
      );

      await controller.deleteAppointmentController(req, res, next);

      expect(appointmentService.deleteTrainingAppointments).toHaveBeenCalledWith([
        "appointment-1",
        "appointment-2",
        "appointment-3",
      ]);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        deleted: ["appointment-1", "appointment-2", "appointment-3"],
        message: "Appointments deleted successfully",
      });
    });

    it("should call next on error", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["appointment-1"] },
      });

      const error = new Error("Delete failed");
      (appointmentService.deleteTrainingAppointments as jest.Mock<any>).mockRejectedValue(error);

      await controller.deleteAppointmentController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // startLessonController
  // ==========================================================================

  describe("startLessonController", () => {
    it("should start a lesson successfully", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "appointment-1" },
        instructor: { id: "instructor-1" },
      });

      const mockResult = {
        message: "Lesson started successfully",
        appointment: {
          id: "appointment-1",
          status: "IN_PROGRESS",
        },
      };

      (appointmentService.startLesson as jest.Mock<any>).mockResolvedValue(mockResult);

      await controller.startLessonController(req, res, next);

      expect(appointmentService.startLesson).toHaveBeenCalledWith(
        "appointment-1",
        "instructor-1",
        "en"
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        message: mockResult.message,
        data: mockResult.appointment,
      });
    });

    it("should return 403 when instructor is not authenticated", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "appointment-1" },
      });

      await controller.startLessonController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({ message: "Instructor access required" });
    });

    it("should call next on error", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "appointment-1" },
        instructor: { id: "instructor-1" },
      });

      const error = new Error("Cannot start lesson - not scheduled");
      (appointmentService.startLesson as jest.Mock<any>).mockRejectedValue(error);

      await controller.startLessonController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // completeLessonController
  // ==========================================================================

  describe("completeLessonController", () => {
    it("should complete a lesson successfully", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "appointment-1" },
        instructor: { id: "instructor-1" },
        body: { notes: "Good progress" },
      });

      const mockResult = {
        message: "Lesson completed successfully",
        appointment: {
          id: "appointment-1",
          status: "COMPLETED",
          notes: "Good progress",
        },
      };

      (appointmentService.completeLesson as jest.Mock<any>).mockResolvedValue(mockResult);

      await controller.completeLessonController(req, res, next);

      expect(appointmentService.completeLesson).toHaveBeenCalledWith(
        "appointment-1",
        "instructor-1",
        "Good progress",
        "en",
        undefined
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        message: mockResult.message,
        data: mockResult.appointment,
      });
    });

    it("should complete lesson without notes", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "appointment-1" },
        instructor: { id: "instructor-1" },
        body: {},
      });

      const mockResult = {
        message: "Lesson completed successfully",
        appointment: {
          id: "appointment-1",
          status: "COMPLETED",
        },
      };

      (appointmentService.completeLesson as jest.Mock<any>).mockResolvedValue(mockResult);

      await controller.completeLessonController(req, res, next);

      expect(appointmentService.completeLesson).toHaveBeenCalledWith(
        "appointment-1",
        "instructor-1",
        undefined,
        "en",
        undefined
      );
    });

    it("should return 403 when instructor is not authenticated", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "appointment-1" },
      });

      await controller.completeLessonController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
    });
  });

  // ==========================================================================
  // markNoShowController
  // ==========================================================================

  describe("markNoShowController", () => {
    it("should mark student as no-show successfully", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "appointment-1" },
        instructor: { id: "instructor-1" },
        body: { notes: "Student did not arrive" },
      });

      const mockResult = {
        message: "Student marked as no-show",
        appointment: {
          id: "appointment-1",
          status: "NO_SHOW",
        },
        feeApplied: true,
        feePercent: 100,
      };

      (appointmentService.markNoShow as jest.Mock<any>).mockResolvedValue(mockResult);

      await controller.markNoShowController(req, res, next);

      expect(appointmentService.markNoShow).toHaveBeenCalledWith(
        "appointment-1",
        "instructor-1",
        "Student did not arrive",
        "en"
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        message: mockResult.message,
        data: mockResult.appointment,
        feeApplied: true,
        feePercent: 100,
      });
    });

    it("should return 403 when instructor is not authenticated", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "appointment-1" },
      });

      await controller.markNoShowController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
    });
  });

  // ==========================================================================
  // cancelAppointmentByInstructorController
  // ==========================================================================

  describe("cancelAppointmentByInstructorController", () => {
    it("should cancel appointment by instructor successfully", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "appointment-1" },
        account: { id: "account-1" },
        body: { reason: "Schedule conflict" },
      });

      const mockResult = {
        message: "Appointment cancelled successfully",
        appointment: {
          id: "appointment-1",
          status: "CANCELLED",
        },
        isLateCancellation: false,
        feePercent: 0,
      };

      (appointmentService.cancelAppointment as jest.Mock<any>).mockResolvedValue(mockResult);

      await controller.cancelAppointmentByInstructorController(req, res, next);

      expect(appointmentService.cancelAppointment).toHaveBeenCalledWith(
        "appointment-1",
        "account-1",
        "INSTRUCTOR",
        "Schedule conflict",
        "en"
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        message: mockResult.message,
        data: mockResult.appointment,
        isLateCancellation: false,
        feePercent: 0,
      });
    });

    it("should return late cancellation fee info", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "appointment-1" },
        account: { id: "account-1" },
        body: { reason: "Emergency" },
      });

      const mockResult = {
        message: "Late cancellation - fee applied",
        appointment: {
          id: "appointment-1",
          status: "CANCELLED",
        },
        isLateCancellation: true,
        feePercent: 50,
      };

      (appointmentService.cancelAppointment as jest.Mock<any>).mockResolvedValue(mockResult);

      await controller.cancelAppointmentByInstructorController(req, res, next);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          isLateCancellation: true,
          feePercent: 50,
        })
      );
    });

    it("should return 403 when user is not authenticated", async () => {
      const req = {
        params: { id: "appointment-1" },
        body: {},
        account: undefined,
        headers: {},
        ip: "127.0.0.1",
        get: jest.fn().mockReturnValue("test-user-agent"),
      } as unknown as Request;

      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
      } as unknown as Response;

      const next = jest.fn() as NextFunction;

      await controller.cancelAppointmentByInstructorController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({ message: "Authentication required" });
    });
  });

  // ==========================================================================
  // cancelAppointmentByStudentController
  // ==========================================================================

  describe("cancelAppointmentByStudentController", () => {
    it("should cancel appointment by student successfully", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "appointment-1" },
        account: { id: "account-1" },
        body: { reason: "Personal reason" },
      });

      const mockResult = {
        message: "Appointment cancelled successfully",
        appointment: {
          id: "appointment-1",
          status: "CANCELLED",
        },
        isLateCancellation: false,
        feePercent: 0,
      };

      (appointmentService.cancelAppointment as jest.Mock<any>).mockResolvedValue(mockResult);

      await controller.cancelAppointmentByStudentController(req, res, next);

      expect(appointmentService.cancelAppointment).toHaveBeenCalledWith(
        "appointment-1",
        "account-1",
        "STUDENT",
        "Personal reason",
        "en"
      );
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should handle late cancellation with fee", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "appointment-1" },
        account: { id: "account-1" },
        body: {},
      });

      const mockResult = {
        message: "Late cancellation - fee applied",
        appointment: {
          id: "appointment-1",
          status: "CANCELLED",
        },
        isLateCancellation: true,
        feePercent: 100,
      };

      (appointmentService.cancelAppointment as jest.Mock<any>).mockResolvedValue(mockResult);

      await controller.cancelAppointmentByStudentController(req, res, next);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          isLateCancellation: true,
          feePercent: 100,
        })
      );
    });

    it("should return 403 when user is not authenticated", async () => {
      const req = {
        params: { id: "appointment-1" },
        body: {},
        account: undefined,
        headers: {},
        ip: "127.0.0.1",
        get: jest.fn().mockReturnValue("test-user-agent"),
      } as unknown as Request;

      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
      } as unknown as Response;

      const next = jest.fn() as NextFunction;

      await controller.cancelAppointmentByStudentController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
    });

    it("should call next on error", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "appointment-1" },
        account: { id: "account-1" },
      });

      const error = new Error("Cannot cancel - appointment already completed");
      (appointmentService.cancelAppointment as jest.Mock<any>).mockRejectedValue(error);

      await controller.cancelAppointmentByStudentController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
