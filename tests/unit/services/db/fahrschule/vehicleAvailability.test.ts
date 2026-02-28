/**
 * Vehicle Availability Unit Tests
 *
 * Tests the enhanced vehicle availability checks:
 * - isVehicleAvailable - Now checks vehicle status + availability exceptions
 * - getInstructorAvailableVehicles - Now filters by availability exceptions
 */

import { jest, describe, it, expect, beforeEach } from "@jest/globals";

// Separate mocks for each Prisma model
const mockVehicleFindFirst = jest.fn();
const mockVehicleFindMany = jest.fn();
const mockTrainingAppointmentFindFirst = jest.fn();
const mockTrainingAppointmentFindMany = jest.fn();
const mockAvailabilityExceptionFindFirst = jest.fn();
const mockAvailabilityExceptionFindMany = jest.fn();
const mockDrivingInstructorFindFirst = jest.fn();

const mockPrisma = {
  vehicle: {
    findFirst: mockVehicleFindFirst,
    findMany: mockVehicleFindMany,
  },
  trainingAppointment: {
    findFirst: mockTrainingAppointmentFindFirst,
    findMany: mockTrainingAppointmentFindMany,
  },
  vehicleAvailabilityException: {
    findFirst: mockAvailabilityExceptionFindFirst,
    findMany: mockAvailabilityExceptionFindMany,
  },
  drivingInstructor: {
    findFirst: mockDrivingInstructorFindFirst,
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock companySettings (used by appointmentConflict via getVehicleBufferConfig)
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/companySettings.js", () => ({
  getVehicleBufferConfig: jest.fn().mockResolvedValue({ enabled: false, minutes: 15 }),
  getSchedulingDefaults: jest.fn().mockResolvedValue({
    default_lesson_duration_minutes: 90,
    buffer_minutes_between_lessons: 0,
  }),
}));

describe("Vehicle Availability (Enhanced)", () => {
  let service: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    service = await import(
      "../../../../../src/services/db/fahrschule/appointmentConflict.js"
    );
  });

  // ========================================================================
  // isVehicleAvailable - Vehicle status checks
  // ========================================================================
  describe("isVehicleAvailable - Vehicle status checks", () => {
    const start = new Date("2024-01-15T10:00:00Z");
    const end = new Date("2024-01-15T11:00:00Z");

    it("should return false when vehicle does not exist", async () => {
      mockVehicleFindFirst.mockResolvedValue(null);

      const result = await service.isVehicleAvailable("nonexistent-id", start, end);

      expect(result).toBe(false);
      expect(mockVehicleFindFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "nonexistent-id", deleted_at: null },
          select: { status: true },
        })
      );
      // Should NOT query appointments or exceptions when vehicle not found
      expect(mockTrainingAppointmentFindFirst).not.toHaveBeenCalled();
      expect(mockAvailabilityExceptionFindFirst).not.toHaveBeenCalled();
    });

    it("should return false when vehicle status is IN_MAINTENANCE", async () => {
      mockVehicleFindFirst.mockResolvedValue({ status: "IN_MAINTENANCE" });

      const result = await service.isVehicleAvailable("vehicle-123", start, end);

      expect(result).toBe(false);
      expect(mockTrainingAppointmentFindFirst).not.toHaveBeenCalled();
      expect(mockAvailabilityExceptionFindFirst).not.toHaveBeenCalled();
    });

    it("should return false when vehicle status is ARCHIVED", async () => {
      mockVehicleFindFirst.mockResolvedValue({ status: "ARCHIVED" });

      const result = await service.isVehicleAvailable("vehicle-123", start, end);

      expect(result).toBe(false);
    });

    it("should proceed to appointment check when vehicle is ACTIVE", async () => {
      mockVehicleFindFirst.mockResolvedValue({ status: "ACTIVE" });
      mockTrainingAppointmentFindFirst.mockResolvedValue(null);
      mockAvailabilityExceptionFindFirst.mockResolvedValue(null);

      const result = await service.isVehicleAvailable("vehicle-123", start, end);

      expect(result).toBe(true);
      expect(mockTrainingAppointmentFindFirst).toHaveBeenCalled();
      expect(mockAvailabilityExceptionFindFirst).toHaveBeenCalled();
    });
  });

  // ========================================================================
  // isVehicleAvailable - Appointment conflict checks
  // ========================================================================
  describe("isVehicleAvailable - Appointment conflicts", () => {
    const start = new Date("2024-01-15T10:00:00Z");
    const end = new Date("2024-01-15T11:00:00Z");

    it("should return true when no conflicting appointments or exceptions", async () => {
      mockVehicleFindFirst.mockResolvedValue({ status: "ACTIVE" });
      mockTrainingAppointmentFindFirst.mockResolvedValue(null);
      mockAvailabilityExceptionFindFirst.mockResolvedValue(null);

      const result = await service.isVehicleAvailable("vehicle-123", start, end);

      expect(result).toBe(true);
    });

    it("should return false when vehicle has conflicting appointment", async () => {
      mockVehicleFindFirst.mockResolvedValue({ status: "ACTIVE" });
      mockTrainingAppointmentFindFirst.mockResolvedValue({
        id: "appt-1",
        start: new Date("2024-01-15T09:30:00Z"),
        end: new Date("2024-01-15T10:30:00Z"),
      });

      const result = await service.isVehicleAvailable("vehicle-123", start, end);

      expect(result).toBe(false);
      // Should not check availability exceptions when appointment conflict found
      expect(mockAvailabilityExceptionFindFirst).not.toHaveBeenCalled();
    });

    it("should exclude specific appointment when excludeAppointmentId provided", async () => {
      mockVehicleFindFirst.mockResolvedValue({ status: "ACTIVE" });
      mockTrainingAppointmentFindFirst.mockResolvedValue(null);
      mockAvailabilityExceptionFindFirst.mockResolvedValue(null);

      const result = await service.isVehicleAvailable(
        "vehicle-123",
        start,
        end,
        "appt-to-exclude"
      );

      expect(result).toBe(true);
      // Verify the appointment query includes the exclusion condition
      expect(mockTrainingAppointmentFindFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: { not: "appt-to-exclude" },
          }),
        })
      );
    });
  });

  // ========================================================================
  // isVehicleAvailable - Availability exception checks
  // ========================================================================
  describe("isVehicleAvailable - Availability exceptions (blocked periods)", () => {
    const start = new Date("2024-01-15T10:00:00Z");
    const end = new Date("2024-01-15T11:00:00Z");

    it("should return false when vehicle has overlapping availability exception", async () => {
      mockVehicleFindFirst.mockResolvedValue({ status: "ACTIVE" });
      mockTrainingAppointmentFindFirst.mockResolvedValue(null); // No appointment conflict
      mockAvailabilityExceptionFindFirst.mockResolvedValue({
        id: "exc-1",
        vehicle_id: "vehicle-123",
        start: new Date("2024-01-15T08:00:00Z"),
        end: new Date("2024-01-15T12:00:00Z"),
        reason: "Vehicle in workshop",
      });

      const result = await service.isVehicleAvailable("vehicle-123", start, end);

      expect(result).toBe(false);
    });

    it("should return true when availability exception does not overlap", async () => {
      mockVehicleFindFirst.mockResolvedValue({ status: "ACTIVE" });
      mockTrainingAppointmentFindFirst.mockResolvedValue(null);
      mockAvailabilityExceptionFindFirst.mockResolvedValue(null); // No overlapping exception

      const result = await service.isVehicleAvailable("vehicle-123", start, end);

      expect(result).toBe(true);
    });

    it("should query availability exceptions with time overlap condition", async () => {
      mockVehicleFindFirst.mockResolvedValue({ status: "ACTIVE" });
      mockTrainingAppointmentFindFirst.mockResolvedValue(null);
      mockAvailabilityExceptionFindFirst.mockResolvedValue(null);

      await service.isVehicleAvailable("vehicle-123", start, end);

      expect(mockAvailabilityExceptionFindFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            vehicle_id: "vehicle-123",
            deleted_at: null,
            OR: expect.arrayContaining([
              expect.objectContaining({ start: expect.any(Object), end: expect.any(Object) }),
            ]),
          }),
        })
      );
    });
  });

  // ========================================================================
  // isVehicleAvailable - Transaction client
  // ========================================================================
  describe("isVehicleAvailable - Transaction client support", () => {
    const start = new Date("2024-01-15T10:00:00Z");
    const end = new Date("2024-01-15T11:00:00Z");

    it("should use transaction client for all queries when provided", async () => {
      const mockTx = {
        vehicle: {
          findFirst: jest.fn().mockResolvedValue({ status: "ACTIVE" }),
        },
        trainingAppointment: {
          findFirst: jest.fn().mockResolvedValue(null),
        },
        vehicleAvailabilityException: {
          findFirst: jest.fn().mockResolvedValue(null),
        },
      };

      const result = await service.isVehicleAvailable(
        "vehicle-123",
        start,
        end,
        undefined,
        mockTx
      );

      expect(result).toBe(true);
      expect(mockTx.vehicle.findFirst).toHaveBeenCalled();
      expect(mockTx.trainingAppointment.findFirst).toHaveBeenCalled();
      expect(mockTx.vehicleAvailabilityException.findFirst).toHaveBeenCalled();
      // Default prisma should NOT have been called
      expect(mockVehicleFindFirst).not.toHaveBeenCalled();
    });
  });

  // ========================================================================
  // getInstructorAvailableVehicles - Availability exception filtering
  // ========================================================================
  describe("getInstructorAvailableVehicles - Exception filtering", () => {
    const params = {
      instructorId: "instructor-123",
      start: new Date("2024-01-15T10:00:00Z"),
      end: new Date("2024-01-15T11:00:00Z"),
    };

    it("should return all vehicles when none are booked or blocked", async () => {
      const mockVehicles = [
        { id: "v1", name: "VW Golf", license_plate: "B-XX-123", classes: [] },
        { id: "v2", name: "Mercedes", license_plate: "B-YY-456", classes: [] },
      ];

      mockVehicleFindMany.mockResolvedValue(mockVehicles);
      mockTrainingAppointmentFindMany.mockResolvedValue([]); // No booked
      mockAvailabilityExceptionFindMany.mockResolvedValue([]); // No blocked

      const result = await service.getInstructorAvailableVehicles(params);

      expect(result).toHaveLength(2);
    });

    it("should filter out vehicles with booked appointments", async () => {
      const mockVehicles = [
        { id: "v1", name: "VW Golf", classes: [] },
        { id: "v2", name: "Mercedes", classes: [] },
      ];

      mockVehicleFindMany.mockResolvedValue(mockVehicles);
      mockTrainingAppointmentFindMany.mockResolvedValue([{ vehicle_id: "v1" }]);
      mockAvailabilityExceptionFindMany.mockResolvedValue([]);

      const result = await service.getInstructorAvailableVehicles(params);

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("v2");
    });

    it("should filter out vehicles with availability exceptions (blocked periods)", async () => {
      const mockVehicles = [
        { id: "v1", name: "VW Golf", classes: [] },
        { id: "v2", name: "Mercedes", classes: [] },
      ];

      mockVehicleFindMany.mockResolvedValue(mockVehicles);
      mockTrainingAppointmentFindMany.mockResolvedValue([]); // None booked
      mockAvailabilityExceptionFindMany.mockResolvedValue([{ vehicle_id: "v2" }]); // v2 blocked

      const result = await service.getInstructorAvailableVehicles(params);

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("v1");
    });

    it("should filter out vehicles that are both booked AND blocked", async () => {
      const mockVehicles = [
        { id: "v1", name: "VW Golf", classes: [] },
        { id: "v2", name: "Mercedes", classes: [] },
        { id: "v3", name: "BMW", classes: [] },
      ];

      mockVehicleFindMany.mockResolvedValue(mockVehicles);
      mockTrainingAppointmentFindMany.mockResolvedValue([{ vehicle_id: "v1" }]); // v1 booked
      mockAvailabilityExceptionFindMany.mockResolvedValue([{ vehicle_id: "v2" }]); // v2 blocked

      const result = await service.getInstructorAvailableVehicles(params);

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("v3");
    });

    it("should return empty array when all vehicles are unavailable", async () => {
      const mockVehicles = [
        { id: "v1", name: "VW Golf", classes: [] },
        { id: "v2", name: "Mercedes", classes: [] },
      ];

      mockVehicleFindMany.mockResolvedValue(mockVehicles);
      mockTrainingAppointmentFindMany.mockResolvedValue([{ vehicle_id: "v1" }]);
      mockAvailabilityExceptionFindMany.mockResolvedValue([{ vehicle_id: "v2" }]);

      const result = await service.getInstructorAvailableVehicles(params);

      expect(result).toHaveLength(0);
    });

    it("should return empty array when instructor has no vehicles", async () => {
      mockVehicleFindMany.mockResolvedValue([]);

      const result = await service.getInstructorAvailableVehicles(params);

      expect(result).toHaveLength(0);
      // Should not query appointments or exceptions when no vehicles
      expect(mockTrainingAppointmentFindMany).not.toHaveBeenCalled();
      expect(mockAvailabilityExceptionFindMany).not.toHaveBeenCalled();
    });

    it("should only query ACTIVE vehicles", async () => {
      mockVehicleFindMany.mockResolvedValue([]);

      await service.getInstructorAvailableVehicles(params);

      expect(mockVehicleFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "ACTIVE",
            deleted_at: null,
          }),
        })
      );
    });

    it("should query availability exceptions with vehicle IDs and time overlap", async () => {
      const mockVehicles = [
        { id: "v1", name: "VW Golf", classes: [] },
        { id: "v2", name: "Mercedes", classes: [] },
      ];

      mockVehicleFindMany.mockResolvedValue(mockVehicles);
      mockTrainingAppointmentFindMany.mockResolvedValue([]);
      mockAvailabilityExceptionFindMany.mockResolvedValue([]);

      await service.getInstructorAvailableVehicles(params);

      expect(mockAvailabilityExceptionFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            vehicle_id: { in: ["v1", "v2"] },
            deleted_at: null,
            OR: expect.arrayContaining([
              expect.objectContaining({ start: expect.any(Object) }),
            ]),
          }),
          select: { vehicle_id: true },
        })
      );
    });

    it("should handle same vehicle appearing in both booked and blocked", async () => {
      const mockVehicles = [
        { id: "v1", name: "VW Golf", classes: [] },
        { id: "v2", name: "Mercedes", classes: [] },
      ];

      // v1 appears in both booked and blocked
      mockVehicleFindMany.mockResolvedValue(mockVehicles);
      mockTrainingAppointmentFindMany.mockResolvedValue([{ vehicle_id: "v1" }]);
      mockAvailabilityExceptionFindMany.mockResolvedValue([{ vehicle_id: "v1" }]);

      const result = await service.getInstructorAvailableVehicles(params);

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("v2");
    });
  });
});
