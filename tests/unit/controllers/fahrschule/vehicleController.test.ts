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

// Mock the vehicle service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/vehicles.js", () => ({
  __esModule: true,
  getAllVehicles: jest.fn() as jest.Mock<any>,
  getVehicle: jest.fn() as jest.Mock<any>,
  createVehicle: jest.fn() as jest.Mock<any>,
  updateVehicle: jest.fn() as jest.Mock<any>,
  deleteVehicles: jest.fn() as jest.Mock<any>,
  checkVehicleExist: jest.fn() as jest.Mock<any>,
  checkLicensePlateExists: jest.fn() as jest.Mock<any>,
  bulkUpdateVehicles: jest.fn() as jest.Mock<any>,
  bulkAssignClassesToVehicles: jest.fn() as jest.Mock<any>,
  bulkAssignInstructorsToVehicles: jest.fn() as jest.Mock<any>,
  checkVehicleAvailabilityService: jest.fn() as jest.Mock<any>,
  getVehicleAppointmentsService: jest.fn() as jest.Mock<any>,
  getVehicleFormDependencies: jest.fn() as jest.Mock<any>,
}));

// Mock response translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn().mockReturnValue("de"),
  createResponseMessages: jest.fn().mockReturnValue({
    general: {
      recordsDeleted: () => "Datensätze gelöscht",
      operationCompleted: () => "Vorgang abgeschlossen",
    },
  }),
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
// Vehicle Controller Tests
// ============================================================================

describe("Vehicle Controller", () => {
  let vehicleService: any;
  let controller: any;

  const mockVehicle = {
    id: "vehicle-1",
    license_plate: "B-AB 1234",
    make: "Volkswagen",
    model: "Golf",
    year: 2022,
    category: "PKW",
    created_at: new Date("2025-01-15T10:00:00Z"),
    updated_at: new Date("2025-01-15T10:00:00Z"),
  };

  const mockVehicle2 = {
    id: "vehicle-2",
    license_plate: "B-CD 5678",
    make: "BMW",
    model: "3er",
    year: 2023,
    category: "PKW",
    created_at: new Date("2025-01-15T11:00:00Z"),
    updated_at: new Date("2025-01-15T11:00:00Z"),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    vehicleService = await import(
      "../../../../src/services/db/fahrschule/vehicles.js"
    );
    controller = await import(
      "../../../../src/controllers/fahrschule/vehicleController.js"
    );
  });

  // ==========================================================================
  // GET /vehicles
  // ==========================================================================

  describe("getVehicles", () => {
    it("should return all vehicles with 200 status", async () => {
      const { req, res, next } = createMockReqRes();
      const mockVehicles = [mockVehicle, mockVehicle2];

      (vehicleService.getAllVehicles as jest.Mock).mockResolvedValue(mockVehicles);

      await controller.getVehicles(req, res, next);

      expect(vehicleService.getAllVehicles).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockVehicles);
      expect(next).not.toHaveBeenCalled();
    });

    it("should return empty array when no vehicles exist", async () => {
      const { req, res, next } = createMockReqRes();

      (vehicleService.getAllVehicles as jest.Mock).mockResolvedValue([]);

      await controller.getVehicles(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith([]);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes();
      const error = new Error("Database error");

      (vehicleService.getAllVehicles as jest.Mock).mockRejectedValue(error);

      await controller.getVehicles(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /vehicles/:id
  // ==========================================================================

  describe("getVehicle", () => {
    it("should return single vehicle with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "vehicle-1" },
      });

      (vehicleService.getVehicle as jest.Mock).mockResolvedValue(mockVehicle);

      await controller.getVehicle(req, res, next);

      expect(vehicleService.getVehicle).toHaveBeenCalledWith({ id: "vehicle-1" });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockVehicle);
    });

    it("should call next with error when vehicle not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
      });
      const error = new Error("Vehicle not found");

      (vehicleService.getVehicle as jest.Mock).mockRejectedValue(error);

      await controller.getVehicle(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // POST /vehicles
  // ==========================================================================

  describe("registerVehicle", () => {
    it("should create vehicle and return 201", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          license_plate: "B-AB 1234",
          make: "Volkswagen",
          model: "Golf",
          year: 2022,
          category: "PKW",
        },
      });

      (vehicleService.createVehicle as jest.Mock).mockResolvedValue(mockVehicle);

      await controller.registerVehicle(req, res, next);

      expect(vehicleService.createVehicle).toHaveBeenCalledWith(req.body);
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(mockVehicle);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          license_plate: "B-AB 1234",
        },
      });
      const error = new Error("Database error");

      (vehicleService.createVehicle as jest.Mock).mockRejectedValue(error);

      await controller.registerVehicle(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // PATCH /vehicles
  // ==========================================================================

  describe("updateVehicle", () => {
    it("should update vehicle and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          id: "vehicle-1",
          make: "Updated Volkswagen",
        },
      });
      const updatedVehicle = { ...mockVehicle, make: "Updated Volkswagen" };

      (vehicleService.updateVehicle as jest.Mock).mockResolvedValue(updatedVehicle);

      await controller.updateVehicle(req, res, next);

      expect(vehicleService.updateVehicle).toHaveBeenCalledWith({
        data: { make: "Updated Volkswagen" },
        id: "vehicle-1",
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(updatedVehicle);
    });

    it("should call next with error when vehicle not found", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          id: "non-existent",
          make: "Updated",
        },
      });
      const error = new Error("Vehicle not found");

      (vehicleService.updateVehicle as jest.Mock).mockRejectedValue(error);

      await controller.updateVehicle(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // DELETE /vehicles
  // ==========================================================================

  describe("deleteVehicle", () => {
    it("should delete vehicles and return success message", async () => {
      const { req, res, next } = createMockReqRes({
        body: { id: ["vehicle-1", "vehicle-2"] },
      });

      (vehicleService.deleteVehicles as jest.Mock).mockResolvedValue({ count: 2 });

      await controller.deleteVehicle(req, res, next);

      expect(vehicleService.deleteVehicles).toHaveBeenCalledWith(["vehicle-1", "vehicle-2"], "de");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        deleted: { count: 2 },
        message: "Datensätze gelöscht",
        records: ["vehicle-1", "vehicle-2"],
      });
    });

    it("should delete single vehicle", async () => {
      const { req, res, next } = createMockReqRes({
        body: { id: ["vehicle-1"] },
      });

      (vehicleService.deleteVehicles as jest.Mock).mockResolvedValue({ count: 1 });

      await controller.deleteVehicle(req, res, next);

      expect(vehicleService.deleteVehicles).toHaveBeenCalledWith(["vehicle-1"], "de");
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: { id: ["vehicle-1"] },
      });
      const error = new Error("Database error");

      (vehicleService.deleteVehicles as jest.Mock).mockRejectedValue(error);

      await controller.deleteVehicle(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /vehicles/:id/availability
  // ==========================================================================

  describe("checkVehicleAvailabilityController", () => {
    it("should return availability with 200 status when available", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "vehicle-1" },
        query: { start: "2025-01-15T10:00:00Z", end: "2025-01-15T12:00:00Z" },
      });

      (vehicleService.checkVehicleAvailabilityService as jest.Mock).mockResolvedValue(true);

      await controller.checkVehicleAvailabilityController(req, res, next);

      expect(vehicleService.checkVehicleAvailabilityService).toHaveBeenCalledWith({
        vehicle_id: "vehicle-1",
        start_date: "2025-01-15T10:00:00Z",
        end_date: "2025-01-15T12:00:00Z",
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({ isAvailable: true });
    });

    it("should return false when vehicle is not available", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "vehicle-1" },
        query: { start: "2025-01-15T10:00:00Z", end: "2025-01-15T12:00:00Z" },
      });

      (vehicleService.checkVehicleAvailabilityService as jest.Mock).mockResolvedValue(false);

      await controller.checkVehicleAvailabilityController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({ isAvailable: false });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "vehicle-1" },
        query: { start: "2025-01-15T10:00:00Z", end: "2025-01-15T12:00:00Z" },
      });
      const error = new Error("Database error");

      (vehicleService.checkVehicleAvailabilityService as jest.Mock).mockRejectedValue(error);

      await controller.checkVehicleAvailabilityController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /vehicles/:id/appointments
  // ==========================================================================

  describe("getVehicleAppointmentsController", () => {
    it("should return vehicle appointments with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "vehicle-1" },
        query: { from: "2025-01-01", to: "2025-01-31" },
      });
      const mockAppointments = [
        { id: "apt-1", start: "2025-01-15T10:00:00Z", vehicle_id: "vehicle-1" },
        { id: "apt-2", start: "2025-01-16T14:00:00Z", vehicle_id: "vehicle-1" },
      ];

      (vehicleService.getVehicleAppointmentsService as jest.Mock).mockResolvedValue(
        mockAppointments
      );

      await controller.getVehicleAppointmentsController(req, res, next);

      expect(vehicleService.getVehicleAppointmentsService).toHaveBeenCalledWith("vehicle-1", {
        from: "2025-01-01",
        to: "2025-01-31",
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockAppointments);
    });

    it("should return empty array when no appointments exist", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "vehicle-1" },
      });

      (vehicleService.getVehicleAppointmentsService as jest.Mock).mockResolvedValue([]);

      await controller.getVehicleAppointmentsController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith([]);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "vehicle-1" },
      });
      const error = new Error("Database error");

      (vehicleService.getVehicleAppointmentsService as jest.Mock).mockRejectedValue(error);

      await controller.getVehicleAppointmentsController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /vehicles/form-dependencies
  // ==========================================================================

  describe("getVehicleFormDependenciesController", () => {
    it("should return form dependencies with 200 status", async () => {
      const { req, res, next } = createMockReqRes();
      const mockDependencies = {
        instructors: [
          { id: "instructor-1", first_name: "Hans", last_name: "Müller" },
          { id: "instructor-2", first_name: "Maria", last_name: "Schmidt" },
        ],
        classes: [
          { id: "class-1", name: "Klasse B" },
          { id: "class-2", name: "Klasse A" },
        ],
      };

      (vehicleService.getVehicleFormDependencies as jest.Mock).mockResolvedValue(mockDependencies);

      await controller.getVehicleFormDependenciesController(req, res, next);

      expect(vehicleService.getVehicleFormDependencies).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockDependencies);
    });

    it("should return empty dependencies when none exist", async () => {
      const { req, res, next } = createMockReqRes();
      const emptyDependencies = { instructors: [], classes: [] };

      (vehicleService.getVehicleFormDependencies as jest.Mock).mockResolvedValue(emptyDependencies);

      await controller.getVehicleFormDependenciesController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(emptyDependencies);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes();
      const error = new Error("Database error");

      (vehicleService.getVehicleFormDependencies as jest.Mock).mockRejectedValue(error);

      await controller.getVehicleFormDependenciesController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // PATCH /vehicles/bulk/classes
  // ==========================================================================

  describe("bulkAssignClassesController", () => {
    it("should assign classes to multiple vehicles and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          ids: ["vehicle-1", "vehicle-2"],
          class_ids: ["class-1", "class-2"],
          mode: "add",
        },
      });

      const mockResult = { updated: 2, failed: [], errors: [] };
      (vehicleService.bulkAssignClassesToVehicles as jest.Mock).mockResolvedValue(mockResult);

      await controller.bulkAssignClassesController(req, res, next);

      expect(vehicleService.bulkAssignClassesToVehicles).toHaveBeenCalledWith(
        ["vehicle-1", "vehicle-2"],
        ["class-1", "class-2"],
        "add",
        "de"
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        ...mockResult,
        message: "Vorgang abgeschlossen",
      });
    });

    it("should handle replace mode correctly", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          ids: ["vehicle-1"],
          class_ids: ["class-3"],
          mode: "replace",
        },
      });

      const mockResult = { updated: 1, failed: [], errors: [] };
      (vehicleService.bulkAssignClassesToVehicles as jest.Mock).mockResolvedValue(mockResult);

      await controller.bulkAssignClassesController(req, res, next);

      expect(vehicleService.bulkAssignClassesToVehicles).toHaveBeenCalledWith(
        ["vehicle-1"],
        ["class-3"],
        "replace",
        "de"
      );
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should return partial success with errors array", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          ids: ["vehicle-1", "vehicle-invalid"],
          class_ids: ["class-1"],
          mode: "add",
        },
      });

      const mockResult = {
        updated: 1,
        failed: ["vehicle-invalid"],
        errors: ["vehicle vehicle-invalid not found"],
      };
      (vehicleService.bulkAssignClassesToVehicles as jest.Mock).mockResolvedValue(mockResult);

      await controller.bulkAssignClassesController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        ...mockResult,
        message: "Vorgang abgeschlossen",
      });
    });

    it("should call next with error when service throws BadRequestError (empty ids)", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: [], class_ids: ["class-1"], mode: "add" },
      });
      const error = new Error("vehicle IDs are required");

      (vehicleService.bulkAssignClassesToVehicles as jest.Mock).mockRejectedValue(error);

      await controller.bulkAssignClassesController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should call next with error when service throws BadRequestError (empty class_ids)", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["vehicle-1"], class_ids: [], mode: "add" },
      });
      const error = new Error("Fields required: class_ids");

      (vehicleService.bulkAssignClassesToVehicles as jest.Mock).mockRejectedValue(error);

      await controller.bulkAssignClassesController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should call next with error when all vehicle IDs are invalid (404)", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["bad-1", "bad-2"], class_ids: ["class-1"], mode: "add" },
      });
      const error = new Error("vehicle (bad-1, bad-2) not found");

      (vehicleService.bulkAssignClassesToVehicles as jest.Mock).mockRejectedValue(error);

      await controller.bulkAssignClassesController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should call next with error when service throws unexpected error", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["vehicle-1"], class_ids: ["class-1"], mode: "add" },
      });
      const error = new Error("Database connection lost");

      (vehicleService.bulkAssignClassesToVehicles as jest.Mock).mockRejectedValue(error);

      await controller.bulkAssignClassesController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // PATCH /vehicles/bulk/instructors
  // ==========================================================================

  describe("bulkAssignInstructorsController", () => {
    it("should assign instructors to multiple vehicles and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          ids: ["vehicle-1", "vehicle-2"],
          instructor_ids: ["instructor-1", "instructor-2"],
          mode: "add",
        },
      });

      const mockResult = { updated: 2, failed: [], errors: [] };
      (vehicleService.bulkAssignInstructorsToVehicles as jest.Mock).mockResolvedValue(mockResult);

      await controller.bulkAssignInstructorsController(req, res, next);

      expect(vehicleService.bulkAssignInstructorsToVehicles).toHaveBeenCalledWith(
        ["vehicle-1", "vehicle-2"],
        ["instructor-1", "instructor-2"],
        "add",
        "de"
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        ...mockResult,
        message: "Vorgang abgeschlossen",
      });
    });

    it("should handle replace mode correctly", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          ids: ["vehicle-1"],
          instructor_ids: ["instructor-3"],
          mode: "replace",
        },
      });

      const mockResult = { updated: 1, failed: [], errors: [] };
      (vehicleService.bulkAssignInstructorsToVehicles as jest.Mock).mockResolvedValue(mockResult);

      await controller.bulkAssignInstructorsController(req, res, next);

      expect(vehicleService.bulkAssignInstructorsToVehicles).toHaveBeenCalledWith(
        ["vehicle-1"],
        ["instructor-3"],
        "replace",
        "de"
      );
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should return partial success with errors array", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          ids: ["vehicle-1", "vehicle-invalid"],
          instructor_ids: ["instructor-1"],
          mode: "add",
        },
      });

      const mockResult = {
        updated: 1,
        failed: ["vehicle-invalid"],
        errors: ["vehicle vehicle-invalid not found"],
      };
      (vehicleService.bulkAssignInstructorsToVehicles as jest.Mock).mockResolvedValue(mockResult);

      await controller.bulkAssignInstructorsController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        ...mockResult,
        message: "Vorgang abgeschlossen",
      });
    });

    it("should call next with error when service throws BadRequestError (empty ids)", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: [], instructor_ids: ["instructor-1"], mode: "add" },
      });
      const error = new Error("vehicle IDs are required");

      (vehicleService.bulkAssignInstructorsToVehicles as jest.Mock).mockRejectedValue(error);

      await controller.bulkAssignInstructorsController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should call next with error when all vehicle IDs are invalid (404)", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["bad-1", "bad-2"], instructor_ids: ["instructor-1"], mode: "add" },
      });
      const error = new Error("vehicle (bad-1, bad-2) not found");

      (vehicleService.bulkAssignInstructorsToVehicles as jest.Mock).mockRejectedValue(error);

      await controller.bulkAssignInstructorsController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should call next with error when service throws unexpected error", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["vehicle-1"], instructor_ids: ["instructor-1"], mode: "add" },
      });
      const error = new Error("Database connection lost");

      (vehicleService.bulkAssignInstructorsToVehicles as jest.Mock).mockRejectedValue(error);

      await controller.bulkAssignInstructorsController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
