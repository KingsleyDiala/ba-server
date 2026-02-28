/**
 * Vehicle Routes Integration Tests
 *
 * Tests the vehicle API endpoints for:
 * - CRUD operations on vehicles
 * - Vehicle availability checking
 * - Vehicle appointments
 * - Form dependencies
 * - Permission-based access control
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import request from "supertest";
import express from "express";

// Mock express-rate-limit
jest.unstable_mockModule("express-rate-limit", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn: any) => fn),
}));

// Mock audit log middleware
jest.unstable_mockModule("../../../../src/middleware/auditLogMiddleware.js", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock vehicle controllers
const mockRegisterVehicle = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockUpdateVehicle = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDeleteVehicle = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetVehicles = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetVehicle = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockCheckVehicleAvailability = jest.fn((req: any, res: any) => res.json({ success: true, available: true }));
const mockGetVehicleAppointments = jest.fn((req: any, res: any) => res.json([]));
const mockGetVehicleFormDependencies = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockCheckLicensePlate = jest.fn((req: any, res: any) => res.json({ success: true, exists: false }));
const mockBulkUpdateVehicles = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockBulkAssignClasses = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockBulkAssignInstructors = jest.fn((req: any, res: any) => res.json({ success: true }));

jest.unstable_mockModule("../../../../src/controllers/fahrschule/vehicleController.js", () => ({
  __esModule: true,
  registerVehicle: mockRegisterVehicle,
  updateVehicle: mockUpdateVehicle,
  deleteVehicle: mockDeleteVehicle,
  getVehicles: mockGetVehicles,
  getVehicle: mockGetVehicle,
  checkVehicleAvailabilityController: mockCheckVehicleAvailability,
  checkLicensePlateController: mockCheckLicensePlate,
  bulkUpdateVehiclesController: mockBulkUpdateVehicles,
  bulkAssignClassesController: mockBulkAssignClasses,
  bulkAssignInstructorsController: mockBulkAssignInstructors,
  getVehicleAppointmentsController: mockGetVehicleAppointments,
  getVehicleFormDependenciesController: mockGetVehicleFormDependencies,
}));

// Mock vehicle sub-controllers (availability exceptions, maintenance logs, issue reports)
jest.unstable_mockModule("../../../../src/controllers/fahrschule/vehicleSubController.js", () => ({
  __esModule: true,
  getAvailabilityExceptions: jest.fn((req: any, res: any) => res.json({ success: true, data: [] })),
  createAvailabilityException: jest.fn((req: any, res: any) => res.status(201).json({ success: true })),
  updateAvailabilityException: jest.fn((req: any, res: any) => res.json({ success: true })),
  deleteAvailabilityException: jest.fn((req: any, res: any) => res.json({ success: true })),
  getMaintenanceLogs: jest.fn((req: any, res: any) => res.json({ success: true, data: [] })),
  createMaintenanceLog: jest.fn((req: any, res: any) => res.status(201).json({ success: true })),
  updateMaintenanceLog: jest.fn((req: any, res: any) => res.json({ success: true })),
  deleteMaintenanceLog: jest.fn((req: any, res: any) => res.json({ success: true })),
  getIssueReports: jest.fn((req: any, res: any) => res.json({ success: true, data: [] })),
  createIssueReport: jest.fn((req: any, res: any) => res.status(201).json({ success: true })),
  resolveIssueReport: jest.fn((req: any, res: any) => res.json({ success: true })),
  updateIssueReport: jest.fn((req: any, res: any) => res.json({ success: true })),
  deleteIssueReport: jest.fn((req: any, res: any) => res.json({ success: true })),
}));

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/vehicleValidationMiddleware.js",
  () => ({
    __esModule: true,
    createVehicleValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    updateVehicleValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    deleteVehicleValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    bulkAssignClassesValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    bulkAssignInstructorsValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  })
);

// Mock role service for permission checks
const mockHasAccountPermissions = jest.fn().mockResolvedValue(true);
jest.unstable_mockModule("../../../../src/services/db/auth/role-service.js", () => ({
  __esModule: true,
  hasAccountPermissions: mockHasAccountPermissions,
}));

// Mock app error - helper to create error classes
function createMockErrorClass(name: string, statusCode: number) {
  return class extends Error {
    statusCode = statusCode;
    constructor(message: string) {
      super(message);
      this.name = name;
    }
  };
}

jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  AppError: createMockErrorClass("AppError", 500),
  BadRequestError: createMockErrorClass("BadRequestError", 400),
  UnauthorizedError: createMockErrorClass("UnauthorizedError", 401),
  ForbiddenError: createMockErrorClass("ForbiddenError", 403),
  NotFoundError: createMockErrorClass("NotFoundError", 404),
  ConflictError: createMockErrorClass("ConflictError", 409),
  InternalServerError: createMockErrorClass("InternalServerError", 500),
  ValidationError: createMockErrorClass("ValidationError", 422),
  RateLimitError: createMockErrorClass("RateLimitError", 429),
  PaymentRequiredError: createMockErrorClass("PaymentRequiredError", 402),
  ErrorFactory: { create: jest.fn() },
  ErrorUtils: { isOperational: jest.fn(() => true) },
}));

// Mock response translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "de"),
  createResponseMessages: jest.fn(() => ({
    error: {
      auth: {
        accessDenied: () => "Access denied",
      },
    },
  })),
  createResponseTranslator: jest.fn(() => ({
    success: (key: string) => key,
    error: (key: string) => key,
  })),
}));

// Control flags for middleware behavior
let shouldAuthenticate = true;

// Mock account auth middleware
const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "account-123",
    entity_type: "INSTRUCTOR",
    entity_id: "instructor-123",
    permissions: ["READ_VEHICLES", "CREATE_VEHICLES", "UPDATE_VEHICLES", "DELETE_VEHICLES"],
    roles: [{ role: { name: "ADMIN" } }],
  };
  next();
});

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
  requirePermissions: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

describe("Vehicle Routes Integration Tests", () => {
  let app: express.Express;
  let vehicleRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import("../../../../src/routes/fahrschule/vehicleRoutes.js");
    vehicleRoutes = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/vehicles", vehicleRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
    mockHasAccountPermissions.mockResolvedValue(true);
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/vehicles").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetVehicles.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app).get("/api/v1/fahrschule/vehicles").expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /vehicles", () => {
    it("should get all vehicles", async () => {
      const mockData = [
        { id: "vehicle-1", brand: "VW", model: "Golf", license_plate: "B-AB 1234" },
        { id: "vehicle-2", brand: "BMW", model: "3er", license_plate: "B-CD 5678" },
      ];
      mockGetVehicles.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app).get("/api/v1/fahrschule/vehicles").expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(mockGetVehicles).toHaveBeenCalled();
    });

    it("should support query parameters for filtering", async () => {
      mockGetVehicles.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/vehicles?brand=VW&status=ACTIVE")
        .expect(200);

      expect(response.body.query).toEqual({
        brand: "VW",
        status: "ACTIVE",
      });
    });
  });

  describe("GET /vehicles/:id", () => {
    it("should get a single vehicle", async () => {
      const mockVehicle = {
        id: "vehicle-123",
        brand: "Mercedes",
        model: "A-Klasse",
        license_plate: "B-MB 9999",
        class: { name: "Klasse B" },
      };
      mockGetVehicle.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockVehicle });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/vehicles/vehicle-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("vehicle-123");
      expect(mockGetVehicle).toHaveBeenCalled();
    });
  });

  describe("POST /vehicles", () => {
    it("should create a new vehicle", async () => {
      const vehicleData = {
        brand: "Audi",
        model: "A3",
        license_plate: "B-AU 1111",
        year: 2023,
        class_id: "class-b",
        branch_id: "branch-123",
      };

      const mockCreated = { id: "vehicle-new", ...vehicleData };
      mockRegisterVehicle.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: mockCreated });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/vehicles")
        .send(vehicleData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.brand).toBe("Audi");
      expect(mockRegisterVehicle).toHaveBeenCalled();
    });
  });

  describe("PATCH /vehicles/:id", () => {
    it("should update a vehicle", async () => {
      const updateData = { brand: "Updated Brand", model: "Updated Model" };
      mockUpdateVehicle.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "vehicle-123", ...updateData } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/vehicles/vehicle-123")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.brand).toBe("Updated Brand");
      expect(mockUpdateVehicle).toHaveBeenCalled();
    });
  });

  describe("POST /vehicles/delete", () => {
    it("should delete vehicles by IDs", async () => {
      mockDeleteVehicle.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "Vehicles deleted" });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/vehicles/delete")
        .send({ ids: ["vehicle-1", "vehicle-2"] })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteVehicle).toHaveBeenCalled();
    });
  });

  describe("GET /vehicles/availability/:id", () => {
    it("should check vehicle availability", async () => {
      mockCheckVehicleAvailability.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          available: true,
          vehicle_id: req.params.id,
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/vehicles/availability/vehicle-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.available).toBe(true);
      expect(mockCheckVehicleAvailability).toHaveBeenCalled();
    });

    it("should return unavailability with conflicts", async () => {
      mockCheckVehicleAvailability.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          available: false,
          conflicts: [
            { id: "apt-1", start: "2024-01-01T09:00:00Z", end: "2024-01-01T10:00:00Z" },
          ],
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/vehicles/availability/vehicle-123?start=2024-01-01T09:30:00Z")
        .expect(200);

      expect(response.body.available).toBe(false);
      expect(response.body.conflicts).toHaveLength(1);
    });
  });

  describe("GET /vehicles/:id/appointments", () => {
    it("should get vehicle appointments for calendar", async () => {
      const mockAppointments = [
        { id: "apt-1", start: "2024-01-01T09:00:00Z", end: "2024-01-01T10:00:00Z" },
        { id: "apt-2", start: "2024-01-01T14:00:00Z", end: "2024-01-01T15:30:00Z" },
      ];
      mockGetVehicleAppointments.mockImplementation((req: any, res: any) => {
        res.json(mockAppointments);
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/vehicles/vehicle-123/appointments")
        .expect(200);

      expect(response.body).toHaveLength(2);
      expect(mockGetVehicleAppointments).toHaveBeenCalled();
    });

    it("should support date range query parameters", async () => {
      mockGetVehicleAppointments.mockImplementation((req: any, res: any) => {
        res.json([]);
      });

      await request(app)
        .get("/api/v1/fahrschule/vehicles/vehicle-123/appointments?from=2024-01-01&to=2024-01-31")
        .expect(200);

      expect(mockGetVehicleAppointments).toHaveBeenCalled();
    });
  });

  describe("GET /vehicles/form-dependencies", () => {
    it("should get form dependencies for vehicle form", async () => {
      const mockDependencies = {
        classes: [{ id: "class-b", name: "Klasse B" }],
        branches: [{ id: "branch-1", name: "Berlin Mitte" }],
        fuelTypes: ["BENZIN", "DIESEL", "ELEKTRO"],
      };
      mockGetVehicleFormDependencies.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockDependencies });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/vehicles/form-dependencies")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.classes).toBeDefined();
      expect(mockGetVehicleFormDependencies).toHaveBeenCalled();
    });
  });

  describe("Route Parameter Validation", () => {
    it("should pass vehicle ID correctly to controller", async () => {
      mockGetVehicle.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/vehicles/test-vehicle-id")
        .expect(200);

      expect(response.body.params.id).toBe("test-vehicle-id");
    });

    it("should pass vehicle ID correctly to availability check", async () => {
      mockCheckVehicleAvailability.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/vehicles/availability/my-vehicle-id")
        .expect(200);

      expect(response.body.params.id).toBe("my-vehicle-id");
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetVehicles.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [],
          pagination: { total: 0, page: 1, limit: 10 },
        });
      });

      const response = await request(app).get("/api/v1/fahrschule/vehicles").expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app).get("/api/v1/fahrschule/vehicles").expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });

  describe("Vehicle Creation with Full Data", () => {
    it("should create vehicle with all fields", async () => {
      const fullVehicleData = {
        brand: "Mercedes-Benz",
        model: "A 180",
        license_plate: "B-MB 2024",
        year: 2024,
        color: "Weiß",
        transmission: "AUTOMATIC",
        fuel_type: "DIESEL",
        class_id: "class-b",
        branch_id: "branch-123",
        tuv_date: "2026-01-15",
        next_service: "2024-06-01",
        mileage: 15000,
        notes: "New vehicle for practical lessons",
      };

      mockRegisterVehicle.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { id: "vehicle-new", ...fullVehicleData } });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/vehicles")
        .send(fullVehicleData)
        .expect(201);

      expect(response.body.data.transmission).toBe("AUTOMATIC");
      expect(response.body.data.fuel_type).toBe("DIESEL");
    });

    it("should create vehicle with minimal required fields", async () => {
      const minimalData = {
        brand: "VW",
        model: "Polo",
        license_plate: "B-VW 1234",
      };

      mockRegisterVehicle.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { id: "vehicle-new", ...minimalData } });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/vehicles")
        .send(minimalData)
        .expect(201);

      expect(response.body.data.brand).toBe("VW");
    });
  });

  describe("Vehicle Update Scenarios", () => {
    it("should update vehicle mileage", async () => {
      mockUpdateVehicle.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "vehicle-123", mileage: 25000 } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/vehicles/vehicle-123")
        .send({ id: "vehicle-123", mileage: 25000 })
        .expect(200);

      expect(response.body.data.mileage).toBe(25000);
    });

    it("should update vehicle TUV date", async () => {
      mockUpdateVehicle.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "vehicle-123", tuv_date: "2026-06-15" } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/vehicles/vehicle-123")
        .send({ id: "vehicle-123", tuv_date: "2026-06-15" })
        .expect(200);

      expect(response.body.data.tuv_date).toBe("2026-06-15");
    });

    it("should update vehicle status to inactive", async () => {
      mockUpdateVehicle.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "vehicle-123", status: "INACTIVE" } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/vehicles/vehicle-123")
        .send({ id: "vehicle-123", status: "INACTIVE" })
        .expect(200);

      expect(response.body.data.status).toBe("INACTIVE");
    });

    it("should update vehicle service information", async () => {
      mockUpdateVehicle.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            id: "vehicle-123",
            next_service: "2024-07-01",
            last_service: "2024-01-15",
          },
        });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/vehicles/vehicle-123")
        .send({ id: "vehicle-123", next_service: "2024-07-01", last_service: "2024-01-15" })
        .expect(200);

      expect(response.body.data.next_service).toBe("2024-07-01");
    });
  });

  describe("Vehicle Availability - Extended", () => {
    it("should check availability with time range", async () => {
      mockCheckVehicleAvailability.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          isAvailable: true,
          vehicle_id: req.params.id,
          start: req.query.start,
          end: req.query.end,
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/vehicles/availability/vehicle-123?start=2024-01-01T09:00:00Z&end=2024-01-01T11:00:00Z")
        .expect(200);

      expect(response.body.isAvailable).toBe(true);
    });

    it("should return unavailable with multiple conflicts", async () => {
      mockCheckVehicleAvailability.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          isAvailable: false,
          conflicts: [
            { id: "apt-1", start: "2024-01-01T09:00:00Z", end: "2024-01-01T10:00:00Z", student: "Max M." },
            { id: "apt-2", start: "2024-01-01T10:30:00Z", end: "2024-01-01T11:30:00Z", student: "Anna S." },
          ],
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/vehicles/availability/vehicle-123?start=2024-01-01T09:00:00Z&end=2024-01-01T12:00:00Z")
        .expect(200);

      expect(response.body.isAvailable).toBe(false);
      expect(response.body.conflicts).toHaveLength(2);
    });

    it("should check availability for all-day request", async () => {
      mockCheckVehicleAvailability.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          isAvailable: false,
          availableSlots: [
            { start: "2024-01-01T08:00:00Z", end: "2024-01-01T09:00:00Z" },
            { start: "2024-01-01T17:00:00Z", end: "2024-01-01T18:00:00Z" },
          ],
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/vehicles/availability/vehicle-123?start=2024-01-01T00:00:00Z&end=2024-01-01T23:59:59Z")
        .expect(200);

      expect(response.body.availableSlots).toBeDefined();
    });
  });

  describe("Vehicle Appointments - Extended", () => {
    it("should get appointments for a specific week", async () => {
      mockGetVehicleAppointments.mockImplementation((req: any, res: any) => {
        res.json([
          { id: "apt-1", day: "Monday", start: "09:00", end: "10:30" },
          { id: "apt-2", day: "Wednesday", start: "14:00", end: "15:30" },
          { id: "apt-3", day: "Friday", start: "11:00", end: "12:30" },
        ]);
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/vehicles/vehicle-123/appointments?from=2024-01-01&to=2024-01-07")
        .expect(200);

      expect(response.body).toHaveLength(3);
    });

    it("should get appointments with student information", async () => {
      mockGetVehicleAppointments.mockImplementation((req: any, res: any) => {
        res.json([
          {
            id: "apt-1",
            start: "2024-01-01T09:00:00Z",
            end: "2024-01-01T10:30:00Z",
            student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
            instructor: { id: "instructor-1", first_name: "Hans", last_name: "Schmidt" },
          },
        ]);
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/vehicles/vehicle-123/appointments")
        .expect(200);

      expect(response.body[0].student).toBeDefined();
      expect(response.body[0].instructor).toBeDefined();
    });

    it("should return empty array when no appointments", async () => {
      mockGetVehicleAppointments.mockImplementation((req: any, res: any) => {
        res.json([]);
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/vehicles/vehicle-123/appointments")
        .expect(200);

      expect(response.body).toEqual([]);
    });
  });

  describe("Form Dependencies - Extended", () => {
    it("should return all form dependencies", async () => {
      mockGetVehicleFormDependencies.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            classes: [
              { id: "class-b", name: "Klasse B" },
              { id: "class-be", name: "Klasse BE" },
            ],
            branches: [
              { id: "branch-1", name: "Berlin Mitte" },
              { id: "branch-2", name: "Berlin Kreuzberg" },
            ],
            fuelTypes: ["BENZIN", "DIESEL", "ELEKTRO", "HYBRID"],
            transmissions: ["MANUAL", "AUTOMATIC"],
            instructors: [
              { id: "instructor-1", name: "Hans Schmidt" },
              { id: "instructor-2", name: "Maria Müller" },
            ],
          },
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/vehicles/form-dependencies")
        .expect(200);

      expect(response.body.data.fuelTypes).toContain("ELEKTRO");
      expect(response.body.data.transmissions).toContain("AUTOMATIC");
    });
  });

  describe("Bulk Delete Vehicles", () => {
    it("should delete multiple vehicles", async () => {
      mockDeleteVehicle.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          deleted: 2,
          message: "Records deleted",
          records: ["vehicle-1", "vehicle-2"],
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/vehicles/delete")
        .send({ ids: ["vehicle-1", "vehicle-2"] })
        .expect(200);

      expect(response.body.deleted).toBe(2);
    });

    it("should handle single vehicle deletion", async () => {
      mockDeleteVehicle.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          deleted: 1,
          message: "Record deleted",
          records: ["vehicle-1"],
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/vehicles/delete")
        .send({ ids: ["vehicle-1"] })
        .expect(200);

      expect(response.body.deleted).toBe(1);
    });
  });

  describe("Vehicle Data Retrieval with Relations", () => {
    it("should get vehicle with all related data", async () => {
      mockGetVehicle.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            id: "vehicle-123",
            brand: "Mercedes-Benz",
            model: "A 180",
            license_plate: "B-MB 2024",
            class: { id: "class-b", name: "Klasse B" },
            branch: { id: "branch-1", name: "Berlin Mitte" },
            instructors: [{ id: "instructor-1", name: "Hans Schmidt" }],
            upcoming_appointments: [
              { id: "apt-1", date: "2024-01-15", time: "09:00" },
            ],
          },
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/vehicles/vehicle-123")
        .expect(200);

      expect(response.body.data.class).toBeDefined();
      expect(response.body.data.branch).toBeDefined();
      expect(response.body.data.instructors).toHaveLength(1);
    });
  });

  describe("Authentication for All Endpoints", () => {
    it("should return 401 for unauthenticated POST /vehicles", async () => {
      shouldAuthenticate = false;
      await request(app).post("/api/v1/fahrschule/vehicles").send({}).expect(401);
    });

    it("should return 401 for unauthenticated PATCH /vehicles/:id", async () => {
      shouldAuthenticate = false;
      await request(app).patch("/api/v1/fahrschule/vehicles/vehicle-123").send({}).expect(401);
    });

    it("should return 401 for unauthenticated POST /vehicles/delete", async () => {
      shouldAuthenticate = false;
      await request(app).post("/api/v1/fahrschule/vehicles/delete").send({ ids: [] }).expect(401);
    });

    it("should return 401 for unauthenticated /vehicles/form-dependencies", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/v1/fahrschule/vehicles/form-dependencies").expect(401);
    });

    it("should return 401 for unauthenticated /vehicles/availability/:id", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/v1/fahrschule/vehicles/availability/vehicle-123").expect(401);
    });

    it("should return 401 for unauthenticated /vehicles/:id/appointments", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/v1/fahrschule/vehicles/vehicle-123/appointments").expect(401);
    });
  });

  describe("Query Parameters for Vehicle List", () => {
    it("should filter vehicles by branch", async () => {
      mockGetVehicles.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/vehicles?branch_id=branch-123")
        .expect(200);

      expect(response.body.query.branch_id).toBe("branch-123");
    });

    it("should filter vehicles by class", async () => {
      mockGetVehicles.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/vehicles?class_id=class-b")
        .expect(200);

      expect(response.body.query.class_id).toBe("class-b");
    });

    it("should filter vehicles by transmission type", async () => {
      mockGetVehicles.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/vehicles?transmission=AUTOMATIC")
        .expect(200);

      expect(response.body.query.transmission).toBe("AUTOMATIC");
    });
  });
});
