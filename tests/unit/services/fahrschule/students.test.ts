import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// =============================================
// Mock validation messages
// =============================================
const mockValidation = {
  fieldRequired: (field: string) => `${field} is required`,
  recordNotFound: (entity: string) => `${entity} not found`,
  idsRequired: (entity: string) => `${entity} IDs required`,
  idRequired: (entity: string) => `${entity} ID required`,
  alreadyExists: (entity: string) => `${entity} already exists`,
  invalidIds: (entity: string, ids: string) => `Invalid ${entity} IDs: ${ids}`,
  cannotDeleteStudentWithUnpaidInvoices: (count: number) =>
    `Cannot delete - ${count} unpaid invoices`,
  cannotDeleteStudentWithFutureAppointments: (count: number) =>
    `Cannot delete - ${count} future appointments`,
  cannotDeleteStudentWithSignedAttendances: (count: number) =>
    `Cannot delete - ${count} signed attendances`,
  cannotDeleteStudentWithPendingRequests: (count: number) =>
    `Cannot delete - ${count} pending requests`,
  cannotArchiveStudentWithUnpaidInvoices: (count: number) =>
    `Cannot archive - ${count} unpaid invoices`,
  cannotArchiveStudentWithFutureAppointments: (count: number) =>
    `Cannot archive - ${count} future appointments`,
};

// =============================================
// Mock Prisma client
// =============================================
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    student: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      count: jest.fn(),
    },
    trainingInvoice: { count: jest.fn() },
    trainingAppointment: { count: jest.fn() },
    lesson: { count: jest.fn() },
    bookingRequest: { count: jest.fn() },
    class: { findMany: jest.fn() },
    drivingInstructor: { findMany: jest.fn(), findFirst: jest.fn() },
    trainingHours: { count: jest.fn(), findMany: jest.fn() },
    priceListItem: { findMany: jest.fn() },
    account: { findUnique: jest.fn() },
    studentExistingLicense: { createMany: jest.fn() },
    licensePrerequisite: { findMany: jest.fn() },
  },
}));

// =============================================
// Mock error classes
// =============================================
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode: number;
    meta?: Record<string, unknown>;
    constructor(message: string, statusCode = 400, meta?: Record<string, unknown>) {
      super(message);
      this.name = "BadRequestError";
      this.statusCode = statusCode;
      this.meta = meta;
    }
  },
  NotFoundError: class NotFoundError extends Error {
    statusCode: number;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
      this.statusCode = 404;
    }
  },
  ConflictError: class ConflictError extends Error {
    statusCode: number;
    meta?: Record<string, unknown>;
    constructor(message: string, meta?: Record<string, unknown>) {
      super(message);
      this.name = "ConflictError";
      this.statusCode = 409;
      this.meta = meta;
    }
  },
}));

// =============================================
// Mock service translation helper
// =============================================
jest.unstable_mockModule("../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: { validation: mockValidation, custom: jest.fn((key: string) => key) },
  createServiceMessages: jest
    .fn()
    .mockReturnValue({ validation: mockValidation, custom: jest.fn((key: string) => key) }),
}));

// =============================================
// Mock logger
// =============================================
jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

// =============================================
// Mock classes service
// =============================================
jest.unstable_mockModule("../../../../src/services/db/fahrschule/classes.js", () => ({
  validateClasses: jest.fn(),
  getAllClasses: jest.fn().mockResolvedValue([]),
}));

// =============================================
// Mock auxFunctions
// =============================================
jest.unstable_mockModule("../../../../src/services/db/auxFunctions.js", () => ({
  generateUniqueNumericalID: jest.fn().mockReturnValue("12345"),
}));

// =============================================
// Mock messages config
// =============================================
jest.unstable_mockModule("../../../../src/config/messages.js", () => ({
  messages: {
    notFound: (id: string) => `Record with ID ${id} not found`,
    idIsRequired: "ID is required",
  },
}));

// =============================================
// Mock include-objects
// =============================================
jest.unstable_mockModule("../../../../src/services/db/fahrschule/include-objects.js", () => ({
  studentInclude: {},
}));

// =============================================
// Mock companySettings
// =============================================
jest.unstable_mockModule("../../../../src/services/db/fahrschule/companySettings.js", () => ({
  getCompanySettings: jest.fn().mockResolvedValue({ default_student_credit_limit: 1000 }),
}));

// =============================================
// Mock contact-service
// =============================================
jest.unstable_mockModule("../../../../src/services/db/fahrschule/contact-service.js", () => ({
  autoCreateContactForEntity: jest.fn(),
}));

// =============================================
// Mock instructors
// =============================================
jest.unstable_mockModule("../../../../src/services/db/fahrschule/instructors.js", () => ({
  validateTrainingInstructors: jest.fn(),
  getAllInstructors: jest.fn().mockResolvedValue([]),
}));

// =============================================
// Mock files-service
// =============================================
jest.unstable_mockModule("../../../../src/services/db/fahrschule/files-service.js", () => ({
  uploadFileService: jest.fn(),
}));

// =============================================
// Mock branches
// =============================================
jest.unstable_mockModule("../../../../src/services/db/fahrschule/branches.js", () => ({
  getAllBranches: jest.fn().mockResolvedValue([]),
}));

// =============================================
// Mock paymentMethods
// =============================================
jest.unstable_mockModule("../../../../src/services/db/fahrschule/paymentMethods.js", () => ({
  getAllPaymentMethods: jest.fn().mockResolvedValue([]),
}));

// =============================================
// Mock tuvs
// =============================================
jest.unstable_mockModule("../../../../src/services/db/fahrschule/tuvs.js", () => ({
  getAllTuvs: jest.fn().mockResolvedValue([]),
}));

// =============================================
// Mock courses
// =============================================
jest.unstable_mockModule("../../../../src/services/db/fahrschule/courses.js", () => ({
  getAllCourses: jest.fn().mockResolvedValue([]),
}));

// =============================================
// Mock benefactors
// =============================================
jest.unstable_mockModule("../../../../src/services/db/fahrschule/benefactors.js", () => ({
  getAllBenefactors: jest.fn().mockResolvedValue([]),
}));

// =============================================
// Mock priceLists (default export)
// =============================================
jest.unstable_mockModule("../../../../src/services/db/fahrschule/priceLists.js", () => ({
  __esModule: true,
  default: {
    getAll: jest.fn().mockResolvedValue([]),
  },
}));

// =============================================
// Mock document-service
// =============================================
jest.unstable_mockModule("../../../../src/services/document-service.js", () => ({
  autoGenerateDocumentsForStudentWithData: jest.fn().mockResolvedValue({
    generatedDocuments: [],
    failedDocuments: [],
  }),
}));

// =============================================
// Mock account-service
// =============================================
jest.unstable_mockModule("../../../../src/services/db/auth/account-service.js", () => ({
  createStudentAccountService: jest.fn().mockResolvedValue({ verificationToken: "token" }),
  checkAccountExist: jest.fn().mockResolvedValue(null),
}));

// =============================================
// Mock registrationFeeService
// =============================================
jest.unstable_mockModule("../../../../src/services/db/fahrschule/registrationFeeService.js", () => ({
  autoBookRegistrationFeesService: jest.fn().mockResolvedValue({
    transactions: [],
    totalAmount: 0,
  }),
}));

// =============================================
// Mock registrationInvoiceService
// =============================================
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/registrationInvoiceService.js",
  () => ({
    createRegistrationInvoiceService: jest.fn(),
  })
);

// =============================================
// Mock studentEmailService
// =============================================
jest.unstable_mockModule("../../../../src/services/db/fahrschule/studentEmailService.js", () => ({
  sendStudentOnboardingEmails: jest.fn().mockResolvedValue(undefined),
}));

// ===================================================================================================
//                                  DELETE STUDENTS SERVICE TESTS
// ===================================================================================================
describe("deleteStudentsService", () => {
  let deleteStudentsService: typeof import("../../../../src/services/db/fahrschule/students.js").deleteStudentsService;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    deleteStudentsService = (await import("../../../../src/services/db/fahrschule/students.js"))
      .deleteStudentsService;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should prevent deletion when student has unpaid invoices", async () => {
    // checkStudentExist uses student.findMany and checks record.length > 0
    (prisma.student.findMany as jest.Mock).mockResolvedValue([{ id: "student1" }] as never);
    // Unpaid invoices exist
    (prisma.trainingInvoice.count as jest.Mock).mockResolvedValue(3 as never);

    await expect(deleteStudentsService(["student1"])).rejects.toThrow(/unpaid invoices/i);
  });

  it("should prevent deletion when student has future appointments", async () => {
    (prisma.student.findMany as jest.Mock).mockResolvedValue([{ id: "student1" }] as never);
    // No unpaid invoices
    (prisma.trainingInvoice.count as jest.Mock).mockResolvedValue(0 as never);
    // Future appointments exist
    (prisma.trainingAppointment.count as jest.Mock).mockResolvedValue(2 as never);

    await expect(deleteStudentsService(["student1"])).rejects.toThrow(/future appointments/i);
  });

  it("should prevent deletion when student has signed attendances", async () => {
    (prisma.student.findMany as jest.Mock).mockResolvedValue([{ id: "student1" }] as never);
    // No unpaid invoices
    (prisma.trainingInvoice.count as jest.Mock).mockResolvedValue(0 as never);
    // No future appointments
    (prisma.trainingAppointment.count as jest.Mock).mockResolvedValue(0 as never);
    // Signed attendances exist
    (prisma.lesson.count as jest.Mock).mockResolvedValue(4 as never);

    await expect(deleteStudentsService(["student1"])).rejects.toThrow(/signed attendances/i);
  });

  it("should prevent deletion when student has pending booking requests", async () => {
    (prisma.student.findMany as jest.Mock).mockResolvedValue([{ id: "student1" }] as never);
    // No unpaid invoices
    (prisma.trainingInvoice.count as jest.Mock).mockResolvedValue(0 as never);
    // No future appointments
    (prisma.trainingAppointment.count as jest.Mock).mockResolvedValue(0 as never);
    // No signed attendances
    (prisma.lesson.count as jest.Mock).mockResolvedValue(0 as never);
    // Pending booking requests exist
    (prisma.bookingRequest.count as jest.Mock).mockResolvedValue(1 as never);

    await expect(deleteStudentsService(["student1"])).rejects.toThrow(/pending requests/i);
  });

  it("should successfully delete when no blocking conditions exist", async () => {
    (prisma.student.findMany as jest.Mock).mockResolvedValue([{ id: "student1" }] as never);
    // All counts return 0
    (prisma.trainingInvoice.count as jest.Mock).mockResolvedValue(0 as never);
    (prisma.trainingAppointment.count as jest.Mock).mockResolvedValue(0 as never);
    (prisma.lesson.count as jest.Mock).mockResolvedValue(0 as never);
    (prisma.bookingRequest.count as jest.Mock).mockResolvedValue(0 as never);
    // Soft delete succeeds
    (prisma.student.updateMany as jest.Mock).mockResolvedValue({ count: 1 } as never);

    await expect(deleteStudentsService(["student1"])).resolves.toBe(true);
  });
});

// ===================================================================================================
//                           UPDATE STUDENT SERVICE - ARCHIVE PRE-CHECKS
// ===================================================================================================
describe("updateStudentService archive pre-checks", () => {
  let updateStudentService: typeof import("../../../../src/services/db/fahrschule/students.js").updateStudentService;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    updateStudentService = (await import("../../../../src/services/db/fahrschule/students.js"))
      .updateStudentService;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should prevent archive when student has unpaid invoices", async () => {
    // checkStudentExist uses student.findMany and checks record.length > 0
    (prisma.student.findMany as jest.Mock).mockResolvedValue([{ id: "student1" }] as never);
    // student.findUnique for archive check: currently not archived
    (prisma.student.findUnique as jest.Mock).mockResolvedValue({ archived_at: null } as never);
    // Unpaid invoices exist
    (prisma.trainingInvoice.count as jest.Mock).mockResolvedValue(2 as never);

    await expect(
      updateStudentService("student1", {
        archived_at: new Date().toISOString() as any,
        status: "ARCHIVED" as any,
      })
    ).rejects.toThrow(/unpaid invoices/i);
  });

  it("should prevent archive when student has future appointments", async () => {
    (prisma.student.findMany as jest.Mock).mockResolvedValue([{ id: "student1" }] as never);
    // Not currently archived
    (prisma.student.findUnique as jest.Mock).mockResolvedValue({ archived_at: null } as never);
    // No unpaid invoices
    (prisma.trainingInvoice.count as jest.Mock).mockResolvedValue(0 as never);
    // Future appointments exist
    (prisma.trainingAppointment.count as jest.Mock).mockResolvedValue(3 as never);

    await expect(
      updateStudentService("student1", {
        archived_at: new Date().toISOString() as any,
        status: "ARCHIVED" as any,
      })
    ).rejects.toThrow(/future appointments/i);
  });

  it("should allow archive when no blocking conditions exist", async () => {
    (prisma.student.findMany as jest.Mock).mockResolvedValue([{ id: "student1" }] as never);
    // Not currently archived - first call for archive check
    // Second call for guardian validation
    (prisma.student.findUnique as jest.Mock).mockResolvedValue({
      archived_at: null,
      birthday: null,
      guardian_name: null,
      guardian_phone: null,
      guardian_relationship: null,
    } as never);
    // All counts are 0
    (prisma.trainingInvoice.count as jest.Mock).mockResolvedValue(0 as never);
    (prisma.trainingAppointment.count as jest.Mock).mockResolvedValue(0 as never);
    // student.update returns the updated record
    const updatedRecord = { id: "student1", archived_at: new Date() };
    (prisma.student.update as jest.Mock).mockResolvedValue(updatedRecord as never);

    await expect(
      updateStudentService("student1", {
        archived_at: new Date().toISOString() as any,
        status: "ARCHIVED" as any,
      })
    ).resolves.toEqual(updatedRecord);
  });
});
