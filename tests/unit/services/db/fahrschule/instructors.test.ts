import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { appErrorMock } from "../../../../helpers/app-error.mock.js";
import { InstructorStatus } from "@prisma/client";

// Mock app errors
jest.unstable_mockModule("@/middleware/appError.js", () => appErrorMock);

// Mock config messages
jest.unstable_mockModule("@/config/messages.js", () => ({
  __esModule: true,
  messages: {
    idIsRequired: "ID is required",
    notFound: (id: string) => `Record ${id} not found`,
  },
}));

// Mock ID generator and date formatter
const mockGenerateUniqueNumericalID = jest.fn();
jest.unstable_mockModule("../../../../../src/services/db/auxFunctions.js", () => ({
  __esModule: true,
  generateUniqueNumericalID: mockGenerateUniqueNumericalID,
  getFormattedDate: (date: any) => (date ? new Date(date) : null),
}));

// Mock service translation helper
jest.unstable_mockModule("@/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      fieldRequired: (field: string) => `${field} is required`,
      fieldsRequired: (fields: string) => `${fields} are required`,
      recordNotFound: (entity: string) => `${entity} not found`,
      invalidIds: (entity: string, ids: string) => `Invalid ${entity} IDs: ${ids}`,
      invalidFormat: (field: string) => `Invalid ${field} format`,
      cannotDeleteInstructorWithFutureLessons: (count: number) =>
        `Cannot delete instructor with ${count} future lessons`,
      cannotDeleteInstructorWithSignatures: (count: number) =>
        `Cannot delete instructor with ${count} signed lessons`,
      cannotDeleteInstructorWithActiveStudents: (count: number) =>
        `Cannot delete instructor with ${count} active students`,
      cannotDeleteInstructorWithFutureAppointments: (count: number) =>
        `Cannot delete instructor with ${count} future appointments`,
      cannotDeleteInstructorWithPendingRequests: (count: number) =>
        `Cannot delete instructor with ${count} pending requests`,
      cannotDeleteInstructorWithPendingTransfers: (count: number) =>
        `Cannot delete instructor with ${count} pending transfers`,
    },
    database: {
      queryFailed: () => "Database query failed",
    },
    instructor: {
      studentsAssigned: (count: number) => `${count} student(s) assigned`,
      studentUnassigned: () => "Student unassigned",
      vehiclesAssigned: (count: number) => `${count} vehicle(s) assigned`,
      vehicleUnassigned: () => "Vehicle unassigned",
    },
  },
  createServiceMessages: () => ({
    validation: {
      fieldRequired: (field: string) => `${field} is required`,
      fieldsRequired: (fields: string) => `${fields} are required`,
      recordNotFound: (entity: string) => `${entity} not found`,
      invalidIds: (entity: string, ids: string) => `Invalid ${entity} IDs: ${ids}`,
      invalidFormat: (field: string) => `Invalid ${field} format`,
      cannotDeleteInstructorWithFutureLessons: (count: number) =>
        `Cannot delete instructor with ${count} future lessons`,
      cannotDeleteInstructorWithSignatures: (count: number) =>
        `Cannot delete instructor with ${count} signed lessons`,
      cannotDeleteInstructorWithActiveStudents: (count: number) =>
        `Cannot delete instructor with ${count} active students`,
      cannotDeleteInstructorWithFutureAppointments: (count: number) =>
        `Cannot delete instructor with ${count} future appointments`,
      cannotDeleteInstructorWithPendingRequests: (count: number) =>
        `Cannot delete instructor with ${count} pending requests`,
      cannotDeleteInstructorWithPendingTransfers: (count: number) =>
        `Cannot delete instructor with ${count} pending transfers`,
    },
    database: {
      queryFailed: () => "Database query failed",
    },
    instructor: {
      studentsAssigned: (count: number) => `${count} student(s) assigned`,
      studentUnassigned: () => "Student unassigned",
      vehiclesAssigned: (count: number) => `${count} vehicle(s) assigned`,
      vehicleUnassigned: () => "Vehicle unassigned",
    },
  }),
}));

// Mock files service
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/files-service.js", () => ({
  __esModule: true,
  uploadFileService: jest.fn().mockResolvedValue({ fileRecord: { id: "file-123" } }),
}));

// Mock contact service
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/contact-service.js", () => ({
  __esModule: true,
  autoCreateContactForEntity: jest.fn().mockResolvedValue({}),
}));

// Mock students service
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/students.js", () => ({
  __esModule: true,
  validateStudents: jest.fn().mockResolvedValue(undefined),
}));

// Mock vehicles service
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/vehicles.js", () => ({
  __esModule: true,
  checkVehicleExist: jest.fn().mockResolvedValue(true),
}));

// Mock company settings (for getCompanySettings + getSchedulingDefaults)
const mockCompanySettings = {
  scheduling_default_start_time: "08:00",
  scheduling_default_end_time: "16:30",
  monday_is_open: true, monday_open_time: "09:00", monday_close_time: "18:00",
  tuesday_is_open: true, tuesday_open_time: "09:00", tuesday_close_time: "18:00",
  wednesday_is_open: true, wednesday_open_time: "09:00", wednesday_close_time: "18:00",
  thursday_is_open: true, thursday_open_time: "09:00", thursday_close_time: "18:00",
  friday_is_open: true, friday_open_time: "09:00", friday_close_time: "18:00",
  saturday_is_open: false, saturday_open_time: null, saturday_close_time: null,
  sunday_is_open: false, sunday_open_time: null, sunday_close_time: null,
};
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/companySettings.js", () => ({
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
  getCompanySettings: jest.fn().mockResolvedValue(mockCompanySettings),
}));

// Mock prisma
const mockPrisma = {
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
  studentExam: {
    findMany: jest.fn(),
  },
  stripePaymentIntent: {
    findMany: jest.fn(),
  },
  student: {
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

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

describe("Instructor Service", () => {
  let getAllInstructors: typeof import("../../../../../src/services/db/fahrschule/instructors.js").getAllInstructors;
  let getInstructor: typeof import("../../../../../src/services/db/fahrschule/instructors.js").getInstructor;
  let createInstructor: typeof import("../../../../../src/services/db/fahrschule/instructors.js").createInstructor;
  let updateInstructorService: typeof import("../../../../../src/services/db/fahrschule/instructors.js").updateInstructorService;
  let deleteInstructors: typeof import("../../../../../src/services/db/fahrschule/instructors.js").deleteInstructors;
  let checkInstructorExist: typeof import("../../../../../src/services/db/fahrschule/instructors.js").checkInstructorExist;
  let validateTrainingInstructors: typeof import("../../../../../src/services/db/fahrschule/instructors.js").validateTrainingInstructors;
  let getAvailableVehiclesService: typeof import("../../../../../src/services/db/fahrschule/instructors.js").getAvailableVehiclesService;
  let getAvailabilityService: typeof import("../../../../../src/services/db/fahrschule/instructors.js").getAvailabilityService;
  let getInstructorAvailabilityDaysService: typeof import("../../../../../src/services/db/fahrschule/instructors.js").getInstructorAvailabilityDaysService;
  let getInstructorAppointmentsService: typeof import("../../../../../src/services/db/fahrschule/instructors.js").getInstructorAppointmentsService;
  let assignStudentsToInstructorService: typeof import("../../../../../src/services/db/fahrschule/instructors.js").assignStudentsToInstructorService;
  let unassignStudentFromInstructorService: typeof import("../../../../../src/services/db/fahrschule/instructors.js").unassignStudentFromInstructorService;
  let assignVehiclesToInstructorService: typeof import("../../../../../src/services/db/fahrschule/instructors.js").assignVehiclesToInstructorService;
  let unassignVehicleFromInstructorService: typeof import("../../../../../src/services/db/fahrschule/instructors.js").unassignVehicleFromInstructorService;
  let getInstructorSuccessRateService: typeof import("../../../../../src/services/db/fahrschule/instructors.js").getInstructorSuccessRateService;

  const mockInstructor = {
    id: "instructor-123",
    first_name: "Hans",
    last_name: "Fahrlehrer",
    email: "hans@fahrschule.de",
    telephone: "+49 123 456789",
    address: "Fahrstraße 1",
    city: "Berlin",
    postcode: "10115",
    country: "Germany",
    gender: "Männlich",
    salutation: "Herr",
    birthday: new Date("1980-05-15"),
    status: InstructorStatus.ACTIVE,
    training_classes: ["Klasse B"],
    deleted_at: null,
    archived_at: null,
    created_at: new Date(),
    updated_at: new Date(),
    classes: [{ id: "class-B", name: "Klasse B" }],
    vehicles: [{ id: "vehicle-123", name: "VW Golf" }],
    image: null,
    availability: [],
    students: [],
    training_appointments: [],
  };

  beforeAll(async () => {
    const module = await import("../../../../../src/services/db/fahrschule/instructors.js");
    getAllInstructors = module.getAllInstructors;
    getInstructor = module.getInstructor;
    createInstructor = module.createInstructor;
    updateInstructorService = module.updateInstructorService;
    deleteInstructors = module.deleteInstructors;
    checkInstructorExist = module.checkInstructorExist;
    validateTrainingInstructors = module.validateTrainingInstructors;
    getAvailableVehiclesService = module.getAvailableVehiclesService;
    getAvailabilityService = module.getAvailabilityService;
    getInstructorAvailabilityDaysService = module.getInstructorAvailabilityDaysService;
    getInstructorAppointmentsService = module.getInstructorAppointmentsService;
    assignStudentsToInstructorService = module.assignStudentsToInstructorService;
    unassignStudentFromInstructorService = module.unassignStudentFromInstructorService;
    assignVehiclesToInstructorService = module.assignVehiclesToInstructorService;
    unassignVehicleFromInstructorService = module.unassignVehicleFromInstructorService;
    getInstructorSuccessRateService = module.getInstructorSuccessRateService;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockGenerateUniqueNumericalID.mockReturnValue("1234567890");
  });

  describe("getAllInstructors", () => {
    it("should return all non-deleted instructors", async () => {
      const mockInstructors = [
        mockInstructor,
        { ...mockInstructor, id: "instructor-456", first_name: "Maria" },
      ];
      mockPrisma.drivingInstructor.findMany.mockResolvedValue(mockInstructors);

      const result = await getAllInstructors();

      expect(result).toHaveLength(2);
      expect(mockPrisma.drivingInstructor.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { deleted_at: null },
        })
      );
    });

    it("should calculate student progress hours", async () => {
      const instructorWithStudents = {
        ...mockInstructor,
        students: [
          {
            id: "student-1",
            first_name: "Max",
            trainings_progress: [
              { completed_hours: 5, mandatory_hours: 12, type: "THEORY" },
              { completed_hours: 10, mandatory_hours: 30, type: "PRACTICE" },
            ],
          },
        ],
      };
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([instructorWithStudents]);

      const result = await getAllInstructors();

      expect(result[0].students[0].completed_hours).toBe(15);
      expect(result[0].students[0].total_hours).toBe(42);
      expect(result[0].students[0]).not.toHaveProperty("trainings_progress");
    });
  });

  describe("getInstructor", () => {
    it("should return an instructor by ID", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.drivingInstructor.findFirst.mockResolvedValue(mockInstructor);

      const result = await getInstructor({ id: "instructor-123" });

      expect(result).toBeDefined();
      expect(result?.id).toBe("instructor-123");
    });

    it("should throw BadRequestError when ID is not provided", async () => {
      await expect(getInstructor({})).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw NotFoundError when instructor does not exist", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);

      await expect(getInstructor({ id: "non-existent" })).rejects.toThrow(
        appErrorMock.NotFoundError
      );
    });

    it("should calculate student progress for single instructor", async () => {
      const instructorWithStudents = {
        ...mockInstructor,
        students: [
          {
            id: "student-1",
            trainings_progress: [
              { completed_hours: 8, mandatory_hours: 12, type: "THEORY" },
              { completed_hours: 20, mandatory_hours: 30, type: "PRACTICE" },
            ],
          },
        ],
      };
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([instructorWithStudents]);
      mockPrisma.drivingInstructor.findFirst.mockResolvedValue(instructorWithStudents);

      const result = await getInstructor({ id: "instructor-123" });

      expect(result?.students[0].completed_hours).toBe(28);
      expect(result?.students[0].total_hours).toBe(42);
    });
  });

  describe("checkInstructorExist", () => {
    it("should return true when instructor exists by ID", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);

      const result = await checkInstructorExist({ id: "instructor-123" });

      expect(result).toBe(true);
    });

    it("should return true when instructor exists by email", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);

      const result = await checkInstructorExist({ email: "hans@fahrschule.de" });

      expect(result).toBe(true);
    });

    it("should return false when instructor does not exist", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);

      const result = await checkInstructorExist({ id: "non-existent" });

      expect(result).toBe(false);
    });
  });

  describe("validateTrainingInstructors", () => {
    it("should throw BadRequestError when ids is undefined", async () => {
      await expect(validateTrainingInstructors(undefined as any)).rejects.toThrow(
        appErrorMock.BadRequestError
      );
    });

    it("should validate single instructor ID", async () => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor);

      await expect(validateTrainingInstructors("instructor-123")).resolves.not.toThrow();
    });

    it("should throw NotFoundError for invalid single ID", async () => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(null);

      await expect(validateTrainingInstructors("invalid-id")).rejects.toThrow(
        appErrorMock.NotFoundError
      );
    });

    it("should validate array of instructor IDs", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([
        { id: "instructor-1" },
        { id: "instructor-2" },
      ]);

      await expect(
        validateTrainingInstructors(["instructor-1", "instructor-2"])
      ).resolves.not.toThrow();
    });

    it("should throw NotFoundError when some IDs are invalid", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([{ id: "instructor-1" }]);

      await expect(
        validateTrainingInstructors(["instructor-1", "instructor-2"])
      ).rejects.toThrow(appErrorMock.NotFoundError);
    });
  });

  describe("createInstructor", () => {
    const createData = {
      first_name: "Neue",
      last_name: "Fahrlehrerin",
      email: "neue@fahrschule.de",
      telephone: "+49 987 654321",
      address: "Neue Straße 1",
      city: "München",
      postcode: "80331",
      country: "Germany",
      salutation: "Frau",
      birthday: new Date("1985-03-20"),
      classes: ["class-B"],
      vehicles: ["vehicle-123"],
    };

    it("should create a new instructor with generated ID", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]); // No existing instructor
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "Klasse B" }]);
      mockPrisma.vehicle.findMany.mockResolvedValue([{ id: "vehicle-123" }]);
      mockPrisma.drivingInstructor.create.mockResolvedValue({
        ...mockInstructor,
        id: "1234567890",
        email: "neue@fahrschule.de",
      });
      // Account creation mocks (inside $transaction)
      mockPrisma.account.findFirst.mockResolvedValue(null); // No existing account
      mockPrisma.account.create.mockResolvedValue({ id: "account-1", email: "neue@fahrschule.de" });
      mockPrisma.role.findFirst.mockResolvedValue({ id: "role-1", name: "INSTRUCTOR" });
      mockPrisma.accountRole.create.mockResolvedValue({});

      const result = await createInstructor(createData as any);

      expect(result.id).toBe("1234567890");
      expect(mockPrisma.drivingInstructor.create).toHaveBeenCalled();
    });

    it("should throw ConflictError when email already exists", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);

      await expect(createInstructor({ ...createData, email: "hans@fahrschule.de" } as any)).rejects.toThrow(
        appErrorMock.ConflictError
      );
    });

    it("should throw BadRequestError when class does not exist", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);
      mockPrisma.class.findMany.mockResolvedValue([]); // No classes found

      await expect(createInstructor(createData as any)).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw BadRequestError when vehicle does not exist", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "Klasse B" }]);
      mockPrisma.vehicle.findMany.mockResolvedValue([]); // No vehicles found

      await expect(createInstructor(createData as any)).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should create default availability derived from company opening hours", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "Klasse B" }]);
      mockPrisma.vehicle.findMany.mockResolvedValue([{ id: "vehicle-123" }]);
      mockPrisma.drivingInstructor.create.mockResolvedValue(mockInstructor);
      // Account creation mocks (inside $transaction)
      mockPrisma.account.findFirst.mockResolvedValue(null);
      mockPrisma.account.create.mockResolvedValue({ id: "account-1", email: "hans@fahrschule.de" });
      mockPrisma.role.findFirst.mockResolvedValue({ id: "role-1", name: "INSTRUCTOR" });
      mockPrisma.accountRole.create.mockResolvedValue({});

      await createInstructor(createData as any);

      const createCall = mockPrisma.drivingInstructor.create.mock.calls[0][0];
      const availData = createCall.data.availability.createMany.data;

      // Should create 7 availability records
      expect(availData).toHaveLength(7);

      // Weekdays use company opening hours (09:00-18:00)
      const monday = availData.find((d: any) => d.day === "MONDAY");
      expect(monday).toEqual({ day: "MONDAY", from_time: "09:00", till_time: "18:00", is_available: true });

      const friday = availData.find((d: any) => d.day === "FRIDAY");
      expect(friday).toEqual({ day: "FRIDAY", from_time: "09:00", till_time: "18:00", is_available: true });

      // Weekend days: is_available false, falls back to scheduling defaults for times (since open/close are null)
      const saturday = availData.find((d: any) => d.day === "SATURDAY");
      expect(saturday).toEqual({ day: "SATURDAY", from_time: "08:00", till_time: "16:30", is_available: false });

      const sunday = availData.find((d: any) => d.day === "SUNDAY");
      expect(sunday).toEqual({ day: "SUNDAY", from_time: "08:00", till_time: "16:30", is_available: false });
    });
  });

  describe("updateInstructorService", () => {
    it("should update an existing instructor", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.drivingInstructor.update.mockResolvedValue({
        ...mockInstructor,
        first_name: "Updated",
      });

      const result = await updateInstructorService("instructor-123", { first_name: "Updated" } as any);

      expect(result.first_name).toBe("Updated");
    });

    it("should throw NotFoundError when instructor does not exist", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);

      await expect(updateInstructorService("non-existent", { first_name: "Test" } as any)).rejects.toThrow(
        appErrorMock.NotFoundError
      );
    });

    it("should validate classes when updating", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.class.findMany.mockResolvedValue([]); // Class not found

      await expect(
        updateInstructorService("instructor-123", { classes: ["invalid-class"] })
      ).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should validate vehicles when updating", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.vehicle.findMany.mockResolvedValue([]); // Vehicle not found

      await expect(
        updateInstructorService("instructor-123", { vehicles: ["invalid-vehicle"] })
      ).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should update gender based on salutation", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.drivingInstructor.update.mockResolvedValue({
        ...mockInstructor,
        salutation: "Frau",
        gender: "Weiblich",
      });

      await updateInstructorService("instructor-123", { salutation: "Frau" } as any);

      expect(mockPrisma.drivingInstructor.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            gender: "Weiblich",
          }),
        })
      );
    });
  });

  describe("deleteInstructors", () => {
    it("should soft delete instructors", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([{ id: "instructor-123" }]);
      mockPrisma.lesson.count.mockResolvedValue(0); // No future lessons
      mockPrisma.drivingInstructor.updateMany.mockResolvedValue({ count: 1 });

      const result = await deleteInstructors(["instructor-123"]);

      expect(result).toBe(true);
      expect(mockPrisma.drivingInstructor.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["instructor-123"] } },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should throw BadRequestError when ids array is empty", async () => {
      await expect(deleteInstructors([])).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw NotFoundError when instructor does not exist", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);

      await expect(deleteInstructors(["non-existent"])).rejects.toThrow(appErrorMock.NotFoundError);
    });

    it("should prevent deletion when instructor has future lessons", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([{ id: "instructor-123" }]);
      mockPrisma.lesson.count
        .mockResolvedValueOnce(5) // 5 future lessons
        .mockResolvedValueOnce(0); // No signed lessons

      await expect(deleteInstructors(["instructor-123"])).rejects.toThrow(
        appErrorMock.BadRequestError
      );
    });

    it("should prevent deletion when instructor has lessons with signed attendances", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([{ id: "instructor-123" }]);
      // First call for future lessons - returns 0
      // Second call for signed lessons - returns 3
      mockPrisma.lesson.count.mockImplementation(async (args: any) => {
        if (args.where.start) {
          // This is the future lessons check
          return 0;
        }
        // This is the signed attendances check
        return 3;
      });

      await expect(deleteInstructors(["instructor-123"])).rejects.toThrow(
        appErrorMock.BadRequestError
      );
    });

    it("should prevent deletion when instructor has active students", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([{ id: "instructor-123" }]);
      mockPrisma.lesson.count.mockResolvedValue(0); // No future lessons or signed attendances
      mockPrisma.student.count.mockResolvedValue(3); // 3 active students

      await expect(deleteInstructors(["instructor-123"])).rejects.toThrow(
        appErrorMock.BadRequestError
      );
    });

    it("should prevent deletion when instructor has future appointments", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([{ id: "instructor-123" }]);
      mockPrisma.lesson.count.mockResolvedValue(0);
      mockPrisma.student.count.mockResolvedValue(0);
      mockPrisma.trainingAppointment.count.mockResolvedValue(4); // 4 future appointments

      await expect(deleteInstructors(["instructor-123"])).rejects.toThrow(
        appErrorMock.BadRequestError
      );
    });

    it("should prevent deletion when instructor has pending booking requests", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([{ id: "instructor-123" }]);
      mockPrisma.lesson.count.mockResolvedValue(0);
      mockPrisma.student.count.mockResolvedValue(0);
      mockPrisma.trainingAppointment.count.mockResolvedValue(0);
      mockPrisma.bookingRequest.count.mockResolvedValue(2); // 2 pending requests

      await expect(deleteInstructors(["instructor-123"])).rejects.toThrow(
        appErrorMock.BadRequestError
      );
    });

    it("should prevent deletion when instructor has pending transfer requests", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([{ id: "instructor-123" }]);
      mockPrisma.lesson.count.mockResolvedValue(0);
      mockPrisma.student.count.mockResolvedValue(0);
      mockPrisma.trainingAppointment.count.mockResolvedValue(0);
      mockPrisma.bookingRequest.count.mockResolvedValue(0);
      mockPrisma.studentInstructorRequest.count.mockResolvedValue(1); // 1 pending transfer

      await expect(deleteInstructors(["instructor-123"])).rejects.toThrow(
        appErrorMock.BadRequestError
      );
    });
  });

  describe("getAvailableVehiclesService", () => {
    it("should return available vehicles for the time slot", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        vehicles: [{ id: "vehicle-123", name: "VW Golf" }],
      });

      const result = await getAvailableVehiclesService({
        instructor_id: "instructor-123",
        start_date: "2024-06-15T09:00:00Z",
        end_date: "2024-06-15T10:00:00Z",
      });

      expect(result).toBeDefined();
    });

    it("should throw BadRequestError when instructor_id is missing", async () => {
      await expect(
        getAvailableVehiclesService({
          instructor_id: "",
          start_date: "2024-06-15T09:00:00Z",
          end_date: "2024-06-15T10:00:00Z",
        })
      ).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw BadRequestError when dates are missing", async () => {
      await expect(
        getAvailableVehiclesService({
          instructor_id: "instructor-123",
          start_date: "",
          end_date: "",
        })
      ).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw BadRequestError for invalid date format", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);

      await expect(
        getAvailableVehiclesService({
          instructor_id: "instructor-123",
          start_date: "invalid-date",
          end_date: "also-invalid",
        })
      ).rejects.toThrow(appErrorMock.BadRequestError);
    });
  });

  describe("getInstructorAvailabilityDaysService", () => {
    it("should return instructor availability for all days", async () => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        availability: [
          { day: "MONDAY", from_time: "08:00", till_time: "16:30", is_available: true },
          { day: "SATURDAY", from_time: "08:00", till_time: "12:00", is_available: false },
        ],
      });

      const result = await getInstructorAvailabilityDaysService("instructor-123");

      expect(result).toHaveLength(2);
      expect(result[0]).toHaveProperty("day", "MONDAY");
    });

    it("should throw BadRequestError when instructor_id is missing", async () => {
      await expect(getInstructorAvailabilityDaysService("")).rejects.toThrow(
        appErrorMock.BadRequestError
      );
    });

    it("should throw NotFoundError when instructor does not exist", async () => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(null);

      await expect(getInstructorAvailabilityDaysService("non-existent")).rejects.toThrow(
        appErrorMock.NotFoundError
      );
    });
  });

  describe("getInstructorAppointmentsService", () => {
    it("should return instructor appointments", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        training_appointments: [
          { id: "appointment-1", is_paid: false },
          { id: "appointment-2", is_paid: true },
        ],
      });
      mockPrisma.stripePaymentIntent.findMany.mockResolvedValue([]);

      const result = await getInstructorAppointmentsService("instructor-123");

      expect(result).toHaveLength(2);
    });

    it("should throw BadRequestError when instructor_id is missing", async () => {
      await expect(getInstructorAppointmentsService("")).rejects.toThrow(
        appErrorMock.BadRequestError
      );
    });

    it("should throw NotFoundError when instructor does not exist", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);

      await expect(getInstructorAppointmentsService("non-existent")).rejects.toThrow(
        appErrorMock.NotFoundError
      );
    });

    it("should attach payment details for paid appointments", async () => {
      mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
        training_appointments: [{ id: "appointment-1", is_paid: true }],
      });
      mockPrisma.stripePaymentIntent.findMany.mockResolvedValue([
        {
          appointment_id: "appointment-1",
          payment_type: "CARD",
          stripe_payment_intent_id: "pi_123",
          succeeded_at: new Date(),
          amount: 50,
        },
      ]);

      const result = await getInstructorAppointmentsService("instructor-123");

      expect(result[0].payment_details).toBeDefined();
      expect(result[0].payment_details?.payment_type).toBe("CARD");
    });
  });

  describe("Student Assignment", () => {
    describe("assignStudentsToInstructorService", () => {
      it("should assign students to instructor", async () => {
        mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
        mockPrisma.drivingInstructor.update.mockResolvedValue({
          ...mockInstructor,
          students: [{ id: "student-1" }, { id: "student-2" }],
        });

        const result = await assignStudentsToInstructorService("instructor-123", [
          "student-1",
          "student-2",
        ]);

        expect(result.success).toBe(true);
        expect(result.data.assigned_students).toHaveLength(2);
      });

      it("should throw NotFoundError when instructor does not exist", async () => {
        mockPrisma.drivingInstructor.findMany.mockResolvedValue([]);

        await expect(
          assignStudentsToInstructorService("non-existent", ["student-1"])
        ).rejects.toThrow(appErrorMock.NotFoundError);
      });
    });

    describe("unassignStudentFromInstructorService", () => {
      it("should unassign student from instructor", async () => {
        mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
        mockPrisma.drivingInstructor.update.mockResolvedValue({
          ...mockInstructor,
          students: [],
        });

        const result = await unassignStudentFromInstructorService("instructor-123", "student-1");

        expect(result.success).toBe(true);
        expect(result.data.remaining_students).toHaveLength(0);
      });
    });
  });

  describe("Vehicle Assignment", () => {
    describe("assignVehiclesToInstructorService", () => {
      it("should assign vehicles to instructor", async () => {
        mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
        mockPrisma.vehicle.findMany.mockResolvedValue([{ id: "vehicle-1" }, { id: "vehicle-2" }]);
        mockPrisma.drivingInstructor.update.mockResolvedValue({
          ...mockInstructor,
          vehicles: [{ id: "vehicle-1" }, { id: "vehicle-2" }],
        });

        const result = await assignVehiclesToInstructorService("instructor-123", [
          "vehicle-1",
          "vehicle-2",
        ]);

        expect(result.success).toBe(true);
        expect(result.data.assigned_vehicles).toHaveLength(2);
      });

      it("should throw NotFoundError when vehicle does not exist", async () => {
        mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
        const { checkVehicleExist } = await import(
          "../../../../../src/services/db/fahrschule/vehicles.js"
        );
        (checkVehicleExist as jest.Mock).mockResolvedValue(false);

        await expect(
          assignVehiclesToInstructorService("instructor-123", ["invalid-vehicle"])
        ).rejects.toThrow(appErrorMock.NotFoundError);
      });
    });

    describe("unassignVehicleFromInstructorService", () => {
      it("should unassign vehicle from instructor", async () => {
        mockPrisma.drivingInstructor.findMany.mockResolvedValue([mockInstructor]);
        mockPrisma.drivingInstructor.update.mockResolvedValue({
          ...mockInstructor,
          vehicles: [],
        });

        // Need to reset checkVehicleExist mock to return true
        const { checkVehicleExist } = await import(
          "../../../../../src/services/db/fahrschule/vehicles.js"
        );
        (checkVehicleExist as jest.Mock).mockResolvedValue(true);

        const result = await unassignVehicleFromInstructorService("instructor-123", "vehicle-1");

        expect(result.success).toBe(true);
        expect(result.data.remaining_vehicles).toHaveLength(0);
      });
    });
  });

  describe("getInstructorSuccessRateService", () => {
    it("should calculate success rate from practical exams", async () => {
      mockPrisma.studentExam.findMany
        .mockResolvedValueOnce([
          { id: "exam-1", result: "PASSED", student_id: "student-1" },
          { id: "exam-2", result: "PASSED", student_id: "student-2" },
          { id: "exam-3", result: "FAILED", student_id: "student-3" },
        ])
        .mockResolvedValueOnce([]); // No legacy exams

      const result = await getInstructorSuccessRateService("instructor-123");

      expect(result.success_rate).toBe(67); // 2/3 = 66.67% rounded to 67
      expect(result.total_practical_exams).toBe(3);
      expect(result.passed_exams).toBe(2);
      expect(result.failed_exams).toBe(1);
    });

    it("should return null success rate when no exams", async () => {
      mockPrisma.studentExam.findMany.mockResolvedValue([]);

      const result = await getInstructorSuccessRateService("instructor-123");

      expect(result.success_rate).toBeNull();
      expect(result.total_practical_exams).toBe(0);
    });

    it("should exclude cancelled exams from success rate calculation", async () => {
      mockPrisma.studentExam.findMany
        .mockResolvedValueOnce([
          { id: "exam-1", result: "PASSED", student_id: "student-1" },
          { id: "exam-2", result: "CANCELLED", student_id: "student-2" },
          { id: "exam-3", result: "NO_SHOW", student_id: "student-3" },
        ])
        .mockResolvedValueOnce([]);

      const result = await getInstructorSuccessRateService("instructor-123");

      // Only 1 passed out of 1 attempted (cancelled and no_show excluded)
      expect(result.success_rate).toBe(100);
      expect(result.passed_exams).toBe(1);
      expect(result.cancelled_exams).toBe(2);
    });

    it("should count unique students examined", async () => {
      mockPrisma.studentExam.findMany
        .mockResolvedValueOnce([
          { id: "exam-1", result: "PASSED", student_id: "student-1" },
          { id: "exam-2", result: "FAILED", student_id: "student-1" }, // Same student
          { id: "exam-3", result: "PASSED", student_id: "student-2" },
        ])
        .mockResolvedValueOnce([]);

      const result = await getInstructorSuccessRateService("instructor-123");

      expect(result.students_examined).toBe(2); // Only 2 unique students
    });
  });
});
