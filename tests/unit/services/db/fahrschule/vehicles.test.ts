/**
 * Vehicle Service Unit Tests
 *
 * Tests CRUD and utility operations for vehicles:
 * - getAllVehicles - Get all vehicles
 * - getVehicle - Get single vehicle by ID
 * - createVehicle - Create new vehicle
 * - updateVehicle - Update existing vehicle
 * - deleteVehicles - Soft delete vehicles
 * - checkVehicleExist - Check if vehicle exists
 * - checkVehicleAvailabilityService - Check vehicle availability for time slot
 * - getVehicleAppointmentsService - Get vehicle appointments with filters
 * - getVehicleFormDependencies - Get dropdown data for vehicle forms
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { VehicleStatus } from "@prisma/client";

// Mock Prisma client
const mockPrisma: any = {
  vehicle: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
  class: {
    findMany: jest.fn(),
  },
  drivingInstructor: {
    findMany: jest.fn(),
  },
  trainingAppointment: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    count: jest.fn(),
    groupBy: jest.fn(),
  },
  branch: {
    findMany: jest.fn(),
  },
  vehicleAvailabilityException: {
    findFirst: jest.fn(),
  },
  bookingRequest: {
    count: jest.fn(),
  },
  $transaction: jest.fn(),
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  serviceMessages: {
    validation: {
      idRequired: (entity: string) => `${entity} ID is required`,
      idsRequired: (entity: string) => `${entity} IDs are required`,
      recordNotFound: (entity: string) => `${entity} not found`,
      notFound: (entity: string) => `${entity} not found`,
      alreadyExists: (entity: string) => `${entity} already exists`,
      licensePlateAlreadyExists: () => "A vehicle with this license plate already exists",
      invalidIds: (entity: string, ids: string) => `Invalid ${entity} ids: ${ids}`,
      fieldsRequired: (fields: string) => `Fields required: ${fields}`,
      cannotDeleteVehicleWithFutureAppointments: (count: number) =>
        `Cannot delete vehicle with ${count} future appointments`,
      cannotDeleteVehicleWithPendingRequests: (count: number) =>
        `Cannot delete vehicle with ${count} pending requests`,
      cannotArchiveVehicleWithFutureAppointments: (count: number) =>
        `Cannot archive vehicle with ${count} future appointments`,
    },
    general: {
      prismaError: () => "Prisma encountered a problem",
    },
  },
  createServiceMessages: () => ({
    validation: {
      idRequired: (entity: string) => `${entity} ID is required`,
      idsRequired: (entity: string) => `${entity} IDs are required`,
      recordNotFound: (entity: string) => `${entity} not found`,
      notFound: (entity: string) => `${entity} not found`,
      alreadyExists: (entity: string) => `${entity} already exists`,
      licensePlateAlreadyExists: () => "A vehicle with this license plate already exists",
      invalidIds: (entity: string, ids: string) => `Invalid ${entity} ids: ${ids}`,
      fieldsRequired: (fields: string) => `Fields required: ${fields}`,
      cannotDeleteVehicleWithFutureAppointments: (count: number) =>
        `Cannot delete vehicle with ${count} future appointments`,
      cannotDeleteVehicleWithPendingRequests: (count: number) =>
        `Cannot delete vehicle with ${count} pending requests`,
      cannotArchiveVehicleWithFutureAppointments: (count: number) =>
        `Cannot archive vehicle with ${count} future appointments`,
    },
    general: {
      prismaError: () => "Prisma encountered a problem",
    },
  }),
}));

// Mock messages config
jest.unstable_mockModule("../../../../../src/config/messages.js", () => ({
  messages: {
    idIsRequired: "ID is required",
    notFound: (record?: string) => (record ? `${record} not found!` : "Record not found!"),
  },
}));

// Mock aux functions
jest.unstable_mockModule("../../../../../src/services/db/auxFunctions.js", () => ({
  generateUniqueNumericalID: jest.fn(() => "12345"),
}));

// Mock companySettings (used by checkVehicleAvailabilityService via getVehicleBufferConfig)
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/companySettings.js", () => ({
  getVehicleBufferConfig: jest.fn().mockResolvedValue({ enabled: false, minutes: 15 }),
  getSchedulingDefaults: jest.fn().mockResolvedValue({
    default_lesson_duration_minutes: 90,
    buffer_minutes_between_lessons: 0,
  }),
}));

describe("VehicleService", () => {
  let vehicleService: any;

  const mockVehicle = {
    id: "vehicle-1",
    name: "Mercedes A-Class",
    registration_number: "B-FA 1234",
    type: "car",
    brand: "Mercedes",
    model: "A-Class",
    year: 2022,
    color: "Silver",
    seats: 5,
    transmission: "AUTOMATIC",
    fuel_type: "PETROL",
    status: VehicleStatus.ACTIVE,
    purchase_price: 35000,
    registration_date: new Date("2022-01-15"),
    next_inspection_date: new Date("2024-01-15"),
    purchase_date: new Date("2022-01-01"),
    insurance_expiry: new Date("2025-01-01"),
    deleted_at: null,
    archived_at: null,
    classes: [],
    appointments: [],
    driving_instructors: [],
  };

  const vehicleInclude = {
    classes: { where: { deleted_at: null } },
    appointments: { where: { deleted_at: null } },
    driving_instructors: {
      where: { deleted_at: null },
      include: { image: true },
    },
  };

  beforeAll(async () => {
    vehicleService = await import(
      "../../../../../src/services/db/fahrschule/vehicles.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Default: no overlapping availability exceptions (for availability checks)
    mockPrisma.vehicleAvailabilityException.findFirst.mockResolvedValue(null);
  });

  // ===========================================================================
  // getAllVehicles Tests
  // ===========================================================================
  describe("getAllVehicles", () => {
    it("should return all non-deleted vehicles", async () => {
      const mockVehicles = [mockVehicle, { ...mockVehicle, id: "vehicle-2" }];
      mockPrisma.vehicle.findMany.mockResolvedValue(mockVehicles);

      const result = await vehicleService.getAllVehicles();

      expect(result).toHaveLength(2);
      expect(mockPrisma.vehicle.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: expect.objectContaining({
          classes: expect.any(Object),
          driving_instructors: expect.any(Object),
          _count: expect.any(Object),
        }),
        orderBy: { name: "asc" },
      });
    });

    it("should return empty array when no vehicles exist", async () => {
      mockPrisma.vehicle.findMany.mockResolvedValue([]);

      const result = await vehicleService.getAllVehicles();

      expect(result).toHaveLength(0);
      expect(result).toEqual([]);
    });

    it("should order vehicles by name ascending", async () => {
      mockPrisma.vehicle.findMany.mockResolvedValue([mockVehicle]);

      await vehicleService.getAllVehicles();

      expect(mockPrisma.vehicle.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { name: "asc" },
        })
      );
    });

    it("should include related classes, instructors, and appointment count", async () => {
      mockPrisma.vehicle.findMany.mockResolvedValue([mockVehicle]);

      await vehicleService.getAllVehicles();

      const callArgs = mockPrisma.vehicle.findMany.mock.calls[0][0];
      expect(callArgs.include.classes).toBeDefined();
      expect(callArgs.include.driving_instructors).toBeDefined();
      expect(callArgs.include._count).toBeDefined();
    });
  });

  // ===========================================================================
  // getVehicle Tests
  // ===========================================================================
  describe("getVehicle", () => {
    it("should return a vehicle by ID", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
      mockPrisma.vehicle.findUnique.mockResolvedValue(mockVehicle);

      const result = await vehicleService.getVehicle({ id: "vehicle-1" });

      expect(result).toEqual(mockVehicle);
    });

    it("should throw BadRequestError when ID is not provided", async () => {
      await expect(vehicleService.getVehicle({})).rejects.toThrow(/required/i);
    });

    it("should throw BadRequestError when ID is undefined", async () => {
      await expect(vehicleService.getVehicle({ id: undefined })).rejects.toThrow(/required/i);
    });

    it("should throw NotFoundError when vehicle does not exist", async () => {
      mockPrisma.vehicle.findUnique.mockResolvedValue(null);

      await expect(vehicleService.getVehicle({ id: "non-existent" })).rejects.toThrow(
        /not found/i
      );
    });

    it("should include all related data in response", async () => {
      mockPrisma.vehicle.findUnique.mockResolvedValue(mockVehicle);

      await vehicleService.getVehicle({ id: "vehicle-1" });

      expect(mockPrisma.vehicle.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            classes: expect.any(Object),
            appointments: expect.any(Object),
            driving_instructors: expect.any(Object),
          }),
        })
      );
    });
  });

  // ===========================================================================
  // createVehicle Tests
  // ===========================================================================
  describe("createVehicle", () => {
    const createData = {
      name: "New Vehicle",
      registration_number: "B-FA 5678",
      type: "car",
      brand: "BMW",
      model: "3 Series",
      year: 2023,
      color: "Black",
      seats: 5,
      transmission: "MANUAL",
      fuel_type: "DIESEL",
      status: VehicleStatus.ACTIVE,
    };

    it("should create a new vehicle successfully", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);
      mockPrisma.vehicle.create.mockResolvedValue({
        ...mockVehicle,
        ...createData,
      });

      const result = await vehicleService.createVehicle(createData);

      expect(result.name).toBe(createData.name);
      expect(mockPrisma.vehicle.create).toHaveBeenCalled();
    });

    it("should throw BadRequestError when vehicle with name already exists", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);

      await expect(
        vehicleService.createVehicle({ ...createData, name: "Mercedes A-Class" })
      ).rejects.toThrow(/already exists/i);
    });

    it("should generate unique ID for new vehicle", async () => {
      mockPrisma.vehicle.findFirst
        .mockResolvedValueOnce(null) // Name check
        .mockResolvedValueOnce(null); // ID check
      mockPrisma.vehicle.create.mockResolvedValue({
        ...mockVehicle,
        id: "12345",
      });

      const result = await vehicleService.createVehicle(createData);

      expect(result.id).toBeDefined();
    });

    it("should validate and connect classes when provided", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-1" }, { id: "class-2" }]);

      let capturedCreateData: any;
      mockPrisma.vehicle.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return mockVehicle;
      });

      await vehicleService.createVehicle({
        ...createData,
        classes: ["class-1", "class-2"],
      });

      expect(capturedCreateData.classes.connect).toEqual([{ id: "class-1" }, { id: "class-2" }]);
    });

    it("should throw NotFoundError when class IDs are invalid", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-1" }]);

      await expect(
        vehicleService.createVehicle({
          ...createData,
          classes: ["class-1", "invalid-class"],
        })
      ).rejects.toThrow(/invalid.*class/i);
    });

    it("should validate and connect instructors when provided", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([{ id: "instructor-1" }]);

      let capturedCreateData: any;
      mockPrisma.vehicle.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return mockVehicle;
      });

      await vehicleService.createVehicle({
        ...createData,
        driving_instructors: ["instructor-1"],
      });

      expect(capturedCreateData.driving_instructors.connect).toEqual([{ id: "instructor-1" }]);
    });

    it("should throw NotFoundError when instructor IDs are invalid", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);

      await expect(
        vehicleService.createVehicle({
          ...createData,
          driving_instructors: ["invalid-instructor"],
        })
      ).rejects.toThrow(/invalid.*instructor/i);
    });

    it("should validate and connect appointments when provided", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([{ id: "appointment-1" }]);

      let capturedCreateData: any;
      mockPrisma.vehicle.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return mockVehicle;
      });

      await vehicleService.createVehicle({
        ...createData,
        appointments: ["appointment-1"],
      });

      expect(capturedCreateData.appointments.connect).toEqual([{ id: "appointment-1" }]);
    });

    it("should throw NotFoundError when appointment IDs are invalid", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([]);

      await expect(
        vehicleService.createVehicle({
          ...createData,
          appointments: ["invalid-appointment"],
        })
      ).rejects.toThrow(/invalid.*appointment/i);
    });

    it("should sanitize seats string to number", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);

      let capturedCreateData: any;
      mockPrisma.vehicle.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return mockVehicle;
      });

      await vehicleService.createVehicle({
        ...createData,
        seats: "5",
      });

      expect(capturedCreateData.seats).toBe(5);
    });

    it("should sanitize purchase_price string to number", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);

      let capturedCreateData: any;
      mockPrisma.vehicle.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return mockVehicle;
      });

      await vehicleService.createVehicle({
        ...createData,
        purchase_price: "35000.50",
      });

      expect(capturedCreateData.purchase_price).toBe(35000.5);
    });

    it("should sanitize date strings to Date objects", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);

      let capturedCreateData: any;
      mockPrisma.vehicle.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return mockVehicle;
      });

      await vehicleService.createVehicle({
        ...createData,
        registration_date: "2022-01-15",
        next_inspection_date: "2024-01-15",
      });

      expect(capturedCreateData.registration_date instanceof Date).toBe(true);
      expect(capturedCreateData.next_inspection_date instanceof Date).toBe(true);
    });

    it("should handle invalid seats string by setting to null", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);

      let capturedCreateData: any;
      mockPrisma.vehicle.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return mockVehicle;
      });

      await vehicleService.createVehicle({
        ...createData,
        seats: "invalid",
      });

      expect(capturedCreateData.seats).toBeNull();
    });

    it("should handle invalid purchase_price string by setting to null", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);

      let capturedCreateData: any;
      mockPrisma.vehicle.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return mockVehicle;
      });

      await vehicleService.createVehicle({
        ...createData,
        purchase_price: "invalid",
      });

      expect(capturedCreateData.purchase_price).toBeNull();
    });

    it("should handle invalid date strings by setting to null", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);

      let capturedCreateData: any;
      mockPrisma.vehicle.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return mockVehicle;
      });

      await vehicleService.createVehicle({
        ...createData,
        registration_date: "invalid-date",
      });

      expect(capturedCreateData.registration_date).toBeNull();
    });
  });

  // ===========================================================================
  // updateVehicle Tests
  // ===========================================================================
  describe("updateVehicle", () => {
    const updateData = {
      name: "Updated Vehicle",
      registration_number: "B-FA 9999",
      brand: "Audi",
      model: "A4",
    };

    it("should update vehicle successfully", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
      mockPrisma.vehicle.update.mockResolvedValue({
        ...mockVehicle,
        ...updateData,
      });

      const result = await vehicleService.updateVehicle({
        id: "vehicle-1",
        data: updateData,
      });

      expect(result.name).toBe("Updated Vehicle");
    });

    it("should throw Error when vehicle does not exist", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);

      await expect(
        vehicleService.updateVehicle({ id: "non-existent", data: updateData })
      ).rejects.toThrow(/not found/i);
    });

    it("should validate and update classes when provided", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-1" }]);

      let capturedUpdateData: any;
      mockPrisma.vehicle.update.mockImplementation(args => {
        capturedUpdateData = args.data;
        return mockVehicle;
      });

      await vehicleService.updateVehicle({
        id: "vehicle-1",
        data: { ...updateData, classes: ["class-1"] },
      });

      expect(capturedUpdateData.classes.set).toEqual([{ id: "class-1" }]);
    });

    it("should throw NotFoundError when class IDs are invalid", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
      mockPrisma.class.findMany.mockResolvedValue([]);

      await expect(
        vehicleService.updateVehicle({
          id: "vehicle-1",
          data: { ...updateData, classes: ["invalid-class"] },
        })
      ).rejects.toThrow(/invalid.*class/i);
    });

    it("should validate and update instructors when provided", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([{ id: "instructor-1" }]);

      let capturedUpdateData: any;
      mockPrisma.vehicle.update.mockImplementation(args => {
        capturedUpdateData = args.data;
        return mockVehicle;
      });

      await vehicleService.updateVehicle({
        id: "vehicle-1",
        data: { ...updateData, driving_instructors: ["instructor-1"] },
      });

      expect(capturedUpdateData.driving_instructors.set).toEqual([{ id: "instructor-1" }]);
    });

    it("should throw NotFoundError when instructor IDs are invalid", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);

      await expect(
        vehicleService.updateVehicle({
          id: "vehicle-1",
          data: { ...updateData, driving_instructors: ["invalid-instructor"] },
        })
      ).rejects.toThrow(/invalid.*instructor/i);
    });

    it("should validate and update appointments when provided", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([{ id: "appointment-1" }]);

      let capturedUpdateData: any;
      mockPrisma.vehicle.update.mockImplementation(args => {
        capturedUpdateData = args.data;
        return mockVehicle;
      });

      await vehicleService.updateVehicle({
        id: "vehicle-1",
        data: { ...updateData, appointments: ["appointment-1"] },
      });

      expect(capturedUpdateData.appointments.set).toEqual([{ id: "appointment-1" }]);
    });

    it("should throw NotFoundError when appointment IDs are invalid", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([]);

      await expect(
        vehicleService.updateVehicle({
          id: "vehicle-1",
          data: { ...updateData, appointments: ["invalid-appointment"] },
        })
      ).rejects.toThrow(/invalid.*appointment/i);
    });

    it("should sanitize data before update", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);

      let capturedUpdateData: any;
      mockPrisma.vehicle.update.mockImplementation(args => {
        capturedUpdateData = args.data;
        return mockVehicle;
      });

      await vehicleService.updateVehicle({
        id: "vehicle-1",
        data: {
          ...updateData,
          seats: "7",
          purchase_price: "45000.99",
        },
      });

      expect(capturedUpdateData.seats).toBe(7);
      expect(capturedUpdateData.purchase_price).toBe(45000.99);
    });
  });

  // ===========================================================================
  // deleteVehicles Tests
  // ===========================================================================
  describe("deleteVehicles", () => {
    it("should soft delete multiple vehicles", async () => {
      const ids = ["vehicle-1", "vehicle-2"];
      mockPrisma.vehicle.findMany.mockResolvedValue([{ id: "vehicle-1" }, { id: "vehicle-2" }]);
      mockPrisma.vehicle.updateMany.mockResolvedValue({ count: 2 });

      const result = await vehicleService.deleteVehicles(ids);

      expect(result.count).toBe(2);
      expect(mockPrisma.vehicle.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ids } },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should throw BadRequestError when ids is empty array", async () => {
      await expect(vehicleService.deleteVehicles([])).rejects.toThrow(/required/i);
    });

    it("should throw BadRequestError when ids is null", async () => {
      await expect(vehicleService.deleteVehicles(null)).rejects.toThrow(/required/i);
    });

    it("should throw BadRequestError when ids is undefined", async () => {
      await expect(vehicleService.deleteVehicles(undefined)).rejects.toThrow(/required/i);
    });

    it("should throw BadRequestError when ids is not an array", async () => {
      await expect(vehicleService.deleteVehicles("vehicle-1" as any)).rejects.toThrow(/required/i);
    });

    it("should throw NotFoundError when some vehicle IDs are invalid", async () => {
      mockPrisma.vehicle.findMany.mockResolvedValue([{ id: "vehicle-1" }]);

      await expect(
        vehicleService.deleteVehicles(["vehicle-1", "invalid-id"])
      ).rejects.toThrow(/not found/i);
    });

    it("should throw NotFoundError when all vehicle IDs are invalid", async () => {
      mockPrisma.vehicle.findMany.mockResolvedValue([]);

      await expect(vehicleService.deleteVehicles(["invalid-1", "invalid-2"])).rejects.toThrow(
        /not found/i
      );
    });

    it("should delete single vehicle", async () => {
      mockPrisma.vehicle.findMany.mockResolvedValue([{ id: "vehicle-1" }]);
      mockPrisma.vehicle.updateMany.mockResolvedValue({ count: 1 });

      const result = await vehicleService.deleteVehicles(["vehicle-1"]);

      expect(result.count).toBe(1);
    });

    it("should prevent deletion when vehicle has future appointments", async () => {
      mockPrisma.vehicle.findMany.mockResolvedValue([{ id: "vehicle-1" }]);
      mockPrisma.trainingAppointment.count.mockResolvedValue(3); // 3 future appointments

      await expect(vehicleService.deleteVehicles(["vehicle-1"])).rejects.toThrow(
        /future appointments/i
      );
    });

    it("should prevent deletion when vehicle has pending booking requests", async () => {
      mockPrisma.vehicle.findMany.mockResolvedValue([{ id: "vehicle-1" }]);
      mockPrisma.trainingAppointment.count.mockResolvedValue(0);
      mockPrisma.bookingRequest.count.mockResolvedValue(2); // 2 pending requests

      await expect(vehicleService.deleteVehicles(["vehicle-1"])).rejects.toThrow(
        /pending requests/i
      );
    });

    it("should allow deletion when no blocking conditions exist", async () => {
      mockPrisma.vehicle.findMany.mockResolvedValue([{ id: "vehicle-1" }]);
      mockPrisma.trainingAppointment.count.mockResolvedValue(0);
      mockPrisma.bookingRequest.count.mockResolvedValue(0);
      mockPrisma.vehicle.updateMany.mockResolvedValue({ count: 1 });

      const result = await vehicleService.deleteVehicles(["vehicle-1"]);

      expect(result.count).toBe(1);
      expect(mockPrisma.trainingAppointment.count).toHaveBeenCalled();
      expect(mockPrisma.bookingRequest.count).toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // checkVehicleExist Tests
  // ===========================================================================
  describe("checkVehicleExist", () => {
    it("should return true when vehicle exists by ID", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);

      const result = await vehicleService.checkVehicleExist({ id: "vehicle-1" });

      expect(result).toBe(true);
    });

    it("should return true when vehicle exists by name", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);

      const result = await vehicleService.checkVehicleExist({ name: "Mercedes A-Class" });

      expect(result).toBe(true);
    });

    it("should return false when vehicle does not exist", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);

      const result = await vehicleService.checkVehicleExist({ id: "non-existent" });

      expect(result).toBe(false);
    });

    it("should search by both name and ID when provided", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);

      await vehicleService.checkVehicleExist({
        id: "vehicle-1",
        name: "Mercedes A-Class",
      });

      expect(mockPrisma.vehicle.findFirst).toHaveBeenCalledWith({
        where: {
          deleted_at: null,
          OR: [{ name: "Mercedes A-Class" }, { id: "vehicle-1" }],
        },
      });
    });

    it("should throw error when Prisma encounters a problem", async () => {
      mockPrisma.vehicle.findFirst.mockRejectedValue(new Error("Database error"));

      await expect(vehicleService.checkVehicleExist({ id: "vehicle-1" })).rejects.toThrow(
        /prisma.*problem/i
      );
    });
  });

  // ===========================================================================
  // checkVehicleAvailabilityService Tests
  // ===========================================================================
  describe("checkVehicleAvailabilityService", () => {
    it("should return true when vehicle is available (no conflicting appointments)", async () => {
      // checkVehicleExist returns true
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
      // Vehicle exists and is ACTIVE
      mockPrisma.vehicle.findUnique.mockResolvedValue({ ...mockVehicle, status: VehicleStatus.ACTIVE });
      // No conflicting appointments
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);

      const result = await vehicleService.checkVehicleAvailabilityService({
        vehicle_id: "vehicle-1",
        start_date: "2024-01-15T09:00:00Z",
        end_date: "2024-01-15T10:00:00Z",
      });

      expect(result).toBe(true);
    });

    it("should return false when vehicle has conflicting appointments", async () => {
      // checkVehicleExist returns true
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
      // Vehicle exists and is ACTIVE
      mockPrisma.vehicle.findUnique.mockResolvedValue({ ...mockVehicle, status: VehicleStatus.ACTIVE });
      // Has conflicting appointment
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue({ id: "appointment-1" });

      const result = await vehicleService.checkVehicleAvailabilityService({
        vehicle_id: "vehicle-1",
        start_date: "2024-01-15T09:00:00Z",
        end_date: "2024-01-15T10:00:00Z",
      });

      expect(result).toBe(false);
    });

    it("should return false when vehicle is not ACTIVE", async () => {
      // checkVehicleExist returns true
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
      // Vehicle exists but is IN_MAINTENANCE
      mockPrisma.vehicle.findUnique.mockResolvedValue({ ...mockVehicle, status: VehicleStatus.IN_MAINTENANCE });

      const result = await vehicleService.checkVehicleAvailabilityService({
        vehicle_id: "vehicle-1",
        start_date: "2024-01-15T09:00:00Z",
        end_date: "2024-01-15T10:00:00Z",
      });

      expect(result).toBe(false);
    });

    it("should throw BadRequestError when vehicle_id is not provided", async () => {
      await expect(
        vehicleService.checkVehicleAvailabilityService({
          vehicle_id: "",
          start_date: "2024-01-15T09:00:00Z",
          end_date: "2024-01-15T10:00:00Z",
        })
      ).rejects.toThrow(/required/i);
    });

    it("should throw BadRequestError when start_date and end_date are not provided", async () => {
      await expect(
        vehicleService.checkVehicleAvailabilityService({
          vehicle_id: "vehicle-1",
          start_date: "",
          end_date: "",
        })
      ).rejects.toThrow(/required/i);
    });

    it("should throw NotFoundError when vehicle does not exist", async () => {
      // checkVehicleExist returns false (deleted_at: null filter means soft-deleted not found)
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);

      await expect(
        vehicleService.checkVehicleAvailabilityService({
          vehicle_id: "non-existent",
          start_date: "2024-01-15T09:00:00Z",
          end_date: "2024-01-15T10:00:00Z",
        })
      ).rejects.toThrow(/not found/i);
    });

    it("should check against ACTIVE status only", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
      mockPrisma.vehicle.findUnique.mockResolvedValue({ ...mockVehicle, status: VehicleStatus.ACTIVE });
      mockPrisma.trainingAppointment.findFirst.mockResolvedValue(null);

      await vehicleService.checkVehicleAvailabilityService({
        vehicle_id: "vehicle-1",
        start_date: "2024-01-15T09:00:00Z",
        end_date: "2024-01-15T10:00:00Z",
      });

      // The service should check the vehicle status
      expect(mockPrisma.vehicle.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: "vehicle-1",
            deleted_at: null,
            archived_at: null,
          }),
        })
      );
    });
  });

  // ===========================================================================
  // getVehicleAppointmentsService Tests
  // ===========================================================================
  describe("getVehicleAppointmentsService", () => {
    const mockAppointments = [
      {
        id: "appointment-1",
        start: new Date("2024-01-15T09:00:00Z"),
        end: new Date("2024-01-15T10:00:00Z"),
        vehicle_id: "vehicle-1",
      },
    ];

    it("should return appointments for a vehicle", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
      mockPrisma.vehicle.findUnique.mockResolvedValue({
        ...mockVehicle,
        appointments: mockAppointments,
      });

      const result = await vehicleService.getVehicleAppointmentsService("vehicle-1");

      expect(result).toEqual(mockAppointments);
    });

    it("should throw BadRequestError when vehicle_id is not provided", async () => {
      await expect(vehicleService.getVehicleAppointmentsService("")).rejects.toThrow(/required/i);
    });

    it("should throw NotFoundError when vehicle does not exist", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);

      await expect(
        vehicleService.getVehicleAppointmentsService("non-existent")
      ).rejects.toThrow(/not found/i);
    });

    it("should filter by start date when provided", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
      mockPrisma.vehicle.findUnique.mockResolvedValue({
        ...mockVehicle,
        appointments: mockAppointments,
      });

      await vehicleService.getVehicleAppointmentsService("vehicle-1", {
        start: "2024-01-15T09:00:00Z",
      });

      expect(mockPrisma.vehicle.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          select: expect.objectContaining({
            appointments: expect.objectContaining({
              where: expect.objectContaining({
                start: { gte: "2024-01-15T09:00:00Z" },
              }),
            }),
          }),
        })
      );
    });

    it("should filter by end date when provided", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
      mockPrisma.vehicle.findUnique.mockResolvedValue({
        ...mockVehicle,
        appointments: mockAppointments,
      });

      await vehicleService.getVehicleAppointmentsService("vehicle-1", {
        end: "2024-01-15T17:00:00Z",
      });

      expect(mockPrisma.vehicle.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          select: expect.objectContaining({
            appointments: expect.objectContaining({
              where: expect.objectContaining({
                end: { lte: "2024-01-15T17:00:00Z" },
              }),
            }),
          }),
        })
      );
    });

    it("should filter by instructor_id when provided", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
      mockPrisma.vehicle.findUnique.mockResolvedValue({
        ...mockVehicle,
        appointments: mockAppointments,
      });

      await vehicleService.getVehicleAppointmentsService("vehicle-1", {
        instructor_id: "instructor-1",
      });

      expect(mockPrisma.vehicle.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          select: expect.objectContaining({
            appointments: expect.objectContaining({
              where: expect.objectContaining({
                instructor_id: "instructor-1",
              }),
            }),
          }),
        })
      );
    });

    it("should filter by student_id when provided", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
      mockPrisma.vehicle.findUnique.mockResolvedValue({
        ...mockVehicle,
        appointments: mockAppointments,
      });

      await vehicleService.getVehicleAppointmentsService("vehicle-1", {
        student_id: "student-1",
      });

      expect(mockPrisma.vehicle.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          select: expect.objectContaining({
            appointments: expect.objectContaining({
              where: expect.objectContaining({
                student_id: "student-1",
              }),
            }),
          }),
        })
      );
    });

    it("should filter by class_id when provided", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
      mockPrisma.vehicle.findUnique.mockResolvedValue({
        ...mockVehicle,
        appointments: mockAppointments,
      });

      await vehicleService.getVehicleAppointmentsService("vehicle-1", {
        class_id: "class-1",
      });

      expect(mockPrisma.vehicle.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          select: expect.objectContaining({
            appointments: expect.objectContaining({
              where: expect.objectContaining({
                class_id: "class-1",
              }),
            }),
          }),
        })
      );
    });

    it("should return empty array when no appointments found", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
      mockPrisma.vehicle.findUnique.mockResolvedValue({
        ...mockVehicle,
        appointments: [],
      });

      const result = await vehicleService.getVehicleAppointmentsService("vehicle-1");

      expect(result).toEqual([]);
    });

    it("should return empty array when vehicle findUnique returns null", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
      mockPrisma.vehicle.findUnique.mockResolvedValue(null);

      const result = await vehicleService.getVehicleAppointmentsService("vehicle-1");

      expect(result).toEqual([]);
    });

    it("should combine multiple filters", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
      mockPrisma.vehicle.findUnique.mockResolvedValue({
        ...mockVehicle,
        appointments: mockAppointments,
      });

      await vehicleService.getVehicleAppointmentsService("vehicle-1", {
        start: "2024-01-15T09:00:00Z",
        end: "2024-01-15T17:00:00Z",
        instructor_id: "instructor-1",
        student_id: "student-1",
        class_id: "class-1",
      });

      expect(mockPrisma.vehicle.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          select: expect.objectContaining({
            appointments: expect.objectContaining({
              where: expect.objectContaining({
                start: { gte: "2024-01-15T09:00:00Z" },
                end: { lte: "2024-01-15T17:00:00Z" },
                instructor_id: "instructor-1",
                student_id: "student-1",
                class_id: "class-1",
              }),
            }),
          }),
        })
      );
    });
  });

  // ===========================================================================
  // getVehicleFormDependencies Tests
  // ===========================================================================
  describe("getVehicleFormDependencies", () => {
    const mockInstructors = [
      { id: "instructor-1", first_name: "Max", last_name: "Mustermann" },
      { id: "instructor-2", first_name: "Anna", last_name: "Schmidt" },
    ];

    const mockClasses = [
      { id: "class-B", name: "Klasse B" },
      { id: "class-A", name: "Klasse A" },
    ];

    const mockBranches = [
      { id: "branch-1", name: "Hauptstelle" },
      { id: "branch-2", name: "Zweigstelle" },
    ];

    it("should return instructors and classes for form dropdowns", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue(mockInstructors);
      mockPrisma.class.findMany.mockResolvedValue(mockClasses);
      mockPrisma.branch.findMany.mockResolvedValue(mockBranches);

      const result = await vehicleService.getVehicleFormDependencies();

      expect(result.instructors).toEqual([
        { id: "instructor-1", name: "Max Mustermann" },
        { id: "instructor-2", name: "Anna Schmidt" },
      ]);
      expect(result.classes).toEqual([
        { id: "class-B", name: "Klasse B" },
        { id: "class-A", name: "Klasse A" },
      ]);
      expect(result.branches).toEqual([
        { id: "branch-1", name: "Hauptstelle" },
        { id: "branch-2", name: "Zweigstelle" },
      ]);
    });

    it("should return empty arrays when no data exists", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);
      mockPrisma.class.findMany.mockResolvedValue([]);
      mockPrisma.branch.findMany.mockResolvedValue([]);

      const result = await vehicleService.getVehicleFormDependencies();

      expect(result.instructors).toEqual([]);
      expect(result.classes).toEqual([]);
      expect(result.branches).toEqual([]);
    });

    it("should only return non-deleted instructors", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue(mockInstructors);
      mockPrisma.class.findMany.mockResolvedValue(mockClasses);
      mockPrisma.branch.findMany.mockResolvedValue(mockBranches);

      await vehicleService.getVehicleFormDependencies();

      expect(mockPrisma.drivingInstructor.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        select: {
          id: true,
          first_name: true,
          last_name: true,
        },
        orderBy: [{ last_name: "asc" }, { first_name: "asc" }],
      });
    });

    it("should only return non-deleted classes", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue(mockInstructors);
      mockPrisma.class.findMany.mockResolvedValue(mockClasses);
      mockPrisma.branch.findMany.mockResolvedValue(mockBranches);

      await vehicleService.getVehicleFormDependencies();

      expect(mockPrisma.class.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        select: {
          id: true,
          name: true,
          category: true,
        },
        orderBy: { name: "asc" },
      });
    });

    it("should format instructor names correctly", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([
        { id: "instructor-1", first_name: "Max", last_name: "Mustermann" },
      ]);
      mockPrisma.class.findMany.mockResolvedValue([]);
      mockPrisma.branch.findMany.mockResolvedValue([]);

      const result = await vehicleService.getVehicleFormDependencies();

      expect(result.instructors[0].name).toBe("Max Mustermann");
    });
  });

  // ===========================================================================
  // Data Sanitization Tests
  // ===========================================================================
  describe("Data Sanitization", () => {
    it("should handle null seats value", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);

      let capturedCreateData: any;
      mockPrisma.vehicle.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return mockVehicle;
      });

      await vehicleService.createVehicle({
        name: "Test Vehicle",
        seats: null,
      });

      expect(capturedCreateData.seats).toBeNull();
    });

    it("should handle undefined seats value", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);

      let capturedCreateData: any;
      mockPrisma.vehicle.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return mockVehicle;
      });

      await vehicleService.createVehicle({
        name: "Test Vehicle",
      });

      expect(capturedCreateData.seats).toBeUndefined();
    });

    it("should handle null purchase_price value", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);

      let capturedCreateData: any;
      mockPrisma.vehicle.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return mockVehicle;
      });

      await vehicleService.createVehicle({
        name: "Test Vehicle",
        purchase_price: null,
      });

      expect(capturedCreateData.purchase_price).toBeNull();
    });

    it("should handle all date fields sanitization", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);

      let capturedCreateData: any;
      mockPrisma.vehicle.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return mockVehicle;
      });

      await vehicleService.createVehicle({
        name: "Test Vehicle",
        registration_date: "2022-01-15",
        next_inspection_date: "2024-01-15",
        purchase_date: "2022-01-01",
        insurance_expiry: "2025-01-01",
      });

      expect(capturedCreateData.registration_date instanceof Date).toBe(true);
      expect(capturedCreateData.next_inspection_date instanceof Date).toBe(true);
      expect(capturedCreateData.purchase_date instanceof Date).toBe(true);
      expect(capturedCreateData.insurance_expiry instanceof Date).toBe(true);
    });

    it("should preserve numeric seats value", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);

      let capturedCreateData: any;
      mockPrisma.vehicle.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return mockVehicle;
      });

      await vehicleService.createVehicle({
        name: "Test Vehicle",
        seats: 7,
      });

      expect(capturedCreateData.seats).toBe(7);
    });

    it("should preserve numeric purchase_price value", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);

      let capturedCreateData: any;
      mockPrisma.vehicle.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return mockVehicle;
      });

      await vehicleService.createVehicle({
        name: "Test Vehicle",
        purchase_price: 50000.99,
      });

      expect(capturedCreateData.purchase_price).toBe(50000.99);
    });

    it("should preserve Date object values", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);

      const testDate = new Date("2024-01-15");

      let capturedCreateData: any;
      mockPrisma.vehicle.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return mockVehicle;
      });

      await vehicleService.createVehicle({
        name: "Test Vehicle",
        registration_date: testDate,
      });

      expect(capturedCreateData.registration_date).toBe(testDate);
    });
  });

  // ===========================================================================
  // checkLicensePlateExists Tests
  // ===========================================================================
  describe("checkLicensePlateExists", () => {
    it("should return true when license plate exists", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(mockVehicle);

      const result = await vehicleService.checkLicensePlateExists("B-FA 1234");

      expect(result).toBe(true);
      expect(mockPrisma.vehicle.findFirst).toHaveBeenCalledWith({
        where: {
          license_plate: "B-FA 1234",
          deleted_at: null,
        },
        select: { id: true },
      });
    });

    it("should return false when license plate does not exist", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);

      const result = await vehicleService.checkLicensePlateExists("X-YZ 9999");

      expect(result).toBe(false);
    });

    it("should exclude a specific vehicle ID when provided", async () => {
      mockPrisma.vehicle.findFirst.mockResolvedValue(null);

      await vehicleService.checkLicensePlateExists("B-FA 1234", "vehicle-1");

      expect(mockPrisma.vehicle.findFirst).toHaveBeenCalledWith({
        where: {
          license_plate: "B-FA 1234",
          deleted_at: null,
          id: { not: "vehicle-1" },
        },
        select: { id: true },
      });
    });

    it("should return false for empty license plate", async () => {
      const result = await vehicleService.checkLicensePlateExists("");

      expect(result).toBe(false);
      expect(mockPrisma.vehicle.findFirst).not.toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // License Plate Duplicate Check in createVehicle
  // ===========================================================================
  describe("createVehicle - license plate duplicate check", () => {
    it("should throw error when creating vehicle with duplicate license plate", async () => {
      // Name check passes (no duplicate name)
      mockPrisma.vehicle.findFirst
        .mockResolvedValueOnce(null) // checkVehicleExist (name) → no match
        .mockResolvedValueOnce({ id: "existing" }); // checkLicensePlateExists → found

      await expect(
        vehicleService.createVehicle({
          name: "New Vehicle",
          license_plate: "B-FA 1234",
          classes: [],
        })
      ).rejects.toThrow("A vehicle with this license plate already exists");
    });
  });

  // ===========================================================================
  // License Plate Duplicate Check in updateVehicle
  // ===========================================================================
  describe("updateVehicle - license plate duplicate check", () => {
    it("should throw error when updating to a license plate used by another vehicle", async () => {
      // Vehicle exists check
      mockPrisma.vehicle.findFirst
        .mockResolvedValueOnce(mockVehicle) // checkVehicleExist → found
        .mockResolvedValueOnce({ id: "other-vehicle" }); // checkLicensePlateExists → found (different vehicle)

      await expect(
        vehicleService.updateVehicle({
          id: "vehicle-1",
          data: { license_plate: "X-YZ 5678" },
        })
      ).rejects.toThrow("A vehicle with this license plate already exists");
    });

    it("should allow updating when keeping own license plate", async () => {
      // Vehicle exists check
      mockPrisma.vehicle.findFirst
        .mockResolvedValueOnce(mockVehicle) // checkVehicleExist → found
        .mockResolvedValueOnce(null); // checkLicensePlateExists (excluding own ID) → not found
      mockPrisma.vehicle.update.mockResolvedValue(mockVehicle);

      const result = await vehicleService.updateVehicle({
        id: "vehicle-1",
        data: { license_plate: "B-FA 1234" },
      });

      expect(result).toBeDefined();
    });
  });

  // ===========================================================================
  // bulkAssignClassesToVehicles Tests
  // ===========================================================================
  describe("bulkAssignClassesToVehicles", () => {
    beforeEach(() => {
      // Default: $transaction resolves the array of promises
      mockPrisma.$transaction.mockImplementation(async (operations: any[]) => {
        return Promise.all(operations);
      });
    });

    it("should assign classes to multiple vehicles successfully (add mode)", async () => {
      const ids = ["vehicle-1", "vehicle-2"];
      const classIds = ["class-1", "class-2"];

      // Vehicles exist
      mockPrisma.vehicle.findMany.mockResolvedValueOnce([
        { id: "vehicle-1", name: "Golf" },
        { id: "vehicle-2", name: "A-Class" },
      ]);
      // Classes exist
      mockPrisma.class.findMany.mockResolvedValueOnce([{ id: "class-1" }, { id: "class-2" }]);
      // Transaction update calls
      mockPrisma.vehicle.update.mockResolvedValue({});

      const result = await vehicleService.bulkAssignClassesToVehicles(ids, classIds, "add", "de");

      expect(result.updated).toBe(2);
      expect(result.failed).toEqual([]);
      expect(result.errors).toEqual([]);
      expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it("should assign classes using replace mode", async () => {
      const ids = ["vehicle-1"];
      const classIds = ["class-1"];

      mockPrisma.vehicle.findMany.mockResolvedValueOnce([{ id: "vehicle-1", name: "Golf" }]);
      mockPrisma.class.findMany.mockResolvedValueOnce([{ id: "class-1" }]);
      mockPrisma.vehicle.update.mockResolvedValue({});

      const result = await vehicleService.bulkAssignClassesToVehicles(ids, classIds, "replace", "de");

      expect(result.updated).toBe(1);
      expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it("should throw BadRequestError when ids array is empty", async () => {
      await expect(
        vehicleService.bulkAssignClassesToVehicles([], ["class-1"], "add", "de")
      ).rejects.toThrow("vehicle IDs are required");
    });

    it("should throw BadRequestError when ids is undefined", async () => {
      await expect(
        vehicleService.bulkAssignClassesToVehicles(undefined, ["class-1"], "add", "de")
      ).rejects.toThrow("vehicle IDs are required");
    });

    it("should throw BadRequestError when class_ids array is empty", async () => {
      await expect(
        vehicleService.bulkAssignClassesToVehicles(["vehicle-1"], [], "add", "de")
      ).rejects.toThrow("Fields required: class_ids");
    });

    it("should throw BadRequestError when class_ids is undefined", async () => {
      await expect(
        vehicleService.bulkAssignClassesToVehicles(["vehicle-1"], undefined, "add", "de")
      ).rejects.toThrow("Fields required: class_ids");
    });

    it("should throw NotFoundError when ALL vehicle IDs are invalid", async () => {
      mockPrisma.vehicle.findMany.mockResolvedValueOnce([]); // No vehicles found

      await expect(
        vehicleService.bulkAssignClassesToVehicles(["bad-1", "bad-2"], ["class-1"], "add", "de")
      ).rejects.toThrow();
    });

    it("should handle partial vehicle failures gracefully", async () => {
      const ids = ["vehicle-1", "vehicle-invalid"];
      const classIds = ["class-1"];

      // Only vehicle-1 found
      mockPrisma.vehicle.findMany.mockResolvedValueOnce([{ id: "vehicle-1", name: "Golf" }]);
      // Classes exist
      mockPrisma.class.findMany.mockResolvedValueOnce([{ id: "class-1" }]);
      mockPrisma.vehicle.update.mockResolvedValue({});

      const result = await vehicleService.bulkAssignClassesToVehicles(ids, classIds, "add", "de");

      expect(result.updated).toBe(1);
      expect(result.failed).toContain("vehicle-invalid");
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it("should throw BadRequestError when ALL class IDs are invalid", async () => {
      mockPrisma.vehicle.findMany.mockResolvedValueOnce([{ id: "vehicle-1", name: "Golf" }]);
      mockPrisma.class.findMany.mockResolvedValueOnce([]); // No valid classes

      await expect(
        vehicleService.bulkAssignClassesToVehicles(["vehicle-1"], ["bad-class"], "add", "de")
      ).rejects.toThrow();
    });

    it("should handle partial class failures with warning errors", async () => {
      const ids = ["vehicle-1"];
      const classIds = ["class-1", "class-invalid"];

      mockPrisma.vehicle.findMany.mockResolvedValueOnce([{ id: "vehicle-1", name: "Golf" }]);
      // Only class-1 is valid
      mockPrisma.class.findMany.mockResolvedValueOnce([{ id: "class-1" }]);
      mockPrisma.vehicle.update.mockResolvedValue({});

      const result = await vehicleService.bulkAssignClassesToVehicles(ids, classIds, "add", "de");

      expect(result.updated).toBe(1);
      // Errors should note invalid class IDs
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  // ===========================================================================
  // bulkAssignInstructorsToVehicles Tests
  // ===========================================================================
  describe("bulkAssignInstructorsToVehicles", () => {
    beforeEach(() => {
      mockPrisma.$transaction.mockImplementation(async (operations: any[]) => {
        return Promise.all(operations);
      });
    });

    it("should assign instructors to multiple vehicles successfully (add mode)", async () => {
      const ids = ["vehicle-1", "vehicle-2"];
      const instructorIds = ["instructor-1", "instructor-2"];

      mockPrisma.vehicle.findMany.mockResolvedValueOnce([
        { id: "vehicle-1", name: "Golf" },
        { id: "vehicle-2", name: "A-Class" },
      ]);
      mockPrisma.drivingInstructor.findMany.mockResolvedValueOnce([
        { id: "instructor-1" },
        { id: "instructor-2" },
      ]);
      mockPrisma.vehicle.update.mockResolvedValue({});

      const result = await vehicleService.bulkAssignInstructorsToVehicles(
        ids,
        instructorIds,
        "add",
        "de"
      );

      expect(result.updated).toBe(2);
      expect(result.failed).toEqual([]);
      expect(result.errors).toEqual([]);
      expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it("should assign instructors using replace mode", async () => {
      const ids = ["vehicle-1"];
      const instructorIds = ["instructor-1"];

      mockPrisma.vehicle.findMany.mockResolvedValueOnce([{ id: "vehicle-1", name: "Golf" }]);
      mockPrisma.drivingInstructor.findMany.mockResolvedValueOnce([{ id: "instructor-1" }]);
      mockPrisma.vehicle.update.mockResolvedValue({});

      const result = await vehicleService.bulkAssignInstructorsToVehicles(
        ids,
        instructorIds,
        "replace",
        "de"
      );

      expect(result.updated).toBe(1);
      expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it("should throw BadRequestError when ids array is empty", async () => {
      await expect(
        vehicleService.bulkAssignInstructorsToVehicles([], ["instructor-1"], "add", "de")
      ).rejects.toThrow("vehicle IDs are required");
    });

    it("should throw BadRequestError when ids is undefined", async () => {
      await expect(
        vehicleService.bulkAssignInstructorsToVehicles(undefined, ["instructor-1"], "add", "de")
      ).rejects.toThrow("vehicle IDs are required");
    });

    it("should throw BadRequestError when instructor_ids array is empty", async () => {
      await expect(
        vehicleService.bulkAssignInstructorsToVehicles(["vehicle-1"], [], "add", "de")
      ).rejects.toThrow("Fields required: instructor_ids");
    });

    it("should throw BadRequestError when instructor_ids is undefined", async () => {
      await expect(
        vehicleService.bulkAssignInstructorsToVehicles(["vehicle-1"], undefined, "add", "de")
      ).rejects.toThrow("Fields required: instructor_ids");
    });

    it("should throw NotFoundError when ALL vehicle IDs are invalid", async () => {
      mockPrisma.vehicle.findMany.mockResolvedValueOnce([]); // No vehicles found

      await expect(
        vehicleService.bulkAssignInstructorsToVehicles(
          ["bad-1", "bad-2"],
          ["instructor-1"],
          "add",
          "de"
        )
      ).rejects.toThrow();
    });

    it("should handle partial vehicle failures gracefully", async () => {
      const ids = ["vehicle-1", "vehicle-invalid"];
      const instructorIds = ["instructor-1"];

      mockPrisma.vehicle.findMany.mockResolvedValueOnce([{ id: "vehicle-1", name: "Golf" }]);
      mockPrisma.drivingInstructor.findMany.mockResolvedValueOnce([{ id: "instructor-1" }]);
      mockPrisma.vehicle.update.mockResolvedValue({});

      const result = await vehicleService.bulkAssignInstructorsToVehicles(
        ids,
        instructorIds,
        "add",
        "de"
      );

      expect(result.updated).toBe(1);
      expect(result.failed).toContain("vehicle-invalid");
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it("should throw BadRequestError when ALL instructor IDs are invalid", async () => {
      mockPrisma.vehicle.findMany.mockResolvedValueOnce([{ id: "vehicle-1", name: "Golf" }]);
      mockPrisma.drivingInstructor.findMany.mockResolvedValueOnce([]); // No valid instructors

      await expect(
        vehicleService.bulkAssignInstructorsToVehicles(
          ["vehicle-1"],
          ["bad-instructor"],
          "add",
          "de"
        )
      ).rejects.toThrow();
    });

    it("should handle partial instructor failures with warning errors", async () => {
      const ids = ["vehicle-1"];
      const instructorIds = ["instructor-1", "instructor-invalid"];

      mockPrisma.vehicle.findMany.mockResolvedValueOnce([{ id: "vehicle-1", name: "Golf" }]);
      // Only instructor-1 is valid
      mockPrisma.drivingInstructor.findMany.mockResolvedValueOnce([{ id: "instructor-1" }]);
      mockPrisma.vehicle.update.mockResolvedValue({});

      const result = await vehicleService.bulkAssignInstructorsToVehicles(
        ids,
        instructorIds,
        "add",
        "de"
      );

      expect(result.updated).toBe(1);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });
});
