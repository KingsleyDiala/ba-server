/**
 * Students Service Comprehensive Unit Tests
 *
 * Tests CRUD operations and utilities for students:
 * - getAllStudentsService - Get all students with search and pagination
 * - getStudentService - Get single student by ID or email
 * - createStudentService - Create new student with full onboarding flow
 * - updateStudentService - Update existing student
 * - deleteStudentsService - Soft delete students
 * - checkStudentExist - Check if student exists by ID or email
 * - validateStudents - Validate student IDs exist
 * - validateClassRequirements - Validate training hours and pricing for classes
 * - getStudentInstructorsService - Get instructors assigned to a student
 * - getStudentFormDependenciesService - Get all form dependencies
 * - validateStudentEmailService - Validate email availability and deliverability
 */

import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";
import { StudentStatus, LicenseVerificationStatus } from "@prisma/client";

// Silence console.warn and console.error during tests
const originalWarn = console.warn;
const originalError = console.error;
const originalLog = console.log;

beforeAll(() => {
  console.warn = jest.fn();
  console.error = jest.fn();
  console.log = jest.fn();
});

afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
  console.log = originalLog;
});

// Mock Prisma client
const mockPrisma = {
  student: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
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
  drivingInstructor: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
  },
  account: {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
  },
  studentExistingLicense: {
    createMany: jest.fn(),
  },
  branch: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
  },
  paymentMethod: {
    findMany: jest.fn(),
  },
  tuv: {
    findMany: jest.fn(),
  },
  course: {
    findMany: jest.fn(),
  },
  benefactor: {
    findMany: jest.fn(),
  },
  priceList: {
    findMany: jest.fn(),
  },
  licensePrerequisite: {
    findMany: jest.fn(),
  },
  companySettings: {
    findFirst: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock error classes
class MockBadRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BadRequestError";
  }
}

class MockNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

class MockConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConflictError";
  }
}

jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: MockBadRequestError,
  NotFoundError: MockNotFoundError,
  ConflictError: MockConflictError,
}));

// Mock service translation helper
const mockMessages = {
  custom: (key: string, opts?: Record<string, unknown>) => {
    if (key === "student.no_training_hours_for_class") {
      return `No training hours configured for class '${opts?.className}'`;
    }
    if (key === "student.no_pricing_for_class") {
      return `No pricing configured for class '${opts?.className}'`;
    }
    if (key === "student.email_exists_in_account") {
      return "Email already exists in account";
    }
    if (key === "student.email_exists_in_instructor") {
      return "Email already exists for an instructor";
    }
    if (key === "student.guardian_required_for_minor") {
      return `Guardian information required for minors: ${opts?.fields}`;
    }
    if (key === "student.class_change_not_allowed_via_update") {
      return "Class changes are not allowed through update. Use class assignment endpoints instead.";
    }
    return key;
  },
  validation: {
    alreadyExists: (entity: string) => `${entity} already exists`,
    recordNotFound: (entity: string) => `${entity} not found`,
    idsRequired: (entity: string) => `${entity} IDs are required`,
    idRequired: (entity: string) => `${entity} ID is required`,
    invalidIds: (entity: string, ids: string) => `Invalid ${entity} IDs: ${ids}`,
    emailInvalidFormat: () => "Invalid email format",
    emailAlreadyInUse: () => "Email already in use",
    emailDisposable: () => "Disposable emails not allowed",
    emailUndeliverable: () => "Email appears to be undeliverable",
    emailValid: () => "Email is valid",
    emailAvailableBasic: () => "Email is available",
  },
};

jest.unstable_mockModule("../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: mockMessages,
  createServiceMessages: () => mockMessages,
}));

// Mock aux functions
const mockGenerateUniqueNumericalID = jest.fn(() => "1234567890");
jest.unstable_mockModule("../../../../src/services/db/auxFunctions.js", () => ({
  __esModule: true,
  generateUniqueNumericalID: mockGenerateUniqueNumericalID,
}));

// Mock classes service
const mockValidateClasses = jest.fn();
const mockGetAllClasses = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/fahrschule/classes.js", () => ({
  __esModule: true,
  validateClasses: mockValidateClasses,
  getAllClasses: mockGetAllClasses,
}));

// Mock instructors service
const mockValidateTrainingInstructors = jest.fn();
const mockGetAllInstructors = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/fahrschule/instructors.js", () => ({
  __esModule: true,
  validateTrainingInstructors: mockValidateTrainingInstructors,
  getAllInstructors: mockGetAllInstructors,
}));

// Mock include objects
jest.unstable_mockModule("../../../../src/services/db/fahrschule/include-objects.js", () => ({
  __esModule: true,
  studentInclude: {
    tuvs: true,
    payment_methods: true,
    benefactors: { where: { deleted_at: null } },
    driving_instructors: true,
    classes: true,
    courses: { where: { deleted_at: null } },
    invoices: { where: { deleted_at: null } },
    branch: true,
    image: true,
  },
}));

// Mock file upload service
const mockUploadFileService = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/fahrschule/files-service.js", () => ({
  __esModule: true,
  uploadFileService: mockUploadFileService,
}));

// Mock branches service
const mockGetAllBranches = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/fahrschule/branches.js", () => ({
  __esModule: true,
  getAllBranches: mockGetAllBranches,
}));

// Mock payment methods service
const mockGetAllPaymentMethods = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/fahrschule/paymentMethods.js", () => ({
  __esModule: true,
  getAllPaymentMethods: mockGetAllPaymentMethods,
}));

// Mock tuvs service
const mockGetAllTuvs = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/fahrschule/tuvs.js", () => ({
  __esModule: true,
  getAllTuvs: mockGetAllTuvs,
}));

// Mock courses service
const mockGetAllCourses = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/fahrschule/courses.js", () => ({
  __esModule: true,
  getAllCourses: mockGetAllCourses,
}));

// Mock benefactors service
const mockGetAllBenefactors = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/fahrschule/benefactors.js", () => ({
  __esModule: true,
  getAllBenefactors: mockGetAllBenefactors,
}));

// Mock price lists service
const mockPriceListService = {
  getAll: jest.fn(),
};
jest.unstable_mockModule("../../../../src/services/db/fahrschule/priceLists.js", () => ({
  __esModule: true,
  default: mockPriceListService,
}));

// Mock document service
jest.unstable_mockModule("../../../../src/services/document-service.js", () => ({
  __esModule: true,
  autoGenerateDocumentsForStudentWithData: jest.fn().mockResolvedValue({
    generatedDocuments: [],
    failedDocuments: [],
  }),
}));

// Mock account service
const mockCreateStudentAccountService = jest.fn();
const mockCheckAccountExist = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/auth/account-service.js", () => ({
  __esModule: true,
  createStudentAccountService: mockCreateStudentAccountService,
  checkAccountExist: mockCheckAccountExist,
}));

// Mock registration fee service
const mockAutoBookRegistrationFeesService = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/fahrschule/registrationFeeService.js", () => ({
  __esModule: true,
  autoBookRegistrationFeesService: mockAutoBookRegistrationFeesService,
}));

// Mock registration invoice service
const mockCreateRegistrationInvoiceService = jest.fn();
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/registrationInvoiceService.js",
  () => ({
    __esModule: true,
    createRegistrationInvoiceService: mockCreateRegistrationInvoiceService,
  })
);

// Mock student email service
const mockSendStudentOnboardingEmails = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/fahrschule/studentEmailService.js", () => ({
  __esModule: true,
  sendStudentOnboardingEmails: mockSendStudentOnboardingEmails,
}));

// Mock company settings service
const mockGetCompanySettings = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/fahrschule/companySettings.js", () => ({
  __esModule: true,
  getCompanySettings: mockGetCompanySettings,
}));

// Mock email validation
const mockIsValidEmailFormat = jest.fn();
const mockValidateEmailWithAbstractAPI = jest.fn();
jest.unstable_mockModule("../../../../src/utils/email-validation.js", () => ({
  __esModule: true,
  isValidEmailFormat: mockIsValidEmailFormat,
  validateEmailWithAbstractAPI: mockValidateEmailWithAbstractAPI,
}));

// Mock license application service (dynamic import)
jest.unstable_mockModule("../../../../src/services/db/fahrschule/studentLicenseService.js", () => ({
  __esModule: true,
  autoCreateLicenseApplicationsForClasses: jest.fn().mockResolvedValue({
    created: [],
    errors: [],
  }),
}));

// Mock contact service (dynamic import)
jest.unstable_mockModule("../../../../src/services/db/fahrschule/contact-service.js", () => ({
  __esModule: true,
  autoCreateContactForEntity: jest.fn().mockResolvedValue({}),
}));

// Mock notification service (dynamic import)
jest.unstable_mockModule("../../../../src/services/notification-service.js", () => ({
  __esModule: true,
  createNotification: jest.fn().mockResolvedValue({}),
}));

// Mock notification templates (dynamic import)
jest.unstable_mockModule("../../../../src/utils/notification-templates.js", () => ({
  __esModule: true,
  createDocumentGenerationSuccessNotification: jest.fn().mockReturnValue({}),
  createDocumentGenerationFailureNotification: jest.fn().mockReturnValue({}),
}));

describe("StudentsService", () => {
  let studentsService: typeof import("../../../../src/services/db/fahrschule/students.js");

  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    middle_name: null,
    gender: "male",
    birthday: new Date("2000-01-15"),
    email: "max@example.com",
    telephone: "+49123456789",
    address: "Musterstraße 1",
    city: "Berlin",
    postcode: "10115",
    country: "Germany",
    status: StudentStatus.ACTIVE,
    deleted_at: null,
    branch_id: "branch-1",
    price_list_id: "price-list-1",
    credit_limit: new Decimal(500),
    classes: [{ id: "class-B", name: "B" }],
    tuvs: [],
    payment_methods: [],
    benefactors: [],
    driving_instructors: [],
    courses: [],
    invoices: [],
    branch: { id: "branch-1", name: "Main Branch" },
    image: null,
  };

  const mockCompanySettings = {
    id: "settings-1",
    company_name: "Test Fahrschule",
    default_student_credit_limit: new Decimal(500),
  };

  beforeAll(async () => {
    studentsService = await import("../../../../src/services/db/fahrschule/students.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetCompanySettings.mockResolvedValue(mockCompanySettings);
    mockValidateClasses.mockResolvedValue(undefined);
    mockValidateTrainingInstructors.mockResolvedValue(undefined);
    mockCheckAccountExist.mockResolvedValue(null);
    mockCreateStudentAccountService.mockResolvedValue({ verificationToken: "token-123" });
    mockSendStudentOnboardingEmails.mockResolvedValue(undefined);
  });

  // ===========================================================================
  // getAllStudentsService Tests
  // ===========================================================================
  describe("getAllStudentsService", () => {
    it("should return all non-deleted students with first class name", async () => {
      const mockStudents = [
        { ...mockStudent, classes: [{ name: "B" }, { name: "BE" }] },
        {
          ...mockStudent,
          id: "student-2",
          first_name: "Anna",
          email: "anna@example.com",
          classes: [{ name: "A1" }],
        },
      ];
      mockPrisma.student.findMany.mockResolvedValue(mockStudents);

      const result = await studentsService.getAllStudentsService();

      expect(result).toHaveLength(2);
      expect(result[0].class).toBe("B");
      expect(result[1].class).toBe("A1");
      expect(mockPrisma.student.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: expect.any(Object),
        orderBy: { first_name: "asc" },
      });
    });

    it("should return empty string for class when student has no classes", async () => {
      const studentWithoutClass = { ...mockStudent, classes: [] };
      mockPrisma.student.findMany.mockResolvedValue([studentWithoutClass]);

      const result = await studentsService.getAllStudentsService();

      expect(result[0].class).toBe("");
    });

    it("should return empty array when no students exist", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);

      const result = await studentsService.getAllStudentsService();

      expect(result).toEqual([]);
    });

    it("should apply search filter when provided", async () => {
      mockPrisma.student.findMany.mockResolvedValue([mockStudent]);

      await studentsService.getAllStudentsService({ search: "Max" });

      expect(mockPrisma.student.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
            OR: expect.any(Array),
          }),
        })
      );
    });

    it("should apply limit when provided", async () => {
      mockPrisma.student.findMany.mockResolvedValue([mockStudent]);

      await studentsService.getAllStudentsService({ limit: 10 });

      expect(mockPrisma.student.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 10,
        })
      );
    });

    it("should handle search by full name", async () => {
      mockPrisma.student.findMany.mockResolvedValue([mockStudent]);

      await studentsService.getAllStudentsService({ search: "Max Mustermann" });

      expect(mockPrisma.student.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              expect.objectContaining({
                AND: expect.any(Array),
              }),
            ]),
          }),
        })
      );
    });

    it("should ignore empty search string", async () => {
      mockPrisma.student.findMany.mockResolvedValue([mockStudent]);

      await studentsService.getAllStudentsService({ search: "   " });

      expect(mockPrisma.student.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: expect.any(Object),
        orderBy: { first_name: "asc" },
      });
    });
  });

  // ===========================================================================
  // getStudentService Tests
  // ===========================================================================
  describe("getStudentService", () => {
    it("should return a student by ID", async () => {
      mockPrisma.student.findMany.mockResolvedValue([mockStudent]); // checkStudentExist
      mockPrisma.student.findFirst.mockResolvedValue(mockStudent);

      const result = await studentsService.getStudentService({ id: "student-1" });

      expect(result).toEqual(mockStudent);
    });

    it("should return a student by email", async () => {
      mockPrisma.student.findMany.mockResolvedValue([mockStudent]); // checkStudentExist
      mockPrisma.student.findFirst.mockResolvedValue(mockStudent);

      const result = await studentsService.getStudentService({ email: "max@example.com" });

      expect(result).toEqual(mockStudent);
    });

    it("should throw NotFoundError when student does not exist by ID", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]); // checkStudentExist returns false

      await expect(studentsService.getStudentService({ id: "non-existent" })).rejects.toThrow(
        "Student not found"
      );
    });

    it("should throw NotFoundError when student does not exist by email", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);

      await expect(
        studentsService.getStudentService({ email: "notfound@example.com" })
      ).rejects.toThrow("Student not found");
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        student: {
          findMany: jest.fn().mockResolvedValue([mockStudent]),
          findFirst: jest.fn().mockResolvedValue(mockStudent),
        },
      };

      const result = await studentsService.getStudentService({ id: "student-1" }, mockTx as any);

      expect(result).toEqual(mockStudent);
      expect(mockTx.student.findMany).toHaveBeenCalled();
      expect(mockTx.student.findFirst).toHaveBeenCalled();
    });

    it("should support localized error messages", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);

      await expect(
        studentsService.getStudentService({ id: "non-existent", language: "de" })
      ).rejects.toThrow("Student not found");
    });
  });

  // ===========================================================================
  // checkStudentExist Tests
  // ===========================================================================
  describe("checkStudentExist", () => {
    it("should return true when student exists by ID", async () => {
      mockPrisma.student.findMany.mockResolvedValue([{ id: "student-1" }]);

      const result = await studentsService.checkStudentExist({ id: "student-1" });

      expect(result).toBe(true);
      expect(mockPrisma.student.findMany).toHaveBeenCalledWith({
        where: {
          OR: [{ id: "student-1" }, { email: undefined }],
        },
      });
    });

    it("should return true when student exists by email", async () => {
      mockPrisma.student.findMany.mockResolvedValue([{ id: "student-1", email: "test@test.de" }]);

      const result = await studentsService.checkStudentExist({ email: "test@test.de" });

      expect(result).toBe(true);
    });

    it("should return true when student exists by either ID or email", async () => {
      mockPrisma.student.findMany.mockResolvedValue([{ id: "student-1" }]);

      const result = await studentsService.checkStudentExist({
        id: "student-1",
        email: "test@test.de",
      });

      expect(result).toBe(true);
      expect(mockPrisma.student.findMany).toHaveBeenCalledWith({
        where: {
          OR: [{ id: "student-1" }, { email: "test@test.de" }],
        },
      });
    });

    it("should return false when student does not exist", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);

      const result = await studentsService.checkStudentExist({ id: "non-existent" });

      expect(result).toBe(false);
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        student: {
          findMany: jest.fn().mockResolvedValue([{ id: "student-1" }]),
        },
      };

      const result = await studentsService.checkStudentExist({ id: "student-1" }, mockTx as any);

      expect(result).toBe(true);
      expect(mockTx.student.findMany).toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // validateStudents Tests
  // ===========================================================================
  describe("validateStudents", () => {
    it("should throw BadRequestError when IDs is null", async () => {
      await expect(studentsService.validateStudents(null as any)).rejects.toThrow(/required/i);
    });

    it("should throw BadRequestError when IDs is undefined", async () => {
      await expect(studentsService.validateStudents(undefined as any)).rejects.toThrow(/required/i);
    });

    it("should validate single student ID successfully", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({ id: "student-valid" });

      await expect(studentsService.validateStudents("student-valid")).resolves.not.toThrow();
      expect(mockPrisma.student.findUnique).toHaveBeenCalledWith({
        where: { id: "student-valid" },
      });
    });

    it("should throw NotFoundError for non-existent single student ID", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      await expect(studentsService.validateStudents("non-existent")).rejects.toThrow(
        "Student not found"
      );
    });

    it("should validate multiple student IDs successfully", async () => {
      mockPrisma.student.findMany.mockResolvedValue([
        { id: "student-1" },
        { id: "student-2" },
        { id: "student-3" },
      ]);

      await expect(
        studentsService.validateStudents(["student-1", "student-2", "student-3"])
      ).resolves.not.toThrow();

      expect(mockPrisma.student.findMany).toHaveBeenCalledWith({
        where: {
          id: { in: ["student-1", "student-2", "student-3"] },
          deleted_at: null,
        },
        select: { id: true },
      });
    });

    it("should throw NotFoundError for partially invalid student IDs", async () => {
      mockPrisma.student.findMany.mockResolvedValue([{ id: "student-1" }, { id: "student-2" }]);

      await expect(
        studentsService.validateStudents(["student-1", "student-2", "student-invalid"])
      ).rejects.toThrow(/student-invalid/);
    });

    it("should throw NotFoundError when all IDs are invalid", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);

      await expect(
        studentsService.validateStudents(["invalid-1", "invalid-2"])
      ).rejects.toThrow(/Invalid/);
    });

    it("should support localized error messages", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      await expect(studentsService.validateStudents("non-existent", "de")).rejects.toThrow();
    });
  });

  // ===========================================================================
  // deleteStudentsService Tests
  // ===========================================================================
  describe("deleteStudentsService", () => {
    it("should soft-delete a single student", async () => {
      mockPrisma.student.findMany.mockResolvedValue([{ id: "student-1" }]);
      mockPrisma.student.updateMany.mockResolvedValue({ count: 1 });

      const result = await studentsService.deleteStudentsService(["student-1"]);

      expect(result).toBe(true);
      expect(mockPrisma.student.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["student-1"] } },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should soft-delete multiple students", async () => {
      mockPrisma.student.findMany.mockResolvedValue([{ id: "student-1" }, { id: "student-2" }]);
      mockPrisma.student.updateMany.mockResolvedValue({ count: 2 });

      const result = await studentsService.deleteStudentsService(["student-1", "student-2"]);

      expect(result).toBe(true);
      expect(mockPrisma.student.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["student-1", "student-2"] } },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should throw BadRequestError when IDs array is empty", async () => {
      await expect(studentsService.deleteStudentsService([])).rejects.toThrow(/required/i);
    });

    it("should throw BadRequestError when IDs is null", async () => {
      await expect(studentsService.deleteStudentsService(null as any)).rejects.toThrow(/required/i);
    });

    it("should throw BadRequestError when IDs is undefined", async () => {
      await expect(studentsService.deleteStudentsService(undefined as any)).rejects.toThrow(
        /required/i
      );
    });

    it("should throw NotFoundError when student does not exist", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);

      await expect(studentsService.deleteStudentsService(["non-existent"])).rejects.toThrow(
        "Student not found"
      );
    });

    it("should throw NotFoundError when any student in the list does not exist", async () => {
      // First call for first student - exists
      // Second call for second student - doesn't exist
      mockPrisma.student.findMany
        .mockResolvedValueOnce([{ id: "student-1" }]) // first checkStudentExist
        .mockResolvedValueOnce([]); // second checkStudentExist

      await expect(
        studentsService.deleteStudentsService(["student-1", "non-existent"])
      ).rejects.toThrow("Student not found");
    });

    it("should support localized error messages", async () => {
      await expect(studentsService.deleteStudentsService([], "de")).rejects.toThrow();
    });
  });

  // ===========================================================================
  // validateClassRequirements Tests
  // ===========================================================================
  describe("validateClassRequirements", () => {
    it("should pass when training hours exist for all classes", async () => {
      mockPrisma.class.findMany.mockResolvedValue([
        { id: "class-B", name: "B" },
        { id: "class-A1", name: "A1" },
      ]);
      mockPrisma.trainingHours.count.mockResolvedValue(5);

      await expect(
        studentsService.validateClassRequirements(["class-B", "class-A1"])
      ).resolves.not.toThrow();
    });

    it("should throw error when no training hours for a class", async () => {
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-BE", name: "BE" }]);
      mockPrisma.trainingHours.count.mockResolvedValue(0);

      await expect(studentsService.validateClassRequirements(["class-BE"])).rejects.toThrow(
        "No training hours configured for class 'BE'"
      );
    });

    it("should check training hours for each class individually", async () => {
      mockPrisma.class.findMany.mockResolvedValue([
        { id: "class-B", name: "B" },
        { id: "class-BE", name: "BE" },
      ]);
      mockPrisma.trainingHours.count.mockResolvedValueOnce(5).mockResolvedValueOnce(0);

      await expect(
        studentsService.validateClassRequirements(["class-B", "class-BE"])
      ).rejects.toThrow("No training hours configured for class 'BE'");
    });

    it("should pass when price list items exist for all classes", async () => {
      mockPrisma.class.findMany.mockResolvedValue([
        { id: "class-B", name: "B" },
        { id: "class-A1", name: "A1" },
      ]);
      mockPrisma.trainingHours.count.mockResolvedValue(5);
      mockPrisma.priceListItem.findMany.mockResolvedValue([
        { class_id: "class-B" },
        { class_id: "class-A1" },
      ]);

      await expect(
        studentsService.validateClassRequirements(["class-B", "class-A1"], "price-list-1")
      ).resolves.not.toThrow();
    });

    it("should throw error when no pricing for a class", async () => {
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-BE", name: "BE" }]);
      mockPrisma.trainingHours.count.mockResolvedValue(5);
      mockPrisma.priceListItem.findMany.mockResolvedValue([]);

      await expect(
        studentsService.validateClassRequirements(["class-BE"], "price-list-1")
      ).rejects.toThrow("No pricing configured for class 'BE'");
    });

    it("should not throw for empty class array", async () => {
      await expect(studentsService.validateClassRequirements([])).resolves.not.toThrow();
      expect(mockPrisma.class.findMany).not.toHaveBeenCalled();
    });

    it("should not throw when classIds is undefined", async () => {
      await expect(
        studentsService.validateClassRequirements(undefined as any)
      ).resolves.not.toThrow();
    });

    it("should skip price list validation when priceListId is not provided", async () => {
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "B" }]);
      mockPrisma.trainingHours.count.mockResolvedValue(5);

      await expect(studentsService.validateClassRequirements(["class-B"])).resolves.not.toThrow();

      expect(mockPrisma.priceListItem.findMany).not.toHaveBeenCalled();
    });

    it("should check training hours before pricing", async () => {
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "B" }]);
      mockPrisma.trainingHours.count.mockResolvedValue(0);

      await expect(
        studentsService.validateClassRequirements(["class-B"], "price-list-1")
      ).rejects.toThrow("No training hours configured for class 'B'");

      expect(mockPrisma.priceListItem.findMany).not.toHaveBeenCalled();
    });

    it("should support localized error messages", async () => {
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "B" }]);
      mockPrisma.trainingHours.count.mockResolvedValue(0);

      await expect(
        studentsService.validateClassRequirements(["class-B"], undefined, "de")
      ).rejects.toThrow();
    });
  });

  // ===========================================================================
  // getStudentInstructorsService Tests
  // ===========================================================================
  describe("getStudentInstructorsService", () => {
    it("should return instructors for a student", async () => {
      const mockInstructors = [
        {
          id: "instructor-1",
          first_name: "Hans",
          last_name: "Mueller",
          email: "hans@example.com",
          telephone: "+49123456789",
          status: "ACTIVE",
          classes: [{ id: "class-B", name: "B" }],
          availability: [],
        },
      ];

      mockPrisma.student.findUnique.mockResolvedValue({ id: "student-1" });
      mockPrisma.student.findUnique.mockResolvedValue({
        driving_instructors: mockInstructors,
      });

      const result = await studentsService.getStudentInstructorsService("student-1", {});

      expect(result).toEqual(mockInstructors);
    });

    it("should return empty array when student has no instructors", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({ id: "student-1" });
      mockPrisma.student.findUnique.mockResolvedValue({
        driving_instructors: [],
      });

      const result = await studentsService.getStudentInstructorsService("student-1", {});

      expect(result).toEqual([]);
    });

    it("should return empty array when student is not found", async () => {
      mockPrisma.student.findUnique
        .mockResolvedValueOnce({ id: "student-1" }) // validateStudents
        .mockResolvedValueOnce(null); // actual findUnique

      const result = await studentsService.getStudentInstructorsService("student-1", {});

      expect(result).toEqual([]);
    });

    it("should filter instructors by date range when provided", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({ id: "student-1" });
      mockPrisma.student.findUnique.mockResolvedValue({
        driving_instructors: [],
      });

      await studentsService.getStudentInstructorsService("student-1", {
        start: "2024-01-01T10:00:00Z",
        end: "2024-01-01T11:00:00Z",
      });

      expect(mockPrisma.student.findUnique).toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // getStudentFormDependenciesService Tests
  // ===========================================================================
  describe("getStudentFormDependenciesService", () => {
    it("should return all form dependencies", async () => {
      const mockBranches = [{ id: "branch-1", name: "Main Branch" }];
      const mockClasses = [
        { id: "class-B", name: "B" },
        { id: "class-A1", name: "A1" },
      ];
      const mockPaymentMethods = [{ id: "pm-1", name: "Bank Transfer" }];
      const mockTuvs = [{ id: "tuv-1", name: "TUV Nord" }];
      const mockCourses = [{ id: "course-1", name: "First Aid" }];
      const mockInstructors = [{ id: "instructor-1", first_name: "Hans" }];
      const mockBenefactors = [{ id: "benefactor-1", name: "Company A" }];
      const mockPriceLists = [{ id: "pl-1", name: "Standard" }];
      const mockPrerequisites = [
        {
          id: "prereq-1",
          target_class_id: "class-B",
          required_class_id: null,
          min_age: 18,
          exam_min_age: 17,
          allows_bf17: true,
          min_months_held: null,
          target_class: { id: "class-B", name: "B" },
          required_class: null,
        },
      ];

      mockGetAllBranches.mockResolvedValue(mockBranches);
      mockGetAllClasses.mockResolvedValue(mockClasses);
      mockGetAllPaymentMethods.mockResolvedValue(mockPaymentMethods);
      mockGetAllTuvs.mockResolvedValue(mockTuvs);
      mockGetAllCourses.mockResolvedValue(mockCourses);
      mockGetAllInstructors.mockResolvedValue(mockInstructors);
      mockGetAllBenefactors.mockResolvedValue(mockBenefactors);
      mockPriceListService.getAll.mockResolvedValue(mockPriceLists);
      mockPrisma.licensePrerequisite.findMany.mockResolvedValue(mockPrerequisites);

      const result = await studentsService.getStudentFormDependenciesService();

      expect(result).toHaveProperty("branches", mockBranches);
      expect(result).toHaveProperty("classes", mockClasses);
      expect(result).toHaveProperty("paymentMethods", mockPaymentMethods);
      expect(result).toHaveProperty("tuvs", mockTuvs);
      expect(result).toHaveProperty("trainingCourses", mockCourses);
      expect(result).toHaveProperty("instructors", mockInstructors);
      expect(result).toHaveProperty("benefactors", mockBenefactors);
      expect(result).toHaveProperty("priceLists", mockPriceLists);
      expect(result).toHaveProperty("classPrerequisites");
      expect(result.classPrerequisites).toHaveLength(2);
    });

    it("should include class prerequisites with correct structure", async () => {
      mockGetAllBranches.mockResolvedValue([]);
      mockGetAllClasses.mockResolvedValue([{ id: "class-B", name: "B" }]);
      mockGetAllPaymentMethods.mockResolvedValue([]);
      mockGetAllTuvs.mockResolvedValue([]);
      mockGetAllCourses.mockResolvedValue([]);
      mockGetAllInstructors.mockResolvedValue([]);
      mockGetAllBenefactors.mockResolvedValue([]);
      mockPriceListService.getAll.mockResolvedValue([]);
      mockPrisma.licensePrerequisite.findMany.mockResolvedValue([
        {
          id: "prereq-1",
          target_class_id: "class-B",
          required_class_id: null,
          min_age: 18,
          exam_min_age: 17,
          allows_bf17: true,
          min_months_held: null,
          target_class: { id: "class-B", name: "B" },
          required_class: null,
        },
      ]);

      const result = await studentsService.getStudentFormDependenciesService();

      expect(result.classPrerequisites[0]).toEqual({
        class_id: "class-B",
        class_name: "B",
        min_age: 18,
        exam_min_age: 17,
        allows_bf17: true,
        required_classes: [],
      });
    });

    it("should handle classes with required prerequisites", async () => {
      mockGetAllBranches.mockResolvedValue([]);
      mockGetAllClasses.mockResolvedValue([{ id: "class-BE", name: "BE" }]);
      mockGetAllPaymentMethods.mockResolvedValue([]);
      mockGetAllTuvs.mockResolvedValue([]);
      mockGetAllCourses.mockResolvedValue([]);
      mockGetAllInstructors.mockResolvedValue([]);
      mockGetAllBenefactors.mockResolvedValue([]);
      mockPriceListService.getAll.mockResolvedValue([]);
      mockPrisma.licensePrerequisite.findMany.mockResolvedValue([
        {
          id: "prereq-2",
          target_class_id: "class-BE",
          required_class_id: "class-B",
          min_age: null,
          exam_min_age: null,
          allows_bf17: false,
          min_months_held: 0,
          target_class: { id: "class-BE", name: "BE" },
          required_class: { id: "class-B", name: "B" },
        },
      ]);

      const result = await studentsService.getStudentFormDependenciesService();

      expect(result.classPrerequisites[0].required_classes).toHaveLength(1);
      expect(result.classPrerequisites[0].required_classes[0]).toEqual({
        class_id: "class-B",
        class_name: "B",
        min_months_held: 0,
      });
    });
  });

  // ===========================================================================
  // validateStudentEmailService Tests
  // ===========================================================================
  describe("validateStudentEmailService", () => {
    it("should return invalid when email format is wrong", async () => {
      mockIsValidEmailFormat.mockReturnValue(false);

      const result = await studentsService.validateStudentEmailService("invalid-email");

      expect(result.available).toBe(false);
      expect(result.valid).toBe(false);
      expect(result.details?.format_valid).toBe(false);
    });

    it("should return unavailable when email already exists", async () => {
      mockIsValidEmailFormat.mockReturnValue(true);
      mockPrisma.student.findMany.mockResolvedValue([{ id: "student-1" }]);

      const result = await studentsService.validateStudentEmailService("existing@example.com");

      expect(result.available).toBe(false);
      expect(result.valid).toBe(true);
    });

    it("should return unavailable when email is disposable", async () => {
      mockIsValidEmailFormat.mockReturnValue(true);
      mockPrisma.student.findMany.mockResolvedValue([]);
      mockValidateEmailWithAbstractAPI.mockResolvedValue({
        is_disposable: true,
        is_mx_found: true,
        is_smtp_valid: true,
        deliverability: "DELIVERABLE",
        quality_score: 0.5,
      });

      const result = await studentsService.validateStudentEmailService("temp@tempmail.com");

      expect(result.available).toBe(false);
      expect(result.valid).toBe(false);
      expect(result.details?.is_disposable).toBe(true);
    });

    it("should return warning when email is undeliverable", async () => {
      mockIsValidEmailFormat.mockReturnValue(true);
      mockPrisma.student.findMany.mockResolvedValue([]);
      mockValidateEmailWithAbstractAPI.mockResolvedValue({
        is_disposable: false,
        is_mx_found: false,
        is_smtp_valid: false,
        deliverability: "UNDELIVERABLE",
        quality_score: 0.1,
      });

      const result = await studentsService.validateStudentEmailService("bad@example.com");

      expect(result.available).toBe(true); // Don't block, but warn
      expect(result.valid).toBe(false);
      expect(result.details?.deliverability).toBe("UNDELIVERABLE");
    });

    it("should return valid when email passes all checks", async () => {
      mockIsValidEmailFormat.mockReturnValue(true);
      mockPrisma.student.findMany.mockResolvedValue([]);
      mockValidateEmailWithAbstractAPI.mockResolvedValue({
        is_disposable: false,
        is_mx_found: true,
        is_smtp_valid: true,
        deliverability: "DELIVERABLE",
        quality_score: 0.95,
      });

      const result = await studentsService.validateStudentEmailService("good@example.com");

      expect(result.available).toBe(true);
      expect(result.valid).toBe(true);
      expect(result.details?.format_valid).toBe(true);
      expect(result.details?.is_disposable).toBe(false);
    });

    it("should return basic validation when third-party API fails", async () => {
      mockIsValidEmailFormat.mockReturnValue(true);
      mockPrisma.student.findMany.mockResolvedValue([]);
      mockValidateEmailWithAbstractAPI.mockResolvedValue(null);

      const result = await studentsService.validateStudentEmailService("email@example.com");

      expect(result.available).toBe(true);
      expect(result.valid).toBe(true);
      expect(result.details?.format_valid).toBe(true);
    });

    it("should support localized messages", async () => {
      mockIsValidEmailFormat.mockReturnValue(false);

      const result = await studentsService.validateStudentEmailService("invalid", "de");

      expect(result).toHaveProperty("message");
    });
  });

  // ===========================================================================
  // createStudentService Tests
  // ===========================================================================
  describe("createStudentService", () => {
    const validCreateData = {
      id: "",
      first_name: "Max",
      last_name: "Mustermann",
      gender: "male",
      birthday: "2000-01-15",
      email: "new@example.com",
      telephone: "+49123456789",
      address: "Musterstraße 1",
      city: "Berlin",
      postcode: "10115",
      branch_id: "branch-1",
      price_list_id: "price-list-1",
      classes: ["class-B"],
      instructors: ["instructor-1"],
      tuvs: [],
      payment_methods: [],
      benefactors: [],
      courses: [],
    };

    beforeEach(() => {
      // Setup common mocks for create tests
      mockCheckAccountExist.mockResolvedValue(null);
      mockPrisma.drivingInstructor.findFirst.mockResolvedValue(null);
      mockPrisma.student.findMany.mockResolvedValue([]);
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "B" }]);
      mockPrisma.trainingHours.count.mockResolvedValue(5);
      mockPrisma.trainingHours.findMany.mockResolvedValue([
        {
          id: "th-1",
          class_id: "class-B",
          mandatory_hours: 12,
          type: "DRIVING",
        },
      ]);
      mockPrisma.priceListItem.findMany.mockResolvedValue([{ class_id: "class-B" }]);
      mockPrisma.student.create.mockResolvedValue({
        ...mockStudent,
        ...validCreateData,
        id: "1234567890",
      });
      mockAutoBookRegistrationFeesService.mockResolvedValue({
        transactions: [],
        totalAmount: new Decimal(0),
      });
    });

    it("should throw ConflictError when email exists in account", async () => {
      mockCheckAccountExist.mockResolvedValue({ id: "account-1" });

      await expect(studentsService.createStudentService(validCreateData as any)).rejects.toThrow(
        "Email already exists in account"
      );
    });

    it("should throw ConflictError when email exists for instructor", async () => {
      mockCheckAccountExist.mockResolvedValue(null);
      mockPrisma.drivingInstructor.findFirst.mockResolvedValue({ id: "instructor-1" });

      await expect(studentsService.createStudentService(validCreateData as any)).rejects.toThrow(
        "Email already exists for an instructor"
      );
    });

    it("should throw ConflictError when student with email already exists", async () => {
      mockCheckAccountExist.mockResolvedValue(null);
      mockPrisma.drivingInstructor.findFirst.mockResolvedValue(null);
      mockPrisma.student.findMany.mockResolvedValue([{ id: "existing-student" }]);

      await expect(studentsService.createStudentService(validCreateData as any)).rejects.toThrow(
        /already exists/i
      );
    });

    it("should generate unique student ID", async () => {
      mockPrisma.student.findMany
        .mockResolvedValueOnce([]) // email check
        .mockResolvedValueOnce([]) // id check
        .mockResolvedValueOnce([]); // checkStudentExist in loop

      await studentsService.createStudentService(validCreateData as any);

      expect(mockGenerateUniqueNumericalID).toHaveBeenCalled();
    });

    it("should validate classes before creating student", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);

      await studentsService.createStudentService(validCreateData as any);

      expect(mockValidateClasses).toHaveBeenCalledWith(["class-B"]);
    });

    it("should validate instructors before creating student", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);

      await studentsService.createStudentService(validCreateData as any);

      expect(mockValidateTrainingInstructors).toHaveBeenCalledWith(["instructor-1"]);
    });

    it("should validate class requirements (training hours and pricing)", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);

      await studentsService.createStudentService(validCreateData as any);

      expect(mockPrisma.trainingHours.count).toHaveBeenCalled();
    });

    it("should throw error for minor without guardian information", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);
      // Birthday makes student 10 years old
      const minorData = {
        ...validCreateData,
        birthday: new Date(new Date().getFullYear() - 10, 0, 1).toISOString(),
      };

      await expect(studentsService.createStudentService(minorData as any)).rejects.toThrow(
        /guardian/i
      );
    });

    it("should allow minor with complete guardian information", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);
      const minorData = {
        ...validCreateData,
        birthday: new Date(new Date().getFullYear() - 16, 0, 1).toISOString(),
        guardian_name: "Peter Mustermann",
        guardian_phone: "+49987654321",
        guardian_relationship: "Father",
      };

      mockPrisma.student.create.mockResolvedValue({
        ...mockStudent,
        ...minorData,
        id: "1234567890",
      });

      await expect(studentsService.createStudentService(minorData as any)).resolves.toBeDefined();
    });

    it("should set default credit limit from company settings", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);

      let capturedCreateData: any;
      mockPrisma.student.create.mockImplementation((args: any) => {
        capturedCreateData = args.data;
        return { ...mockStudent, id: "1234567890" };
      });

      await studentsService.createStudentService(validCreateData as any);

      expect(capturedCreateData.credit_limit.toString()).toBe("500");
    });

    it("should set student status to ACTIVE by default", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);

      let capturedCreateData: any;
      mockPrisma.student.create.mockImplementation((args: any) => {
        capturedCreateData = args.data;
        return { ...mockStudent, id: "1234567890" };
      });

      await studentsService.createStudentService(validCreateData as any);

      expect(capturedCreateData.status).toBe(StudentStatus.ACTIVE);
    });

    it("should create training progress for each class", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);

      let capturedCreateData: any;
      mockPrisma.student.create.mockImplementation((args: any) => {
        capturedCreateData = args.data;
        return { ...mockStudent, id: "1234567890" };
      });

      await studentsService.createStudentService(validCreateData as any);

      expect(capturedCreateData.trainings_progress).toBeDefined();
      expect(capturedCreateData.trainings_progress.createMany).toBeDefined();
    });

    it("should create existing licenses when provided", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);
      mockPrisma.account.findUnique.mockResolvedValue(null);

      const dataWithLicenses = {
        ...validCreateData,
        existing_licenses: [
          {
            class_id: "class-A1",
            issue_date: "2023-01-15",
            license_number: "ABC123",
          },
        ],
      };

      mockPrisma.student.create.mockResolvedValue({
        ...mockStudent,
        id: "1234567890",
      });

      await studentsService.createStudentService(dataWithLicenses as any);

      expect(mockPrisma.studentExistingLicense.createMany).toHaveBeenCalled();
    });

    it("should auto-verify licenses when created by trusted role", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);
      mockPrisma.account.findUnique.mockResolvedValue({
        id: "admin-1",
        account_roles: [{ role: { name: "admin" } }],
      });

      const dataWithLicenses = {
        ...validCreateData,
        existing_licenses: [
          {
            class_id: "class-A1",
            issue_date: "2023-01-15",
          },
        ],
        created_by: "admin-1",
      };

      mockPrisma.student.create.mockResolvedValue({
        ...mockStudent,
        id: "1234567890",
      });

      let capturedLicenseData: any;
      mockPrisma.studentExistingLicense.createMany.mockImplementation((args: any) => {
        capturedLicenseData = args.data;
        return { count: 1 };
      });

      await studentsService.createStudentService(dataWithLicenses as any);

      expect(capturedLicenseData[0].status).toBe(LicenseVerificationStatus.VERIFIED);
    });

    it("should create student account for onboarding", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);
      mockPrisma.student.create.mockResolvedValue({
        ...mockStudent,
        id: "1234567890",
      });

      await studentsService.createStudentService(validCreateData as any);

      expect(mockCreateStudentAccountService).toHaveBeenCalledWith({
        email: validCreateData.email,
        entityId: "1234567890",
      });
    });

    it("should send onboarding emails when verification token is generated", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);
      mockPrisma.student.create.mockResolvedValue({
        ...mockStudent,
        id: "1234567890",
      });
      mockCreateStudentAccountService.mockResolvedValue({
        verificationToken: "token-abc",
      });

      await studentsService.createStudentService(validCreateData as any);

      // Wait for async email sending
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(mockSendStudentOnboardingEmails).toHaveBeenCalledWith({
        email: validCreateData.email,
        firstName: validCreateData.first_name,
        verificationToken: "token-abc",
        language: undefined,
      });
    });

    it("should auto-book registration fees when price list is provided", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);
      mockPrisma.student.create.mockResolvedValue({
        ...mockStudent,
        id: "1234567890",
      });
      mockAutoBookRegistrationFeesService.mockResolvedValue({
        transactions: [{ id: "tx-1" }],
        totalAmount: new Decimal(100),
      });

      await studentsService.createStudentService(validCreateData as any);

      expect(mockAutoBookRegistrationFeesService).toHaveBeenCalledWith(
        "1234567890",
        ["class-B"],
        "price-list-1"
      );
    });

    it("should handle image upload when new_image is provided", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);
      mockUploadFileService.mockResolvedValue({
        fileRecord: { id: "file-123" },
      });

      const dataWithImage = {
        ...validCreateData,
        new_image: {
          name: "photo.jpg",
          data: Buffer.from("test"),
          mimetype: "image/jpeg",
          size: 1024,
        },
      };

      let capturedCreateData: any;
      mockPrisma.student.create.mockImplementation((args: any) => {
        capturedCreateData = args.data;
        return { ...mockStudent, id: "1234567890" };
      });

      await studentsService.createStudentService(dataWithImage as any);

      expect(mockUploadFileService).toHaveBeenCalled();
      expect(capturedCreateData.image).toEqual({ connect: { id: "file-123" } });
    });

    it("should support localized messages", async () => {
      mockCheckAccountExist.mockResolvedValue({ id: "account-1" });

      await expect(
        studentsService.createStudentService({ ...validCreateData, language: "de" } as any)
      ).rejects.toThrow();
    });
  });

  // ===========================================================================
  // updateStudentService Tests
  // ===========================================================================
  describe("updateStudentService", () => {
    const updateData = {
      first_name: "Updated",
      last_name: "Name",
    };

    beforeEach(() => {
      mockPrisma.student.findMany.mockResolvedValue([{ id: "student-1" }]);
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.student.update.mockResolvedValue({
        ...mockStudent,
        ...updateData,
      });
    });

    it("should update student successfully", async () => {
      const result = await studentsService.updateStudentService("student-1", updateData);

      expect(result.first_name).toBe("Updated");
      expect(mockPrisma.student.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "student-1" },
        })
      );
    });

    it("should throw NotFoundError when student does not exist", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);

      await expect(
        studentsService.updateStudentService("non-existent", updateData)
      ).rejects.toThrow("Student not found");
    });

    it("should validate classes when provided", async () => {
      // Class changes are not allowed via update
      await expect(
        studentsService.updateStudentService("student-1", {
          ...updateData,
          classes: ["class-B"],
        })
      ).rejects.toThrow(/class.*not allowed/i);
    });

    it("should throw error when classes are provided (not allowed via update)", async () => {
      await expect(
        studentsService.updateStudentService("student-1", {
          ...updateData,
          classes: ["class-B"],
        })
      ).rejects.toThrow(/class.*not allowed/i);
    });

    it("should validate instructors when provided", async () => {
      await studentsService.updateStudentService("student-1", {
        ...updateData,
        driving_instructors: ["instructor-1"],
      });

      expect(mockValidateTrainingInstructors).toHaveBeenCalledWith(["instructor-1"]);
    });

    it("should validate guardian info for minors after update", async () => {
      // Existing student has adult birthday, update changes to minor birthday
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        birthday: new Date("2000-01-15"),
        guardian_name: null,
        guardian_phone: null,
        guardian_relationship: null,
      });

      const minorBirthday = new Date(new Date().getFullYear() - 16, 0, 1);

      await expect(
        studentsService.updateStudentService("student-1", {
          birthday: minorBirthday,
        })
      ).rejects.toThrow(/guardian/i);
    });

    it("should handle image upload when new_image is provided", async () => {
      mockUploadFileService.mockResolvedValue({
        fileRecord: { id: "new-file-123" },
      });

      let capturedUpdateData: any;
      mockPrisma.student.update.mockImplementation((args: any) => {
        capturedUpdateData = args.data;
        return { ...mockStudent, image: { id: "new-file-123" } };
      });

      await studentsService.updateStudentService("student-1", {
        ...updateData,
        new_image: {
          name: "new-photo.jpg",
          data: Buffer.from("test"),
          mimetype: "image/jpeg",
          size: 2048,
        },
      });

      expect(mockUploadFileService).toHaveBeenCalled();
      expect(capturedUpdateData.image).toEqual({ connect: { id: "new-file-123" } });
    });

    it("should update relations using set operation", async () => {
      let capturedUpdateData: any;
      mockPrisma.student.update.mockImplementation((args: any) => {
        capturedUpdateData = args.data;
        return mockStudent;
      });

      await studentsService.updateStudentService("student-1", {
        ...updateData,
        tuvs: ["tuv-1", "tuv-2"],
        payment_methods: ["pm-1"],
      });

      expect(capturedUpdateData.tuvs).toEqual({
        set: [{ id: "tuv-1" }, { id: "tuv-2" }],
      });
      expect(capturedUpdateData.payment_methods).toEqual({
        set: [{ id: "pm-1" }],
      });
    });

    it("should handle empty arrays for relations", async () => {
      let capturedUpdateData: any;
      mockPrisma.student.update.mockImplementation((args: any) => {
        capturedUpdateData = args.data;
        return mockStudent;
      });

      await studentsService.updateStudentService("student-1", {
        ...updateData,
        tuvs: [],
      });

      expect(capturedUpdateData.tuvs).toEqual({ set: [] });
    });

    it("should support localized error messages", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);

      await expect(
        studentsService.updateStudentService("non-existent", { ...updateData, language: "de" })
      ).rejects.toThrow();
    });
  });

  // ===========================================================================
  // Edge Cases and Error Handling
  // ===========================================================================
  describe("Edge Cases", () => {
    describe("calculateIsMinor helper", () => {
      // Testing through createStudentService/updateStudentService since helper is private

      it("should handle null birthday (not a minor)", async () => {
        mockPrisma.student.findMany.mockResolvedValue([]);
        mockPrisma.student.create.mockResolvedValue({
          ...mockStudent,
          birthday: null,
        });

        const dataWithNullBirthday = {
          id: "",
          first_name: "Test",
          last_name: "User",
          gender: "male",
          birthday: null as any,
          email: "test@example.com",
          telephone: "+49123456789",
          address: "Test 1",
          city: "Berlin",
          postcode: "10115",
          branch_id: "branch-1",
          price_list_id: "price-list-1",
          classes: ["class-B"],
          instructors: [],
          tuvs: [],
          payment_methods: [],
          benefactors: [],
          courses: [],
        };

        mockPrisma.trainingHours.count.mockResolvedValue(5);
        mockPrisma.trainingHours.findMany.mockResolvedValue([]);
        mockPrisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "B" }]);
        mockPrisma.priceListItem.findMany.mockResolvedValue([{ class_id: "class-B" }]);

        // Should not throw guardian error for null birthday
        await expect(
          studentsService.createStudentService(dataWithNullBirthday as any)
        ).resolves.toBeDefined();
      });

      it("should correctly identify 17 year old as minor", async () => {
        mockPrisma.student.findMany.mockResolvedValue([]);

        // Calculate a date that makes the person exactly 17
        const today = new Date();
        const seventeenYearsAgo = new Date(
          today.getFullYear() - 17,
          today.getMonth(),
          today.getDate()
        );

        const dataWithMinorBirthday = {
          id: "",
          first_name: "Test",
          last_name: "User",
          gender: "male",
          birthday: seventeenYearsAgo.toISOString(),
          email: "test@example.com",
          telephone: "+49123456789",
          address: "Test 1",
          city: "Berlin",
          postcode: "10115",
          branch_id: "branch-1",
          price_list_id: "price-list-1",
          classes: ["class-B"],
          instructors: [],
          tuvs: [],
          payment_methods: [],
          benefactors: [],
          courses: [],
        };

        // Should throw guardian error
        await expect(
          studentsService.createStudentService(dataWithMinorBirthday as any)
        ).rejects.toThrow(/guardian/i);
      });

      it("should correctly identify 18 year old as adult", async () => {
        mockPrisma.student.findMany.mockResolvedValue([]);

        // Calculate a date that makes the person exactly 18
        const today = new Date();
        const eighteenYearsAgo = new Date(
          today.getFullYear() - 18,
          today.getMonth(),
          today.getDate()
        );

        const dataWithAdultBirthday = {
          id: "",
          first_name: "Test",
          last_name: "User",
          gender: "male",
          birthday: eighteenYearsAgo.toISOString(),
          email: "test@example.com",
          telephone: "+49123456789",
          address: "Test 1",
          city: "Berlin",
          postcode: "10115",
          branch_id: "branch-1",
          price_list_id: "price-list-1",
          classes: ["class-B"],
          instructors: [],
          tuvs: [],
          payment_methods: [],
          benefactors: [],
          courses: [],
        };

        mockPrisma.trainingHours.count.mockResolvedValue(5);
        mockPrisma.trainingHours.findMany.mockResolvedValue([]);
        mockPrisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "B" }]);
        mockPrisma.priceListItem.findMany.mockResolvedValue([{ class_id: "class-B" }]);
        mockPrisma.student.create.mockResolvedValue({
          ...mockStudent,
          birthday: eighteenYearsAgo,
        });

        // Should not throw guardian error
        await expect(
          studentsService.createStudentService(dataWithAdultBirthday as any)
        ).resolves.toBeDefined();
      });
    });

    describe("ID Generation", () => {
      it("should regenerate ID when first generated ID already exists", async () => {
        mockPrisma.student.findMany
          .mockResolvedValueOnce([]) // Email check
          .mockResolvedValueOnce([{ id: "1234567890" }]) // First ID exists
          .mockResolvedValueOnce([]); // Second ID doesn't exist

        mockGenerateUniqueNumericalID.mockReturnValueOnce("1234567890").mockReturnValueOnce("0987654321");

        const validData = {
          id: "",
          first_name: "Test",
          last_name: "User",
          gender: "male",
          birthday: "2000-01-15",
          email: "test@example.com",
          telephone: "+49123456789",
          address: "Test 1",
          city: "Berlin",
          postcode: "10115",
          branch_id: "branch-1",
          price_list_id: "price-list-1",
          classes: ["class-B"],
          instructors: [],
          tuvs: [],
          payment_methods: [],
          benefactors: [],
          courses: [],
        };

        mockPrisma.trainingHours.count.mockResolvedValue(5);
        mockPrisma.trainingHours.findMany.mockResolvedValue([]);
        mockPrisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "B" }]);
        mockPrisma.priceListItem.findMany.mockResolvedValue([{ class_id: "class-B" }]);
        mockPrisma.student.create.mockResolvedValue({
          ...mockStudent,
          id: "0987654321",
        });

        await studentsService.createStudentService(validData as any);

        expect(mockGenerateUniqueNumericalID.mock.calls.length).toBeGreaterThanOrEqual(2);
      });
    });

    describe("Soft Delete Behavior", () => {
      it("should only return non-deleted students in getAllStudentsService", async () => {
        mockPrisma.student.findMany.mockResolvedValue([mockStudent]);

        await studentsService.getAllStudentsService();

        expect(mockPrisma.student.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              deleted_at: null,
            }),
          })
        );
      });

      it("should only return non-deleted students in getStudentService", async () => {
        mockPrisma.student.findMany.mockResolvedValue([mockStudent]);
        mockPrisma.student.findFirst.mockResolvedValue(mockStudent);

        await studentsService.getStudentService({ id: "student-1" });

        expect(mockPrisma.student.findFirst).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              deleted_at: null,
            }),
          })
        );
      });

      it("should validate only non-deleted students in validateStudents", async () => {
        mockPrisma.student.findMany.mockResolvedValue([{ id: "student-1" }]);

        await studentsService.validateStudents(["student-1"]);

        expect(mockPrisma.student.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              deleted_at: null,
            }),
          })
        );
      });
    });

    describe("Transaction Support", () => {
      it("should use provided transaction client in checkStudentExist", async () => {
        const mockTx = {
          student: {
            findMany: jest.fn().mockResolvedValue([{ id: "student-1" }]),
          },
        };

        await studentsService.checkStudentExist({ id: "student-1" }, mockTx as any);

        expect(mockTx.student.findMany).toHaveBeenCalled();
        expect(mockPrisma.student.findMany).not.toHaveBeenCalled();
      });

      it("should use provided transaction client in getStudentService", async () => {
        const mockTx = {
          student: {
            findMany: jest.fn().mockResolvedValue([mockStudent]),
            findFirst: jest.fn().mockResolvedValue(mockStudent),
          },
        };

        await studentsService.getStudentService({ id: "student-1" }, mockTx as any);

        expect(mockTx.student.findMany).toHaveBeenCalled();
        expect(mockTx.student.findFirst).toHaveBeenCalled();
      });
    });
  });
});
