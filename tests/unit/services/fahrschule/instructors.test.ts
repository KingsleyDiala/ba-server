/**
 * Instructor Service Unit Tests
 *
 * Tests CRUD and utility operations for instructors:
 * - getAllInstructors - Get all instructors with related data
 * - getInstructor - Get single instructor by ID or email
 * - createInstructor - Create new instructor
 * - updateInstructorService - Update existing instructor
 * - deleteInstructors - Soft delete instructors
 * - checkInstructorExist - Check if instructor exists
 * - getAvailableVehiclesService - Get available vehicles for instructor
 * - getAvailabilityService - Get instructor availability time slots
 * - getInstructorAvailabilityDaysService - Get instructor availability days
 * - getInstructorAppointmentsService - Get instructor appointments with filters
 * - validateTrainingInstructors - Validate instructor IDs
 * - assignStudentsToInstructorService - Assign students to instructor
 * - unassignStudentFromInstructorService - Unassign student from instructor
 * - assignVehiclesToInstructorService - Assign vehicles to instructor
 * - unassignVehicleFromInstructorService - Unassign vehicle from instructor
 * - getInstructorSuccessRateService - Get instructor practical exam success rate
 */

import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import { InstructorStatus, StripePaymentStatus } from "@prisma/client";

// Silence console.warn and console.error during tests
const originalWarn = console.warn;
const originalError = console.error;
const originalInfo = console.info;
beforeAll(() => {
  console.warn = jest.fn();
  console.error = jest.fn();
  console.info = jest.fn();
});
afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
  console.info = originalInfo;
});

// Mock companySettings (must be before prisma mock since instructors.ts imports it)
jest.unstable_mockModule("../../../../src/services/db/fahrschule/companySettings.js", () => ({
  __esModule: true,
  getSchedulingDefaults: jest.fn().mockResolvedValue({
    slotIncrementMinutes: 15,
    lessonDurationMinutes: 45,
    defaultStartTime: "08:00",
    defaultEndTime: "16:30",
    bookingRequestExpiryHours: 24,
    bookingWindowDays: 14,
    minimumNoticeHours: 0,
  }),
  getCompanySettings: jest.fn().mockResolvedValue({}),
}));

// Mock Prisma client
const mockPrisma: any = {
  drivingInstructor: {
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
  vehicle: {
    findMany: jest.fn(),
  },
  lesson: {
    count: jest.fn(),
  },
  student: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    count: jest.fn(),
  },
  trainingAppointment: {
    count: jest.fn(),
  },
  bookingRequest: {
    count: jest.fn(),
  },
  studentInstructorRequest: {
    count: jest.fn(),
  },
  studentExam: {
    findMany: jest.fn(),
  },
  stripePaymentIntent: {
    findMany: jest.fn(),
  },
  account: {
    findFirst: jest.fn(),
    create: jest.fn(),
  },
  role: {
    findFirst: jest.fn(),
  },
  accountRole: {
    create: jest.fn(),
  },
  $transaction: jest.fn((cb: any) => cb(mockPrisma)),
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock error classes
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
  NotFoundError: class NotFoundError extends Error {
    statusCode = 404;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
  ConflictError: class ConflictError extends Error {
    statusCode = 409;
    constructor(message: string) {
      super(message);
      this.name = "ConflictError";
    }
  },
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      fieldRequired: (field: string) => `validation.field_required:${field}`,
      fieldsRequired: (fields: string) => `validation.fields_required:${fields}`,
      recordNotFound: (entity: string) => `validation.record_not_found:${entity}`,
      invalidIds: (entity: string, ids: string) => `validation.invalid_ids:${entity}:${ids}`,
      invalidFormat: (field: string) => `validation.invalid_format:${field}`,
      cannotDeleteInstructorWithFutureLessons: (count: number) =>
        `validation.cannot_delete_instructor_with_future_lessons:${count}`,
      cannotDeleteInstructorWithSignatures: (count: number) =>
        `validation.cannot_delete_instructor_with_signatures:${count}`,
      cannotDeleteInstructorWithActiveStudents: (count: number) =>
        `validation.cannot_delete_instructor_with_active_students:${count}`,
      cannotDeleteInstructorWithFutureAppointments: (count: number) =>
        `validation.cannot_delete_instructor_with_future_appointments:${count}`,
      cannotDeleteInstructorWithPendingRequests: (count: number) =>
        `validation.cannot_delete_instructor_with_pending_requests:${count}`,
      cannotDeleteInstructorWithPendingTransfers: (count: number) =>
        `validation.cannot_delete_instructor_with_pending_transfers:${count}`,
    },
    database: {
      queryFailed: () => "database.query_failed",
    },
    instructor: {
      studentsAssigned: (count: number) => `instructor.students_assigned:${count}`,
      studentUnassigned: () => "instructor.student_unassigned",
      vehiclesAssigned: (count: number) => `instructor.vehicles_assigned:${count}`,
      vehicleUnassigned: () => "instructor.vehicle_unassigned",
    },
    auth: {
      accountAlreadyExists: () => "auth.account_already_exists",
    },
  },
  createServiceMessages: () => ({
    validation: {
      fieldRequired: (field: string) => `validation.field_required:${field}`,
      fieldsRequired: (fields: string) => `validation.fields_required:${fields}`,
      recordNotFound: (entity: string) => `validation.record_not_found:${entity}`,
      invalidIds: (entity: string, ids: string) => `validation.invalid_ids:${entity}:${ids}`,
      invalidFormat: (field: string) => `validation.invalid_format:${field}`,
      cannotDeleteInstructorWithFutureLessons: (count: number) =>
        `validation.cannot_delete_instructor_with_future_lessons:${count}`,
      cannotDeleteInstructorWithSignatures: (count: number) =>
        `validation.cannot_delete_instructor_with_signatures:${count}`,
      cannotDeleteInstructorWithActiveStudents: (count: number) =>
        `validation.cannot_delete_instructor_with_active_students:${count}`,
      cannotDeleteInstructorWithFutureAppointments: (count: number) =>
        `validation.cannot_delete_instructor_with_future_appointments:${count}`,
      cannotDeleteInstructorWithPendingRequests: (count: number) =>
        `validation.cannot_delete_instructor_with_pending_requests:${count}`,
      cannotDeleteInstructorWithPendingTransfers: (count: number) =>
        `validation.cannot_delete_instructor_with_pending_transfers:${count}`,
    },
    database: {
      queryFailed: () => "database.query_failed",
    },
    instructor: {
      studentsAssigned: (count: number) => `instructor.students_assigned:${count}`,
      studentUnassigned: () => "instructor.student_unassigned",
      vehiclesAssigned: (count: number) => `instructor.vehicles_assigned:${count}`,
      vehicleUnassigned: () => "instructor.vehicle_unassigned",
    },
    auth: {
      accountAlreadyExists: () => "auth.account_already_exists",
    },
  }),
}));

// Mock messages config
jest.unstable_mockModule("../../../../src/config/messages.js", () => ({
  __esModule: true,
  messages: {
    idIsRequired: "ID ist erforderlich",
    notFound: (record?: string) => (record ? `${record} nicht gefunden!` : "Eintrag nicht gefunden!"),
  },
}));

// Mock aux functions
jest.unstable_mockModule("../../../../src/services/db/auxFunctions.js", () => ({
  __esModule: true,
  generateUniqueNumericalID: jest.fn(() => "1234567890"),
  getFormattedDate: (date: any) => (date ? new Date(date).toISOString().split("T")[0] : null),
}));

// Mock file upload service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/files-service.js", () => ({
  __esModule: true,
  uploadFileService: jest.fn().mockResolvedValue({
    fileRecord: { id: "uploaded-file-id" },
  }),
}));

// Mock contact service (async import in createInstructor)
jest.unstable_mockModule("../../../../src/services/db/fahrschule/contact-service.js", () => ({
  __esModule: true,
  autoCreateContactForEntity: jest.fn().mockResolvedValue({}),
}));

// Mock students service (dynamic import in assign functions)
jest.unstable_mockModule("../../../../src/services/db/fahrschule/students.js", () => ({
  __esModule: true,
  validateStudents: jest.fn().mockResolvedValue(undefined),
}));

// Mock vehicles service (dynamic import in assign functions)
jest.unstable_mockModule("../../../../src/services/db/fahrschule/vehicles.js", () => ({
  __esModule: true,
  checkVehicleExist: jest.fn().mockResolvedValue(true),
}));

describe("InstructorService", () => {
  let instructorService: typeof import("../../../../src/services/db/fahrschule/instructors.js");

  const mockInstructor = {
    id: "instructor-1",
    first_name: "Max",
    last_name: "Mustermann",
    email: "max@fahrschule.de",
    telephone: "+4917612345678",
    salutation: "Herr",
    gender: "Männlich",
    birthday: "1985-01-15",
    address: "Hauptstraße 1",
    city: "Berlin",
    postcode: "10115",
    country: "Deutschland",
    status: InstructorStatus.ACTIVE,
    training_classes: ["B", "BE"],
    deleted_at: null,
    archived_at: null,
    image_id: null,
    classes: [],
    vehicles: [],
    image: null,
    availability: [],
    students: [],
    training_appointments: [],
  };

  beforeAll(async () => {
    instructorService = await import("../../../../src/services/db/fahrschule/instructors.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ===========================================================================
  // getAllInstructors Tests
  // ===========================================================================
  describe("getAllInstructors", () => {
    it("should return all non-deleted instructors", async () => {
      const mockInstructors = [
        { ...mockInstructor, students: [] },
        { ...mockInstructor, id: "instructor-2", email: "anna@fahrschule.de", students: [] },
      ];
      mockPrisma.drivingInstructor.findMany.mockResolvedValue(mockInstructors);

      const result = await instructorService.getAllInstructors();

      expect(result).toHaveLength(2);
      expect(mockPrisma.drivingInstructor.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: expect.objectContaining({
          classes: expect.any(Object),
          vehicles: expect.any(Object),
          image: true,
          availability: expect.any(Object),
          students: expect.any(Object),
          training_appointments: expect.any(Object),
        }),
      });
    });

    it("should return empty array when no instructors exist", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);

      const result = await instructorService.getAllInstructors();

      expect(result).toHaveLength(0);
      expect(result).toEqual([]);
    });

    it("should calculate completed_hours and total_hours for students", async () => {
      const instructorWithStudents = {
        ...mockInstructor,
        students: [
          {
            id: "student-1",
            first_name: "Test",
            last_name: "Student",
            trainings_progress: [
              { completed_hours: 10, mandatory_hours: 20, type: "PRACTICAL" },
              { completed_hours: 5, mandatory_hours: 10, type: "THEORY" },
            ],
            exams: [],
          },
        ],
      };
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([instructorWithStudents]);

      const result = await instructorService.getAllInstructors();

      expect(result[0].students[0].completed_hours).toBe(15);
      expect(result[0].students[0].total_hours).toBe(30);
      expect(result[0].students[0]).not.toHaveProperty("trainings_progress");
    });

    it("should handle students with no training progress", async () => {
      const instructorWithStudents = {
        ...mockInstructor,
        students: [
          {
            id: "student-1",
            first_name: "Test",
            last_name: "Student",
            trainings_progress: [],
            exams: [],
          },
        ],
      };
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([instructorWithStudents]);

      const result = await instructorService.getAllInstructors();

      expect(result[0].students[0].completed_hours).toBe(0);
      expect(result[0].students[0].total_hours).toBe(0);
    });

    it("should include related classes, vehicles, and availability", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);

      await instructorService.getAllInstructors();

      const callArgs = mockPrisma.drivingInstructor.findMany.mock.calls[0][0];
      expect(callArgs.include.classes).toBeDefined();
      expect(callArgs.include.vehicles).toBeDefined();
      expect(callArgs.include.availability).toBeDefined();
    });
  });

  // ===========================================================================
  // getInstructor Tests
  // ===========================================================================
  describe("getInstructor", () => {
    it("should return an instructor by ID", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.drivingInstructor.findFirst.mockResolvedValue({
        ...mockInstructor,
        students: [],
      });

      const result = await instructorService.getInstructor({ id: "instructor-1" });

      expect(result?.id).toBe("instructor-1");
    });

    it("should return an instructor by email", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.drivingInstructor.findFirst.mockResolvedValue({
        ...mockInstructor,
        students: [],
      });

      const result = await instructorService.getInstructor({ id: "max@fahrschule.de" });

      expect(result?.email).toBe("max@fahrschule.de");
    });

    it("should throw BadRequestError when ID is not provided", async () => {
      await expect(instructorService.getInstructor({})).rejects.toThrow(/field_required/i);
    });

    it("should throw BadRequestError when ID is undefined", async () => {
      await expect(instructorService.getInstructor({ id: undefined })).rejects.toThrow(
        /field_required/i
      );
    });

    it("should throw NotFoundError when instructor does not exist", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);

      await expect(instructorService.getInstructor({ id: "non-existent" })).rejects.toThrow(
        /nicht gefunden/i
      );
    });

    it("should calculate completed_hours and total_hours for students", async () => {
      const instructorWithStudents = {
        ...mockInstructor,
        students: [
          {
            id: "student-1",
            trainings_progress: [
              { completed_hours: 10, mandatory_hours: 20, type: "PRACTICAL" },
            ],
            exams: [],
          },
        ],
      };
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([instructorWithStudents]);
      mockPrisma.drivingInstructor.findFirst.mockResolvedValue(instructorWithStudents);

      const result = await instructorService.getInstructor({ id: "instructor-1" });

      expect(result?.students[0].completed_hours).toBe(10);
      expect(result?.students[0].total_hours).toBe(20);
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        drivingInstructor: {
          findMany: jest.fn().mockResolvedValue([mockInstructor]),
          findFirst: jest.fn().mockResolvedValue({ ...mockInstructor, students: [] }),
        },
      };

      await instructorService.getInstructor({ id: "instructor-1" }, mockTx as any);

      expect(mockTx.drivingInstructor.findMany).toHaveBeenCalled();
      expect(mockTx.drivingInstructor.findFirst).toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // createInstructor Tests
  // ===========================================================================
  describe("createInstructor", () => {
    const createData = {
      first_name: "Anna",
      last_name: "Schmidt",
      email: "anna@fahrschule.de",
      telephone: "+4917612345679",
      salutation: "Frau",
      birthday: "1990-05-20",
      address: "Nebenstraße 2",
      city: "München",
      postcode: "80331",
      country: "Deutschland",
      classes: ["class-1"],
      vehicles: ["vehicle-1"],
    };

    // Set up default mocks for account/role creation inside the transaction
    beforeEach(() => {
      mockPrisma.account.findFirst.mockResolvedValue(null); // No existing account
      mockPrisma.account.create.mockResolvedValue({ id: "account-1", email: "anna@fahrschule.de" });
      mockPrisma.role.findFirst.mockResolvedValue({ id: "role-1", name: "INSTRUCTOR" });
      mockPrisma.accountRole.create.mockResolvedValue({ id: "account-role-1" });
    });

    it("should create a new instructor successfully", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-1", name: "B" }]);
      mockPrisma.vehicle.findMany.mockResolvedValue([{ id: "vehicle-1" }]);
      mockPrisma.drivingInstructor.create.mockResolvedValue({
        ...mockInstructor,
        ...createData,
        id: "1234567890",
        status: InstructorStatus.ACTIVE,
      });

      const result = await instructorService.createInstructor(createData as any);

      expect(result.email).toBe("anna@fahrschule.de");
      expect(mockPrisma.drivingInstructor.create).toHaveBeenCalled();
    });

    it("should throw ConflictError when email already exists", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);

      await expect(
        instructorService.createInstructor({ ...createData, email: "max@fahrschule.de" } as any)
      ).rejects.toThrow(/E-Mail.*bereits/i);
    });

    it("should throw BadRequestError when class IDs are invalid", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);
      mockPrisma.class.findMany.mockResolvedValue([]);

      await expect(
        instructorService.createInstructor({
          ...createData,
          classes: ["invalid-class"],
        } as any)
      ).rejects.toThrow(/Klassen.*ungültig/i);
    });

    it("should throw BadRequestError when vehicle IDs are invalid", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-1", name: "B" }]);
      mockPrisma.vehicle.findMany.mockResolvedValue([]);

      await expect(
        instructorService.createInstructor({
          ...createData,
          vehicles: ["invalid-vehicle"],
        } as any)
      ).rejects.toThrow(/Fahrzeuge.*ungültig/i);
    });

    it("should generate unique ID for new instructor", async () => {
      mockPrisma.drivingInstructor.findMany
        .mockResolvedValueOnce([]) // email check - doesn't exist
        .mockResolvedValueOnce([]); // ID check - doesn't exist
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-1", name: "B" }]);
      mockPrisma.vehicle.findMany.mockResolvedValue([{ id: "vehicle-1" }]);
      mockPrisma.drivingInstructor.create.mockResolvedValue({
        ...mockInstructor,
        id: "1234567890",
      });

      const result = await instructorService.createInstructor(createData as any);

      expect(result.id).toBeDefined();
    });

    it("should set gender based on salutation (Herr)", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-1", name: "B" }]);
      mockPrisma.vehicle.findMany.mockResolvedValue([]);

      let capturedData: any;
      mockPrisma.drivingInstructor.create.mockImplementation(({ data }) => {
        capturedData = data;
        return { ...mockInstructor, ...data };
      });

      await instructorService.createInstructor({
        ...createData,
        salutation: "Herr",
        vehicles: [],
      } as any);

      expect(capturedData.gender).toBe("Männlich");
    });

    it("should set default availability for all days of the week", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-1", name: "B" }]);
      mockPrisma.vehicle.findMany.mockResolvedValue([]);

      let capturedData: any;
      mockPrisma.drivingInstructor.create.mockImplementation(({ data }) => {
        capturedData = data;
        return { ...mockInstructor, ...data };
      });

      await instructorService.createInstructor({
        ...createData,
        vehicles: [],
      } as any);

      expect(capturedData.availability.createMany.data).toHaveLength(7);
      const days = capturedData.availability.createMany.data.map((d: any) => d.day);
      expect(days).toContain("MONDAY");
      expect(days).toContain("SATURDAY");
      expect(days).toContain("SUNDAY");
    });

    it("should set status to ACTIVE by default", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-1", name: "B" }]);
      mockPrisma.vehicle.findMany.mockResolvedValue([]);

      let capturedData: any;
      mockPrisma.drivingInstructor.create.mockImplementation(({ data }) => {
        capturedData = data;
        return { ...mockInstructor, ...data };
      });

      await instructorService.createInstructor({
        ...createData,
        vehicles: [],
      } as any);

      expect(capturedData.status).toBe(InstructorStatus.ACTIVE);
    });
  });

  // ===========================================================================
  // updateInstructorService Tests
  // ===========================================================================
  describe("updateInstructorService", () => {
    const updateData = {
      first_name: "Updated",
      last_name: "Name",
      telephone: "+4917699999999",
    };

    it("should update instructor successfully", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.drivingInstructor.update.mockResolvedValue({
        ...mockInstructor,
        ...updateData,
      });

      const result = await instructorService.updateInstructorService("instructor-1", updateData);

      expect(result.first_name).toBe("Updated");
    });

    it("should throw NotFoundError when instructor does not exist", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);

      await expect(
        instructorService.updateInstructorService("non-existent", updateData)
      ).rejects.toThrow(/nicht gefunden/i);
    });

    it("should validate and update classes when provided", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-1", name: "B" }]);

      let capturedData: any;
      mockPrisma.drivingInstructor.update.mockImplementation(({ data }) => {
        capturedData = data;
        return { ...mockInstructor, ...data };
      });

      await instructorService.updateInstructorService("instructor-1", {
        ...updateData,
        classes: ["class-1"],
      });

      expect(capturedData.classes.connect).toEqual([{ id: "class-1" }]);
    });

    it("should throw BadRequestError when class IDs are invalid", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.class.findMany.mockResolvedValue([]);

      await expect(
        instructorService.updateInstructorService("instructor-1", {
          ...updateData,
          classes: ["invalid-class"],
        })
      ).rejects.toThrow(/Klassen.*ungültig/i);
    });

    it("should validate and update vehicles when provided", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.vehicle.findMany.mockResolvedValue([{ id: "vehicle-1" }]);

      let capturedData: any;
      mockPrisma.drivingInstructor.update.mockImplementation(({ data }) => {
        capturedData = data;
        return { ...mockInstructor, ...data };
      });

      await instructorService.updateInstructorService("instructor-1", {
        ...updateData,
        vehicles: ["vehicle-1"],
      });

      expect(capturedData.vehicles.connect).toEqual([{ id: "vehicle-1" }]);
    });

    it("should throw BadRequestError when vehicle IDs are invalid", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.vehicle.findMany.mockResolvedValue([]);

      await expect(
        instructorService.updateInstructorService("instructor-1", {
          ...updateData,
          vehicles: ["invalid-vehicle"],
        })
      ).rejects.toThrow(/Fahrzeuge.*ungültig/i);
    });

    it("should update gender based on salutation", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);

      let capturedData: any;
      mockPrisma.drivingInstructor.update.mockImplementation(({ data }) => {
        capturedData = data;
        return { ...mockInstructor, ...data };
      });

      await instructorService.updateInstructorService("instructor-1", {
        salutation: "Frau",
      });

      expect(capturedData.gender).toBe("Weiblich");
    });

    it("should update availability when provided", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);

      let capturedData: any;
      mockPrisma.drivingInstructor.update.mockImplementation(({ data }) => {
        capturedData = data;
        return { ...mockInstructor, ...data };
      });

      await instructorService.updateInstructorService("instructor-1", {
        availability: [
          { id: "avail-1", is_available: true, from_time: "09:00", till_time: "17:00" },
        ],
      });

      expect(capturedData.availability.updateMany).toBeDefined();
      expect(capturedData.availability.updateMany[0].where.id).toBe("avail-1");
    });
  });

  // ===========================================================================
  // deleteInstructors Tests
  // ===========================================================================
  describe("deleteInstructors", () => {
    it("throws BadRequestError if ids is missing, not an array, or empty", async () => {
      await expect(instructorService.deleteInstructors(undefined as any)).rejects.toThrow(
        /field_required/i
      );
      await expect(instructorService.deleteInstructors([])).rejects.toThrow(/field_required/i);
      await expect(instructorService.deleteInstructors("" as any)).rejects.toThrow(/field_required/i);
    });

    it("throws NotFoundError if any instructor ID does not exist", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([{ id: "id1" }]);

      await expect(instructorService.deleteInstructors(["id1", "id2"])).rejects.toThrow(/id2/i);
    });

    it("successfully deletes instructors when no protections are triggered", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([{ id: "id1" }, { id: "id2" }]);
      mockPrisma.lesson.count.mockResolvedValue(0);
      mockPrisma.drivingInstructor.updateMany.mockResolvedValue({ count: 2 });

      const result = await instructorService.deleteInstructors(["id1", "id2"]);

      expect(result).toBe(true);
      expect(mockPrisma.drivingInstructor.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["id1", "id2"] } },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("throws BadRequestError when instructor has future lessons", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([{ id: "id1" }]);
      mockPrisma.lesson.count.mockResolvedValueOnce(5);

      await expect(instructorService.deleteInstructors(["id1"])).rejects.toThrow(
        /cannot_delete_instructor_with_future_lessons/i
      );
    });

    it("throws BadRequestError when instructor has lessons with signed attendances", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([{ id: "id1" }]);
      mockPrisma.lesson.count.mockResolvedValueOnce(0).mockResolvedValueOnce(3);

      await expect(instructorService.deleteInstructors(["id1"])).rejects.toThrow(
        /cannot_delete_instructor_with_signatures/i
      );
    });

    it("allows deletion when instructor has only past lessons without signatures", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([{ id: "id1" }]);
      mockPrisma.lesson.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
      mockPrisma.drivingInstructor.updateMany.mockResolvedValue({ count: 1 });

      const result = await instructorService.deleteInstructors(["id1"]);

      expect(result).toBe(true);
      expect(mockPrisma.drivingInstructor.updateMany).toHaveBeenCalled();
    });

    it("checks future lessons first, then signatures", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([{ id: "id1" }]);

      const callOrder: string[] = [];
      mockPrisma.lesson.count.mockImplementation(({ where }: any) => {
        if (where.start) {
          callOrder.push("future_lessons");
          return Promise.resolve(0);
        }
        if (where.attendances) {
          callOrder.push("signatures");
          return Promise.resolve(0);
        }
        return Promise.resolve(0);
      });
      mockPrisma.drivingInstructor.updateMany.mockResolvedValue({ count: 1 });

      await instructorService.deleteInstructors(["id1"]);

      expect(callOrder).toEqual(["future_lessons", "signatures"]);
    });

    it("deletes multiple instructors in one call", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([
        { id: "id1" },
        { id: "id2" },
        { id: "id3" },
      ]);
      mockPrisma.lesson.count.mockResolvedValue(0);
      mockPrisma.drivingInstructor.updateMany.mockResolvedValue({ count: 3 });

      const result = await instructorService.deleteInstructors(["id1", "id2", "id3"]);

      expect(result).toBe(true);
      expect(mockPrisma.drivingInstructor.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["id1", "id2", "id3"] } },
        data: { deleted_at: expect.any(Date) },
      });
    });
  });

  // ===========================================================================
  // checkInstructorExist Tests
  // ===========================================================================
  describe("checkInstructorExist", () => {
    it("should return true when instructor exists by ID", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);

      const result = await instructorService.checkInstructorExist({ id: "instructor-1" });

      expect(result).toBe(true);
    });

    it("should return true when instructor exists by email", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);

      const result = await instructorService.checkInstructorExist({ email: "max@fahrschule.de" });

      expect(result).toBe(true);
    });

    it("should return false when instructor does not exist", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);

      const result = await instructorService.checkInstructorExist({ id: "non-existent" });

      expect(result).toBe(false);
    });

    it("should search by both email and ID when provided", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);

      await instructorService.checkInstructorExist({
        id: "instructor-1",
        email: "max@fahrschule.de",
      });

      expect(mockPrisma.drivingInstructor.findMany).toHaveBeenCalledWith({
        where: {
          OR: [{ id: "instructor-1" }, { email: "max@fahrschule.de" }],
        },
      });
    });

    it("should throw error when Prisma encounters a problem", async () => {
      mockPrisma.drivingInstructor.findMany.mockRejectedValue(new Error("Database error"));

      await expect(
        instructorService.checkInstructorExist({ id: "instructor-1" })
      ).rejects.toThrow(/query_failed/i);
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        drivingInstructor: {
          findMany: jest.fn().mockResolvedValue([mockInstructor]),
        },
      };

      await instructorService.checkInstructorExist({ id: "instructor-1" }, mockTx as any);

      expect(mockTx.drivingInstructor.findMany).toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // getAvailableVehiclesService Tests
  // ===========================================================================
  describe("getAvailableVehiclesService", () => {
    const mockVehicles = [
      { id: "vehicle-1", name: "Mercedes A-Class" },
      { id: "vehicle-2", name: "BMW 3 Series" },
    ];

    it("should return available vehicles for instructor", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        vehicles: mockVehicles,
      });

      const result = await instructorService.getAvailableVehiclesService({
        instructor_id: "instructor-1",
        start_date: "2024-01-15T09:00:00Z",
        end_date: "2024-01-15T10:00:00Z",
      });

      expect(result).toEqual(mockVehicles);
    });

    it("should throw BadRequestError when instructor_id is not provided", async () => {
      await expect(
        instructorService.getAvailableVehiclesService({
          instructor_id: "",
          start_date: "2024-01-15T09:00:00Z",
          end_date: "2024-01-15T10:00:00Z",
        })
      ).rejects.toThrow(/erforderlich/i);
    });

    it("should throw BadRequestError when start_date and end_date are not provided", async () => {
      await expect(
        instructorService.getAvailableVehiclesService({
          instructor_id: "instructor-1",
          start_date: "",
          end_date: "",
        })
      ).rejects.toThrow(/fields_required/i);
    });

    it("should throw BadRequestError for invalid date format", async () => {
      await expect(
        instructorService.getAvailableVehiclesService({
          instructor_id: "instructor-1",
          start_date: "invalid-date",
          end_date: "2024-01-15T10:00:00Z",
        })
      ).rejects.toThrow(/invalid_format/i);
    });

    it("should throw NotFoundError when instructor does not exist", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);

      await expect(
        instructorService.getAvailableVehiclesService({
          instructor_id: "non-existent",
          start_date: "2024-01-15T09:00:00Z",
          end_date: "2024-01-15T10:00:00Z",
        })
      ).rejects.toThrow(/nicht gefunden/i);
    });

    it("should filter by active status", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({ vehicles: mockVehicles });

      await instructorService.getAvailableVehiclesService({
        instructor_id: "instructor-1",
        start_date: "2024-01-15T09:00:00Z",
        end_date: "2024-01-15T10:00:00Z",
      });

      expect(mockPrisma.drivingInstructor.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: { equals: InstructorStatus.ACTIVE },
          }),
        })
      );
    });
  });

  // ===========================================================================
  // getAvailabilityService Tests
  // ===========================================================================
  describe("getAvailabilityService", () => {
    it("should throw BadRequestError when instructor_id is not provided", async () => {
      await expect(
        instructorService.getAvailabilityService({
          instructor_id: "",
          date: "2024-01-15",
        })
      ).rejects.toThrow(/field_required/i);
    });

    it("should throw BadRequestError when date is not provided", async () => {
      await expect(
        instructorService.getAvailabilityService({
          instructor_id: "instructor-1",
          date: "",
        })
      ).rejects.toThrow(/field_required/i);
    });

    it("should throw NotFoundError when instructor does not exist", async () => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(null);

      await expect(
        instructorService.getAvailabilityService({
          instructor_id: "non-existent",
          date: "2024-01-15",
        })
      ).rejects.toThrow(/record_not_found/i);
    });

    it("should return empty array when no availability for the day", async () => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        availability: [],
        training_appointments: [],
      });

      const result = await instructorService.getAvailabilityService({
        instructor_id: "instructor-1",
        date: "2024-01-15",
      });

      expect(result).toEqual([]);
    });
  });

  // ===========================================================================
  // getInstructorAvailabilityDaysService Tests
  // ===========================================================================
  describe("getInstructorAvailabilityDaysService", () => {
    const mockAvailability = [
      { day: "MONDAY", from_time: "08:00", till_time: "16:30", is_available: true },
      { day: "TUESDAY", from_time: "08:00", till_time: "16:30", is_available: true },
    ];

    it("should return availability days for instructor", async () => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        availability: mockAvailability,
      });

      const result = await instructorService.getInstructorAvailabilityDaysService("instructor-1");

      expect(result).toEqual(mockAvailability);
    });

    it("should throw BadRequestError when instructor_id is not provided", async () => {
      await expect(
        instructorService.getInstructorAvailabilityDaysService("")
      ).rejects.toThrow(/field_required/i);
    });

    it("should throw NotFoundError when instructor does not exist", async () => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(null);

      await expect(
        instructorService.getInstructorAvailabilityDaysService("non-existent")
      ).rejects.toThrow(/record_not_found/i);
    });
  });

  // ===========================================================================
  // getInstructorAppointmentsService Tests
  // ===========================================================================
  describe("getInstructorAppointmentsService", () => {
    const mockAppointments = [
      {
        id: "appointment-1",
        start: new Date("2024-01-15T09:00:00Z"),
        end: new Date("2024-01-15T10:00:00Z"),
        is_paid: false,
      },
    ];

    it("should return appointments for instructor", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        training_appointments: mockAppointments,
      });

      const result = await instructorService.getInstructorAppointmentsService("instructor-1");

      expect(result).toHaveLength(1);
      expect(result[0].payment_details).toBeNull();
    });

    it("should throw BadRequestError when instructor_id is not provided", async () => {
      await expect(
        instructorService.getInstructorAppointmentsService("")
      ).rejects.toThrow(/field_required/i);
    });

    it("should throw NotFoundError when instructor does not exist", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);

      await expect(
        instructorService.getInstructorAppointmentsService("non-existent")
      ).rejects.toThrow(/record_not_found/i);
    });

    it("should return empty array when no appointments found", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        training_appointments: [],
      });

      const result = await instructorService.getInstructorAppointmentsService("instructor-1");

      expect(result).toEqual([]);
    });

    it("should filter by start date when provided", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        training_appointments: mockAppointments,
      });

      await instructorService.getInstructorAppointmentsService("instructor-1", {
        start: "2024-01-15T09:00:00Z",
      });

      expect(mockPrisma.drivingInstructor.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          select: expect.objectContaining({
            training_appointments: expect.objectContaining({
              where: expect.objectContaining({
                start: { gte: "2024-01-15T09:00:00Z" },
              }),
            }),
          }),
        })
      );
    });

    it("should filter by end date when provided", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        training_appointments: mockAppointments,
      });

      await instructorService.getInstructorAppointmentsService("instructor-1", {
        end: "2024-01-15T17:00:00Z",
      });

      expect(mockPrisma.drivingInstructor.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          select: expect.objectContaining({
            training_appointments: expect.objectContaining({
              where: expect.objectContaining({
                end: { lte: "2024-01-15T17:00:00Z" },
              }),
            }),
          }),
        })
      );
    });

    it("should filter by vehicle_id when provided", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        training_appointments: mockAppointments,
      });

      await instructorService.getInstructorAppointmentsService("instructor-1", {
        vehicle_id: "vehicle-1",
      });

      expect(mockPrisma.drivingInstructor.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          select: expect.objectContaining({
            training_appointments: expect.objectContaining({
              where: expect.objectContaining({
                vehicle_id: "vehicle-1",
              }),
            }),
          }),
        })
      );
    });

    it("should filter by student_id when provided", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        training_appointments: mockAppointments,
      });

      await instructorService.getInstructorAppointmentsService("instructor-1", {
        student_id: "student-1",
      });

      expect(mockPrisma.drivingInstructor.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          select: expect.objectContaining({
            training_appointments: expect.objectContaining({
              where: expect.objectContaining({
                student_id: "student-1",
              }),
            }),
          }),
        })
      );
    });

    it("should apply limit when provided", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        training_appointments: mockAppointments,
      });

      await instructorService.getInstructorAppointmentsService("instructor-1", {
        limit: 10,
      });

      expect(mockPrisma.drivingInstructor.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          select: expect.objectContaining({
            training_appointments: expect.objectContaining({
              take: 10,
            }),
          }),
        })
      );
    });

    it("should include payment details for paid appointments", async () => {
      const paidAppointments = [
        { id: "appointment-1", is_paid: true },
      ];
      const mockPaymentIntent = {
        appointment_id: "appointment-1",
        payment_type: "CARD",
        stripe_payment_intent_id: "pi_123",
        succeeded_at: new Date(),
        amount: 5000,
      };

      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        training_appointments: paidAppointments,
      });
      mockPrisma.stripePaymentIntent.findMany.mockResolvedValue([mockPaymentIntent]);

      const result = await instructorService.getInstructorAppointmentsService("instructor-1");

      expect(result[0].payment_details).toBeDefined();
      expect(result[0].payment_details.payment_type).toBe("CARD");
    });
  });

  // ===========================================================================
  // validateTrainingInstructors Tests
  // ===========================================================================
  describe("validateTrainingInstructors", () => {
    it("should throw BadRequestError when no ID is provided", async () => {
      await expect(instructorService.validateTrainingInstructors(null as any)).rejects.toThrow(
        /field_required/i
      );
      await expect(instructorService.validateTrainingInstructors(undefined as any)).rejects.toThrow(
        /field_required/i
      );
    });

    it("should validate single instructor ID successfully", async () => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor);

      await expect(
        instructorService.validateTrainingInstructors("instructor-1")
      ).resolves.not.toThrow();
    });

    it("should throw NotFoundError for non-existent single instructor ID", async () => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(null);

      await expect(
        instructorService.validateTrainingInstructors("non-existent")
      ).rejects.toThrow(/record_not_found/i);
    });

    it("should validate multiple instructor IDs successfully", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([
        { id: "instructor-1" },
        { id: "instructor-2" },
      ]);

      await expect(
        instructorService.validateTrainingInstructors(["instructor-1", "instructor-2"])
      ).resolves.not.toThrow();

      expect(mockPrisma.drivingInstructor.findMany).toHaveBeenCalledWith({
        where: {
          id: { in: ["instructor-1", "instructor-2"] },
          deleted_at: null,
        },
        select: { id: true },
      });
    });

    it("should throw NotFoundError for partially invalid instructor IDs", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([{ id: "instructor-1" }]);

      await expect(
        instructorService.validateTrainingInstructors(["instructor-1", "instructor-invalid"])
      ).rejects.toThrow(/invalid_ids/i);
    });
  });

  // ===========================================================================
  // assignStudentsToInstructorService Tests
  // ===========================================================================
  describe("assignStudentsToInstructorService", () => {
    it("should assign students to instructor successfully", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.drivingInstructor.update.mockResolvedValue({
        ...mockInstructor,
        students: [{ id: "student-1" }, { id: "student-2" }],
      });

      const result = await instructorService.assignStudentsToInstructorService("instructor-1", [
        "student-1",
        "student-2",
      ]);

      expect(result.success).toBe(true);
      expect(result.data.total_students).toBe(2);
    });

    it("should throw NotFoundError when instructor does not exist", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);

      await expect(
        instructorService.assignStudentsToInstructorService("non-existent", ["student-1"])
      ).rejects.toThrow(/record_not_found/i);
    });

    it("should connect students to instructor", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);

      let capturedData: any;
      mockPrisma.drivingInstructor.update.mockImplementation(({ data }) => {
        capturedData = data;
        return { ...mockInstructor, students: [] };
      });

      await instructorService.assignStudentsToInstructorService("instructor-1", [
        "student-1",
        "student-2",
      ]);

      expect(capturedData.students.connect).toEqual([{ id: "student-1" }, { id: "student-2" }]);
    });
  });

  // ===========================================================================
  // unassignStudentFromInstructorService Tests
  // ===========================================================================
  describe("unassignStudentFromInstructorService", () => {
    it("should unassign student from instructor successfully", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.drivingInstructor.update.mockResolvedValue({
        ...mockInstructor,
        students: [],
      });

      const result = await instructorService.unassignStudentFromInstructorService(
        "instructor-1",
        "student-1"
      );

      expect(result.success).toBe(true);
      expect(result.message).toContain("unassigned");
    });

    it("should throw NotFoundError when instructor does not exist", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);

      await expect(
        instructorService.unassignStudentFromInstructorService("non-existent", "student-1")
      ).rejects.toThrow(/record_not_found/i);
    });

    it("should disconnect student from instructor", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);

      let capturedData: any;
      mockPrisma.drivingInstructor.update.mockImplementation(({ data }) => {
        capturedData = data;
        return { ...mockInstructor, students: [] };
      });

      await instructorService.unassignStudentFromInstructorService("instructor-1", "student-1");

      expect(capturedData.students.disconnect).toEqual({ id: "student-1" });
    });
  });

  // ===========================================================================
  // assignVehiclesToInstructorService Tests
  // ===========================================================================
  describe("assignVehiclesToInstructorService", () => {
    it("should assign vehicles to instructor successfully", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.vehicle.findMany.mockResolvedValue([{ id: "vehicle-1" }]);
      mockPrisma.drivingInstructor.update.mockResolvedValue({
        ...mockInstructor,
        vehicles: [{ id: "vehicle-1", name: "Mercedes" }],
      });

      const result = await instructorService.assignVehiclesToInstructorService("instructor-1", [
        "vehicle-1",
      ]);

      expect(result.success).toBe(true);
      expect(result.data.total_vehicles).toBe(1);
    });

    it("should throw NotFoundError when instructor does not exist", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);

      await expect(
        instructorService.assignVehiclesToInstructorService("non-existent", ["vehicle-1"])
      ).rejects.toThrow(/record_not_found/i);
    });

    it("should connect vehicles to instructor", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.vehicle.findMany.mockResolvedValue([{ id: "vehicle-1" }, { id: "vehicle-2" }]);

      let capturedData: any;
      mockPrisma.drivingInstructor.update.mockImplementation(({ data }) => {
        capturedData = data;
        return { ...mockInstructor, vehicles: [] };
      });

      await instructorService.assignVehiclesToInstructorService("instructor-1", [
        "vehicle-1",
        "vehicle-2",
      ]);

      expect(capturedData.vehicles.connect).toEqual([{ id: "vehicle-1" }, { id: "vehicle-2" }]);
    });
  });

  // ===========================================================================
  // unassignVehicleFromInstructorService Tests
  // ===========================================================================
  describe("unassignVehicleFromInstructorService", () => {
    it("should unassign vehicle from instructor successfully", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.drivingInstructor.update.mockResolvedValue({
        ...mockInstructor,
        vehicles: [],
      });

      const result = await instructorService.unassignVehicleFromInstructorService(
        "instructor-1",
        "vehicle-1"
      );

      expect(result.success).toBe(true);
      expect(result.message).toContain("unassigned");
    });

    it("should throw NotFoundError when instructor does not exist", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);

      await expect(
        instructorService.unassignVehicleFromInstructorService("non-existent", "vehicle-1")
      ).rejects.toThrow(/record_not_found/i);
    });

    it("should disconnect vehicle from instructor", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);

      let capturedData: any;
      mockPrisma.drivingInstructor.update.mockImplementation(({ data }) => {
        capturedData = data;
        return { ...mockInstructor, vehicles: [] };
      });

      await instructorService.unassignVehicleFromInstructorService("instructor-1", "vehicle-1");

      expect(capturedData.vehicles.disconnect).toEqual({ id: "vehicle-1" });
    });
  });

  // ===========================================================================
  // getInstructorSuccessRateService Tests
  // ===========================================================================
  describe("getInstructorSuccessRateService", () => {
    it("should calculate success rate correctly", async () => {
      const mockExams = [
        { id: "exam-1", result: "PASSED", student_id: "student-1" },
        { id: "exam-2", result: "PASSED", student_id: "student-2" },
        { id: "exam-3", result: "FAILED", student_id: "student-3" },
      ];

      mockPrisma.studentExam.findMany
        .mockResolvedValueOnce(mockExams)
        .mockResolvedValueOnce([]);

      const result = await instructorService.getInstructorSuccessRateService("instructor-1");

      expect(result.success_rate).toBe(67); // 2 passed / 3 attempted = 67%
      expect(result.total_practical_exams).toBe(3);
      expect(result.passed_exams).toBe(2);
      expect(result.failed_exams).toBe(1);
      expect(result.students_examined).toBe(3);
    });

    it("should return null success rate when no exams", async () => {
      mockPrisma.studentExam.findMany.mockResolvedValue([]);

      const result = await instructorService.getInstructorSuccessRateService("instructor-1");

      expect(result.success_rate).toBeNull();
      expect(result.total_practical_exams).toBe(0);
      expect(result.passed_exams).toBe(0);
      expect(result.failed_exams).toBe(0);
    });

    it("should exclude cancelled and no-show exams from success rate calculation", async () => {
      const mockExams = [
        { id: "exam-1", result: "PASSED", student_id: "student-1" },
        { id: "exam-2", result: "CANCELLED", student_id: "student-2" },
        { id: "exam-3", result: "NO_SHOW", student_id: "student-3" },
      ];

      mockPrisma.studentExam.findMany
        .mockResolvedValueOnce(mockExams)
        .mockResolvedValueOnce([]);

      const result = await instructorService.getInstructorSuccessRateService("instructor-1");

      expect(result.success_rate).toBe(100); // 1 passed / 1 attempted = 100%
      expect(result.cancelled_exams).toBe(2);
    });

    it("should combine exams from direct instructor_id and current students", async () => {
      const directExams = [
        { id: "exam-1", result: "PASSED", student_id: "student-1" },
      ];
      const studentExams = [
        { id: "exam-2", result: "PASSED", student_id: "student-2" },
      ];

      mockPrisma.studentExam.findMany
        .mockResolvedValueOnce(directExams)
        .mockResolvedValueOnce(studentExams);

      const result = await instructorService.getInstructorSuccessRateService("instructor-1");

      expect(result.total_practical_exams).toBe(2);
      expect(result.passed_exams).toBe(2);
    });

    it("should avoid duplicate exams when same exam is in both queries", async () => {
      const directExams = [
        { id: "exam-1", result: "PASSED", student_id: "student-1" },
      ];
      const studentExams = [
        { id: "exam-1", result: "PASSED", student_id: "student-1" }, // Same exam
        { id: "exam-2", result: "FAILED", student_id: "student-2" },
      ];

      mockPrisma.studentExam.findMany
        .mockResolvedValueOnce(directExams)
        .mockResolvedValueOnce(studentExams);

      const result = await instructorService.getInstructorSuccessRateService("instructor-1");

      expect(result.total_practical_exams).toBe(2); // Not 3, because exam-1 is deduplicated
      expect(result.passed_exams).toBe(1);
      expect(result.failed_exams).toBe(1);
    });

    it("should count unique students examined", async () => {
      const mockExams = [
        { id: "exam-1", result: "PASSED", student_id: "student-1" },
        { id: "exam-2", result: "FAILED", student_id: "student-1" }, // Same student, 2nd attempt
        { id: "exam-3", result: "PASSED", student_id: "student-2" },
      ];

      mockPrisma.studentExam.findMany
        .mockResolvedValueOnce(mockExams)
        .mockResolvedValueOnce([]);

      const result = await instructorService.getInstructorSuccessRateService("instructor-1");

      expect(result.students_examined).toBe(2); // Only 2 unique students
      expect(result.total_practical_exams).toBe(3);
    });
  });
});
