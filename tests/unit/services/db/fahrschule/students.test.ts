import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { appErrorMock } from "../../../../helpers/app-error.mock.js";
import { StudentStatus, LicenseVerificationStatus } from "@prisma/client";

// Mock app errors
jest.unstable_mockModule("@/middleware/appError.js", () => appErrorMock);

// Mock ID generator
const mockGenerateUniqueNumericalID = jest.fn();
jest.unstable_mockModule("../../../../../src/services/db/auxFunctions.js", () => ({
  __esModule: true,
  generateUniqueNumericalID: mockGenerateUniqueNumericalID,
}));

// Mock service translation helper
jest.unstable_mockModule("@/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      idRequired: (entity: string) => `${entity} ID is required`,
      idsRequired: (entity: string) => `${entity} IDs are required`,
      recordNotFound: (entity: string) => `${entity} not found`,
      invalidIds: (entity: string, ids: string) => `Invalid ${entity} IDs: ${ids}`,
      alreadyExists: (entity: string) => `${entity} already exists`,
      emailInvalidFormat: () => "Invalid email format",
      emailAlreadyInUse: () => "Email already in use",
      emailDisposable: () => "Disposable emails not allowed",
      emailUndeliverable: () => "Email appears to be undeliverable",
      emailValid: () => "Email is valid",
      emailAvailableBasic: () => "Email is available",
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
    custom: (key: string, params?: Record<string, string>) => {
      const messages: Record<string, string> = {
        "student.email_exists_in_account": "Email already exists in account",
        "student.email_exists_in_instructor": "Email already exists for an instructor",
        "student.guardian_required_for_minor": `Guardian info required for minors: ${params?.fields}`,
        "student.no_training_hours_for_class": `No training hours for class ${params?.className}`,
        "student.no_pricing_for_class": `No pricing for class ${params?.className}`,
        "student.class_change_not_allowed_via_update":
          "Class changes not allowed via update endpoint",
      };
      return messages[key] || key;
    },
  },
  createServiceMessages: () => ({
    validation: {
      idRequired: (entity: string) => `${entity} ID is required`,
      idsRequired: (entity: string) => `${entity} IDs are required`,
      recordNotFound: (entity: string) => `${entity} not found`,
      invalidIds: (entity: string, ids: string) => `Invalid ${entity} IDs: ${ids}`,
      alreadyExists: (entity: string) => `${entity} already exists`,
      emailInvalidFormat: () => "Invalid email format",
      emailAlreadyInUse: () => "Email already in use",
      emailDisposable: () => "Disposable emails not allowed",
      emailUndeliverable: () => "Email appears to be undeliverable",
      emailValid: () => "Email is valid",
      emailAvailableBasic: () => "Email is available",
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
    custom: (key: string, params?: Record<string, string>) => {
      const messages: Record<string, string> = {
        "student.email_exists_in_account": "Email already exists in account",
        "student.email_exists_in_instructor": "Email already exists for an instructor",
        "student.guardian_required_for_minor": `Guardian info required for minors: ${params?.fields}`,
        "student.no_training_hours_for_class": `No training hours for class ${params?.className}`,
        "student.no_pricing_for_class": `No pricing for class ${params?.className}`,
        "student.class_change_not_allowed_via_update":
          "Class changes not allowed via update endpoint",
      };
      return messages[key] || key;
    },
  }),
}));

// Mock dependent services
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/classes.js", () => ({
  __esModule: true,
  validateClasses: jest.fn().mockResolvedValue(true),
  getAllClasses: jest.fn().mockResolvedValue([]),
}));

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/instructors.js", () => ({
  __esModule: true,
  validateTrainingInstructors: jest.fn().mockResolvedValue(true),
  getAllInstructors: jest.fn().mockResolvedValue([]),
}));

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/include-objects.js", () => ({
  __esModule: true,
  studentInclude: {
    branch: true,
    classes: true,
    driving_instructors: true,
    image: true,
  },
}));

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/files-service.js", () => ({
  __esModule: true,
  uploadFileService: jest.fn().mockResolvedValue({ fileRecord: { id: "file-123" } }),
}));

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/branches.js", () => ({
  __esModule: true,
  getAllBranches: jest.fn().mockResolvedValue([]),
}));

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/paymentMethods.js", () => ({
  __esModule: true,
  getAllPaymentMethods: jest.fn().mockResolvedValue([]),
}));

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/tuvs.js", () => ({
  __esModule: true,
  getAllTuvs: jest.fn().mockResolvedValue([]),
}));

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/courses.js", () => ({
  __esModule: true,
  getAllCourses: jest.fn().mockResolvedValue([]),
}));

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/benefactors.js", () => ({
  __esModule: true,
  getAllBenefactors: jest.fn().mockResolvedValue([]),
}));

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/priceLists.js", () => ({
  __esModule: true,
  default: { getAll: jest.fn().mockResolvedValue([]) },
}));

jest.unstable_mockModule("../../../../../src/services/document-service.js", () => ({
  __esModule: true,
  autoGenerateDocumentsForStudentWithData: jest.fn().mockResolvedValue({
    generatedDocuments: [],
    failedDocuments: [],
  }),
}));

jest.unstable_mockModule("../../../../../src/services/db/auth/account-service.js", () => ({
  __esModule: true,
  createStudentAccountService: jest.fn().mockResolvedValue({ verificationToken: "token-123" }),
  checkAccountExist: jest.fn().mockResolvedValue(null),
}));

jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/registrationFeeService.js",
  () => ({
    __esModule: true,
    autoBookRegistrationFeesService: jest.fn().mockResolvedValue({
      transactions: [],
      totalAmount: { toString: () => "0" },
    }),
  })
);

jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/registrationInvoiceService.js",
  () => ({
    __esModule: true,
    createRegistrationInvoiceService: jest.fn().mockResolvedValue({
      invoice: { invoice_number_formatted: "INV-001" },
    }),
  })
);

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/studentEmailService.js", () => ({
  __esModule: true,
  sendStudentOnboardingEmails: jest.fn().mockResolvedValue(undefined),
}));

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/companySettings.js", () => ({
  __esModule: true,
  getCompanySettings: jest.fn().mockResolvedValue({ default_student_credit_limit: 500 }),
}));

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/studentLicenseService.js", () => ({
  __esModule: true,
  autoCreateLicenseApplicationsForClasses: jest.fn().mockResolvedValue({
    applications: [],
    errors: [],
  }),
}));

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/contact-service.js", () => ({
  __esModule: true,
  autoCreateContactForEntity: jest.fn().mockResolvedValue({}),
}));

jest.unstable_mockModule("@/services/notification-service.js", () => ({
  __esModule: true,
  createNotification: jest.fn().mockResolvedValue({}),
  fireWebPushIfEnabled: jest.fn().mockResolvedValue(undefined),
}));

jest.unstable_mockModule("@/utils/notification-templates.js", () => ({
  __esModule: true,
  createDocumentGenerationSuccessNotification: jest.fn(),
  createDocumentGenerationFailureNotification: jest.fn(),
}));

jest.unstable_mockModule("@/utils/email-validation.js", () => ({
  __esModule: true,
  isValidEmailFormat: jest.fn().mockReturnValue(true),
  validateEmailWithAbstractAPI: jest.fn().mockResolvedValue(null),
}));

// Mock prisma
const mockPrisma = {
  student: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
  drivingInstructor: {
    findFirst: jest.fn(),
  },
  trainingHours: {
    findMany: jest.fn(),
    count: jest.fn(),
  },
  priceListItem: {
    findMany: jest.fn(),
  },
  class: {
    findMany: jest.fn(),
  },
  account: {
    findUnique: jest.fn(),
  },
  studentExistingLicense: {
    createMany: jest.fn(),
  },
  licensePrerequisite: {
    findMany: jest.fn(),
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
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

describe("Student Service", () => {
  let getAllStudentsService: typeof import("../../../../../src/services/db/fahrschule/students.js").getAllStudentsService;
  let getStudentService: typeof import("../../../../../src/services/db/fahrschule/students.js").getStudentService;
  let createStudentService: typeof import("../../../../../src/services/db/fahrschule/students.js").createStudentService;
  let updateStudentService: typeof import("../../../../../src/services/db/fahrschule/students.js").updateStudentService;
  let deleteStudentsService: typeof import("../../../../../src/services/db/fahrschule/students.js").deleteStudentsService;
  let checkStudentExist: typeof import("../../../../../src/services/db/fahrschule/students.js").checkStudentExist;
  let validateStudents: typeof import("../../../../../src/services/db/fahrschule/students.js").validateStudents;
  let validateClassRequirements: typeof import("../../../../../src/services/db/fahrschule/students.js").validateClassRequirements;
  let getStudentFormDependenciesService: typeof import("../../../../../src/services/db/fahrschule/students.js").getStudentFormDependenciesService;
  let validateStudentEmailService: typeof import("../../../../../src/services/db/fahrschule/students.js").validateStudentEmailService;

  const mockStudent = {
    id: "1234567890",
    first_name: "Max",
    last_name: "Mustermann",
    email: "max@test.de",
    telephone: "+49 123 456789",
    address: "Hauptstraße 1",
    city: "Berlin",
    postcode: "10115",
    country: "Germany",
    gender: "male",
    birthday: new Date("2000-01-15"),
    status: StudentStatus.ACTIVE,
    branch_id: "branch-123",
    price_list_id: "price-list-123",
    deleted_at: null,
    created_at: new Date(),
    updated_at: new Date(),
    classes: [{ id: "class-B", name: "Klasse B" }],
    branch: { id: "branch-123", name: "Berlin Branch" },
    driving_instructors: [],
    image: null,
  };

  beforeAll(async () => {
    const module = await import("../../../../../src/services/db/fahrschule/students.js");
    getAllStudentsService = module.getAllStudentsService;
    getStudentService = module.getStudentService;
    createStudentService = module.createStudentService;
    updateStudentService = module.updateStudentService;
    deleteStudentsService = module.deleteStudentsService;
    checkStudentExist = module.checkStudentExist;
    validateStudents = module.validateStudents;
    validateClassRequirements = module.validateClassRequirements;
    getStudentFormDependenciesService = module.getStudentFormDependenciesService;
    validateStudentEmailService = module.validateStudentEmailService;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockGenerateUniqueNumericalID.mockReturnValue("1234567890");
  });

  describe("getAllStudentsService", () => {
    it("should return all non-deleted students ordered by first_name", async () => {
      const mockStudents = [mockStudent, { ...mockStudent, id: "0987654321", first_name: "Anna" }];
      mockPrisma.student.findMany.mockResolvedValue(mockStudents);

      const result = await getAllStudentsService();

      expect(result).toHaveLength(2);
      expect(mockPrisma.student.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { deleted_at: null },
          orderBy: { first_name: "asc" },
        })
      );
    });

    it("should filter students by search term", async () => {
      mockPrisma.student.findMany.mockResolvedValue([mockStudent]);

      await getAllStudentsService({ search: "Max" });

      expect(mockPrisma.student.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
            OR: expect.any(Array),
          }),
        })
      );
    });

    it("should limit results when limit is provided", async () => {
      mockPrisma.student.findMany.mockResolvedValue([mockStudent]);

      await getAllStudentsService({ limit: 10 });

      expect(mockPrisma.student.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 10,
        })
      );
    });

    it("should add class name to returned students", async () => {
      mockPrisma.student.findMany.mockResolvedValue([mockStudent]);

      const result = await getAllStudentsService();

      expect(result[0].class).toBe("Klasse B");
    });

    it("should handle students with no classes", async () => {
      mockPrisma.student.findMany.mockResolvedValue([{ ...mockStudent, classes: [] }]);

      const result = await getAllStudentsService();

      expect(result[0].class).toBe("");
    });
  });

  describe("getStudentService", () => {
    it("should return a student by ID", async () => {
      mockPrisma.student.findMany.mockResolvedValue([mockStudent]); // for checkStudentExist
      mockPrisma.student.findFirst.mockResolvedValue(mockStudent);

      const result = await getStudentService({ id: "1234567890" });

      expect(result).toEqual(mockStudent);
    });

    it("should return a student by email", async () => {
      mockPrisma.student.findMany.mockResolvedValue([mockStudent]);
      mockPrisma.student.findFirst.mockResolvedValue(mockStudent);

      const result = await getStudentService({ email: "max@test.de" });

      expect(result).toEqual(mockStudent);
    });

    it("should throw NotFoundError when student does not exist", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);
      mockPrisma.student.findFirst.mockResolvedValue(null);

      await expect(getStudentService({ id: "non-existent" })).rejects.toThrow(
        appErrorMock.NotFoundError
      );
    });
  });

  describe("checkStudentExist", () => {
    it("should return true when student exists by ID", async () => {
      mockPrisma.student.findMany.mockResolvedValue([mockStudent]);

      const result = await checkStudentExist({ id: "1234567890" });

      expect(result).toBe(true);
    });

    it("should return true when student exists by email", async () => {
      mockPrisma.student.findMany.mockResolvedValue([mockStudent]);

      const result = await checkStudentExist({ email: "max@test.de" });

      expect(result).toBe(true);
    });

    it("should return false when student does not exist", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);

      const result = await checkStudentExist({ id: "non-existent" });

      expect(result).toBe(false);
    });
  });

  describe("validateStudents", () => {
    it("should throw BadRequestError when ids is undefined", async () => {
      await expect(validateStudents(undefined as any)).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should validate single student ID", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

      await expect(validateStudents("1234567890")).resolves.not.toThrow();
    });

    it("should throw NotFoundError for invalid single ID", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      await expect(validateStudents("invalid-id")).rejects.toThrow(appErrorMock.NotFoundError);
    });

    it("should validate array of student IDs", async () => {
      mockPrisma.student.findMany.mockResolvedValue([
        { id: "student-1" },
        { id: "student-2" },
      ]);

      await expect(validateStudents(["student-1", "student-2"])).resolves.not.toThrow();
    });

    it("should throw NotFoundError when some IDs in array are invalid", async () => {
      mockPrisma.student.findMany.mockResolvedValue([{ id: "student-1" }]);

      await expect(validateStudents(["student-1", "student-2", "student-3"])).rejects.toThrow(
        appErrorMock.NotFoundError
      );
    });
  });

  describe("validateClassRequirements", () => {
    it("should pass when training hours exist for all classes", async () => {
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "Klasse B" }]);
      mockPrisma.trainingHours.count.mockResolvedValue(5);

      await expect(validateClassRequirements(["class-B"])).resolves.not.toThrow();
    });

    it("should throw BadRequestError when training hours are missing", async () => {
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "Klasse B" }]);
      mockPrisma.trainingHours.count.mockResolvedValue(0);

      await expect(validateClassRequirements(["class-B"])).rejects.toThrow(
        appErrorMock.BadRequestError
      );
    });

    it("should validate price list items when priceListId is provided", async () => {
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "Klasse B" }]);
      mockPrisma.trainingHours.count.mockResolvedValue(5);
      mockPrisma.priceListItem.findMany.mockResolvedValue([{ class_id: "class-B" }]);

      await expect(validateClassRequirements(["class-B"], "price-list-123")).resolves.not.toThrow();
    });

    it("should throw BadRequestError when pricing is missing for a class", async () => {
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "Klasse B" }]);
      mockPrisma.trainingHours.count.mockResolvedValue(5);
      mockPrisma.priceListItem.findMany.mockResolvedValue([]); // No pricing

      await expect(validateClassRequirements(["class-B"], "price-list-123")).rejects.toThrow(
        appErrorMock.BadRequestError
      );
    });

    it("should skip validation when classIds is empty", async () => {
      await expect(validateClassRequirements([])).resolves.not.toThrow();
      expect(mockPrisma.trainingHours.count).not.toHaveBeenCalled();
    });
  });

  describe("deleteStudentsService", () => {
    it("should soft delete multiple students", async () => {
      mockPrisma.student.findMany.mockResolvedValue([
        { id: "student-1" },
        { id: "student-2" },
      ]);
      mockPrisma.student.updateMany.mockResolvedValue({ count: 2 });

      const result = await deleteStudentsService(["student-1", "student-2"]);

      expect(result).toBe(true);
      expect(mockPrisma.student.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["student-1", "student-2"] } },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should throw BadRequestError when ids array is empty", async () => {
      await expect(deleteStudentsService([])).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw BadRequestError when ids is null", async () => {
      await expect(deleteStudentsService(null as any)).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw NotFoundError when a student does not exist", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);

      await expect(deleteStudentsService(["non-existent"])).rejects.toThrow(
        appErrorMock.NotFoundError
      );
    });

    it("should prevent deletion when student has unpaid invoices", async () => {
      mockPrisma.student.findMany.mockResolvedValue([{ id: "student-1" }]);
      mockPrisma.trainingInvoice.count.mockResolvedValue(2); // 2 unpaid invoices

      await expect(deleteStudentsService(["student-1"])).rejects.toThrow(
        appErrorMock.BadRequestError
      );
    });

    it("should prevent deletion when student has future appointments", async () => {
      mockPrisma.student.findMany.mockResolvedValue([{ id: "student-1" }]);
      mockPrisma.trainingInvoice.count.mockResolvedValue(0);
      mockPrisma.trainingAppointment.count.mockResolvedValue(3); // 3 future appointments

      await expect(deleteStudentsService(["student-1"])).rejects.toThrow(
        appErrorMock.BadRequestError
      );
    });

    it("should prevent deletion when student has signed attendances", async () => {
      mockPrisma.student.findMany.mockResolvedValue([{ id: "student-1" }]);
      mockPrisma.trainingInvoice.count.mockResolvedValue(0);
      mockPrisma.trainingAppointment.count.mockResolvedValue(0);
      mockPrisma.lesson.count.mockResolvedValue(5); // 5 signed attendances

      await expect(deleteStudentsService(["student-1"])).rejects.toThrow(
        appErrorMock.BadRequestError
      );
    });

    it("should prevent deletion when student has pending booking requests", async () => {
      mockPrisma.student.findMany.mockResolvedValue([{ id: "student-1" }]);
      mockPrisma.trainingInvoice.count.mockResolvedValue(0);
      mockPrisma.trainingAppointment.count.mockResolvedValue(0);
      mockPrisma.lesson.count.mockResolvedValue(0);
      mockPrisma.bookingRequest.count.mockResolvedValue(2); // 2 pending requests

      await expect(deleteStudentsService(["student-1"])).rejects.toThrow(
        appErrorMock.BadRequestError
      );
    });
  });

  describe("getStudentFormDependenciesService", () => {
    it("should return all form dependencies in parallel", async () => {
      // Mock all the service calls
      mockPrisma.licensePrerequisite.findMany.mockResolvedValue([]);

      const result = await getStudentFormDependenciesService();

      expect(result).toHaveProperty("branches");
      expect(result).toHaveProperty("classes");
      expect(result).toHaveProperty("paymentMethods");
      expect(result).toHaveProperty("tuvs");
      expect(result).toHaveProperty("trainingCourses");
      expect(result).toHaveProperty("instructors");
      expect(result).toHaveProperty("benefactors");
      expect(result).toHaveProperty("priceLists");
      expect(result).toHaveProperty("classPrerequisites");
    });
  });

  describe("validateStudentEmailService", () => {
    let isValidEmailFormat: jest.Mock;
    let validateEmailWithAbstractAPI: jest.Mock;

    beforeEach(async () => {
      const emailModule = await import("@/utils/email-validation.js");
      isValidEmailFormat = emailModule.isValidEmailFormat as jest.Mock;
      validateEmailWithAbstractAPI = emailModule.validateEmailWithAbstractAPI as jest.Mock;
    });

    it("should return invalid for malformed email", async () => {
      isValidEmailFormat.mockReturnValue(false);

      const result = await validateStudentEmailService("invalid-email");

      expect(result.valid).toBe(false);
      expect(result.available).toBe(false);
    });

    it("should return unavailable when email exists in database", async () => {
      isValidEmailFormat.mockReturnValue(true);
      mockPrisma.student.findMany.mockResolvedValue([mockStudent]);

      const result = await validateStudentEmailService("max@test.de");

      expect(result.available).toBe(false);
      expect(result.valid).toBe(true);
    });

    it("should return valid and available for new email", async () => {
      isValidEmailFormat.mockReturnValue(true);
      mockPrisma.student.findMany.mockResolvedValue([]);
      validateEmailWithAbstractAPI.mockResolvedValue(null);

      const result = await validateStudentEmailService("new@test.de");

      expect(result.available).toBe(true);
      expect(result.valid).toBe(true);
    });

    it("should reject disposable emails", async () => {
      isValidEmailFormat.mockReturnValue(true);
      mockPrisma.student.findMany.mockResolvedValue([]);
      validateEmailWithAbstractAPI.mockResolvedValue({
        is_disposable: true,
        is_mx_found: true,
        is_smtp_valid: true,
        deliverability: "DELIVERABLE",
        quality_score: 0.5,
      });

      const result = await validateStudentEmailService("temp@disposable.com");

      expect(result.valid).toBe(false);
      expect(result.details?.is_disposable).toBe(true);
    });

    it("should warn about undeliverable emails", async () => {
      isValidEmailFormat.mockReturnValue(true);
      mockPrisma.student.findMany.mockResolvedValue([]);
      validateEmailWithAbstractAPI.mockResolvedValue({
        is_disposable: false,
        is_mx_found: false,
        is_smtp_valid: false,
        deliverability: "UNDELIVERABLE",
        quality_score: 0.1,
      });

      const result = await validateStudentEmailService("bounce@invalid.com");

      expect(result.available).toBe(true); // Don't block
      expect(result.valid).toBe(false); // But warn
      expect(result.details?.deliverability).toBe("UNDELIVERABLE");
    });
  });

  describe("German Driving School Regulations (FeV)", () => {
    describe("Minor Student Guardian Requirements", () => {
      it("should require guardian info for students under 18", async () => {
        // Create a minor (16 years old)
        const minorBirthday = new Date();
        minorBirthday.setFullYear(minorBirthday.getFullYear() - 16);

        // Mock all the required setup
        const { checkAccountExist } = await import(
          "../../../../../src/services/db/auth/account-service.js"
        );
        (checkAccountExist as jest.Mock).mockResolvedValue(null);
        mockPrisma.drivingInstructor.findFirst.mockResolvedValue(null);
        mockPrisma.student.findMany.mockResolvedValue([]);

        const createData = {
          id: "",
          first_name: "Minor",
          last_name: "Student",
          email: "minor@test.de",
          telephone: "+49 123 456789",
          address: "Street 1",
          city: "Berlin",
          postcode: "10115",
          gender: "male",
          birthday: minorBirthday.toISOString(),
          branch_id: "branch-123",
          price_list_id: "price-list-123",
          classes: ["class-B"],
          instructors: ["instructor-1"],
          payment_methods: [],
          benefactors: [],
          tuvs: [],
          // Missing guardian info - should fail
        };

        await expect(createStudentService(createData as any)).rejects.toThrow(
          appErrorMock.BadRequestError
        );
      });

      it("should allow adult students without guardian info", async () => {
        // Create an adult (25 years old)
        const adultBirthday = new Date();
        adultBirthday.setFullYear(adultBirthday.getFullYear() - 25);

        // Mock all the required setup
        const { checkAccountExist } = await import(
          "../../../../../src/services/db/auth/account-service.js"
        );
        (checkAccountExist as jest.Mock).mockResolvedValue(null);
        mockPrisma.drivingInstructor.findFirst.mockResolvedValue(null);
        mockPrisma.student.findMany.mockResolvedValue([]);
        mockPrisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "Klasse B" }]);
        mockPrisma.trainingHours.count.mockResolvedValue(5);
        mockPrisma.priceListItem.findMany.mockResolvedValue([{ class_id: "class-B" }]);
        mockPrisma.trainingHours.findMany.mockResolvedValue([
          { id: "th-1", class_id: "class-B", mandatory_hours: 12, type: "THEORY" },
        ]);
        mockPrisma.student.create.mockResolvedValue({
          ...mockStudent,
          birthday: adultBirthday,
        });

        const createData = {
          id: "",
          first_name: "Adult",
          last_name: "Student",
          email: "adult@test.de",
          telephone: "+49 123 456789",
          address: "Street 1",
          city: "Berlin",
          postcode: "10115",
          gender: "male",
          birthday: adultBirthday.toISOString(),
          branch_id: "branch-123",
          price_list_id: "price-list-123",
          classes: ["class-B"],
          instructors: ["instructor-1"],
          payment_methods: [],
          benefactors: [],
          tuvs: [],
          // No guardian info - should pass for adults
        };

        await expect(createStudentService(createData as any)).resolves.toBeDefined();
      });
    });

    describe("Email Uniqueness Across Entities", () => {
      it("should reject email that exists in Account table", async () => {
        const { checkAccountExist } = await import(
          "../../../../../src/services/db/auth/account-service.js"
        );
        (checkAccountExist as jest.Mock).mockResolvedValue({ id: "account-123" });

        const createData = {
          id: "",
          first_name: "Test",
          last_name: "Student",
          email: "existing@account.de",
          birthday: "2000-01-15",
        };

        await expect(createStudentService(createData as any)).rejects.toThrow(
          appErrorMock.ConflictError
        );
      });

      it("should reject email that exists for an instructor", async () => {
        const { checkAccountExist } = await import(
          "../../../../../src/services/db/auth/account-service.js"
        );
        (checkAccountExist as jest.Mock).mockResolvedValue(null);
        mockPrisma.drivingInstructor.findFirst.mockResolvedValue({ id: "instructor-123" });

        const createData = {
          id: "",
          first_name: "Test",
          last_name: "Student",
          email: "instructor@test.de",
          birthday: "2000-01-15",
        };

        await expect(createStudentService(createData as any)).rejects.toThrow(
          appErrorMock.ConflictError
        );
      });
    });

    describe("Training Progress Initialization", () => {
      it("should create training progress records for all assigned classes", async () => {
        const adultBirthday = new Date();
        adultBirthday.setFullYear(adultBirthday.getFullYear() - 25);

        const { checkAccountExist } = await import(
          "../../../../../src/services/db/auth/account-service.js"
        );
        (checkAccountExist as jest.Mock).mockResolvedValue(null);
        mockPrisma.drivingInstructor.findFirst.mockResolvedValue(null);
        mockPrisma.student.findMany.mockResolvedValue([]);
        mockPrisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "Klasse B" }]);
        mockPrisma.trainingHours.count.mockResolvedValue(5);
        mockPrisma.priceListItem.findMany.mockResolvedValue([{ class_id: "class-B" }]);

        const mockTrainingHours = [
          { id: "th-1", class_id: "class-B", mandatory_hours: 12, type: "THEORY" },
          { id: "th-2", class_id: "class-B", mandatory_hours: 30, type: "PRACTICE" },
        ];
        mockPrisma.trainingHours.findMany.mockResolvedValue(mockTrainingHours);

        mockPrisma.student.create.mockImplementation((args: any) => {
          // Verify training progress is being created
          expect(args.data.trainings_progress).toBeDefined();
          expect(args.data.trainings_progress.createMany.data).toHaveLength(2);
          return Promise.resolve({
            ...mockStudent,
            birthday: adultBirthday,
          });
        });

        const createData = {
          id: "",
          first_name: "Adult",
          last_name: "Student",
          email: "new@test.de",
          telephone: "+49 123 456789",
          address: "Street 1",
          city: "Berlin",
          postcode: "10115",
          gender: "male",
          birthday: adultBirthday.toISOString(),
          branch_id: "branch-123",
          price_list_id: "price-list-123",
          classes: ["class-B"],
          instructors: ["instructor-1"],
          payment_methods: [],
          benefactors: [],
          tuvs: [],
        };

        await createStudentService(createData as any);
      });
    });
  });

  describe("Update Student Service", () => {
    it("should update an existing student", async () => {
      mockPrisma.student.findMany.mockResolvedValue([mockStudent]);
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.student.update.mockResolvedValue({
        ...mockStudent,
        first_name: "Updated",
      });

      const result = await updateStudentService("1234567890", { first_name: "Updated" });

      expect(result.first_name).toBe("Updated");
    });

    it("should throw NotFoundError when student does not exist", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);

      await expect(updateStudentService("non-existent", { first_name: "Test" })).rejects.toThrow(
        appErrorMock.NotFoundError
      );
    });

    it("should throw BadRequestError when trying to change classes via update", async () => {
      mockPrisma.student.findMany.mockResolvedValue([mockStudent]);
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

      await expect(
        updateStudentService("1234567890", { classes: ["class-A"] })
      ).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should validate guardian info when updating birthday to make student minor", async () => {
      const minorBirthday = new Date();
      minorBirthday.setFullYear(minorBirthday.getFullYear() - 16);

      mockPrisma.student.findMany.mockResolvedValue([mockStudent]);
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        guardian_name: null,
        guardian_phone: null,
        guardian_relationship: null,
      });

      await expect(
        updateStudentService("1234567890", { birthday: minorBirthday })
      ).rejects.toThrow(appErrorMock.BadRequestError);
    });
  });
});
