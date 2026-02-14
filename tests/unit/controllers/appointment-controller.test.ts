import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock training appointment service
jest.unstable_mockModule("../../../src/services/db/fahrschule/trainingAppointment.js", () => ({
  __esModule: true,
  getAllTrainingAppointments: jest.fn(),
  getTrainingAppointment: jest.fn(),
  createTestAppointment: jest.fn(),
  deleteTrainingAppointments: jest.fn(),
  createDriveAppointment: jest.fn(),
  updateTestAppointment: jest.fn(),
  updateDriveAppointment: jest.fn(),
  startLesson: jest.fn(),
  completeLesson: jest.fn(),
  markNoShow: jest.fn(),
  cancelAppointment: jest.fn(),
}));

// Mock file operations
jest.unstable_mockModule("../../../src/services/files/robustFileOps.js", () => ({
  __esModule: true,
  uploadWithCleanup: jest.fn(),
  robustDeleteFile: jest.fn(),
}));

// Mock env config
jest.unstable_mockModule("../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    AWS_S3_PRIVATE_BUCKET_NAME: "test-private-bucket",
  },
}));

// Mock translation helpers
jest.unstable_mockModule("../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({
    appointment: {
      deleted: () => "Appointment deleted successfully",
      deletedMultiple: () => "Appointments deleted successfully",
    },
    error: {
      auth: {
        authenticationRequired: () => "Authentication required",
        accessDenied: () => "Instructor access required",
      },
    },
  })),
  createTranslationHelpers: jest.fn(() => ({
    tSuccess: (key: string) => `Success: ${key}`,
    tError: (key: string) => `Error: ${key}`,
  })),
}));

// Import mocked services
const appointmentService = (await import(
  "../../../src/services/db/fahrschule/trainingAppointment.js"
)) as any;
const fileOps = (await import("../../../src/services/files/robustFileOps.js")) as any;

// Import controller functions dynamically after all mocks
const {
  getAppointments,
  getAppointment,
  createTestAppointmentController,
  createDriveAppointmentController,
  updateTestAppointmentController,
  updateDriveAppointmentController,
  deleteAppointmentController,
  startLessonController,
  completeLessonController,
  markNoShowController,
  cancelAppointmentByInstructorController,
  cancelAppointmentByStudentController,
} = await import("../../../src/controllers/fahrschule/appointmentController.js");

describe("Appointment Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  const mockAppointment = {
    id: "appointment-1",
    type: "NORMAL",
    start: new Date("2024-03-01T09:00:00Z"),
    end: new Date("2024-03-01T10:30:00Z"),
    status: "PENDING",
    price: 75.0,
    student_id: "student-1",
    instructor_id: "instructor-1",
    vehicle_id: "vehicle-1",
    class_id: "class-1",
    student: { id: "student-1", first_name: "John", last_name: "Doe" },
    instructor: { id: "instructor-1", first_name: "Max", last_name: "Mustermann" },
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      files: null,
      instructor: null,
      account: null,
      getLanguage: jest.fn().mockReturnValue("en"),
      ip: "127.0.0.1",
      get: jest.fn().mockReturnValue("test-user-agent"),
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  // =============================================================================
  // Basic CRUD Tests
  // =============================================================================

  describe("getAppointments", () => {
    it("should return all appointments", async () => {
      const mockAppointments = [mockAppointment, { ...mockAppointment, id: "appointment-2" }];
      appointmentService.getAllTrainingAppointments.mockResolvedValue(mockAppointments);

      await getAppointments(mockReq, mockRes, mockNext);

      expect(appointmentService.getAllTrainingAppointments).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(mockAppointments);
    });

    it("should call next on error", async () => {
      const error = new Error("Database error");
      appointmentService.getAllTrainingAppointments.mockRejectedValue(error);

      await getAppointments(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("getAppointment", () => {
    it("should return a single appointment by ID", async () => {
      mockReq.params = { id: "appointment-1" };
      appointmentService.getTrainingAppointment.mockResolvedValue(mockAppointment);

      await getAppointment(mockReq, mockRes, mockNext);

      expect(appointmentService.getTrainingAppointment).toHaveBeenCalledWith("appointment-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(mockAppointment);
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "appointment-1" };
      const error = new Error("Appointment not found");
      appointmentService.getTrainingAppointment.mockRejectedValue(error);

      await getAppointment(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("createTestAppointmentController", () => {
    it("should create a test appointment successfully", async () => {
      mockReq.body = {
        type: "THEORY_TEST",
        start: "2024-03-01T09:00:00Z",
        end: "2024-03-01T10:30:00Z",
        student: "student-1",
        instructor: "instructor-1",
        class: "class-1",
        notes: "Theory test",
      };

      const createdAppointment = { ...mockAppointment, type: "THEORY_TEST" };
      appointmentService.createTestAppointment.mockResolvedValue(createdAppointment);

      await createTestAppointmentController(mockReq, mockRes, mockNext);

      expect(appointmentService.createTestAppointment).toHaveBeenCalledWith(mockReq.body, "en");
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith(createdAppointment);
    });

    it("should call next on error", async () => {
      mockReq.body = { type: "THEORY_TEST" };
      const error = new Error("Validation error");
      appointmentService.createTestAppointment.mockRejectedValue(error);

      await createTestAppointmentController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("createDriveAppointmentController", () => {
    it("should create a drive appointment successfully", async () => {
      mockReq.body = {
        product_id: "product-1",
        start: "2024-03-01T09:00:00Z",
        end: "2024-03-01T10:30:00Z",
        instructor: "instructor-1",
        student: "student-1",
        vehicle: "vehicle-1",
        class: "class-1",
        units: 2,
        email_invoice: true,
      };

      const createdAppointment = { data: mockAppointment, isOverlapping: false };
      appointmentService.createDriveAppointment.mockResolvedValue(createdAppointment);

      await createDriveAppointmentController(mockReq, mockRes, mockNext);

      expect(appointmentService.createDriveAppointment).toHaveBeenCalledWith(mockReq.body, "en");
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith(mockAppointment);
    });

    it("should return 409 for overlapping appointments", async () => {
      mockReq.body = {
        product_id: "product-1",
        start: "2024-03-01T09:00:00Z",
        end: "2024-03-01T10:30:00Z",
        instructor: "instructor-1",
        student: "student-1",
        vehicle: "vehicle-1",
        class: "class-1",
        units: 2,
        email_invoice: false,
      };

      const overlappingResult = {
        data: { message: "Overlapping appointment" },
        isOverlapping: true,
      };
      appointmentService.createDriveAppointment.mockResolvedValue(overlappingResult);

      await createDriveAppointmentController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(409);
      expect(mockRes.json).toHaveBeenCalledWith(overlappingResult.data);
    });

    it("should call next on error", async () => {
      mockReq.body = { product_id: "product-1" };
      const error = new Error("Database error");
      appointmentService.createDriveAppointment.mockRejectedValue(error);

      await createDriveAppointmentController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("updateTestAppointmentController", () => {
    it("should update a test appointment successfully", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.body = {
        notes: "Updated notes",
        status: "COMPLETED",
      };

      const updatedAppointment = { ...mockAppointment, notes: "Updated notes", status: "COMPLETED" };
      appointmentService.updateTestAppointment.mockResolvedValue(updatedAppointment);

      await updateTestAppointmentController(mockReq, mockRes, mockNext);

      expect(appointmentService.updateTestAppointment).toHaveBeenCalledWith(
        "appointment-1",
        mockReq.body
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(updatedAppointment);
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.body = { status: "INVALID" };
      const error = new Error("Invalid status");
      appointmentService.updateTestAppointment.mockRejectedValue(error);

      await updateTestAppointmentController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("updateDriveAppointmentController", () => {
    it("should update a drive appointment successfully", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.body = {
        notes: "Updated notes",
        units: 3,
      };

      const updatedAppointment = { data: { ...mockAppointment, notes: "Updated notes" }, isOverlapping: false };
      appointmentService.updateDriveAppointment.mockResolvedValue(updatedAppointment);

      await updateDriveAppointmentController(mockReq, mockRes, mockNext);

      expect(appointmentService.updateDriveAppointment).toHaveBeenCalledWith(
        "appointment-1",
        mockReq.body,
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should return 409 for overlapping updates", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.body = {
        start: "2024-03-01T10:00:00Z",
        end: "2024-03-01T11:30:00Z",
      };

      const overlappingResult = {
        data: { message: "Overlapping appointment" },
        isOverlapping: true,
      };
      appointmentService.updateDriveAppointment.mockResolvedValue(overlappingResult);

      await updateDriveAppointmentController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(409);
    });

    it("should handle signature file upload", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.body = { notes: "Signed" };
      mockReq.files = {
        signature: {
          name: "signature.png",
          data: Buffer.from("fake-signature"),
          mimetype: "image/png",
        },
      };

      fileOps.uploadWithCleanup.mockResolvedValue("signature-file-id");
      const updatedAppointment = { data: mockAppointment, isOverlapping: false };
      appointmentService.updateDriveAppointment.mockResolvedValue(updatedAppointment);

      await updateDriveAppointmentController(mockReq, mockRes, mockNext);

      expect(fileOps.uploadWithCleanup).toHaveBeenCalledWith(
        mockReq.files.signature,
        { bucket: "test-private-bucket" }
      );
      expect(appointmentService.updateDriveAppointment).toHaveBeenCalledWith(
        "appointment-1",
        { notes: "Signed", signatureId: "signature-file-id" },
        "en"
      );
    });

    it("should clean up uploaded file on error", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.body = { notes: "Signed" };
      mockReq.files = {
        signature: {
          name: "signature.png",
          data: Buffer.from("fake-signature"),
          mimetype: "image/png",
        },
      };

      fileOps.uploadWithCleanup.mockResolvedValue("signature-file-id");
      const error = new Error("Database error");
      appointmentService.updateDriveAppointment.mockRejectedValue(error);

      await updateDriveAppointmentController(mockReq, mockRes, mockNext);

      expect(fileOps.robustDeleteFile).toHaveBeenCalledWith("signature-file-id");
      expect(mockNext).toHaveBeenCalledWith(error);
    });

    it("should handle array of signature files", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.body = { notes: "Signed" };
      mockReq.files = {
        signature: [
          {
            name: "signature1.png",
            data: Buffer.from("fake-signature-1"),
            mimetype: "image/png",
          },
          {
            name: "signature2.png",
            data: Buffer.from("fake-signature-2"),
            mimetype: "image/png",
          },
        ],
      };

      fileOps.uploadWithCleanup.mockResolvedValue("signature-file-id");
      const updatedAppointment = { data: mockAppointment, isOverlapping: false };
      appointmentService.updateDriveAppointment.mockResolvedValue(updatedAppointment);

      await updateDriveAppointmentController(mockReq, mockRes, mockNext);

      // Should use first file from array
      expect(fileOps.uploadWithCleanup).toHaveBeenCalledWith(
        mockReq.files.signature[0],
        { bucket: "test-private-bucket" }
      );
    });
  });

  describe("deleteAppointmentController", () => {
    it("should delete single appointment successfully", async () => {
      mockReq.body = { ids: ["appointment-1"] };
      appointmentService.deleteTrainingAppointments.mockResolvedValue(undefined);

      await deleteAppointmentController(mockReq, mockRes, mockNext);

      expect(appointmentService.deleteTrainingAppointments).toHaveBeenCalledWith(["appointment-1"]);
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        deleted: ["appointment-1"],
        message: "Appointment deleted successfully",
      });
    });

    it("should delete multiple appointments successfully", async () => {
      mockReq.body = { ids: ["appointment-1", "appointment-2", "appointment-3"] };
      appointmentService.deleteTrainingAppointments.mockResolvedValue(undefined);

      await deleteAppointmentController(mockReq, mockRes, mockNext);

      expect(appointmentService.deleteTrainingAppointments).toHaveBeenCalledWith([
        "appointment-1",
        "appointment-2",
        "appointment-3",
      ]);
      expect(mockRes.json).toHaveBeenCalledWith({
        deleted: ["appointment-1", "appointment-2", "appointment-3"],
        message: "Appointments deleted successfully",
      });
    });

    it("should call next on error", async () => {
      mockReq.body = { ids: ["appointment-1"] };
      const error = new Error("Delete failed");
      appointmentService.deleteTrainingAppointments.mockRejectedValue(error);

      await deleteAppointmentController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // =============================================================================
  // Appointment Action Tests
  // =============================================================================

  describe("startLessonController", () => {
    it("should start a lesson successfully", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.instructor = { id: "instructor-1" };

      const result = {
        message: "Lesson started",
        appointment: { ...mockAppointment, status: "IN_PROGRESS" },
      };
      appointmentService.startLesson.mockResolvedValue(result);

      await startLessonController(mockReq, mockRes, mockNext);

      expect(appointmentService.startLesson).toHaveBeenCalledWith(
        "appointment-1",
        "instructor-1",
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: "Lesson started",
        data: result.appointment,
      });
    });

    it("should return 403 if instructor not authenticated", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.instructor = null;

      await startLessonController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: "Instructor access required",
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.instructor = { id: "instructor-1" };
      const error = new Error("Cannot start lesson");
      appointmentService.startLesson.mockRejectedValue(error);

      await startLessonController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("completeLessonController", () => {
    it("should complete a lesson successfully", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.instructor = { id: "instructor-1" };
      mockReq.body = { notes: "Great progress!" };

      const result = {
        message: "Lesson completed",
        appointment: { ...mockAppointment, status: "COMPLETED" },
      };
      appointmentService.completeLesson.mockResolvedValue(result);

      await completeLessonController(mockReq, mockRes, mockNext);

      expect(appointmentService.completeLesson).toHaveBeenCalledWith(
        "appointment-1",
        "instructor-1",
        "Great progress!",
        "en",
        undefined
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: "Lesson completed",
        data: result.appointment,
      });
    });

    it("should complete a lesson without notes", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.instructor = { id: "instructor-1" };
      mockReq.body = {};

      const result = {
        message: "Lesson completed",
        appointment: { ...mockAppointment, status: "COMPLETED" },
      };
      appointmentService.completeLesson.mockResolvedValue(result);

      await completeLessonController(mockReq, mockRes, mockNext);

      expect(appointmentService.completeLesson).toHaveBeenCalledWith(
        "appointment-1",
        "instructor-1",
        undefined,
        "en",
        undefined
      );
    });

    it("should return 403 if instructor not authenticated", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.instructor = null;

      await completeLessonController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.instructor = { id: "instructor-1" };
      mockReq.body = {};
      const error = new Error("Cannot complete lesson");
      appointmentService.completeLesson.mockRejectedValue(error);

      await completeLessonController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("markNoShowController", () => {
    it("should mark no-show successfully", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.instructor = { id: "instructor-1" };
      mockReq.body = { notes: "Student did not show up" };

      const result = {
        message: "Marked as no-show",
        appointment: { ...mockAppointment, status: "NO_SHOW" },
        feeApplied: true,
        feePercent: 50,
      };
      appointmentService.markNoShow.mockResolvedValue(result);

      await markNoShowController(mockReq, mockRes, mockNext);

      expect(appointmentService.markNoShow).toHaveBeenCalledWith(
        "appointment-1",
        "instructor-1",
        "Student did not show up",
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: "Marked as no-show",
        data: result.appointment,
        feeApplied: true,
        feePercent: 50,
      });
    });

    it("should mark no-show without fee", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.instructor = { id: "instructor-1" };
      mockReq.body = {};

      const result = {
        message: "Marked as no-show",
        appointment: { ...mockAppointment, status: "NO_SHOW" },
        feeApplied: false,
        feePercent: 0,
      };
      appointmentService.markNoShow.mockResolvedValue(result);

      await markNoShowController(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        message: "Marked as no-show",
        data: result.appointment,
        feeApplied: false,
        feePercent: 0,
      });
    });

    it("should return 403 if instructor not authenticated", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.instructor = null;

      await markNoShowController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.instructor = { id: "instructor-1" };
      mockReq.body = {};
      const error = new Error("Cannot mark no-show");
      appointmentService.markNoShow.mockRejectedValue(error);

      await markNoShowController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("cancelAppointmentByInstructorController", () => {
    it("should cancel appointment by instructor successfully", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.account = { id: "account-1" };
      mockReq.body = { reason: "Personal emergency" };

      const result = {
        message: "Appointment cancelled",
        appointment: { ...mockAppointment, status: "CANCELLED" },
        isLateCancellation: false,
        feePercent: 0,
      };
      appointmentService.cancelAppointment.mockResolvedValue(result);

      await cancelAppointmentByInstructorController(mockReq, mockRes, mockNext);

      expect(appointmentService.cancelAppointment).toHaveBeenCalledWith(
        "appointment-1",
        "account-1",
        "INSTRUCTOR",
        "Personal emergency",
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: "Appointment cancelled",
        data: result.appointment,
        isLateCancellation: false,
        feePercent: 0,
      });
    });

    it("should handle late cancellation", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.account = { id: "account-1" };
      mockReq.body = { reason: "Schedule conflict" };

      const result = {
        message: "Appointment cancelled (late cancellation fee applied)",
        appointment: { ...mockAppointment, status: "CANCELLED" },
        isLateCancellation: true,
        feePercent: 50,
      };
      appointmentService.cancelAppointment.mockResolvedValue(result);

      await cancelAppointmentByInstructorController(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        message: "Appointment cancelled (late cancellation fee applied)",
        data: result.appointment,
        isLateCancellation: true,
        feePercent: 50,
      });
    });

    it("should cancel appointment without reason", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.account = { id: "account-1" };
      mockReq.body = {};

      const result = {
        message: "Appointment cancelled",
        appointment: { ...mockAppointment, status: "CANCELLED" },
        isLateCancellation: false,
        feePercent: 0,
      };
      appointmentService.cancelAppointment.mockResolvedValue(result);

      await cancelAppointmentByInstructorController(mockReq, mockRes, mockNext);

      expect(appointmentService.cancelAppointment).toHaveBeenCalledWith(
        "appointment-1",
        "account-1",
        "INSTRUCTOR",
        undefined,
        "en"
      );
    });

    it("should return 403 if account not authenticated", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.account = null;

      await cancelAppointmentByInstructorController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: "Authentication required",
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.account = { id: "account-1" };
      mockReq.body = {};
      const error = new Error("Cannot cancel appointment");
      appointmentService.cancelAppointment.mockRejectedValue(error);

      await cancelAppointmentByInstructorController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("cancelAppointmentByStudentController", () => {
    it("should cancel appointment by student successfully", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.account = { id: "account-2" };
      mockReq.body = { reason: "Cannot make it" };

      const result = {
        message: "Appointment cancelled",
        appointment: { ...mockAppointment, status: "CANCELLED" },
        isLateCancellation: false,
        feePercent: 0,
      };
      appointmentService.cancelAppointment.mockResolvedValue(result);

      await cancelAppointmentByStudentController(mockReq, mockRes, mockNext);

      expect(appointmentService.cancelAppointment).toHaveBeenCalledWith(
        "appointment-1",
        "account-2",
        "STUDENT",
        "Cannot make it",
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: "Appointment cancelled",
        data: result.appointment,
        isLateCancellation: false,
        feePercent: 0,
      });
    });

    it("should handle late cancellation by student", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.account = { id: "account-2" };
      mockReq.body = {};

      const result = {
        message: "Appointment cancelled (late cancellation fee applied)",
        appointment: { ...mockAppointment, status: "CANCELLED" },
        isLateCancellation: true,
        feePercent: 100,
      };
      appointmentService.cancelAppointment.mockResolvedValue(result);

      await cancelAppointmentByStudentController(mockReq, mockRes, mockNext);

      expect(appointmentService.cancelAppointment).toHaveBeenCalledWith(
        "appointment-1",
        "account-2",
        "STUDENT",
        undefined,
        "en"
      );
      expect(mockRes.json).toHaveBeenCalledWith({
        message: "Appointment cancelled (late cancellation fee applied)",
        data: result.appointment,
        isLateCancellation: true,
        feePercent: 100,
      });
    });

    it("should return 403 if account not authenticated", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.account = null;

      await cancelAppointmentByStudentController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: "Authentication required",
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "appointment-1" };
      mockReq.account = { id: "account-2" };
      mockReq.body = {};
      const error = new Error("Cannot cancel appointment");
      appointmentService.cancelAppointment.mockRejectedValue(error);

      await cancelAppointmentByStudentController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });
});
