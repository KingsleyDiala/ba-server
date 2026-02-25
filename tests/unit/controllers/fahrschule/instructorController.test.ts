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

// Mock the instructor service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/instructors.js", () => ({
  __esModule: true,
  getAllInstructors: jest.fn() as jest.Mock<any>,
  getInstructor: jest.fn() as jest.Mock<any>,
  createInstructor: jest.fn() as jest.Mock<any>,
  updateInstructorService: jest.fn() as jest.Mock<any>,
  deleteInstructors: jest.fn() as jest.Mock<any>,
  getAvailableVehiclesService: jest.fn() as jest.Mock<any>,
  getAvailabilityService: jest.fn() as jest.Mock<any>,
  getInstructorAvailabilityDaysService: jest.fn() as jest.Mock<any>,
  getInstructorAppointmentsService: jest.fn() as jest.Mock<any>,
  assignStudentsToInstructorService: jest.fn() as jest.Mock<any>,
  unassignStudentFromInstructorService: jest.fn() as jest.Mock<any>,
  assignVehiclesToInstructorService: jest.fn() as jest.Mock<any>,
  unassignVehicleFromInstructorService: jest.fn() as jest.Mock<any>,
  getInstructorSuccessRateService: jest.fn() as jest.Mock<any>,
}));

// Mock response translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn().mockReturnValue("de"),
  createResponseMessages: jest.fn().mockReturnValue({
    general: {
      recordDeleted: () => "Datensatz gelöscht",
      recordsDeleted: () => "Datensätze gelöscht",
    },
    error: {
      general: (key: string) => key,
    },
  }),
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
    files?: Record<string, any>;
  } = {}
) {
  const req = {
    params: overrides.params || {},
    query: overrides.query || {},
    body: overrides.body || {},
    files: overrides.files || undefined,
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
// Instructor Controller Tests
// ============================================================================

describe("Instructor Controller", () => {
  let instructorService: any;
  let controller: any;

  const mockInstructor = {
    id: "instructor-1",
    first_name: "Hans",
    last_name: "Müller",
    email: "hans@example.com",
    phone: "+49123456789",
    created_at: new Date("2025-01-15T10:00:00Z"),
    updated_at: new Date("2025-01-15T10:00:00Z"),
    account: {
      id: "account-1",
      email: "hans@example.com",
    },
  };

  const mockInstructor2 = {
    id: "instructor-2",
    first_name: "Maria",
    last_name: "Schmidt",
    email: "maria@example.com",
    phone: "+49987654321",
    created_at: new Date("2025-01-15T11:00:00Z"),
    updated_at: new Date("2025-01-15T11:00:00Z"),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    instructorService = await import(
      "../../../../src/services/db/fahrschule/instructors.js"
    );
    controller = await import(
      "../../../../src/controllers/fahrschule/instructorController.js"
    );
  });

  // ==========================================================================
  // GET /instructors
  // ==========================================================================

  describe("getInstructors", () => {
    it("should return all instructors with 200 status", async () => {
      const { req, res, next } = createMockReqRes();
      const mockInstructors = [mockInstructor, mockInstructor2];

      (instructorService.getAllInstructors as jest.Mock).mockResolvedValue(mockInstructors);

      await controller.getInstructors(req, res, next);

      expect(instructorService.getAllInstructors).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockInstructors);
      expect(next).not.toHaveBeenCalled();
    });

    it("should return empty array when no instructors exist", async () => {
      const { req, res, next } = createMockReqRes();

      (instructorService.getAllInstructors as jest.Mock).mockResolvedValue([]);

      await controller.getInstructors(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith([]);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes();
      const error = new Error("Database error");

      (instructorService.getAllInstructors as jest.Mock).mockRejectedValue(error);

      await controller.getInstructors(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /instructors/:id
  // ==========================================================================

  describe("getInstructor", () => {
    it("should return single instructor with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
      });

      (instructorService.getInstructor as jest.Mock).mockResolvedValue(mockInstructor);

      await controller.getInstructor(req, res, next);

      expect(instructorService.getInstructor).toHaveBeenCalledWith({ id: "instructor-1" });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockInstructor);
    });

    it("should call next with error when instructor not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
      });
      const error = new Error("Instructor not found");

      (instructorService.getInstructor as jest.Mock).mockRejectedValue(error);

      await controller.getInstructor(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // POST /instructors
  // ==========================================================================

  describe("registerInstructor", () => {
    it("should create instructor and return 201", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          first_name: "Hans",
          last_name: "Müller",
          email: "hans@example.com",
          phone: "+49123456789",
        },
      });

      (instructorService.createInstructor as jest.Mock).mockResolvedValue(mockInstructor);

      await controller.registerInstructor(req, res, next);

      expect(instructorService.createInstructor).toHaveBeenCalledWith({
        ...req.body,
        language: "de",
      });
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(mockInstructor);
    });

    it("should include uploaded image in payload", async () => {
      const mockFile = {
        name: "profile.jpg",
        data: Buffer.from("fake-image"),
        mimetype: "image/jpeg",
      };
      const { req, res, next } = createMockReqRes({
        body: {
          first_name: "Hans",
          last_name: "Müller",
        },
        files: { new_image: mockFile },
      });

      (instructorService.createInstructor as jest.Mock).mockResolvedValue(mockInstructor);

      await controller.registerInstructor(req, res, next);

      expect(instructorService.createInstructor).toHaveBeenCalledWith({
        first_name: "Hans",
        last_name: "Müller",
        new_image: mockFile,
        language: "de",
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: { first_name: "Hans" },
      });
      const error = new Error("Database error");

      (instructorService.createInstructor as jest.Mock).mockRejectedValue(error);

      await controller.registerInstructor(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // PATCH /instructors/:id
  // ==========================================================================

  describe("updateInstructor", () => {
    it("should update instructor and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
        body: { first_name: "Updated Hans" },
      });
      const updatedInstructor = { ...mockInstructor, first_name: "Updated Hans" };

      (instructorService.updateInstructorService as jest.Mock).mockResolvedValue(
        updatedInstructor
      );

      await controller.updateInstructor(req, res, next);

      expect(instructorService.updateInstructorService).toHaveBeenCalledWith(
        "instructor-1",
        req.body
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(updatedInstructor);
    });

    it("should include uploaded image in update payload", async () => {
      const mockFile = {
        name: "new-profile.jpg",
        data: Buffer.from("fake-image"),
        mimetype: "image/jpeg",
      };
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
        body: { first_name: "Updated" },
        files: { new_image: mockFile },
      });

      (instructorService.updateInstructorService as jest.Mock).mockResolvedValue(mockInstructor);

      await controller.updateInstructor(req, res, next);

      expect(instructorService.updateInstructorService).toHaveBeenCalledWith("instructor-1", {
        first_name: "Updated",
        new_image: mockFile,
      });
    });

    it("should call next with error when instructor not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
        body: { first_name: "Updated" },
      });
      const error = new Error("Instructor not found");

      (instructorService.updateInstructorService as jest.Mock).mockRejectedValue(error);

      await controller.updateInstructor(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // DELETE /instructors
  // ==========================================================================

  describe("deleteInstructor", () => {
    it("should delete single instructor and return success message", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: JSON.stringify(["instructor-1"]) },
      });

      (instructorService.deleteInstructors as jest.Mock).mockResolvedValue({ count: 1 });

      await controller.deleteInstructor(req, res, next);

      expect(instructorService.deleteInstructors).toHaveBeenCalledWith(["instructor-1"], "de");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        deleted: { count: 1 },
        message: "Datensatz gelöscht",
      });
    });

    it("should delete multiple instructors and return plural message", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: JSON.stringify(["instructor-1", "instructor-2"]) },
      });

      (instructorService.deleteInstructors as jest.Mock).mockResolvedValue({ count: 2 });

      await controller.deleteInstructor(req, res, next);

      expect(instructorService.deleteInstructors).toHaveBeenCalledWith(
        ["instructor-1", "instructor-2"],
        "de",
      );
      expect(res.json).toHaveBeenCalledWith({
        deleted: { count: 2 },
        message: "Datensätze gelöscht",
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: JSON.stringify(["instructor-1"]) },
      });
      const error = new Error("Database error");

      (instructorService.deleteInstructors as jest.Mock).mockRejectedValue(error);

      await controller.deleteInstructor(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /instructors/:id/available-vehicles
  // ==========================================================================

  describe("getAvailableVehicleController", () => {
    it("should return available vehicles with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
        query: { start: "2025-01-15T10:00:00Z", end: "2025-01-15T12:00:00Z" },
      });
      const mockVehicles = [
        { id: "vehicle-1", license_plate: "B-AB 1234" },
        { id: "vehicle-2", license_plate: "B-CD 5678" },
      ];

      (instructorService.getAvailableVehiclesService as jest.Mock).mockResolvedValue(mockVehicles);

      await controller.getAvailableVehicleController(req, res, next);

      expect(instructorService.getAvailableVehiclesService).toHaveBeenCalledWith({
        instructor_id: "instructor-1",
        start_date: "2025-01-15T10:00:00Z",
        end_date: "2025-01-15T12:00:00Z",
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockVehicles);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
        query: { start: "2025-01-15T10:00:00Z", end: "2025-01-15T12:00:00Z" },
      });
      const error = new Error("Database error");

      (instructorService.getAvailableVehiclesService as jest.Mock).mockRejectedValue(error);

      await controller.getAvailableVehicleController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /instructors/:id/availability/times
  // ==========================================================================

  describe("getAvailabilityController", () => {
    it("should return availability times with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
        query: { date: "2025-01-15" },
      });
      const mockAvailability = [
        { start: "09:00", end: "12:00" },
        { start: "14:00", end: "17:00" },
      ];

      (instructorService.getAvailabilityService as jest.Mock).mockResolvedValue(mockAvailability);

      await controller.getAvailabilityController(req, res, next);

      expect(instructorService.getAvailabilityService).toHaveBeenCalledWith({
        instructor_id: "instructor-1",
        date: "2025-01-15",
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockAvailability);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
        query: { date: "2025-01-15" },
      });
      const error = new Error("Database error");

      (instructorService.getAvailabilityService as jest.Mock).mockRejectedValue(error);

      await controller.getAvailabilityController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /instructors/:id/availability/days
  // ==========================================================================

  describe("getInstructorAvailabilityDaysController", () => {
    it("should return availability days with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
      });
      const mockDays = [
        { day: "MONDAY", available: true },
        { day: "TUESDAY", available: true },
        { day: "WEDNESDAY", available: false },
      ];

      (instructorService.getInstructorAvailabilityDaysService as jest.Mock).mockResolvedValue(
        mockDays
      );

      await controller.getInstructorAvailabilityDaysController(req, res, next);

      expect(instructorService.getInstructorAvailabilityDaysService).toHaveBeenCalledWith(
        "instructor-1"
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockDays);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
      });
      const error = new Error("Database error");

      (instructorService.getInstructorAvailabilityDaysService as jest.Mock).mockRejectedValue(
        error
      );

      await controller.getInstructorAvailabilityDaysController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /instructors/:id/appointments
  // ==========================================================================

  describe("getInstructorAppointmentsController", () => {
    it("should return instructor appointments with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
        query: { from: "2025-01-01", to: "2025-01-31" },
      });
      const mockAppointments = [
        { id: "apt-1", start: "2025-01-15T10:00:00Z" },
        { id: "apt-2", start: "2025-01-16T14:00:00Z" },
      ];

      (instructorService.getInstructorAppointmentsService as jest.Mock).mockResolvedValue(
        mockAppointments
      );

      await controller.getInstructorAppointmentsController(req, res, next);

      expect(instructorService.getInstructorAppointmentsService).toHaveBeenCalledWith(
        "instructor-1",
        { from: "2025-01-01", to: "2025-01-31" }
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockAppointments);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
      });
      const error = new Error("Database error");

      (instructorService.getInstructorAppointmentsService as jest.Mock).mockRejectedValue(error);

      await controller.getInstructorAppointmentsController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // POST /instructors/:id/assign-students
  // ==========================================================================

  describe("assignStudentsToInstructorController", () => {
    it("should assign students to instructor and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
        body: { student_ids: ["student-1", "student-2"] },
      });
      const mockResult = {
        instructor_id: "instructor-1",
        assigned_students: 2,
      };

      (instructorService.assignStudentsToInstructorService as jest.Mock).mockResolvedValue(
        mockResult
      );

      await controller.assignStudentsToInstructorController(req, res, next);

      expect(instructorService.assignStudentsToInstructorService).toHaveBeenCalledWith(
        "instructor-1",
        ["student-1", "student-2"]
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockResult);
    });

    it("should throw error when student_ids is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
        body: {},
      });

      await controller.assignStudentsToInstructorController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should throw error when student_ids is empty array", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
        body: { student_ids: [] },
      });

      await controller.assignStudentsToInstructorController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
        body: { student_ids: ["student-1"] },
      });
      const error = new Error("Database error");

      (instructorService.assignStudentsToInstructorService as jest.Mock).mockRejectedValue(error);

      await controller.assignStudentsToInstructorController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // DELETE /instructors/:id/unassign-student/:studentId
  // ==========================================================================

  describe("unassignStudentFromInstructorController", () => {
    it("should unassign student from instructor and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1", studentId: "student-1" },
      });
      const mockResult = { success: true };

      (instructorService.unassignStudentFromInstructorService as jest.Mock).mockResolvedValue(
        mockResult
      );

      await controller.unassignStudentFromInstructorController(req, res, next);

      expect(instructorService.unassignStudentFromInstructorService).toHaveBeenCalledWith(
        "instructor-1",
        "student-1"
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockResult);
    });

    it("should throw error when studentId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
      });

      await controller.unassignStudentFromInstructorController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1", studentId: "student-1" },
      });
      const error = new Error("Database error");

      (instructorService.unassignStudentFromInstructorService as jest.Mock).mockRejectedValue(
        error
      );

      await controller.unassignStudentFromInstructorController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // POST /instructors/:id/assign-vehicles
  // ==========================================================================

  describe("assignVehiclesToInstructorController", () => {
    it("should assign vehicles to instructor and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
        body: { vehicle_ids: ["vehicle-1", "vehicle-2"] },
      });
      const mockResult = {
        instructor_id: "instructor-1",
        assigned_vehicles: 2,
      };

      (instructorService.assignVehiclesToInstructorService as jest.Mock).mockResolvedValue(
        mockResult
      );

      await controller.assignVehiclesToInstructorController(req, res, next);

      expect(instructorService.assignVehiclesToInstructorService).toHaveBeenCalledWith(
        "instructor-1",
        ["vehicle-1", "vehicle-2"]
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockResult);
    });

    it("should throw error when vehicle_ids is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
        body: {},
      });

      await controller.assignVehiclesToInstructorController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should throw error when vehicle_ids is empty array", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
        body: { vehicle_ids: [] },
      });

      await controller.assignVehiclesToInstructorController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
        body: { vehicle_ids: ["vehicle-1"] },
      });
      const error = new Error("Database error");

      (instructorService.assignVehiclesToInstructorService as jest.Mock).mockRejectedValue(error);

      await controller.assignVehiclesToInstructorController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // DELETE /instructors/:id/unassign-vehicle/:vehicleId
  // ==========================================================================

  describe("unassignVehicleFromInstructorController", () => {
    it("should unassign vehicle from instructor and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1", vehicleId: "vehicle-1" },
      });
      const mockResult = { success: true };

      (instructorService.unassignVehicleFromInstructorService as jest.Mock).mockResolvedValue(
        mockResult
      );

      await controller.unassignVehicleFromInstructorController(req, res, next);

      expect(instructorService.unassignVehicleFromInstructorService).toHaveBeenCalledWith(
        "instructor-1",
        "vehicle-1"
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockResult);
    });

    it("should throw error when vehicleId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
      });

      await controller.unassignVehicleFromInstructorController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1", vehicleId: "vehicle-1" },
      });
      const error = new Error("Database error");

      (instructorService.unassignVehicleFromInstructorService as jest.Mock).mockRejectedValue(
        error
      );

      await controller.unassignVehicleFromInstructorController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /instructors/:id/success-rate
  // ==========================================================================

  describe("getInstructorSuccessRateController", () => {
    it("should return success rate with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
      });
      const mockResult = {
        total_students: 50,
        passed_exams: 45,
        success_rate: 0.9,
      };

      (instructorService.getInstructorSuccessRateService as jest.Mock).mockResolvedValue(
        mockResult
      );

      await controller.getInstructorSuccessRateController(req, res, next);

      expect(instructorService.getInstructorSuccessRateService).toHaveBeenCalledWith(
        "instructor-1"
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockResult,
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "instructor-1" },
      });
      const error = new Error("Database error");

      (instructorService.getInstructorSuccessRateService as jest.Mock).mockRejectedValue(error);

      await controller.getInstructorSuccessRateController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
