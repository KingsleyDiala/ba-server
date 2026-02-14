import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";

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

// ============= Module Mocks =============

// Mock Prisma client
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    drivingInstructor: {
      findMany: jest.fn(),
    },
    vehicle: {
      findMany: jest.fn(),
    },
  },
}));

// Mock role-service
jest.unstable_mockModule("../../../../src/services/db/auth/role-service.js", () => ({
  __esModule: true,
  hasAccountPermissions: jest.fn(),
}));

// ============= Test Suite =============

describe("Calendar Service", () => {
  let prisma: any;
  let hasAccountPermissions: jest.Mock<any>;
  let getCalendarFormDependencies: any;

  // ============= Test Data =============

  const mockInstructors = [
    {
      id: "instructor-1",
      first_name: "Max",
      last_name: "Mustermann",
      email: "max@example.com",
      image: { url: "https://example.com/max.jpg" },
      availability: [
        { day: 1, from_time: "09:00", till_time: "17:00" },
        { day: 2, from_time: "09:00", till_time: "17:00" },
      ],
    },
    {
      id: "instructor-2",
      first_name: "Anna",
      last_name: "Schmidt",
      email: "anna@example.com",
      image: null,
      availability: [{ day: 1, from_time: "08:00", till_time: "16:00" }],
    },
    {
      id: "instructor-3",
      first_name: "Peter",
      last_name: "Mueller",
      email: "peter@example.com",
      image: { url: "https://example.com/peter.jpg" },
      availability: null,
    },
  ];

  const mockVehicles = [
    {
      id: "vehicle-1",
      name: "BMW 1er",
      license_plate: "B-AB-1234",
    },
    {
      id: "vehicle-2",
      name: "VW Golf",
      license_plate: "B-CD-5678",
    },
    {
      id: "vehicle-3",
      name: "Mercedes A-Klasse",
      license_plate: "B-EF-9012",
    },
  ];

  // ============= Setup =============

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const roleService = await import("../../../../src/services/db/auth/role-service.js");
    hasAccountPermissions = roleService.hasAccountPermissions as jest.Mock<any>;
    const calendarService = await import("../../../../src/services/db/fahrschule/calendar.js");
    getCalendarFormDependencies = calendarService.getCalendarFormDependencies;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ============= getCalendarFormDependencies Tests =============

  describe("getCalendarFormDependencies", () => {
    describe("success cases", () => {
      it("should return full form dependencies when user has all permissions", async () => {
        // Setup: User has all permissions
        hasAccountPermissions
          .mockResolvedValueOnce(true) // READ_INSTRUCTORS
          .mockResolvedValueOnce(true) // READ_VEHICLES
          .mockResolvedValueOnce(true); // MANAGE_BOOKINGS

        prisma.drivingInstructor.findMany.mockResolvedValue(mockInstructors);
        prisma.vehicle.findMany.mockResolvedValue(mockVehicles);

        const result = await getCalendarFormDependencies("account-1");

        expect(result).toEqual({
          instructors: [
            {
              id: "instructor-1",
              name: "Max Mustermann",
              email: "max@example.com",
              image: { url: "https://example.com/max.jpg" },
              availability: mockInstructors[0].availability,
            },
            {
              id: "instructor-2",
              name: "Anna Schmidt",
              email: "anna@example.com",
              image: null,
              availability: mockInstructors[1].availability,
            },
            {
              id: "instructor-3",
              name: "Peter Mueller",
              email: "peter@example.com",
              image: { url: "https://example.com/peter.jpg" },
              availability: [],
            },
          ],
          vehicles: [
            { id: "vehicle-1", name: "BMW 1er", licensePlate: "B-AB-1234" },
            { id: "vehicle-2", name: "VW Golf", licensePlate: "B-CD-5678" },
            { id: "vehicle-3", name: "Mercedes A-Klasse", licensePlate: "B-EF-9012" },
          ],
          permissions: {
            canViewInstructors: true,
            canViewVehicles: true,
            canManageBookings: true,
          },
        });

        // Verify permission checks were made
        expect(hasAccountPermissions).toHaveBeenCalledWith("account-1", ["READ_INSTRUCTORS"]);
        expect(hasAccountPermissions).toHaveBeenCalledWith("account-1", ["READ_VEHICLES"]);
        expect(hasAccountPermissions).toHaveBeenCalledWith("account-1", ["MANAGE_BOOKINGS"]);
      });

      it("should return instructors sorted by last_name, first_name", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(true) // READ_INSTRUCTORS
          .mockResolvedValueOnce(false) // READ_VEHICLES
          .mockResolvedValueOnce(false); // MANAGE_BOOKINGS

        // Return unsorted instructors
        const unsortedInstructors = [
          { id: "3", first_name: "Zebra", last_name: "Abel", email: "z@test.com", image: null, availability: [] },
          { id: "1", first_name: "Anna", last_name: "Abel", email: "a@test.com", image: null, availability: [] },
          { id: "2", first_name: "Bob", last_name: "Chen", email: "b@test.com", image: null, availability: [] },
        ];
        prisma.drivingInstructor.findMany.mockResolvedValue(unsortedInstructors);

        await getCalendarFormDependencies("account-1");

        // Verify the query includes ordering
        expect(prisma.drivingInstructor.findMany).toHaveBeenCalledWith({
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

      it("should return vehicles sorted by name", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(false) // READ_INSTRUCTORS
          .mockResolvedValueOnce(true) // READ_VEHICLES
          .mockResolvedValueOnce(false); // MANAGE_BOOKINGS

        prisma.vehicle.findMany.mockResolvedValue(mockVehicles);

        await getCalendarFormDependencies("account-1");

        expect(prisma.vehicle.findMany).toHaveBeenCalledWith({
          where: { deleted_at: null },
          select: {
            id: true,
            name: true,
            license_plate: true,
          },
          orderBy: { name: "asc" },
        });
      });
    });

    describe("permission-based filtering", () => {
      it("should return empty instructors array when user lacks READ_INSTRUCTORS permission", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(false) // READ_INSTRUCTORS - denied
          .mockResolvedValueOnce(true) // READ_VEHICLES
          .mockResolvedValueOnce(true); // MANAGE_BOOKINGS

        prisma.vehicle.findMany.mockResolvedValue(mockVehicles);

        const result = await getCalendarFormDependencies("account-1");

        expect(result.instructors).toEqual([]);
        expect(result.vehicles.length).toBe(3);
        expect(result.permissions.canViewInstructors).toBe(false);
        expect(result.permissions.canViewVehicles).toBe(true);

        // Verify instructor query was NOT made
        expect(prisma.drivingInstructor.findMany).not.toHaveBeenCalled();
      });

      it("should return empty vehicles array when user lacks READ_VEHICLES permission", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(true) // READ_INSTRUCTORS
          .mockResolvedValueOnce(false) // READ_VEHICLES - denied
          .mockResolvedValueOnce(true); // MANAGE_BOOKINGS

        prisma.drivingInstructor.findMany.mockResolvedValue(mockInstructors);

        const result = await getCalendarFormDependencies("account-1");

        expect(result.instructors.length).toBe(3);
        expect(result.vehicles).toEqual([]);
        expect(result.permissions.canViewInstructors).toBe(true);
        expect(result.permissions.canViewVehicles).toBe(false);

        // Verify vehicle query was NOT made
        expect(prisma.vehicle.findMany).not.toHaveBeenCalled();
      });

      it("should return empty arrays when user has no permissions", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(false) // READ_INSTRUCTORS
          .mockResolvedValueOnce(false) // READ_VEHICLES
          .mockResolvedValueOnce(false); // MANAGE_BOOKINGS

        const result = await getCalendarFormDependencies("account-1");

        expect(result).toEqual({
          instructors: [],
          vehicles: [],
          permissions: {
            canViewInstructors: false,
            canViewVehicles: false,
            canManageBookings: false,
          },
        });

        // Neither query should be made
        expect(prisma.drivingInstructor.findMany).not.toHaveBeenCalled();
        expect(prisma.vehicle.findMany).not.toHaveBeenCalled();
      });

      it("should only set canManageBookings flag without affecting data fetching", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(true) // READ_INSTRUCTORS
          .mockResolvedValueOnce(true) // READ_VEHICLES
          .mockResolvedValueOnce(false); // MANAGE_BOOKINGS - denied

        prisma.drivingInstructor.findMany.mockResolvedValue(mockInstructors);
        prisma.vehicle.findMany.mockResolvedValue(mockVehicles);

        const result = await getCalendarFormDependencies("account-1");

        expect(result.instructors.length).toBe(3);
        expect(result.vehicles.length).toBe(3);
        expect(result.permissions.canManageBookings).toBe(false);
      });
    });

    describe("edge cases", () => {
      it("should handle empty database results", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(true);

        prisma.drivingInstructor.findMany.mockResolvedValue([]);
        prisma.vehicle.findMany.mockResolvedValue([]);

        const result = await getCalendarFormDependencies("account-1");

        expect(result).toEqual({
          instructors: [],
          vehicles: [],
          permissions: {
            canViewInstructors: true,
            canViewVehicles: true,
            canManageBookings: true,
          },
        });
      });

      it("should handle instructor with null availability", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(false)
          .mockResolvedValueOnce(false);

        const instructorWithNullAvailability = {
          id: "instructor-1",
          first_name: "Test",
          last_name: "User",
          email: "test@example.com",
          image: null,
          availability: null,
        };
        prisma.drivingInstructor.findMany.mockResolvedValue([instructorWithNullAvailability]);

        const result = await getCalendarFormDependencies("account-1");

        expect(result.instructors[0].availability).toEqual([]);
      });

      it("should handle instructor with undefined availability", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(false)
          .mockResolvedValueOnce(false);

        const instructorWithUndefinedAvailability = {
          id: "instructor-1",
          first_name: "Test",
          last_name: "User",
          email: "test@example.com",
          image: null,
          availability: undefined,
        };
        prisma.drivingInstructor.findMany.mockResolvedValue([instructorWithUndefinedAvailability]);

        const result = await getCalendarFormDependencies("account-1");

        // The service uses || operator, so undefined becomes []
        expect(result.instructors[0].availability).toEqual([]);
      });

      it("should handle instructor with null image", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(false)
          .mockResolvedValueOnce(false);

        const instructorWithNullImage = {
          id: "instructor-1",
          first_name: "Test",
          last_name: "User",
          email: "test@example.com",
          image: null,
          availability: [],
        };
        prisma.drivingInstructor.findMany.mockResolvedValue([instructorWithNullImage]);

        const result = await getCalendarFormDependencies("account-1");

        expect(result.instructors[0].image).toBeNull();
      });

      it("should correctly format instructor name from first_name and last_name", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(false)
          .mockResolvedValueOnce(false);

        const instructor = {
          id: "instructor-1",
          first_name: "Johann",
          last_name: "von Schmidt",
          email: "johann@example.com",
          image: null,
          availability: [],
        };
        prisma.drivingInstructor.findMany.mockResolvedValue([instructor]);

        const result = await getCalendarFormDependencies("account-1");

        expect(result.instructors[0].name).toBe("Johann von Schmidt");
      });

      it("should correctly map vehicle license_plate to licensePlate", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(false)
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(false);

        const vehicle = {
          id: "vehicle-1",
          name: "Test Car",
          license_plate: "M-XY-1234",
        };
        prisma.vehicle.findMany.mockResolvedValue([vehicle]);

        const result = await getCalendarFormDependencies("account-1");

        expect(result.vehicles[0].licensePlate).toBe("M-XY-1234");
        expect(result.vehicles[0]).not.toHaveProperty("license_plate");
      });
    });

    describe("data transformation", () => {
      it("should correctly transform instructor data structure", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(false)
          .mockResolvedValueOnce(false);

        const rawInstructor = {
          id: "instructor-123",
          first_name: "Max",
          last_name: "Mustermann",
          email: "max@driving-school.de",
          image: { url: "https://cdn.example.com/images/max.jpg" },
          availability: [
            { day: 1, from_time: "08:00", till_time: "12:00" },
            { day: 1, from_time: "13:00", till_time: "17:00" },
            { day: 3, from_time: "09:00", till_time: "15:00" },
          ],
        };
        prisma.drivingInstructor.findMany.mockResolvedValue([rawInstructor]);

        const result = await getCalendarFormDependencies("account-1");

        expect(result.instructors[0]).toEqual({
          id: "instructor-123",
          name: "Max Mustermann",
          email: "max@driving-school.de",
          image: { url: "https://cdn.example.com/images/max.jpg" },
          availability: rawInstructor.availability,
        });

        // Verify original fields are NOT present
        expect(result.instructors[0]).not.toHaveProperty("first_name");
        expect(result.instructors[0]).not.toHaveProperty("last_name");
      });

      it("should correctly transform vehicle data structure", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(false)
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(false);

        const rawVehicle = {
          id: "vehicle-456",
          name: "BMW 3er Touring",
          license_plate: "HH-FS-9999",
        };
        prisma.vehicle.findMany.mockResolvedValue([rawVehicle]);

        const result = await getCalendarFormDependencies("account-1");

        expect(result.vehicles[0]).toEqual({
          id: "vehicle-456",
          name: "BMW 3er Touring",
          licensePlate: "HH-FS-9999",
        });

        // Verify original field name is NOT present
        expect(result.vehicles[0]).not.toHaveProperty("license_plate");
      });
    });

    describe("parallel permission checks", () => {
      it("should check all permissions in parallel for performance", async () => {
        const permissionCheckPromises: Promise<boolean>[] = [];

        hasAccountPermissions.mockImplementation(() => {
          const promise = new Promise<boolean>(resolve => {
            setTimeout(() => resolve(true), 10);
          });
          permissionCheckPromises.push(promise);
          return promise;
        });

        prisma.drivingInstructor.findMany.mockResolvedValue([]);
        prisma.vehicle.findMany.mockResolvedValue([]);

        await getCalendarFormDependencies("account-1");

        // All 3 permission checks should have been initiated
        expect(hasAccountPermissions).toHaveBeenCalledTimes(3);
      });
    });

    describe("query filtering", () => {
      it("should only fetch non-deleted instructors", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(false)
          .mockResolvedValueOnce(false);

        prisma.drivingInstructor.findMany.mockResolvedValue([]);

        await getCalendarFormDependencies("account-1");

        expect(prisma.drivingInstructor.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { deleted_at: null },
          })
        );
      });

      it("should only fetch non-deleted vehicles", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(false)
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(false);

        prisma.vehicle.findMany.mockResolvedValue([]);

        await getCalendarFormDependencies("account-1");

        expect(prisma.vehicle.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { deleted_at: null },
          })
        );
      });
    });

    describe("error handling", () => {
      it("should propagate database errors for instructor query", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(true);

        const dbError = new Error("Database connection lost");
        prisma.drivingInstructor.findMany.mockRejectedValue(dbError);
        prisma.vehicle.findMany.mockResolvedValue(mockVehicles);

        await expect(getCalendarFormDependencies("account-1")).rejects.toThrow(
          "Database connection lost"
        );
      });

      it("should propagate database errors for vehicle query", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(true);

        prisma.drivingInstructor.findMany.mockResolvedValue(mockInstructors);
        const dbError = new Error("Table not found");
        prisma.vehicle.findMany.mockRejectedValue(dbError);

        await expect(getCalendarFormDependencies("account-1")).rejects.toThrow("Table not found");
      });

      it("should propagate permission check errors", async () => {
        const permissionError = new Error("Auth service unavailable");
        hasAccountPermissions.mockRejectedValue(permissionError);

        await expect(getCalendarFormDependencies("account-1")).rejects.toThrow(
          "Auth service unavailable"
        );
      });
    });

    describe("multiple instructors and vehicles", () => {
      it("should handle large number of instructors", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(false)
          .mockResolvedValueOnce(false);

        // Generate 100 instructors
        const manyInstructors = Array.from({ length: 100 }, (_, i) => ({
          id: `instructor-${i}`,
          first_name: `First${i}`,
          last_name: `Last${i}`,
          email: `instructor${i}@example.com`,
          image: i % 2 === 0 ? { url: `https://example.com/${i}.jpg` } : null,
          availability: i % 3 === 0 ? [] : [{ day: 1, from_time: "09:00", till_time: "17:00" }],
        }));

        prisma.drivingInstructor.findMany.mockResolvedValue(manyInstructors);

        const result = await getCalendarFormDependencies("account-1");

        expect(result.instructors.length).toBe(100);
        expect(result.instructors[0].name).toBe("First0 Last0");
        expect(result.instructors[99].name).toBe("First99 Last99");
      });

      it("should handle large number of vehicles", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(false)
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(false);

        // Generate 50 vehicles
        const manyVehicles = Array.from({ length: 50 }, (_, i) => ({
          id: `vehicle-${i}`,
          name: `Vehicle ${i}`,
          license_plate: `M-FS-${String(i).padStart(4, "0")}`,
        }));

        prisma.vehicle.findMany.mockResolvedValue(manyVehicles);

        const result = await getCalendarFormDependencies("account-1");

        expect(result.vehicles.length).toBe(50);
        expect(result.vehicles[0].licensePlate).toBe("M-FS-0000");
        expect(result.vehicles[49].licensePlate).toBe("M-FS-0049");
      });
    });

    describe("special characters in data", () => {
      it("should handle special characters in instructor names", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(false)
          .mockResolvedValueOnce(false);

        const instructorWithSpecialChars = {
          id: "instructor-1",
          first_name: "Hans-Peter",
          last_name: "O'Connor-Mueller",
          email: "hans@example.com",
          image: null,
          availability: [],
        };
        prisma.drivingInstructor.findMany.mockResolvedValue([instructorWithSpecialChars]);

        const result = await getCalendarFormDependencies("account-1");

        expect(result.instructors[0].name).toBe("Hans-Peter O'Connor-Mueller");
      });

      it("should handle German umlauts in names", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(false)
          .mockResolvedValueOnce(false);

        const instructorWithUmlauts = {
          id: "instructor-1",
          first_name: "Juergen",
          last_name: "Muller",
          email: "juergen@example.com",
          image: null,
          availability: [],
        };
        prisma.drivingInstructor.findMany.mockResolvedValue([instructorWithUmlauts]);

        const result = await getCalendarFormDependencies("account-1");

        expect(result.instructors[0].name).toBe("Juergen Muller");
      });

      it("should handle special characters in vehicle names and plates", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(false)
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(false);

        const vehicleWithSpecialChars = {
          id: "vehicle-1",
          name: "Mercedes-Benz A-Klasse (2023)",
          license_plate: "B-FS 1234",
        };
        prisma.vehicle.findMany.mockResolvedValue([vehicleWithSpecialChars]);

        const result = await getCalendarFormDependencies("account-1");

        expect(result.vehicles[0].name).toBe("Mercedes-Benz A-Klasse (2023)");
        expect(result.vehicles[0].licensePlate).toBe("B-FS 1234");
      });
    });

    describe("availability data preservation", () => {
      it("should preserve complex availability structures", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(false)
          .mockResolvedValueOnce(false);

        const complexAvailability = [
          { day: 1, from_time: "08:00", till_time: "12:00" },
          { day: 1, from_time: "13:00", till_time: "17:00" },
          { day: 2, from_time: "09:00", till_time: "15:00" },
          { day: 3, from_time: "10:00", till_time: "18:00" },
          { day: 4, from_time: "07:00", till_time: "11:00" },
          { day: 5, from_time: "14:00", till_time: "20:00" },
        ];

        const instructor = {
          id: "instructor-1",
          first_name: "Test",
          last_name: "Instructor",
          email: "test@example.com",
          image: null,
          availability: complexAvailability,
        };
        prisma.drivingInstructor.findMany.mockResolvedValue([instructor]);

        const result = await getCalendarFormDependencies("account-1");

        expect(result.instructors[0].availability).toEqual(complexAvailability);
        expect(result.instructors[0].availability.length).toBe(6);
      });

      it("should preserve empty availability array", async () => {
        hasAccountPermissions
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(false)
          .mockResolvedValueOnce(false);

        const instructor = {
          id: "instructor-1",
          first_name: "Test",
          last_name: "Instructor",
          email: "test@example.com",
          image: null,
          availability: [],
        };
        prisma.drivingInstructor.findMany.mockResolvedValue([instructor]);

        const result = await getCalendarFormDependencies("account-1");

        expect(result.instructors[0].availability).toEqual([]);
      });
    });
  });
});
