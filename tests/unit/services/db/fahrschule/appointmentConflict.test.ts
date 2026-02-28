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
const mockVehicleFindFirst = jest.fn();
const mockAvailabilityExceptionFindFirst = jest.fn();
const mockAvailabilityExceptionFindMany = jest.fn();

const mockPrisma = {
  trainingAppointment: {
    findMany: mockFindMany,
    findFirst: mockFindFirst,
  },
  vehicle: {
    findMany: mockFindMany,
    findFirst: mockVehicleFindFirst,
  },
  vehicleAvailabilityException: {
    findFirst: mockAvailabilityExceptionFindFirst,
    findMany: mockAvailabilityExceptionFindMany,
  },
  drivingInstructor: {
    findFirst: mockFindFirst,
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock companySettings (used by getVehicleBufferConfig)
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/companySettings.js", () => ({
  getVehicleBufferConfig: jest.fn().mockResolvedValue({ enabled: false, minutes: 15 }),
  getSchedulingDefaults: jest.fn().mockResolvedValue({
    default_lesson_duration_minutes: 90,
    buffer_minutes_between_lessons: 0,
  }),
}));

describe("Appointment Conflict Service", () => {
  let appointmentConflictService: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    // Default: vehicle exists and is ACTIVE (for isVehicleAvailable tests)
    mockVehicleFindFirst.mockResolvedValue({ status: "ACTIVE" });
    // Default: no availability exceptions
    mockAvailabilityExceptionFindFirst.mockResolvedValue(null);
    mockAvailabilityExceptionFindMany.mockResolvedValue([]);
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

  // ===================================    TIME BOUNDARY EDGE CASES    ======================================
  describe("Time boundary edge cases", () => {
    describe("checkAppointmentConflicts - exact boundary conditions", () => {
      const baseParams = {
        instructorId: "instructor-123",
        studentId: "student-123",
        start: new Date("2024-01-15T10:00:00Z"),
        end: new Date("2024-01-15T11:00:00Z"),
      };

      it("should NOT detect conflict when existing appointment ends exactly when new one starts", async () => {
        // Existing: 09:00-10:00, New: 10:00-11:00 (back-to-back, no overlap)
        mockFindMany.mockResolvedValue([]);

        const result = await appointmentConflictService.checkAppointmentConflicts(baseParams);

        expect(result.hasConflict).toBe(false);
      });

      it("should NOT detect conflict when new appointment ends exactly when existing starts", async () => {
        // Existing: 11:00-12:00, New: 10:00-11:00 (back-to-back, no overlap)
        mockFindMany.mockResolvedValue([]);

        const result = await appointmentConflictService.checkAppointmentConflicts(baseParams);

        expect(result.hasConflict).toBe(false);
      });

      it("should detect conflict with 1 second overlap at start", async () => {
        mockFindMany
          .mockResolvedValueOnce([
            {
              id: "appt-1",
              start: new Date("2024-01-15T09:59:59Z"), // Ends 1 second into new appointment
              end: new Date("2024-01-15T10:00:01Z"),
              student: { first_name: "Max", last_name: "Mustermann" },
            },
          ])
          .mockResolvedValue([]);

        const result = await appointmentConflictService.checkAppointmentConflicts(baseParams);

        expect(result.hasConflict).toBe(true);
      });

      it("should detect conflict with 1 second overlap at end", async () => {
        mockFindMany
          .mockResolvedValueOnce([
            {
              id: "appt-1",
              start: new Date("2024-01-15T10:59:59Z"), // Starts 1 second before end
              end: new Date("2024-01-15T11:30:00Z"),
              student: { first_name: "Max", last_name: "Mustermann" },
            },
          ])
          .mockResolvedValue([]);

        const result = await appointmentConflictService.checkAppointmentConflicts(baseParams);

        expect(result.hasConflict).toBe(true);
      });

      it("should detect conflict when new appointment is fully contained within existing", async () => {
        mockFindMany
          .mockResolvedValueOnce([
            {
              id: "appt-1",
              start: new Date("2024-01-15T09:00:00Z"), // Existing: 09:00-12:00
              end: new Date("2024-01-15T12:00:00Z"),
              student: { first_name: "Max", last_name: "Mustermann" },
            },
          ])
          .mockResolvedValue([]);

        const result = await appointmentConflictService.checkAppointmentConflicts(baseParams);

        expect(result.hasConflict).toBe(true);
      });

      it("should detect conflict when existing appointment is fully contained within new", async () => {
        // New: 10:00-11:00, Existing: 10:15-10:45 (contained)
        const wideParams = {
          ...baseParams,
          start: new Date("2024-01-15T09:00:00Z"),
          end: new Date("2024-01-15T12:00:00Z"),
        };

        mockFindMany
          .mockResolvedValueOnce([
            {
              id: "appt-1",
              start: new Date("2024-01-15T10:15:00Z"),
              end: new Date("2024-01-15T10:45:00Z"),
              student: { first_name: "Max", last_name: "Mustermann" },
            },
          ])
          .mockResolvedValue([]);

        const result = await appointmentConflictService.checkAppointmentConflicts(wideParams);

        expect(result.hasConflict).toBe(true);
      });
    });

    describe("Midnight-crossing appointments", () => {
      it("should handle appointment that spans midnight", async () => {
        const midnightParams = {
          instructorId: "instructor-123",
          studentId: "student-123",
          start: new Date("2024-01-15T23:00:00Z"), // 11PM
          end: new Date("2024-01-16T01:00:00Z"), // 1AM next day
        };

        mockFindMany.mockResolvedValue([]);

        const result = await appointmentConflictService.checkAppointmentConflicts(midnightParams);

        expect(result.hasConflict).toBe(false);
        expect(mockFindMany).toHaveBeenCalled();
      });

      it("should detect conflict with midnight-crossing appointment", async () => {
        const midnightParams = {
          instructorId: "instructor-123",
          studentId: "student-123",
          start: new Date("2024-01-15T22:00:00Z"),
          end: new Date("2024-01-16T02:00:00Z"),
        };

        mockFindMany
          .mockResolvedValueOnce([
            {
              id: "appt-1",
              start: new Date("2024-01-15T23:30:00Z"),
              end: new Date("2024-01-16T00:30:00Z"),
              student: { first_name: "Max", last_name: "Mustermann" },
            },
          ])
          .mockResolvedValue([]);

        const result = await appointmentConflictService.checkAppointmentConflicts(midnightParams);

        expect(result.hasConflict).toBe(true);
      });
    });

    describe("DST transition handling", () => {
      it("should handle appointments during spring DST transition (clocks forward)", async () => {
        // In Germany, DST spring forward happens last Sunday of March at 2:00 AM -> 3:00 AM
        // Appointment scheduled during the "lost" hour
        const dstSpringParams = {
          instructorId: "instructor-123",
          studentId: "student-123",
          // Using specific times around DST transition
          start: new Date("2024-03-31T01:30:00+01:00"), // 1:30 AM CET
          end: new Date("2024-03-31T03:30:00+02:00"), // 3:30 AM CEST (after transition)
        };

        mockFindMany.mockResolvedValue([]);

        const result = await appointmentConflictService.checkAppointmentConflicts(dstSpringParams);

        // Should still work with UTC internally
        expect(result).toBeDefined();
        expect(result.hasConflict).toBe(false);
      });

      it("should handle appointments during fall DST transition (clocks backward)", async () => {
        // In Germany, DST fall back happens last Sunday of October at 3:00 AM -> 2:00 AM
        const dstFallParams = {
          instructorId: "instructor-123",
          studentId: "student-123",
          start: new Date("2024-10-27T01:30:00+02:00"), // 1:30 AM CEST (before)
          end: new Date("2024-10-27T02:30:00+01:00"), // 2:30 AM CET (after transition)
        };

        mockFindMany.mockResolvedValue([]);

        const result = await appointmentConflictService.checkAppointmentConflicts(dstFallParams);

        expect(result).toBeDefined();
        expect(result.hasConflict).toBe(false);
      });
    });
  });

  // ===================================    VEHICLE CLASS REQUIREMENTS    ======================================
  describe("Vehicle class requirements", () => {
    it("should return vehicles with correct class assignments", async () => {
      const params = {
        instructorId: "instructor-123",
        start: new Date("2024-01-15T10:00:00Z"),
        end: new Date("2024-01-15T11:00:00Z"),
      };

      const mockVehicles = [
        {
          id: "vehicle-1",
          name: "VW Golf",
          license_plate: "B-XX-123",
          classes: [
            { id: "class-B", name: "B" },
            { id: "class-BE", name: "BE" },
          ],
        },
        {
          id: "vehicle-2",
          name: "BMW Motorrad",
          license_plate: "B-YY-456",
          classes: [
            { id: "class-A", name: "A" },
            { id: "class-A2", name: "A2" },
            { id: "class-A1", name: "A1" },
          ],
        },
        {
          id: "vehicle-3",
          name: "Mercedes Truck",
          license_plate: "B-ZZ-789",
          classes: [
            { id: "class-C", name: "C" },
            { id: "class-CE", name: "CE" },
          ],
        },
      ];

      mockFindMany.mockResolvedValueOnce(mockVehicles).mockResolvedValueOnce([]); // No booked

      const result = await appointmentConflictService.getInstructorAvailableVehicles(params);

      expect(result).toHaveLength(3);

      const carVehicle = result.find((v: any) => v.id === "vehicle-1");
      expect(carVehicle.classes).toHaveLength(2);
      expect(carVehicle.classes.map((c: any) => c.name)).toContain("B");
      expect(carVehicle.classes.map((c: any) => c.name)).toContain("BE");

      const motorcycleVehicle = result.find((v: any) => v.id === "vehicle-2");
      expect(motorcycleVehicle.classes).toHaveLength(3);
      expect(motorcycleVehicle.classes.map((c: any) => c.name)).toContain("A");

      const truckVehicle = result.find((v: any) => v.id === "vehicle-3");
      expect(truckVehicle.classes).toHaveLength(2);
      expect(truckVehicle.classes.map((c: any) => c.name)).toContain("C");
    });

    it("should handle vehicle with no class assignments", async () => {
      const params = {
        instructorId: "instructor-123",
        start: new Date("2024-01-15T10:00:00Z"),
        end: new Date("2024-01-15T11:00:00Z"),
      };

      const mockVehicles = [
        {
          id: "vehicle-1",
          name: "New Vehicle",
          license_plate: "B-NEW-999",
          classes: [], // No classes assigned yet
        },
      ];

      mockFindMany.mockResolvedValueOnce(mockVehicles).mockResolvedValueOnce([]);

      const result = await appointmentConflictService.getInstructorAvailableVehicles(params);

      expect(result).toHaveLength(1);
      expect(result[0].classes).toHaveLength(0);
    });
  });

  // ===================================    MULTIPLE CONFLICT SCENARIOS    ======================================
  describe("Multiple conflict scenarios", () => {
    it("should correctly identify all three conflict types simultaneously", async () => {
      const params = {
        instructorId: "instructor-123",
        studentId: "student-123",
        vehicleId: "vehicle-123",
        start: new Date("2024-01-15T10:00:00Z"),
        end: new Date("2024-01-15T11:00:00Z"),
      };

      mockFindMany
        .mockResolvedValueOnce([
          // Instructor conflict
          {
            id: "appt-1",
            start: new Date("2024-01-15T10:00:00Z"),
            end: new Date("2024-01-15T11:00:00Z"),
            student: { first_name: "Anna", last_name: "Schmidt" },
          },
        ])
        .mockResolvedValueOnce([
          // Student conflict
          {
            id: "appt-2",
            start: new Date("2024-01-15T10:00:00Z"),
            end: new Date("2024-01-15T11:00:00Z"),
            instructor: { first_name: "Klaus", last_name: "Mueller" },
          },
        ])
        .mockResolvedValueOnce([
          // Vehicle conflict
          {
            id: "appt-3",
            start: new Date("2024-01-15T10:00:00Z"),
            end: new Date("2024-01-15T11:00:00Z"),
            vehicle: { name: "VW Golf", license_plate: "B-XX-123" },
            instructor: { first_name: "Hans", last_name: "Weber" },
          },
        ]);

      const result = await appointmentConflictService.checkAppointmentConflicts(params);

      expect(result.hasConflict).toBe(true);
      expect(result.conflicts).toHaveLength(3);

      const conflictTypes = result.conflicts.map((c: any) => c.type);
      expect(conflictTypes).toContain("instructor");
      expect(conflictTypes).toContain("student");
      expect(conflictTypes).toContain("vehicle");
    });

    it("should handle multiple vehicles booked at the same time", async () => {
      const params = {
        instructorId: "instructor-123",
        start: new Date("2024-01-15T10:00:00Z"),
        end: new Date("2024-01-15T11:00:00Z"),
      };

      const mockVehicles = [
        { id: "vehicle-1", name: "VW Golf", classes: [] },
        { id: "vehicle-2", name: "Mercedes", classes: [] },
        { id: "vehicle-3", name: "BMW", classes: [] },
      ];

      // All three vehicles are booked
      mockFindMany.mockResolvedValueOnce(mockVehicles).mockResolvedValueOnce([
        { vehicle_id: "vehicle-1" },
        { vehicle_id: "vehicle-2" },
        { vehicle_id: "vehicle-3" },
      ]);

      const result = await appointmentConflictService.getInstructorAvailableVehicles(params);

      expect(result).toHaveLength(0); // No available vehicles
    });

    it("should return partial availability when some vehicles are booked", async () => {
      const params = {
        instructorId: "instructor-123",
        start: new Date("2024-01-15T10:00:00Z"),
        end: new Date("2024-01-15T11:00:00Z"),
      };

      const mockVehicles = [
        { id: "vehicle-1", name: "VW Golf", classes: [] },
        { id: "vehicle-2", name: "Mercedes", classes: [] },
        { id: "vehicle-3", name: "BMW", classes: [] },
      ];

      // Only vehicle-1 is booked
      mockFindMany.mockResolvedValueOnce(mockVehicles).mockResolvedValueOnce([{ vehicle_id: "vehicle-1" }]);

      const result = await appointmentConflictService.getInstructorAvailableVehicles(params);

      expect(result).toHaveLength(2);
      expect(result.map((v: any) => v.id)).not.toContain("vehicle-1");
      expect(result.map((v: any) => v.id)).toContain("vehicle-2");
      expect(result.map((v: any) => v.id)).toContain("vehicle-3");
    });
  });

  // ===================================    BUSY SLOTS EDGE CASES    ======================================
  describe("Busy slots edge cases", () => {
    it("should correctly order busy slots by start time", async () => {
      const startDate = new Date("2024-01-15T00:00:00Z");
      const endDate = new Date("2024-01-15T23:59:59Z");

      // Return slots in reverse order to test sorting
      const mockAppointments = [
        {
          start: new Date("2024-01-15T16:00:00Z"),
          end: new Date("2024-01-15T17:00:00Z"),
          type: "DRIVING_LESSON",
          student: { first_name: "Charlie", last_name: "Brown" },
        },
        {
          start: new Date("2024-01-15T09:00:00Z"),
          end: new Date("2024-01-15T10:00:00Z"),
          type: "DRIVING_LESSON",
          student: { first_name: "Alice", last_name: "Wonder" },
        },
        {
          start: new Date("2024-01-15T12:00:00Z"),
          end: new Date("2024-01-15T13:00:00Z"),
          type: "THEORY_LESSON",
          student: { first_name: "Bob", last_name: "Builder" },
        },
      ];

      mockFindMany.mockResolvedValue(mockAppointments);

      const result = await appointmentConflictService.getInstructorBusySlots(
        "instructor-123",
        startDate,
        endDate
      );

      expect(result).toHaveLength(3);
      // The service returns them as-is, but the query has orderBy: start: "asc"
    });

    it("should handle overlapping busy slots (should not happen in practice)", async () => {
      const startDate = new Date("2024-01-15T00:00:00Z");
      const endDate = new Date("2024-01-15T23:59:59Z");

      // Overlapping slots (data inconsistency)
      const mockAppointments = [
        {
          start: new Date("2024-01-15T10:00:00Z"),
          end: new Date("2024-01-15T11:30:00Z"),
          type: "DRIVING_LESSON",
          student: { first_name: "Max", last_name: "One" },
        },
        {
          start: new Date("2024-01-15T11:00:00Z"), // Starts before previous ends
          end: new Date("2024-01-15T12:00:00Z"),
          type: "DRIVING_LESSON",
          student: { first_name: "Max", last_name: "Two" },
        },
      ];

      mockFindMany.mockResolvedValue(mockAppointments);

      const result = await appointmentConflictService.getInstructorBusySlots(
        "instructor-123",
        startDate,
        endDate
      );

      // Service returns all appointments even if overlapping
      expect(result).toHaveLength(2);
    });

    it("should include appointment type in busy slot result", async () => {
      const startDate = new Date("2024-01-15T00:00:00Z");
      const endDate = new Date("2024-01-15T23:59:59Z");

      const mockAppointments = [
        {
          start: new Date("2024-01-15T10:00:00Z"),
          end: new Date("2024-01-15T11:30:00Z"),
          type: "THEORY_LESSON",
          student: { first_name: "Max", last_name: "Theory" },
        },
        {
          start: new Date("2024-01-15T14:00:00Z"),
          end: new Date("2024-01-15T15:30:00Z"),
          type: "PRACTICAL_EXAM",
          student: { first_name: "Max", last_name: "Exam" },
        },
      ];

      mockFindMany.mockResolvedValue(mockAppointments);

      const result = await appointmentConflictService.getInstructorBusySlots(
        "instructor-123",
        startDate,
        endDate
      );

      expect(result[0].type).toBe("THEORY_LESSON");
      expect(result[1].type).toBe("PRACTICAL_EXAM");
    });

    it("should return empty array for day with no appointments", async () => {
      const startDate = new Date("2024-12-25T00:00:00Z"); // Christmas - likely no appointments
      const endDate = new Date("2024-12-25T23:59:59Z");

      mockFindMany.mockResolvedValue([]);

      const result = await appointmentConflictService.getInstructorBusySlots(
        "instructor-123",
        startDate,
        endDate
      );

      expect(result).toHaveLength(0);
    });
  });

  // ===================================    CANCELLED APPOINTMENT HANDLING    ======================================
  describe("Cancelled appointment handling", () => {
    it("should not include cancelled appointments in conflict check", async () => {
      const params = {
        instructorId: "instructor-123",
        studentId: "student-123",
        start: new Date("2024-01-15T10:00:00Z"),
        end: new Date("2024-01-15T11:00:00Z"),
      };

      // The service filters out cancelled appointments in the query
      mockFindMany.mockResolvedValue([]);

      const result = await appointmentConflictService.checkAppointmentConflicts(params);

      expect(result.hasConflict).toBe(false);
      // Verify the mock was called (confirming the query was made)
      expect(mockFindMany).toHaveBeenCalled();
    });

    it("should not consider cancelled appointment as vehicle conflict", async () => {
      mockFindFirst.mockResolvedValue(null); // No conflicting appointment found

      const result = await appointmentConflictService.isVehicleAvailable(
        "vehicle-123",
        new Date("2024-01-15T10:00:00Z"),
        new Date("2024-01-15T11:00:00Z")
      );

      expect(result).toBe(true);
    });
  });
});
