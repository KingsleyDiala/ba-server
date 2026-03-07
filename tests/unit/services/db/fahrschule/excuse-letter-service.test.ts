import { jest } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  student: {
    findFirst: jest.fn() as jest.Mock<any>,
  },
  branch: {
    findFirst: jest.fn() as jest.Mock<any>,
  },
  companySettings: {
    findFirst: jest.fn() as jest.Mock<any>,
  },
  documentLayoutConfiguration: {
    findFirst: jest.fn() as jest.Mock<any>,
  },
  trainingAppointment: {
    findFirst: jest.fn() as jest.Mock<any>,
    findMany: jest.fn() as jest.Mock<any>,
  },
  lesson: {
    findFirst: jest.fn() as jest.Mock<any>,
    findMany: jest.fn() as jest.Mock<any>,
  },
  documentTemplate: {
    findFirst: jest.fn() as jest.Mock<any>,
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock appError
jest.unstable_mockModule("../../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  NotFoundError: class NotFoundError extends Error {
    statusCode = 404;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  createServiceMessages: () => ({
    student: { notFound: () => "Student not found" },
    branch: { notFound: () => "Branch not found" },
    appointment: { notFound: () => "Appointment not found" },
    lesson: { notFound: () => "Lesson not found" },
    excuseLetter: {
      studentNotInLesson: () => "Student is not enrolled in this lesson",
      invalidAppointmentType: () => "Invalid appointment type",
    },
  }),

  serviceMessages: {} as any,
}));

// Mock logger
jest.unstable_mockModule("../../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

// Mock Puppeteer browser
jest.unstable_mockModule("../../../../../src/utils/puppeteer-browser.js", () => ({
  __esModule: true,
  getPuppeteerBrowser: jest.fn().mockResolvedValue({
    newPage: jest.fn().mockResolvedValue({
      setContent: jest.fn().mockResolvedValue(undefined),
      pdf: jest.fn().mockResolvedValue(new Uint8Array([0x25, 0x50, 0x44, 0x46])), // %PDF
      close: jest.fn().mockResolvedValue(undefined),
    }),
  }),
}));

// Mock S3 client
jest.unstable_mockModule("@aws-sdk/client-s3", () => ({
  __esModule: true,
  S3Client: class MockS3Client {
    send = jest.fn().mockResolvedValue({
      Body: {
        [Symbol.asyncIterator]: async function* () {
          yield Buffer.from("test-image-data");
        },
      },
      ContentType: "image/png",
    });
  },
  GetObjectCommand: class MockGetObjectCommand {},
  PutObjectCommand: class MockPutObjectCommand {},
  DeleteObjectCommand: class MockDeleteObjectCommand {},
}));

// Mock Resend
jest.unstable_mockModule("resend", () => ({
  __esModule: true,
  Resend: class MockResend {
    emails = {
      send: jest.fn().mockResolvedValue({ data: { id: "mock-email-id" }, error: null }),
    };
  },
}));

// Mock config/env
jest.unstable_mockModule("../../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    AWS_REGION: "eu-central-1",
    AWS_ACCESS_KEY_ID: "test-key",
    AWS_SECRET_ACCESS_KEY: "test-secret",
    RESEND_API_KEY: "test-resend-key",
    RESEND_FROM_EMAIL: "test@test.de",
  },
}));

// Mock lesson types config
jest.unstable_mockModule("../../../../../src/config/lesson-types.js", () => ({
  __esModule: true,
  LESSON_TYPE_CONFIG: {
    NORMAL: { displayNameDe: "Normale Fahrstunde" },
    HIGHWAY: { displayNameDe: "Autobahnfahrt" },
    NIGHT: { displayNameDe: "Nachtfahrt" },
    COUNTRY: { displayNameDe: "Überlandfahrt" },
  },
  LessonType: {},
}));

// Mock email utils
jest.unstable_mockModule("../../../../../src/utils/email-utils.js", () => ({
  __esModule: true,
  getRecipientEmail: jest.fn().mockImplementation((email: string) => email),
  getFahrschuleRecipientEmail: jest.fn(async (email: string) => ({
    email,
    overridden: false,
    originalEmail: email,
  })),
}));

// Mock tiptap utils
jest.unstable_mockModule("../../../../../src/utils/tiptap-utils.js", () => ({
  __esModule: true,
  validateTipTapJSON: jest.fn().mockReturnValue(true),
  isHTMLTemplate: jest.fn().mockReturnValue(true),
  processHTMLTemplate: jest.fn().mockReturnValue("<html></html>"),
  processTipTapTemplate: jest.fn(),
  jsonToTipTapDocument: jest.fn(),
  convertTipTapToHTML: jest.fn().mockReturnValue("<html></html>"),
}));

// Mock fs (for template loading)
jest.unstable_mockModule("fs", () => ({
  __esModule: true,
  default: {
    readFileSync: jest.fn().mockReturnValue("<html><body>{{student.first_name}}</body></html>"),
  },
}));

// Import error classes and service functions
const { NotFoundError, BadRequestError } = await import(
  "../../../../../src/middleware/appError.js"
);

const { getStudentAppointmentsForExcuseLetter } = await import(
  "../../../../../src/services/db/fahrschule/excuse-letter-service.js"
);

describe("Excuse Letter Service Tests", () => {
  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    birthday: new Date("1995-06-15"),
    address: "Teststr. 1",
    postcode: "10115",
    city: "Berlin",
    branch_id: "branch-1",
    deleted_at: null,
  };

  const mockBranch = {
    id: "branch-1",
    name: "Test Fahrschule",
    address: "Hauptstr. 1",
    postcode: "10115",
    city: "Berlin",
    phone: "+49123456789",
    email: "info@test.de",
    owner_name: "Hans Müller",
    deleted_at: null,
  };

  const mockInstructor = {
    id: "instructor-1",
    first_name: "Peter",
    last_name: "Schmidt",
  };

  const mockTrainingAppointment = {
    id: "apt-1",
    student_id: "student-1",
    type: "NORMAL",
    start: new Date("2024-06-15T10:00:00"),
    end: new Date("2024-06-15T10:45:00"),
    status: "COMPLETED",
    instructor: mockInstructor,
    product: { name: "Standard Fahrstunde" },
    deleted_at: null,
  };

  const mockLesson = {
    id: "lesson-1",
    type: "THEORY_CLASS",
    start: new Date("2024-06-15T18:00:00"),
    end: new Date("2024-06-15T19:30:00"),
    status: "COMPLETED",
    instructor: mockInstructor,
    students: [mockStudent],
    training_course: { name: "Grundkurs Theorie" },
    deleted_at: null,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getStudentAppointmentsForExcuseLetter", () => {
    it("should return training appointments and lessons for a student", async () => {
      mockPrisma.student.findFirst.mockResolvedValue(mockStudent);
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([mockTrainingAppointment]);
      mockPrisma.lesson.findMany.mockResolvedValue([mockLesson]);

      const result = await getStudentAppointmentsForExcuseLetter("student-1", "branch-1");

      expect(result.trainingAppointments).toHaveLength(1);
      expect(result.trainingAppointments[0].id).toBe("apt-1");
      expect(result.trainingAppointments[0].typeLabel).toBe("Standard Fahrstunde");
      expect(result.trainingAppointments[0].instructorName).toBe("Peter Schmidt");

      expect(result.lessons).toHaveLength(1);
      expect(result.lessons[0].id).toBe("lesson-1");
      expect(result.lessons[0].courseName).toBe("Grundkurs Theorie");
    });

    it("should throw NotFoundError when student not found", async () => {
      mockPrisma.student.findFirst.mockResolvedValue(null);

      await expect(
        getStudentAppointmentsForExcuseLetter("invalid", "branch-1")
      ).rejects.toThrow(NotFoundError);
    });

    it("should use LESSON_TYPE_CONFIG for type labels when no product", async () => {
      mockPrisma.student.findFirst.mockResolvedValue(mockStudent);
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([
        { ...mockTrainingAppointment, type: "HIGHWAY", product: null },
      ]);
      mockPrisma.lesson.findMany.mockResolvedValue([]);

      const result = await getStudentAppointmentsForExcuseLetter("student-1", "branch-1");

      expect(result.trainingAppointments[0].typeLabel).toBe("Autobahnfahrt");
    });

    it("should return empty arrays when no appointments exist", async () => {
      mockPrisma.student.findFirst.mockResolvedValue(mockStudent);
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([]);
      mockPrisma.lesson.findMany.mockResolvedValue([]);

      const result = await getStudentAppointmentsForExcuseLetter("student-1", "branch-1");

      expect(result.trainingAppointments).toHaveLength(0);
      expect(result.lessons).toHaveLength(0);
    });

    it("should filter appointments by valid statuses", async () => {
      mockPrisma.student.findFirst.mockResolvedValue(mockStudent);
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([]);
      mockPrisma.lesson.findMany.mockResolvedValue([]);

      await getStudentAppointmentsForExcuseLetter("student-1", "branch-1");

      expect(mockPrisma.trainingAppointment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: { in: ["PLANNED", "COMPLETED", "PENDING", "IN_PROGRESS"] },
          }),
        })
      );

      expect(mockPrisma.lesson.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: { in: ["SCHEDULED", "COMPLETED", "RESCHEDULED"] },
          }),
        })
      );
    });

    it("should limit results to 50 appointments per type", async () => {
      mockPrisma.student.findFirst.mockResolvedValue(mockStudent);
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([]);
      mockPrisma.lesson.findMany.mockResolvedValue([]);

      await getStudentAppointmentsForExcuseLetter("student-1", "branch-1");

      expect(mockPrisma.trainingAppointment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 50,
        })
      );

      expect(mockPrisma.lesson.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 50,
        })
      );
    });

    it("should order appointments by start date descending", async () => {
      mockPrisma.student.findFirst.mockResolvedValue(mockStudent);
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([]);
      mockPrisma.lesson.findMany.mockResolvedValue([]);

      await getStudentAppointmentsForExcuseLetter("student-1", "branch-1");

      expect(mockPrisma.trainingAppointment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { start: "desc" },
        })
      );

      expect(mockPrisma.lesson.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { start: "desc" },
        })
      );
    });

    it("should handle appointments without instructor", async () => {
      mockPrisma.student.findFirst.mockResolvedValue(mockStudent);
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([
        { ...mockTrainingAppointment, instructor: null },
      ]);
      mockPrisma.lesson.findMany.mockResolvedValue([
        { ...mockLesson, instructor: null },
      ]);

      const result = await getStudentAppointmentsForExcuseLetter("student-1", "branch-1");

      expect(result.trainingAppointments[0].instructorName).toBeUndefined();
      expect(result.lessons[0].instructorName).toBeUndefined();
    });
  });
});
