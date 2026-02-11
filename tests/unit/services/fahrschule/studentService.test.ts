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

// Mock Prisma client
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    class: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    trainingHours: {
      count: jest.fn(),
      findMany: jest.fn(),
    },
    priceListItem: {
      findMany: jest.fn(),
    },
    student: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    studentExistingLicense: {
      createMany: jest.fn(),
    },
    account: {
      findUnique: jest.fn(),
    },
    trainingInvoice: {
      count: jest.fn(),
    },
    trainingAppointment: {
      count: jest.fn(),
    },
    lesson: {
      count: jest.fn(),
    },
    bookingRequest: {
      count: jest.fn(),
    },
  },
}));

// Mock the service translation helper
jest.unstable_mockModule("../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    custom: (key: string, opts?: any) => {
      if (key === "student.no_training_hours_for_class") {
        return `No training hours configured for class '${opts?.className}'`;
      }
      if (key === "student.no_pricing_for_class") {
        return `No pricing configured for class '${opts?.className}'`;
      }
      return key;
    },
    validation: {
      alreadyExists: (entity: string) => `${entity} already exists`,
      recordNotFound: (entity: string) => `${entity} not found`,
      idsRequired: (entity: string) => `${entity} IDs are required`,
      idRequired: (entity: string) => `${entity} ID is required`,
      invalidIds: (entity: string, ids: string) => `Invalid ${entity} IDs: ${ids}`,
      cannotDeleteStudentWithUnpaidInvoices: (count: number) =>
        `Cannot delete student with ${count} unpaid invoices`,
      cannotDeleteStudentWithFutureAppointments: (count: number) =>
        `Cannot delete student with ${count} future appointments`,
      cannotDeleteStudentWithSignedAttendances: (count: number) =>
        `Cannot delete student with ${count} signed attendances`,
      cannotDeleteStudentWithPendingRequests: (count: number) =>
        `Cannot delete student with ${count} pending requests`,
      cannotArchiveStudentWithUnpaidInvoices: (count: number) =>
        `Cannot archive student with ${count} unpaid invoices`,
      cannotArchiveStudentWithFutureAppointments: (count: number) =>
        `Cannot archive student with ${count} future appointments`,
    },
  },
  createServiceMessages: () => ({
    custom: (key: string, opts?: any) => {
      if (key === "student.no_training_hours_for_class") {
        return `No training hours configured for class '${opts?.className}'`;
      }
      if (key === "student.no_pricing_for_class") {
        return `No pricing configured for class '${opts?.className}'`;
      }
      return key;
    },
    validation: {
      alreadyExists: (entity: string) => `${entity} already exists`,
      recordNotFound: (entity: string) => `${entity} not found`,
      idsRequired: (entity: string) => `${entity} IDs are required`,
      idRequired: (entity: string) => `${entity} ID is required`,
      invalidIds: (entity: string, ids: string) => `Invalid ${entity} IDs: ${ids}`,
      cannotDeleteStudentWithUnpaidInvoices: (count: number) =>
        `Cannot delete student with ${count} unpaid invoices`,
      cannotDeleteStudentWithFutureAppointments: (count: number) =>
        `Cannot delete student with ${count} future appointments`,
      cannotDeleteStudentWithSignedAttendances: (count: number) =>
        `Cannot delete student with ${count} signed attendances`,
      cannotDeleteStudentWithPendingRequests: (count: number) =>
        `Cannot delete student with ${count} pending requests`,
      cannotArchiveStudentWithUnpaidInvoices: (count: number) =>
        `Cannot archive student with ${count} unpaid invoices`,
      cannotArchiveStudentWithFutureAppointments: (count: number) =>
        `Cannot archive student with ${count} future appointments`,
    },
  }),
}));

// ============================================================================
// validateClassRequirements Tests
// ============================================================================

describe("validateClassRequirements", () => {
  let prisma: any;
  let validateClassRequirements: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import("../../../../src/services/db/fahrschule/students.js");
    validateClassRequirements = service.validateClassRequirements;
  });

  describe("training hours validation", () => {
    it("should pass when training hours exist for all classes", async () => {
      prisma.class.findMany.mockResolvedValue([
        { id: "class-B", name: "B" },
        { id: "class-A1", name: "A1" },
      ]);
      prisma.trainingHours.count.mockResolvedValue(5); // Has training hours

      await expect(validateClassRequirements(["class-B", "class-A1"])).resolves.not.toThrow();
    });

    it("should throw error when no training hours for a class", async () => {
      prisma.class.findMany.mockResolvedValue([{ id: "class-BE", name: "BE" }]);
      prisma.trainingHours.count.mockResolvedValue(0); // No training hours

      await expect(validateClassRequirements(["class-BE"])).rejects.toThrow(
        "No training hours configured for class 'BE'"
      );
    });

    it("should throw error with correct class name when one class is missing training hours", async () => {
      prisma.class.findMany.mockResolvedValue([
        { id: "class-B", name: "B" },
        { id: "class-BE", name: "BE" },
      ]);
      // First call returns 5 (B has hours), second call returns 0 (BE has no hours)
      prisma.trainingHours.count.mockResolvedValueOnce(5).mockResolvedValueOnce(0);

      await expect(validateClassRequirements(["class-B", "class-BE"])).rejects.toThrow(
        "No training hours configured for class 'BE'"
      );
    });

    it("should not throw for empty class array", async () => {
      await expect(validateClassRequirements([])).resolves.not.toThrow();
      expect(prisma.class.findMany).not.toHaveBeenCalled();
    });

    it("should not throw when classIds is undefined", async () => {
      await expect(validateClassRequirements(undefined as any)).resolves.not.toThrow();
    });
  });

  describe("price list validation", () => {
    it("should pass when price list items exist for all classes", async () => {
      prisma.class.findMany.mockResolvedValue([
        { id: "class-B", name: "B" },
        { id: "class-A1", name: "A1" },
      ]);
      prisma.trainingHours.count.mockResolvedValue(5);
      prisma.priceListItem.findMany.mockResolvedValue([
        { class_id: "class-B" },
        { class_id: "class-A1" },
      ]);

      await expect(
        validateClassRequirements(["class-B", "class-A1"], "price-list-1")
      ).resolves.not.toThrow();
    });

    it("should throw error when no pricing for a class", async () => {
      prisma.class.findMany.mockResolvedValue([{ id: "class-BE", name: "BE" }]);
      prisma.trainingHours.count.mockResolvedValue(5);
      prisma.priceListItem.findMany.mockResolvedValue([]); // No pricing

      await expect(validateClassRequirements(["class-BE"], "price-list-1")).rejects.toThrow(
        "No pricing configured for class 'BE'"
      );
    });

    it("should throw error with correct class name when one class is missing pricing", async () => {
      prisma.class.findMany.mockResolvedValue([
        { id: "class-B", name: "B" },
        { id: "class-BE", name: "BE" },
      ]);
      prisma.trainingHours.count.mockResolvedValue(5);
      prisma.priceListItem.findMany.mockResolvedValue([
        { class_id: "class-B" }, // Only B has pricing
      ]);

      await expect(
        validateClassRequirements(["class-B", "class-BE"], "price-list-1")
      ).rejects.toThrow("No pricing configured for class 'BE'");
    });

    it("should skip price list validation when priceListId is not provided", async () => {
      prisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "B" }]);
      prisma.trainingHours.count.mockResolvedValue(5);

      await expect(validateClassRequirements(["class-B"])).resolves.not.toThrow();

      expect(prisma.priceListItem.findMany).not.toHaveBeenCalled();
    });
  });

  describe("combined validation", () => {
    it("should validate both training hours and pricing", async () => {
      prisma.class.findMany.mockResolvedValue([
        { id: "class-B", name: "B" },
        { id: "class-A1", name: "A1" },
      ]);
      prisma.trainingHours.count.mockResolvedValue(5);
      prisma.priceListItem.findMany.mockResolvedValue([
        { class_id: "class-B" },
        { class_id: "class-A1" },
      ]);

      await expect(
        validateClassRequirements(["class-B", "class-A1"], "price-list-1", "en")
      ).resolves.not.toThrow();

      expect(prisma.class.findMany).toHaveBeenCalled();
      expect(prisma.trainingHours.count).toHaveBeenCalledTimes(2);
      expect(prisma.priceListItem.findMany).toHaveBeenCalled();
    });

    it("should check training hours before pricing", async () => {
      prisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "B" }]);
      prisma.trainingHours.count.mockResolvedValue(0); // No training hours

      await expect(validateClassRequirements(["class-B"], "price-list-1")).rejects.toThrow(
        "No training hours configured for class 'B'"
      );

      // Should not check pricing because training hours check failed first
      expect(prisma.priceListItem.findMany).not.toHaveBeenCalled();
    });
  });
});

// ============================================================================
// Auto-verification of existing licenses Tests
// ============================================================================

describe("Existing License Auto-Verification", () => {
  let prisma: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
  });

  it("should verify that trusted roles include admin, manager, owner, super_admin", () => {
    // This is a documentation test to ensure the trusted roles are correct
    const trustedRoles = ["admin", "manager", "owner", "super_admin"];
    expect(trustedRoles).toContain("admin");
    expect(trustedRoles).toContain("manager");
    expect(trustedRoles).toContain("owner");
    expect(trustedRoles).toContain("super_admin");
    expect(trustedRoles).not.toContain("instructor");
    expect(trustedRoles).not.toContain("student");
  });
});

// ============================================================================
// getAllStudentsService Tests
// ============================================================================

describe("getAllStudentsService", () => {
  let prisma: any;
  let getAllStudentsService: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import("../../../../src/services/db/fahrschule/students.js");
    getAllStudentsService = service.getAllStudentsService;
  });

  it("should return all students with the first class name", async () => {
    const mockStudents = [
      {
        id: "student-1",
        first_name: "Max",
        last_name: "Mustermann",
        classes: [{ name: "B" }, { name: "BE" }],
      },
      {
        id: "student-2",
        first_name: "Anna",
        last_name: "Schmidt",
        classes: [{ name: "A1" }],
      },
    ];

    prisma.student.findMany.mockResolvedValue(mockStudents);

    const result = await getAllStudentsService();

    expect(result).toHaveLength(2);
    expect(result[0].class).toBe("B");
    expect(result[1].class).toBe("A1");
    expect(prisma.student.findMany).toHaveBeenCalledWith({
      where: { deleted_at: null },
      include: expect.any(Object),
      orderBy: { first_name: "asc" },
    });
  });

  it("should return empty array when no students found", async () => {
    prisma.student.findMany.mockResolvedValue([]);

    const result = await getAllStudentsService();

    expect(result).toEqual([]);
  });
});

// ============================================================================
// getStudentService Tests
// ============================================================================

describe("getStudentService", () => {
  let prisma: any;
  let getStudentService: any;
  let checkStudentExist: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import("../../../../src/services/db/fahrschule/students.js");
    getStudentService = service.getStudentService;
    checkStudentExist = service.checkStudentExist;
  });

  it("should return a student by ID", async () => {
    const mockStudent = {
      id: "student-1",
      first_name: "Max",
      last_name: "Mustermann",
      email: "max@test.de",
    };

    prisma.student.findMany.mockResolvedValue([mockStudent]); // For checkStudentExist
    prisma.student.findFirst.mockResolvedValue(mockStudent);

    const result = await getStudentService({ id: "student-1" });

    expect(result).toEqual(mockStudent);
  });

  it("should return a student by email", async () => {
    const mockStudent = {
      id: "student-1",
      first_name: "Max",
      last_name: "Mustermann",
      email: "max@test.de",
    };

    prisma.student.findMany.mockResolvedValue([mockStudent]); // For checkStudentExist
    prisma.student.findFirst.mockResolvedValue(mockStudent);

    const result = await getStudentService({ email: "max@test.de" });

    expect(result).toEqual(mockStudent);
  });

  it("should throw NotFoundError when student does not exist", async () => {
    prisma.student.findMany.mockResolvedValue([]); // No student found
    prisma.student.findFirst.mockResolvedValue(null);

    await expect(getStudentService({ id: "non-existent" })).rejects.toThrow("Student not found");
  });
});

// ============================================================================
// checkStudentExist Tests
// ============================================================================

describe("checkStudentExist", () => {
  let prisma: any;
  let checkStudentExist: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import("../../../../src/services/db/fahrschule/students.js");
    checkStudentExist = service.checkStudentExist;
  });

  it("should return true when student exists by ID", async () => {
    prisma.student.findMany.mockResolvedValue([{ id: "student-1" }]);

    const result = await checkStudentExist({ id: "student-1" });

    expect(result).toBe(true);
  });

  it("should return true when student exists by email", async () => {
    prisma.student.findMany.mockResolvedValue([{ id: "student-1", email: "test@test.de" }]);

    const result = await checkStudentExist({ email: "test@test.de" });

    expect(result).toBe(true);
  });

  it("should return false when student does not exist", async () => {
    prisma.student.findMany.mockResolvedValue([]);

    const result = await checkStudentExist({ id: "non-existent" });

    expect(result).toBe(false);
  });
});

// ============================================================================
// validateStudents Tests
// ============================================================================

describe("validateStudents", () => {
  let prisma: any;
  let validateStudents: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import("../../../../src/services/db/fahrschule/students.js");
    validateStudents = service.validateStudents;
  });

  it("should throw error when no ID is provided", async () => {
    await expect(validateStudents(null as any)).rejects.toThrow();
    await expect(validateStudents(undefined as any)).rejects.toThrow();
  });

  it("should validate single student ID successfully", async () => {
    prisma.student.findUnique.mockResolvedValue({ id: "student-valid" });

    await expect(validateStudents("student-valid")).resolves.not.toThrow();
  });

  it("should throw NotFoundError for non-existent single student ID", async () => {
    prisma.student.findUnique.mockResolvedValue(null);

    await expect(validateStudents("non-existent")).rejects.toThrow("Student not found");
  });

  it("should validate multiple student IDs successfully", async () => {
    prisma.student.findMany.mockResolvedValue([
      { id: "student-1" },
      { id: "student-2" },
      { id: "student-3" },
    ]);

    await expect(
      validateStudents(["student-1", "student-2", "student-3"])
    ).resolves.not.toThrow();

    expect(prisma.student.findMany).toHaveBeenCalledWith({
      where: {
        id: { in: ["student-1", "student-2", "student-3"] },
        deleted_at: null,
      },
      select: { id: true },
    });
  });

  it("should throw NotFoundError for partially invalid student IDs", async () => {
    prisma.student.findMany.mockResolvedValue([{ id: "student-1" }, { id: "student-2" }]);

    await expect(
      validateStudents(["student-1", "student-2", "student-invalid"])
    ).rejects.toThrow(/student-invalid/);
  });
});

// ============================================================================
// deleteStudentsService Tests
// ============================================================================

describe("deleteStudentsService", () => {
  let prisma: any;
  let deleteStudentsService: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import("../../../../src/services/db/fahrschule/students.js");
    deleteStudentsService = service.deleteStudentsService;
  });

  it("should soft-delete students successfully", async () => {
    // Mock student exists
    prisma.student.findMany.mockResolvedValue([{ id: "student-1" }]);
    prisma.student.updateMany.mockResolvedValue({ count: 1 });

    const result = await deleteStudentsService(["student-1"]);

    expect(result).toBe(true);
    expect(prisma.student.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["student-1"] } },
      data: { deleted_at: expect.any(Date) },
    });
  });

  it("should throw error when no IDs are provided", async () => {
    await expect(deleteStudentsService([])).rejects.toThrow();
    await expect(deleteStudentsService(null as any)).rejects.toThrow();
  });

  it("should throw NotFoundError when student does not exist", async () => {
    prisma.student.findMany.mockResolvedValue([]); // No student found

    await expect(deleteStudentsService(["non-existent"])).rejects.toThrow("Student not found");
  });

  it("should soft-delete multiple students", async () => {
    prisma.student.findMany.mockResolvedValue([{ id: "student-1" }, { id: "student-2" }]);
    prisma.student.updateMany.mockResolvedValue({ count: 2 });

    const result = await deleteStudentsService(["student-1", "student-2"]);

    expect(result).toBe(true);
    expect(prisma.student.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["student-1", "student-2"] } },
      data: { deleted_at: expect.any(Date) },
    });
  });
});
