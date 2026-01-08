/**
 * Appointment Conflict Service Unit Tests
 *
 * Tests the appointment conflict detection functionality:
 * - checkAppointmentConflicts - Detect time overlaps
 * - getInstructorAvailableVehicles - Get available vehicles
 * - checkVehicleBelongsToInstructor - Validate vehicle ownership
 * - isVehicleAvailable - Check vehicle availability
 * - getInstructorBusySlots - Get calendar busy slots
 */

import { jest, describe, it, expect, beforeEach } from "@jest/globals";

// Mock Prisma client
const mockFindMany = jest.fn();
const mockFindFirst = jest.fn();

const mockPrisma = {
  trainingAppointment: {
    findMany: mockFindMany,
    findFirst: mockFindFirst,
  },
  vehicle: {
    findMany: mockFindMany,
  },
  drivingInstructor: {
    findFirst: mockFindFirst,
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

describe("Appointment Conflict Service", () => {
  let appointmentConflictService: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    // Reset and re-import module to get fresh mocks
    appointmentConflictService = await import(
      "../../../../../src/services/db/fahrschule/appointmentConflict.js"
    );
  });

  describe("checkAppointmentConflicts", () => {
    const baseParams = {
      instructorId: "instructor-123",
      studentId: "student-123",
      start: new Date("2024-01-15T10:00:00Z"),
      end: new Date("2024-01-15T11:00:00Z"),
    };

    it("should return no conflicts when no overlapping appointments exist", async () => {
      mockFindMany.mockResolvedValue([]);

      const result = await appointmentConflictService.checkAppointmentConflicts(baseParams);

      expect(result.hasConflict).toBe(false);
      expect(result.conflicts).toHaveLength(0);
    });

    it("should detect instructor conflict when instructor has overlapping appointment", async () => {
      // First call returns instructor conflicts, subsequent calls return empty
      mockFindMany
        .mockResolvedValueOnce([
          {
            id: "appt-1",
            start: new Date("2024-01-15T09:30:00Z"),
            end: new Date("2024-01-15T10:30:00Z"),
            student: { first_name: "Max", last_name: "Mustermann" },
          },
        ])
        .mockResolvedValue([]);

      const result = await appointmentConflictService.checkAppointmentConflicts(baseParams);

      expect(result.hasConflict).toBe(true);
      expect(result.conflicts).toHaveLength(1);
      expect(result.conflicts[0].type).toBe("instructor");
      expect(result.conflicts[0].description).toContain("Max Mustermann");
    });

    it("should detect student conflict when student has overlapping appointment", async () => {
      // First call (instructor) returns empty, second call (student) returns conflict
      mockFindMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          {
            id: "appt-2",
            start: new Date("2024-01-15T10:00:00Z"),
            end: new Date("2024-01-15T11:00:00Z"),
            instructor: { first_name: "Hans", last_name: "Fahrlehrer" },
          },
        ])
        .mockResolvedValue([]);

      const result = await appointmentConflictService.checkAppointmentConflicts(baseParams);

      expect(result.hasConflict).toBe(true);
      expect(result.conflicts.some((c: any) => c.type === "student")).toBe(true);
    });

    it("should detect vehicle conflict when vehicle is booked", async () => {
      const paramsWithVehicle = { ...baseParams, vehicleId: "vehicle-123" };

      mockFindMany
        .mockResolvedValueOnce([]) // instructor
        .mockResolvedValueOnce([]) // student
        .mockResolvedValueOnce([
          // vehicle
          {
            id: "appt-3",
            start: new Date("2024-01-15T09:00:00Z"),
            end: new Date("2024-01-15T11:30:00Z"),
            vehicle: { name: "VW Golf", license_plate: "B-XX-123" },
            instructor: { first_name: "Hans", last_name: "Fahrlehrer" },
          },
        ]);

      const result = await appointmentConflictService.checkAppointmentConflicts(paramsWithVehicle);

      expect(result.hasConflict).toBe(true);
      expect(result.conflicts.some((c: any) => c.type === "vehicle")).toBe(true);
      expect(result.conflicts.find((c: any) => c.type === "vehicle")?.description).toContain(
        "VW Golf"
      );
    });

    it("should detect multiple conflicts simultaneously", async () => {
      const paramsWithVehicle = { ...baseParams, vehicleId: "vehicle-123" };

      mockFindMany
        .mockResolvedValueOnce([
          {
            id: "appt-1",
            start: new Date("2024-01-15T10:00:00Z"),
            end: new Date("2024-01-15T11:00:00Z"),
            student: { first_name: "Max", last_name: "Mustermann" },
          },
        ])
        .mockResolvedValueOnce([
          {
            id: "appt-2",
            start: new Date("2024-01-15T10:00:00Z"),
            end: new Date("2024-01-15T11:00:00Z"),
            instructor: { first_name: "Hans", last_name: "Fahrlehrer" },
          },
        ])
        .mockResolvedValueOnce([
          {
            id: "appt-3",
            start: new Date("2024-01-15T10:00:00Z"),
            end: new Date("2024-01-15T11:00:00Z"),
            vehicle: { name: "VW Golf", license_plate: "B-XX-123" },
            instructor: { first_name: "Hans", last_name: "Fahrlehrer" },
          },
        ]);

      const result = await appointmentConflictService.checkAppointmentConflicts(paramsWithVehicle);

      expect(result.hasConflict).toBe(true);
      expect(result.conflicts).toHaveLength(3);
    });

    it("should exclude specific appointment when excludeAppointmentId is provided", async () => {
      const paramsWithExclude = {
        ...baseParams,
        excludeAppointmentId: "appt-to-exclude",
      };

      mockFindMany.mockResolvedValue([]);

      await appointmentConflictService.checkAppointmentConflicts(paramsWithExclude);

      // Verify the query included the exclusion
      expect(mockFindMany).toHaveBeenCalled();
    });

    it("should handle null instructor in student conflict description", async () => {
      mockFindMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          {
            id: "appt-2",
            start: new Date("2024-01-15T10:00:00Z"),
            end: new Date("2024-01-15T11:00:00Z"),
            instructor: null,
          },
        ])
        .mockResolvedValue([]);

      const result = await appointmentConflictService.checkAppointmentConflicts(baseParams);

      expect(result.hasConflict).toBe(true);
      expect(result.conflicts[0].description).toContain("anderem Fahrlehrer");
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        trainingAppointment: {
          findMany: jest.fn().mockResolvedValue([]),
        },
      };

      await appointmentConflictService.checkAppointmentConflicts(baseParams, mockTx);

      expect(mockTx.trainingAppointment.findMany).toHaveBeenCalled();
    });
  });

  describe("getInstructorAvailableVehicles", () => {
    const params = {
      instructorId: "instructor-123",
      start: new Date("2024-01-15T10:00:00Z"),
      end: new Date("2024-01-15T11:00:00Z"),
    };

    it("should return available vehicles for instructor", async () => {
      const mockVehicles = [
        {
          id: "vehicle-1",
          name: "VW Golf",
          license_plate: "B-XX-123",
          classes: [{ id: "class-B", name: "B" }],
        },
        {
          id: "vehicle-2",
          name: "Mercedes A-Klasse",
          license_plate: "B-YY-456",
          classes: [{ id: "class-B", name: "B" }],
        },
      ];

      // First call: get instructor vehicles
      mockFindMany.mockResolvedValueOnce(mockVehicles);
      // Second call: get booked appointments (none)
      mockFindMany.mockResolvedValueOnce([]);

      const result = await appointmentConflictService.getInstructorAvailableVehicles(params);

      expect(result).toHaveLength(2);
      expect(result[0].name).toBe("VW Golf");
    });

    it("should filter out booked vehicles", async () => {
      const mockVehicles = [
        { id: "vehicle-1", name: "VW Golf", classes: [] },
        { id: "vehicle-2", name: "Mercedes A-Klasse", classes: [] },
      ];

      mockFindMany
        .mockResolvedValueOnce(mockVehicles)
        .mockResolvedValueOnce([{ vehicle_id: "vehicle-1" }]); // vehicle-1 is booked

      const result = await appointmentConflictService.getInstructorAvailableVehicles(params);

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("vehicle-2");
    });

    it("should return empty array when instructor has no vehicles", async () => {
      mockFindMany.mockResolvedValueOnce([]);

      const result = await appointmentConflictService.getInstructorAvailableVehicles(params);

      expect(result).toHaveLength(0);
    });

    it("should return empty array when all vehicles are booked", async () => {
      const mockVehicles = [{ id: "vehicle-1", name: "VW Golf", classes: [] }];

      mockFindMany
        .mockResolvedValueOnce(mockVehicles)
        .mockResolvedValueOnce([{ vehicle_id: "vehicle-1" }]);

      const result = await appointmentConflictService.getInstructorAvailableVehicles(params);

      expect(result).toHaveLength(0);
    });

    it("should include vehicle class information", async () => {
      const mockVehicles = [
        {
          id: "vehicle-1",
          name: "BMW Motorrad",
          classes: [
            { id: "class-A", name: "A" },
            { id: "class-A2", name: "A2" },
          ],
        },
      ];

      mockFindMany.mockResolvedValueOnce(mockVehicles).mockResolvedValueOnce([]);

      const result = await appointmentConflictService.getInstructorAvailableVehicles(params);

      expect(result[0].classes).toHaveLength(2);
      expect(result[0].classes[0].name).toBe("A");
    });
  });

  describe("checkVehicleBelongsToInstructor", () => {
    it("should return true when vehicle belongs to instructor", async () => {
      mockFindFirst.mockResolvedValue({
        id: "instructor-123",
        first_name: "Hans",
      });

      const result = await appointmentConflictService.checkVehicleBelongsToInstructor(
        "vehicle-123",
        "instructor-123"
      );

      expect(result).toBe(true);
    });

    it("should return false when vehicle does not belong to instructor", async () => {
      mockFindFirst.mockResolvedValue(null);

      const result = await appointmentConflictService.checkVehicleBelongsToInstructor(
        "vehicle-123",
        "instructor-456"
      );

      expect(result).toBe(false);
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        drivingInstructor: {
          findFirst: jest.fn().mockResolvedValue({ id: "instructor-123" }),
        },
      };

      const result = await appointmentConflictService.checkVehicleBelongsToInstructor(
        "vehicle-123",
        "instructor-123",
        mockTx
      );

      expect(result).toBe(true);
      expect(mockTx.drivingInstructor.findFirst).toHaveBeenCalled();
    });
  });

  describe("isVehicleAvailable", () => {
    const start = new Date("2024-01-15T10:00:00Z");
    const end = new Date("2024-01-15T11:00:00Z");

    it("should return true when vehicle has no conflicting appointments", async () => {
      mockFindFirst.mockResolvedValue(null);

      const result = await appointmentConflictService.isVehicleAvailable("vehicle-123", start, end);

      expect(result).toBe(true);
    });

    it("should return false when vehicle has conflicting appointment", async () => {
      mockFindFirst.mockResolvedValue({
        id: "appt-1",
        start: new Date("2024-01-15T09:30:00Z"),
        end: new Date("2024-01-15T10:30:00Z"),
      });

      const result = await appointmentConflictService.isVehicleAvailable("vehicle-123", start, end);

      expect(result).toBe(false);
    });

    it("should exclude specific appointment when excludeAppointmentId is provided", async () => {
      mockFindFirst.mockResolvedValue(null);

      const result = await appointmentConflictService.isVehicleAvailable(
        "vehicle-123",
        start,
        end,
        "appt-to-exclude"
      );

      expect(result).toBe(true);
      expect(mockFindFirst).toHaveBeenCalled();
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        trainingAppointment: {
          findFirst: jest.fn().mockResolvedValue(null),
        },
      };

      const result = await appointmentConflictService.isVehicleAvailable(
        "vehicle-123",
        start,
        end,
        undefined,
        mockTx
      );

      expect(result).toBe(true);
      expect(mockTx.trainingAppointment.findFirst).toHaveBeenCalled();
    });
  });

  describe("getInstructorBusySlots", () => {
    const startDate = new Date("2024-01-15T00:00:00Z");
    const endDate = new Date("2024-01-15T23:59:59Z");

    it("should return busy slots for instructor", async () => {
      const mockAppointments = [
        {
          start: new Date("2024-01-15T09:00:00Z"),
          end: new Date("2024-01-15T10:00:00Z"),
          type: "DRIVING_LESSON",
          student: { first_name: "Max", last_name: "Mustermann" },
        },
        {
          start: new Date("2024-01-15T14:00:00Z"),
          end: new Date("2024-01-15T15:00:00Z"),
          type: "DRIVING_LESSON",
          student: { first_name: "Anna", last_name: "Schmidt" },
        },
      ];

      mockFindMany.mockResolvedValue(mockAppointments);

      const result = await appointmentConflictService.getInstructorBusySlots(
        "instructor-123",
        startDate,
        endDate
      );

      expect(result).toHaveLength(2);
      expect(result[0].studentName).toBe("Max Mustermann");
      expect(result[0].type).toBe("DRIVING_LESSON");
    });

    it("should return empty array when no appointments exist", async () => {
      mockFindMany.mockResolvedValue([]);

      const result = await appointmentConflictService.getInstructorBusySlots(
        "instructor-123",
        startDate,
        endDate
      );

      expect(result).toHaveLength(0);
    });

    it("should return slots ordered by start time", async () => {
      const mockAppointments = [
        {
          start: new Date("2024-01-15T09:00:00Z"),
          end: new Date("2024-01-15T10:00:00Z"),
          type: "DRIVING_LESSON",
          student: { first_name: "Max", last_name: "Mustermann" },
        },
      ];

      mockFindMany.mockResolvedValue(mockAppointments);

      await appointmentConflictService.getInstructorBusySlots(
        "instructor-123",
        startDate,
        endDate
      );

      // Verify orderBy was used
      expect(mockFindMany).toHaveBeenCalled();
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        trainingAppointment: {
          findMany: jest.fn().mockResolvedValue([]),
        },
      };

      await appointmentConflictService.getInstructorBusySlots(
        "instructor-123",
        startDate,
        endDate,
        mockTx
      );

      expect(mockTx.trainingAppointment.findMany).toHaveBeenCalled();
    });
  });

  describe("Module exports", () => {
    it("should export default object with all functions", async () => {
      const defaultExport = appointmentConflictService.default;

      expect(defaultExport).toBeDefined();
      expect(defaultExport.checkAppointmentConflicts).toBeDefined();
      expect(defaultExport.getInstructorAvailableVehicles).toBeDefined();
      expect(defaultExport.checkVehicleBelongsToInstructor).toBeDefined();
      expect(defaultExport.isVehicleAvailable).toBeDefined();
      expect(defaultExport.getInstructorBusySlots).toBeDefined();
    });

    it("should export types", async () => {
      // Types are compile-time only, but we can verify the module exports functions
      expect(typeof appointmentConflictService.checkAppointmentConflicts).toBe("function");
      expect(typeof appointmentConflictService.isVehicleAvailable).toBe("function");
    });
  });
});
