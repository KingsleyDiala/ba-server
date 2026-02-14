/**
 * Calendar Service Unit Tests
 *
 * Tests calendar form dependencies operations:
 * - getCalendarFormDependencies - Get instructors and vehicles with permission filtering
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  drivingInstructor: {
    findMany: jest.fn(),
  },
  vehicle: {
    findMany: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock role service
const mockHasAccountPermissions = jest.fn();

jest.unstable_mockModule("../../../../../src/services/db/auth/role-service.js", () => ({
  __esModule: true,
  hasAccountPermissions: mockHasAccountPermissions,
}));

describe("CalendarService", () => {
  let calendarService: typeof import("../../../../../src/services/db/fahrschule/calendar.js");

  const mockInstructors = [
    {
      id: "instructor-1",
      first_name: "Hans",
      last_name: "Mueller",
      email: "hans@example.com",
      image: { url: "https://example.com/hans.jpg" },
      availability: [{ day: "MONDAY", start: "08:00", end: "17:00" }],
    },
    {
      id: "instructor-2",
      first_name: "Maria",
      last_name: "Schmidt",
      email: "maria@example.com",
      image: null,
      availability: [],
    },
  ];

  const mockVehicles = [
    {
      id: "vehicle-1",
      name: "VW Golf",
      license_plate: "B-AB 1234",
    },
    {
      id: "vehicle-2",
      name: "BMW 3er",
      license_plate: "B-CD 5678",
    },
  ];

  beforeAll(async () => {
    calendarService = await import(
      "../../../../../src/services/db/fahrschule/calendar.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ===========================================================================
  // getCalendarFormDependencies Tests
  // ===========================================================================
  describe("getCalendarFormDependencies", () => {
    it("should return instructors and vehicles when user has all permissions", async () => {
      mockHasAccountPermissions
        .mockResolvedValueOnce(true) // READ_INSTRUCTORS
        .mockResolvedValueOnce(true) // READ_VEHICLES
        .mockResolvedValueOnce(true); // MANAGE_BOOKINGS

      mockPrisma.drivingInstructor.findMany.mockResolvedValue(mockInstructors);
      mockPrisma.vehicle.findMany.mockResolvedValue(mockVehicles);

      const result = await calendarService.getCalendarFormDependencies("account-1");

      expect(result.instructors).toHaveLength(2);
      expect(result.vehicles).toHaveLength(2);
      expect(result.permissions.canViewInstructors).toBe(true);
      expect(result.permissions.canViewVehicles).toBe(true);
      expect(result.permissions.canManageBookings).toBe(true);
    });

    it("should return empty instructors when user lacks READ_INSTRUCTORS permission", async () => {
      mockHasAccountPermissions
        .mockResolvedValueOnce(false) // READ_INSTRUCTORS
        .mockResolvedValueOnce(true) // READ_VEHICLES
        .mockResolvedValueOnce(true); // MANAGE_BOOKINGS

      mockPrisma.vehicle.findMany.mockResolvedValue(mockVehicles);

      const result = await calendarService.getCalendarFormDependencies("account-1");

      expect(result.instructors).toHaveLength(0);
      expect(result.vehicles).toHaveLength(2);
      expect(result.permissions.canViewInstructors).toBe(false);
      expect(mockPrisma.drivingInstructor.findMany).not.toHaveBeenCalled();
    });

    it("should return empty vehicles when user lacks READ_VEHICLES permission", async () => {
      mockHasAccountPermissions
        .mockResolvedValueOnce(true) // READ_INSTRUCTORS
        .mockResolvedValueOnce(false) // READ_VEHICLES
        .mockResolvedValueOnce(true); // MANAGE_BOOKINGS

      mockPrisma.drivingInstructor.findMany.mockResolvedValue(mockInstructors);

      const result = await calendarService.getCalendarFormDependencies("account-1");

      expect(result.instructors).toHaveLength(2);
      expect(result.vehicles).toHaveLength(0);
      expect(result.permissions.canViewVehicles).toBe(false);
      expect(mockPrisma.vehicle.findMany).not.toHaveBeenCalled();
    });

    it("should return empty arrays when user has no permissions", async () => {
      mockHasAccountPermissions
        .mockResolvedValueOnce(false) // READ_INSTRUCTORS
        .mockResolvedValueOnce(false) // READ_VEHICLES
        .mockResolvedValueOnce(false); // MANAGE_BOOKINGS

      const result = await calendarService.getCalendarFormDependencies("account-1");

      expect(result.instructors).toHaveLength(0);
      expect(result.vehicles).toHaveLength(0);
      expect(result.permissions.canViewInstructors).toBe(false);
      expect(result.permissions.canViewVehicles).toBe(false);
      expect(result.permissions.canManageBookings).toBe(false);
    });

    it("should format instructor data correctly", async () => {
      mockHasAccountPermissions
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(false);

      mockPrisma.drivingInstructor.findMany.mockResolvedValue(mockInstructors);

      const result = await calendarService.getCalendarFormDependencies("account-1");

      expect(result.instructors[0]).toEqual({
        id: "instructor-1",
        name: "Hans Mueller",
        email: "hans@example.com",
        image: { url: "https://example.com/hans.jpg" },
        availability: [{ day: "MONDAY", start: "08:00", end: "17:00" }],
      });

      expect(result.instructors[1]).toEqual({
        id: "instructor-2",
        name: "Maria Schmidt",
        email: "maria@example.com",
        image: null,
        availability: [],
      });
    });

    it("should format vehicle data correctly", async () => {
      mockHasAccountPermissions
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(false);

      mockPrisma.vehicle.findMany.mockResolvedValue(mockVehicles);

      const result = await calendarService.getCalendarFormDependencies("account-1");

      expect(result.vehicles[0]).toEqual({
        id: "vehicle-1",
        name: "VW Golf",
        licensePlate: "B-AB 1234",
      });

      expect(result.vehicles[1]).toEqual({
        id: "vehicle-2",
        name: "BMW 3er",
        licensePlate: "B-CD 5678",
      });
    });

    it("should filter out deleted instructors", async () => {
      mockHasAccountPermissions
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(false);

      mockPrisma.drivingInstructor.findMany.mockResolvedValue(mockInstructors);

      await calendarService.getCalendarFormDependencies("account-1");

      expect(mockPrisma.drivingInstructor.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        select: {
          id: true,
          first_name: true,
          last_name: true,
          email: true,
          image: {
            select: {
              url: true,
            },
          },
          availability: true,
        },
        orderBy: [{ last_name: "asc" }, { first_name: "asc" }],
      });
    });

    it("should filter out deleted vehicles", async () => {
      mockHasAccountPermissions
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(false);

      mockPrisma.vehicle.findMany.mockResolvedValue(mockVehicles);

      await calendarService.getCalendarFormDependencies("account-1");

      expect(mockPrisma.vehicle.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        select: {
          id: true,
          name: true,
          license_plate: true,
        },
        orderBy: { name: "asc" },
      });
    });

    it("should order instructors by last name, then first name", async () => {
      mockHasAccountPermissions
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(false);

      mockPrisma.drivingInstructor.findMany.mockResolvedValue(mockInstructors);

      await calendarService.getCalendarFormDependencies("account-1");

      expect(mockPrisma.drivingInstructor.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: [{ last_name: "asc" }, { first_name: "asc" }],
        })
      );
    });

    it("should order vehicles by name", async () => {
      mockHasAccountPermissions
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(false);

      mockPrisma.vehicle.findMany.mockResolvedValue(mockVehicles);

      await calendarService.getCalendarFormDependencies("account-1");

      expect(mockPrisma.vehicle.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { name: "asc" },
        })
      );
    });

    it("should handle null availability gracefully", async () => {
      mockHasAccountPermissions
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(false);

      const instructorWithNullAvailability = {
        ...mockInstructors[0],
        availability: null,
      };

      mockPrisma.drivingInstructor.findMany.mockResolvedValue([instructorWithNullAvailability]);

      const result = await calendarService.getCalendarFormDependencies("account-1");

      expect(result.instructors[0].availability).toEqual([]);
    });

    it("should check permissions in parallel", async () => {
      const permissionPromise1 = new Promise(resolve => setTimeout(() => resolve(true), 10));
      const permissionPromise2 = new Promise(resolve => setTimeout(() => resolve(true), 10));
      const permissionPromise3 = new Promise(resolve => setTimeout(() => resolve(true), 10));

      mockHasAccountPermissions
        .mockReturnValueOnce(permissionPromise1)
        .mockReturnValueOnce(permissionPromise2)
        .mockReturnValueOnce(permissionPromise3);

      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);
      mockPrisma.vehicle.findMany.mockResolvedValue([]);

      const start = Date.now();
      await calendarService.getCalendarFormDependencies("account-1");
      const duration = Date.now() - start;

      // If run in parallel, should take ~10ms, not ~30ms
      expect(duration).toBeLessThan(25);
    });

    it("should fetch instructors and vehicles in parallel when permitted", async () => {
      mockHasAccountPermissions
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(true);

      const instructorPromise = new Promise(resolve =>
        setTimeout(() => resolve(mockInstructors), 10)
      );
      const vehiclePromise = new Promise(resolve =>
        setTimeout(() => resolve(mockVehicles), 10)
      );

      mockPrisma.drivingInstructor.findMany.mockReturnValue(instructorPromise);
      mockPrisma.vehicle.findMany.mockReturnValue(vehiclePromise);

      const start = Date.now();
      await calendarService.getCalendarFormDependencies("account-1");
      const duration = Date.now() - start;

      // If run in parallel, should take ~10ms, not ~20ms
      expect(duration).toBeLessThan(20);
    });
  });

  // ===========================================================================
  // Permission Scenarios
  // ===========================================================================
  describe("Permission Scenarios", () => {
    it("ADMIN role with full access", async () => {
      mockHasAccountPermissions
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(true);

      mockPrisma.drivingInstructor.findMany.mockResolvedValue(mockInstructors);
      mockPrisma.vehicle.findMany.mockResolvedValue(mockVehicles);

      const result = await calendarService.getCalendarFormDependencies("admin-account");

      expect(result.instructors.length).toBeGreaterThan(0);
      expect(result.vehicles.length).toBeGreaterThan(0);
      expect(result.permissions.canManageBookings).toBe(true);
    });

    it("Instructor with limited access", async () => {
      mockHasAccountPermissions
        .mockResolvedValueOnce(true) // Can see other instructors
        .mockResolvedValueOnce(true) // Can see vehicles
        .mockResolvedValueOnce(false); // Cannot manage bookings

      mockPrisma.drivingInstructor.findMany.mockResolvedValue(mockInstructors);
      mockPrisma.vehicle.findMany.mockResolvedValue(mockVehicles);

      const result = await calendarService.getCalendarFormDependencies("instructor-account");

      expect(result.instructors.length).toBeGreaterThan(0);
      expect(result.vehicles.length).toBeGreaterThan(0);
      expect(result.permissions.canManageBookings).toBe(false);
    });

    it("Student with minimal access", async () => {
      mockHasAccountPermissions
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(false);

      const result = await calendarService.getCalendarFormDependencies("student-account");

      expect(result.instructors).toHaveLength(0);
      expect(result.vehicles).toHaveLength(0);
      expect(result.permissions.canViewInstructors).toBe(false);
      expect(result.permissions.canViewVehicles).toBe(false);
      expect(result.permissions.canManageBookings).toBe(false);
    });
  });
});
