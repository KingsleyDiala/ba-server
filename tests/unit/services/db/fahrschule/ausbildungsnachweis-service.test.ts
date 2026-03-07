/**
 * Ausbildungsnachweis Service Unit Tests
 *
 * Tests training documentation/attestation operations:
 * - getStudentTrainingData - Get comprehensive training data for student
 * - generateAusbildungsnachweisPDF - Generate PDF training certificate
 * - generateAusbildungsnachweisPreview - Generate base64 preview
 * - sendAusbildungsnachweisEmail - Send attestation via email
 * - getStudentLicenseClasses - Get student's available license classes
 *
 * This service handles the German "Ausbildungsnachweis" which is a legal
 * training documentation required under FahrschAusbO (driving school training ordinance).
 */

import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import { TrainingHoursType, AttendanceStatus, ExamResult } from "@prisma/client";

// Silence console during tests
const originalWarn = console.warn;
const originalError = console.error;
const originalLog = console.log;
const originalInfo = console.info;

beforeAll(() => {
  console.warn = jest.fn();
  console.error = jest.fn();
  console.log = jest.fn();
  console.info = jest.fn();
});

afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
  console.log = originalLog;
  console.info = originalInfo;
});

// =============================================================================
// Mock Definitions
// =============================================================================

// Mock Prisma client
const mockPrisma = {
  student: {
    findFirst: jest.fn(),
  },
  branch: {
    findFirst: jest.fn(),
  },
  class: {
    findFirst: jest.fn(),
  },
  trainingProgress: {
    findMany: jest.fn(),
  },
  trainingHours: {
    findMany: jest.fn(),
  },
  lessonAttendance: {
    findMany: jest.fn(),
  },
  trainingAppointment: {
    findMany: jest.fn(),
  },
  studentExam: {
    findMany: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock error classes
class MockBadRequestError extends Error {
  statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = "BadRequestError";
  }
}

class MockNotFoundError extends Error {
  statusCode = 404;
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

jest.unstable_mockModule("../../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: MockBadRequestError,
  NotFoundError: MockNotFoundError,
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  createServiceMessages: () => ({
    student: {
      notFound: () => "Student not found",
    },
    branch: {
      notFound: () => "Branch not found",
    },
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
    },
  }),

  serviceMessages: {} as any,
}));

// Mock Puppeteer for PDF generation
const mockPage = {
  setContent: jest.fn().mockResolvedValue(undefined),
  pdf: jest.fn().mockResolvedValue(new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52])), // %PDF-1.4
  close: jest.fn().mockResolvedValue(undefined),
};

const mockBrowser = {
  newPage: jest.fn().mockResolvedValue(mockPage),
  close: jest.fn().mockResolvedValue(undefined),
};

jest.unstable_mockModule("../../../../../src/utils/puppeteer-browser.js", () => ({
  getPuppeteerBrowser: jest.fn().mockResolvedValue(mockBrowser),
}));

// Mock fs for template reading
jest.unstable_mockModule("fs", () => ({
  default: {
    readFileSync: jest.fn().mockReturnValue(`
      <html>
      <head><title>Ausbildungsnachweis</title></head>
      <body>
        <h1>Ausbildungsnachweis</h1>
        <p>Student: {{student.first_name}} {{student.last_name}}</p>
        <p>Geburtsdatum: {{student.birthday}}</p>
        <p>Führerscheinklasse: {{student.license_class}}</p>
        <div class="progress">
          <p>Grundstoff: {{progress.theory_basic_completed}}/{{progress.theory_basic_required}}</p>
          <p>Zusatzstoff: {{progress.theory_additional_completed}}/{{progress.theory_additional_required}}</p>
        </div>
        <p>Erstellt am: {{document.generated_date}}</p>
      </body>
      </html>
    `),
  },
  readFileSync: jest.fn().mockReturnValue("<html><body>Template</body></html>"),
}));

// Mock company settings service
const mockGetCompanySettings = jest.fn();
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/companySettings.js", () => ({
  getCompanySettings: mockGetCompanySettings,
}));

// Mock S3 Client for logo fetching
const mockS3Send = jest.fn();
jest.unstable_mockModule("@aws-sdk/client-s3", () => ({
  S3Client: jest.fn().mockImplementation(() => ({
    send: mockS3Send,
  })),
  GetObjectCommand: jest.fn(),
}));

// Mock env config
jest.unstable_mockModule("../../../../../src/config/env.js", () => ({
  env: {
    AWS_REGION: "eu-central-1",
    AWS_ACCESS_KEY_ID: "test-access-key",
    AWS_SECRET_ACCESS_KEY: "test-secret-key",
    AWS_S3_PRIVATE_BUCKET_NAME: "test-bucket",
    RESEND_API_KEY: "test-resend-key",
    RESEND_FROM_EMAIL: "test@fahrschule.de",
  },
}));

// Mock Resend email client
const mockResendSend = jest.fn();
jest.unstable_mockModule("resend", () => ({
  Resend: jest.fn().mockImplementation(() => ({
    emails: {
      send: mockResendSend,
    },
  })),
}));

// Mock email utils
jest.unstable_mockModule("../../../../../src/utils/email-utils.js", () => ({
  getRecipientEmail: jest.fn((email: string) => email),
  getFahrschuleRecipientEmail: jest.fn(async (email: string) => ({
    email,
    overridden: false,
    originalEmail: email,
  })),
}));

// Mock logger
jest.unstable_mockModule("../../../../../src/utils/logger.js", () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

// Mock uuid
jest.unstable_mockModule("uuid", () => ({
  v4: jest.fn(() => "mock-uuid-12345678"),
}));

// =============================================================================
// Test Suite
// =============================================================================

describe("AusbildungsnachweisService", () => {
  let ausbildungsnachweisService: typeof import("../../../../../src/services/db/fahrschule/ausbildungsnachweis-service.js");

  // Test data fixtures
  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    email: "max@test.de",
    birthday: new Date("2000-05-15"),
    registration_date: new Date("2024-01-15"),
    registered_at: new Date("2024-01-15"),
    branch_id: "branch-1",
    deleted_at: null,
    classes: [{ id: "class-b", name: "B" }],
  };

  const mockBranch = {
    id: "branch-1",
    name: "Fahrschule Mustermann",
    address: "Hauptstraße 123",
    postcode: "12345",
    city: "Berlin",
    phone: "+49 30 12345678",
    email: "info@fahrschule-mustermann.de",
    deleted_at: null,
  };

  const mockLicenseClass = {
    id: "class-b",
    name: "B",
    is_active: true,
  };

  const mockCompanySettings = {
    company_name: "Test Fahrschule",
    logo_file: null,
  };

  const mockTrainingHours = [
    { type: TrainingHoursType.THEORY, mandatory_hours: 12, class_id: "class-b" },
    { type: TrainingHoursType.PRACTICAL, mandatory_hours: 0, class_id: "class-b" },
    { type: TrainingHoursType.SPECIAL_RURAL, mandatory_hours: 5, class_id: "class-b" },
    { type: TrainingHoursType.SPECIAL_HIGHWAY, mandatory_hours: 4, class_id: "class-b" },
    { type: TrainingHoursType.SPECIAL_NIGHT, mandatory_hours: 3, class_id: "class-b" },
  ];

  const mockTrainingProgress = [
    {
      student_id: "student-1",
      class_id: "class-b",
      type: TrainingHoursType.THEORY,
      completed_hours: 8,
      training_hour: { type: TrainingHoursType.THEORY },
    },
    {
      student_id: "student-1",
      class_id: "class-b",
      type: TrainingHoursType.PRACTICAL,
      completed_hours: 15,
      training_hour: { type: TrainingHoursType.PRACTICAL },
    },
    {
      student_id: "student-1",
      class_id: "class-b",
      type: TrainingHoursType.SPECIAL_RURAL,
      completed_hours: 3,
      training_hour: { type: TrainingHoursType.SPECIAL_RURAL },
    },
    {
      student_id: "student-1",
      class_id: "class-b",
      type: TrainingHoursType.SPECIAL_HIGHWAY,
      completed_hours: 4,
      training_hour: { type: TrainingHoursType.SPECIAL_HIGHWAY },
    },
    {
      student_id: "student-1",
      class_id: "class-b",
      type: TrainingHoursType.SPECIAL_NIGHT,
      completed_hours: 3,
      training_hour: { type: TrainingHoursType.SPECIAL_NIGHT },
    },
  ];

  const mockLessonAttendance = [
    {
      id: "attendance-1",
      student_id: "student-1",
      status: AttendanceStatus.PRESENT,
      signed_at: new Date("2024-02-01"),
      deleted_at: null,
      lesson: {
        id: "lesson-1",
        start: new Date("2024-02-01T18:00:00"),
        end: new Date("2024-02-01T19:30:00"),
        instructor: {
          first_name: "Hans",
          last_name: "Meier",
        },
        training_course: {
          name: "Grundstoff Lektion 1",
        },
      },
    },
    {
      id: "attendance-2",
      student_id: "student-1",
      status: AttendanceStatus.PRESENT,
      signed_at: null,
      deleted_at: null,
      lesson: {
        id: "lesson-2",
        start: new Date("2024-02-08T18:00:00"),
        end: new Date("2024-02-08T19:30:00"),
        instructor: {
          first_name: "Hans",
          last_name: "Meier",
        },
        training_course: {
          name: "Grundstoff Lektion 2",
        },
      },
    },
  ];

  const mockTrainingAppointments = [
    {
      id: "apt-1",
      student_id: "student-1",
      start: new Date("2024-02-15T10:00:00"),
      end: new Date("2024-02-15T11:30:00"),
      type: "NORMAL",
      status: "COMPLETED",
      notes: "Berlin Mitte Route",
      instructor: {
        first_name: "Klaus",
        last_name: "Schmidt",
      },
      product: {
        name: "Fahrstunde 45 Min",
      },
      deleted_at: null,
    },
    {
      id: "apt-2",
      student_id: "student-1",
      start: new Date("2024-02-20T14:00:00"),
      end: new Date("2024-02-20T15:30:00"),
      type: "SPECIAL_HIGHWAY",
      status: "COMPLETED",
      notes: "A10 Autobahn",
      instructor: {
        first_name: "Klaus",
        last_name: "Schmidt",
      },
      product: {
        name: "Autobahnfahrt",
      },
      deleted_at: null,
    },
  ];

  const mockStudentExams = [
    {
      id: "exam-1",
      student_id: "student-1",
      class_id: "class-b",
      exam_type: "THEORY",
      scheduled_date: new Date("2024-03-01"),
      actual_date: new Date("2024-03-01"),
      result: ExamResult.PASSED,
      notes: "",
      deleted_at: null,
      test_planner: {
        test_center: {
          name: "TÜV Nord Berlin",
        },
      },
    },
  ];

  beforeAll(async () => {
    ausbildungsnachweisService = await import(
      "../../../../../src/services/db/fahrschule/ausbildungsnachweis-service.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();

    // Setup default mock returns
    mockPrisma.student.findFirst.mockResolvedValue(mockStudent);
    mockPrisma.branch.findFirst.mockResolvedValue(mockBranch);
    mockPrisma.class.findFirst.mockResolvedValue(mockLicenseClass);
    mockPrisma.trainingProgress.findMany.mockResolvedValue(mockTrainingProgress);
    mockPrisma.trainingHours.findMany.mockResolvedValue(mockTrainingHours);
    mockPrisma.lessonAttendance.findMany.mockResolvedValue(mockLessonAttendance);
    mockPrisma.trainingAppointment.findMany.mockResolvedValue(mockTrainingAppointments);
    mockPrisma.studentExam.findMany.mockResolvedValue(mockStudentExams);
    mockGetCompanySettings.mockResolvedValue(mockCompanySettings);
    mockS3Send.mockResolvedValue({ Body: null });
  });

  // ===========================================================================
  // getStudentTrainingData Tests
  // ===========================================================================
  describe("getStudentTrainingData", () => {
    it("should return complete training data for a student", async () => {
      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result).toBeDefined();
      expect(result.student).toBeDefined();
      expect(result.branch).toBeDefined();
      expect(result.progress).toBeDefined();
      expect(result.theory_lessons).toBeDefined();
      expect(result.practical_lessons).toBeDefined();
      expect(result.exams).toBeDefined();
      expect(result.document).toBeDefined();
    });

    it("should return correct student information", async () => {
      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.student.first_name).toBe("Max");
      expect(result.student.last_name).toBe("Mustermann");
      expect(result.student.license_class).toBe("B");
      // Birthday should be formatted in German format (dd.MM.yyyy)
      expect(result.student.birthday).toMatch(/\d{2}\.\d{2}\.\d{4}/);
    });

    it("should return correct branch information", async () => {
      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.branch.name).toBe("Fahrschule Mustermann");
      expect(result.branch.address).toBe("Hauptstraße 123");
      expect(result.branch.postcode).toBe("12345");
      expect(result.branch.city).toBe("Berlin");
      expect(result.branch.phone).toBe("+49 30 12345678");
      expect(result.branch.email).toBe("info@fahrschule-mustermann.de");
    });

    it("should calculate training progress correctly", async () => {
      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      // Theory basic progress
      expect(result.progress.theory_basic_completed).toBe(8);
      expect(result.progress.theory_basic_required).toBe(12);
      expect(result.progress.theory_basic_remaining).toBe(4);
      expect(result.progress.theory_basic_status).toBe("in-progress");
      expect(result.progress.theory_basic_status_text).toBe("In Bearbeitung");

      // Special driving lessons - Highway (completed)
      expect(result.progress.highway_completed).toBe(4);
      expect(result.progress.highway_required).toBe(4);
      expect(result.progress.highway_remaining).toBe(0);
      expect(result.progress.highway_status).toBe("completed");
      expect(result.progress.highway_status_text).toBe("Abgeschlossen");

      // Special driving lessons - Night (completed)
      expect(result.progress.night_completed).toBe(3);
      expect(result.progress.night_required).toBe(3);
      expect(result.progress.night_remaining).toBe(0);
      expect(result.progress.night_status).toBe("completed");
    });

    it("should return theory lessons in correct format", async () => {
      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.theory_lessons).toHaveLength(2);
      expect(result.theory_lessons[0]).toMatchObject({
        lesson_number: "1",
        topic: "Grundstoff Lektion 1",
        instructor: "Hans Meier",
        notes: "Unterschrieben", // signed_at is set
      });
      expect(result.theory_lessons[1]).toMatchObject({
        lesson_number: "2",
        topic: "Grundstoff Lektion 2",
        instructor: "Hans Meier",
        notes: "", // signed_at is null
      });
    });

    it("should return practical lessons with correct German type labels", async () => {
      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.practical_lessons).toHaveLength(2);
      expect(result.practical_lessons[0]).toMatchObject({
        type: "Normalfahrt",
        route: "Berlin Mitte Route",
        instructor: "Klaus Schmidt",
        signature: "✓",
      });
      expect(result.practical_lessons[1]).toMatchObject({
        type: "Autobahnfahrt",
        route: "A10 Autobahn",
        instructor: "Klaus Schmidt",
      });
    });

    it("should return exam results with German translations", async () => {
      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.exams).toHaveLength(1);
      expect(result.exams[0]).toMatchObject({
        type: "Theorieprüfung",
        result: "Bestanden",
        result_status: "completed",
        examiner: "TÜV Nord Berlin",
      });
    });

    it("should generate document metadata correctly", async () => {
      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.document.id).toBe("MOCK-UUI"); // First 8 chars of mock uuid
      expect(result.document.generated_date).toMatch(/\d{2}\.\d{2}\.\d{4}/);
      expect(result.document.generated_time).toMatch(/\d{2}:\d{2}/);
    });

    it("should throw NotFoundError when student not found", async () => {
      mockPrisma.student.findFirst.mockResolvedValue(null);

      await expect(
        ausbildungsnachweisService.getStudentTrainingData("nonexistent", "class-b", "branch-1")
      ).rejects.toThrow("Student not found");
    });

    it("should throw NotFoundError when branch not found", async () => {
      mockPrisma.branch.findFirst.mockResolvedValue(null);

      await expect(
        ausbildungsnachweisService.getStudentTrainingData("student-1", "class-b", "nonexistent")
      ).rejects.toThrow("Branch not found");
    });

    it("should throw BadRequestError when license class not found", async () => {
      mockPrisma.class.findFirst.mockResolvedValue(null);

      await expect(
        ausbildungsnachweisService.getStudentTrainingData("student-1", "nonexistent", "branch-1")
      ).rejects.toThrow("License class not found");
    });

    it("should handle student with no training progress", async () => {
      mockPrisma.trainingProgress.findMany.mockResolvedValue([]);

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.progress.theory_basic_completed).toBe(0);
      expect(result.progress.highway_completed).toBe(0);
      expect(result.progress.night_completed).toBe(0);
    });

    it("should handle student with no lesson attendance", async () => {
      mockPrisma.lessonAttendance.findMany.mockResolvedValue([]);

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.theory_lessons).toHaveLength(0);
    });

    it("should handle student with no practical appointments", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([]);

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.practical_lessons).toHaveLength(0);
    });

    it("should handle student with no exams", async () => {
      mockPrisma.studentExam.findMany.mockResolvedValue([]);

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.exams).toHaveLength(0);
    });

    it("should use default requirements when TrainingHours not configured", async () => {
      mockPrisma.trainingHours.findMany.mockResolvedValue([]);

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      // Should use default requirements
      expect(result.progress.theory_basic_required).toBe(12);
      expect(result.progress.theory_additional_required).toBe(2);
      expect(result.progress.overland_required).toBe(5);
      expect(result.progress.highway_required).toBe(4);
      expect(result.progress.night_required).toBe(3);
    });

    it("should handle student without birthday", async () => {
      mockPrisma.student.findFirst.mockResolvedValue({
        ...mockStudent,
        birthday: null,
      });

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.student.birthday).toBe("");
    });

    it("should use registered_at as fallback for registration_date", async () => {
      mockPrisma.student.findFirst.mockResolvedValue({
        ...mockStudent,
        registration_date: null,
        registered_at: new Date("2024-02-01"),
      });

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.student.registration_date).toMatch(/01\.02\.2024/);
    });

    it("should include branch logo when available from company settings", async () => {
      // Mock S3 to return an image
      const mockBuffer = Buffer.from("fake-image-data");
      const mockStream = {
        [Symbol.asyncIterator]: async function* () {
          yield mockBuffer;
        },
      };

      mockS3Send.mockResolvedValue({
        Body: mockStream,
        ContentType: "image/png",
      });

      mockGetCompanySettings.mockResolvedValue({
        ...mockCompanySettings,
        logo_file: {
          bucket: "test-bucket",
          file_name: "logo.png",
          type: "image/png",
        },
      });

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.branch.logo_url).toContain("data:image/png;base64,");
    });

    it("should handle exam without result (pending)", async () => {
      mockPrisma.studentExam.findMany.mockResolvedValue([
        {
          ...mockStudentExams[0],
          result: null,
          actual_date: null,
        },
      ]);

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.exams[0].result).toBe("Ausstehend");
      expect(result.exams[0].result_status).toBe("in-progress");
    });

    it("should handle failed exam result", async () => {
      mockPrisma.studentExam.findMany.mockResolvedValue([
        {
          ...mockStudentExams[0],
          result: ExamResult.FAILED,
        },
      ]);

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.exams[0].result).toBe("Nicht bestanden");
      expect(result.exams[0].result_status).toBe("not-started");
    });

    it("should handle cancelled exam result", async () => {
      mockPrisma.studentExam.findMany.mockResolvedValue([
        {
          ...mockStudentExams[0],
          result: ExamResult.CANCELLED,
        },
      ]);

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.exams[0].result).toBe("Abgesagt");
    });

    it("should handle no-show exam result", async () => {
      mockPrisma.studentExam.findMany.mockResolvedValue([
        {
          ...mockStudentExams[0],
          result: ExamResult.NO_SHOW,
        },
      ]);

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.exams[0].result).toBe("Nicht erschienen");
      expect(result.exams[0].result_status).toBe("not-started");
    });

    it("should handle practical exam type", async () => {
      mockPrisma.studentExam.findMany.mockResolvedValue([
        {
          ...mockStudentExams[0],
          exam_type: "PRACTICAL",
        },
      ]);

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.exams[0].type).toBe("Praktische Prüfung");
    });

    it("should handle training appointment without product", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([
        {
          ...mockTrainingAppointments[0],
          product: null,
        },
      ]);

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      // Should use training type label as fallback
      expect(result.practical_lessons[0].objectives).toBe("Normalfahrt");
    });

    it("should handle training appointment without notes", async () => {
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([
        {
          ...mockTrainingAppointments[0],
          notes: null,
        },
      ]);

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.practical_lessons[0].route).toBe("-");
    });
  });

  // ===========================================================================
  // generateAusbildungsnachweisPDF Tests
  // ===========================================================================
  describe("generateAusbildungsnachweisPDF", () => {
    it("should generate a PDF buffer with correct filename", async () => {
      const result = await ausbildungsnachweisService.generateAusbildungsnachweisPDF({
        studentId: "student-1",
        classId: "class-b",
        branchId: "branch-1",
      });

      expect(result.buffer).toBeInstanceOf(Buffer);
      expect(result.filename).toContain("Ausbildungsnachweis");
      expect(result.filename).toContain("Mustermann");
      expect(result.filename).toContain("Max");
      expect(result.filename).toContain("B");
      expect(result.filename).toMatch(/\.pdf$/);
    });

    it("should call Puppeteer to generate PDF", async () => {
      await ausbildungsnachweisService.generateAusbildungsnachweisPDF({
        studentId: "student-1",
        classId: "class-b",
        branchId: "branch-1",
      });

      expect(mockBrowser.newPage).toHaveBeenCalled();
      expect(mockPage.setContent).toHaveBeenCalled();
      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          format: "A4",
          printBackground: true,
        })
      );
    });

    it("should close page after PDF generation", async () => {
      await ausbildungsnachweisService.generateAusbildungsnachweisPDF({
        studentId: "student-1",
        classId: "class-b",
        branchId: "branch-1",
      });

      expect(mockPage.close).toHaveBeenCalled();
    });

    it("should close page even if error occurs during PDF generation", async () => {
      mockPage.pdf.mockRejectedValueOnce(new Error("PDF generation failed"));

      await expect(
        ausbildungsnachweisService.generateAusbildungsnachweisPDF({
          studentId: "student-1",
          classId: "class-b",
          branchId: "branch-1",
        })
      ).rejects.toThrow("PDF generation failed");

      expect(mockPage.close).toHaveBeenCalled();
    });

    it("should throw error when student not found", async () => {
      mockPrisma.student.findFirst.mockResolvedValue(null);

      await expect(
        ausbildungsnachweisService.generateAusbildungsnachweisPDF({
          studentId: "nonexistent",
          classId: "class-b",
          branchId: "branch-1",
        })
      ).rejects.toThrow("Student not found");
    });

    it("should generate filename with current date", async () => {
      const result = await ausbildungsnachweisService.generateAusbildungsnachweisPDF({
        studentId: "student-1",
        classId: "class-b",
        branchId: "branch-1",
      });

      // Filename should contain date in yyyy-MM-dd format
      expect(result.filename).toMatch(/\d{4}-\d{2}-\d{2}\.pdf$/);
    });
  });

  // ===========================================================================
  // generateAusbildungsnachweisPreview Tests
  // ===========================================================================
  describe("generateAusbildungsnachweisPreview", () => {
    it("should return base64 encoded PDF and filename", async () => {
      const result = await ausbildungsnachweisService.generateAusbildungsnachweisPreview({
        studentId: "student-1",
        classId: "class-b",
        branchId: "branch-1",
      });

      expect(result.base64).toBeDefined();
      expect(typeof result.base64).toBe("string");
      expect(result.filename).toContain("Ausbildungsnachweis");
    });

    it("should return valid base64 string", async () => {
      const result = await ausbildungsnachweisService.generateAusbildungsnachweisPreview({
        studentId: "student-1",
        classId: "class-b",
        branchId: "branch-1",
      });

      // Check if base64 can be decoded
      const decoded = Buffer.from(result.base64, "base64");
      expect(decoded.length).toBeGreaterThan(0);
    });

    it("should throw error when student not found", async () => {
      mockPrisma.student.findFirst.mockResolvedValue(null);

      await expect(
        ausbildungsnachweisService.generateAusbildungsnachweisPreview({
          studentId: "nonexistent",
          classId: "class-b",
          branchId: "branch-1",
        })
      ).rejects.toThrow("Student not found");
    });
  });

  // ===========================================================================
  // sendAusbildungsnachweisEmail Tests
  // ===========================================================================
  describe("sendAusbildungsnachweisEmail", () => {
    beforeEach(() => {
      mockResendSend.mockResolvedValue({
        data: { id: "email-message-123" },
        error: null,
      });
    });

    it("should send email with PDF attachment successfully", async () => {
      const result = await ausbildungsnachweisService.sendAusbildungsnachweisEmail({
        studentId: "student-1",
        classId: "class-b",
        branchId: "branch-1",
        recipientEmail: "recipient@test.de",
      });

      expect(result.success).toBe(true);
      expect(result.messageId).toBe("email-message-123");
    });

    it("should include recipient name in email when provided", async () => {
      await ausbildungsnachweisService.sendAusbildungsnachweisEmail({
        studentId: "student-1",
        classId: "class-b",
        branchId: "branch-1",
        recipientEmail: "new-school@test.de",
        recipientName: "Neue Fahrschule GmbH",
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "new-school@test.de",
          subject: expect.stringContaining("Ausbildungsnachweis"),
          html: expect.stringContaining("Neue Fahrschule GmbH"),
        })
      );
    });

    it("should include correct subject line", async () => {
      await ausbildungsnachweisService.sendAusbildungsnachweisEmail({
        studentId: "student-1",
        classId: "class-b",
        branchId: "branch-1",
        recipientEmail: "recipient@test.de",
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining("Max Mustermann"),
        })
      );
    });

    it("should include PDF attachment", async () => {
      await ausbildungsnachweisService.sendAusbildungsnachweisEmail({
        studentId: "student-1",
        classId: "class-b",
        branchId: "branch-1",
        recipientEmail: "recipient@test.de",
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          attachments: expect.arrayContaining([
            expect.objectContaining({
              filename: expect.stringContaining("Ausbildungsnachweis"),
              content: expect.any(Buffer),
            }),
          ]),
        })
      );
    });

    it("should include branch contact information in email body", async () => {
      await ausbildungsnachweisService.sendAusbildungsnachweisEmail({
        studentId: "student-1",
        classId: "class-b",
        branchId: "branch-1",
        recipientEmail: "recipient@test.de",
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          html: expect.stringContaining("Fahrschule Mustermann"),
        })
      );
    });

    it("should reference FahrschAusbO in email body", async () => {
      await ausbildungsnachweisService.sendAusbildungsnachweisEmail({
        studentId: "student-1",
        classId: "class-b",
        branchId: "branch-1",
        recipientEmail: "recipient@test.de",
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          html: expect.stringContaining("FahrschAusbO"),
        })
      );
    });

    it("should return error when email service fails", async () => {
      mockResendSend.mockResolvedValue({
        data: null,
        error: { name: "ValidationError", message: "Invalid email address" },
      });

      const result = await ausbildungsnachweisService.sendAusbildungsnachweisEmail({
        studentId: "student-1",
        classId: "class-b",
        branchId: "branch-1",
        recipientEmail: "invalid-email",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Invalid email address");
    });

    it("should return error when exception occurs", async () => {
      mockResendSend.mockRejectedValue(new Error("Network error"));

      const result = await ausbildungsnachweisService.sendAusbildungsnachweisEmail({
        studentId: "student-1",
        classId: "class-b",
        branchId: "branch-1",
        recipientEmail: "recipient@test.de",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Network error");
    });

    it("should return error when student not found", async () => {
      mockPrisma.student.findFirst.mockResolvedValue(null);

      const result = await ausbildungsnachweisService.sendAusbildungsnachweisEmail({
        studentId: "nonexistent",
        classId: "class-b",
        branchId: "branch-1",
        recipientEmail: "recipient@test.de",
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain("Student not found");
    });
  });

  // ===========================================================================
  // getStudentLicenseClasses Tests
  // ===========================================================================
  describe("getStudentLicenseClasses", () => {
    it("should return active license classes for student", async () => {
      const studentWithClasses = {
        ...mockStudent,
        classes: [
          { id: "class-b", name: "B" },
          { id: "class-be", name: "BE" },
        ],
      };
      mockPrisma.student.findFirst.mockResolvedValue(studentWithClasses);

      const result = await ausbildungsnachweisService.getStudentLicenseClasses(
        "student-1",
        "branch-1"
      );

      expect(result).toHaveLength(2);
      expect(result).toContainEqual({ id: "class-b", name: "B" });
      expect(result).toContainEqual({ id: "class-be", name: "BE" });
    });

    it("should return empty array when student has no classes", async () => {
      mockPrisma.student.findFirst.mockResolvedValue({
        ...mockStudent,
        classes: [],
      });

      const result = await ausbildungsnachweisService.getStudentLicenseClasses(
        "student-1",
        "branch-1"
      );

      expect(result).toEqual([]);
    });

    it("should throw NotFoundError when student not found", async () => {
      mockPrisma.student.findFirst.mockResolvedValue(null);

      await expect(
        ausbildungsnachweisService.getStudentLicenseClasses("nonexistent", "branch-1")
      ).rejects.toThrow("Student not found");
    });

    it("should only query for active classes", async () => {
      await ausbildungsnachweisService.getStudentLicenseClasses("student-1", "branch-1");

      expect(mockPrisma.student.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            classes: expect.objectContaining({
              where: { is_active: true },
            }),
          }),
        })
      );
    });

    it("should filter by branch_id and deleted_at", async () => {
      await ausbildungsnachweisService.getStudentLicenseClasses("student-1", "branch-1");

      expect(mockPrisma.student.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: "student-1",
            branch_id: "branch-1",
            deleted_at: null,
          },
        })
      );
    });
  });

  // ===========================================================================
  // Progress Status Calculation Tests
  // ===========================================================================
  describe("Progress Status Calculation", () => {
    it("should mark status as completed when completed >= required", async () => {
      mockPrisma.trainingProgress.findMany.mockResolvedValue([
        {
          ...mockTrainingProgress[0],
          type: TrainingHoursType.SPECIAL_HIGHWAY,
          completed_hours: 5, // More than required (4)
        },
      ]);

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.progress.highway_status).toBe("completed");
      expect(result.progress.highway_status_text).toBe("Abgeschlossen");
    });

    it("should mark status as in-progress when 0 < completed < required", async () => {
      mockPrisma.trainingProgress.findMany.mockResolvedValue([
        {
          student_id: "student-1",
          class_id: "class-b",
          type: TrainingHoursType.SPECIAL_HIGHWAY,
          completed_hours: 2,
          training_hour: { type: TrainingHoursType.SPECIAL_HIGHWAY },
        },
      ]);

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.progress.highway_status).toBe("in-progress");
      expect(result.progress.highway_status_text).toBe("In Bearbeitung");
    });

    it("should mark status as not-started when completed is 0", async () => {
      mockPrisma.trainingProgress.findMany.mockResolvedValue([]);

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.progress.highway_status).toBe("not-started");
      expect(result.progress.highway_status_text).toBe("Nicht begonnen");
    });

    it("should mark as completed when required is 0", async () => {
      mockPrisma.trainingHours.findMany.mockResolvedValue([
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 0, class_id: "class-b" },
      ]);
      mockPrisma.trainingProgress.findMany.mockResolvedValue([]);

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      // Practical driving has 0 required (open-ended), should be completed by default
      expect(result.progress.basic_driving_status).toBe("completed");
    });

    it("should calculate remaining hours correctly", async () => {
      mockPrisma.trainingProgress.findMany.mockResolvedValue([
        {
          student_id: "student-1",
          class_id: "class-b",
          type: TrainingHoursType.THEORY,
          completed_hours: 8,
          training_hour: { type: TrainingHoursType.THEORY },
        },
      ]);

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.progress.theory_basic_remaining).toBe(4); // 12 required - 8 completed
    });

    it("should not have negative remaining hours", async () => {
      mockPrisma.trainingProgress.findMany.mockResolvedValue([
        {
          student_id: "student-1",
          class_id: "class-b",
          type: TrainingHoursType.THEORY,
          completed_hours: 15, // More than 12 required
          training_hour: { type: TrainingHoursType.THEORY },
        },
      ]);

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.progress.theory_basic_remaining).toBe(0);
    });
  });

  // ===========================================================================
  // German Formatting Tests
  // ===========================================================================
  describe("German Formatting", () => {
    it("should format dates in German format (dd.MM.yyyy)", async () => {
      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.document.generated_date).toMatch(/^\d{2}\.\d{2}\.\d{4}$/);
    });

    it("should format time in 24-hour format (HH:mm)", async () => {
      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.document.generated_time).toMatch(/^\d{2}:\d{2}$/);
    });

    it("should use German training type labels", async () => {
      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      const normalLesson = result.practical_lessons.find(l => l.type === "Normalfahrt");
      const highwayLesson = result.practical_lessons.find(l => l.type === "Autobahnfahrt");

      expect(normalLesson).toBeDefined();
      expect(highwayLesson).toBeDefined();
    });

    it("should use German status texts", async () => {
      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      // All status texts should be in German
      const statusTexts = [
        result.progress.theory_basic_status_text,
        result.progress.highway_status_text,
        result.progress.night_status_text,
      ];

      statusTexts.forEach(text => {
        expect(["Abgeschlossen", "In Bearbeitung", "Nicht begonnen"]).toContain(text);
      });
    });

    it("should use German exam result texts", async () => {
      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.exams[0].result).toBe("Bestanden");
    });

    it("should use German exam type texts", async () => {
      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.exams[0].type).toBe("Theorieprüfung");
    });
  });

  // ===========================================================================
  // S3 Logo Fetching Tests
  // ===========================================================================
  describe("S3 Logo Fetching", () => {
    it("should return empty dataUri when no logo file", async () => {
      mockGetCompanySettings.mockResolvedValue({
        ...mockCompanySettings,
        logo_file: null,
      });

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.branch.logo_url).toBeUndefined();
    });

    it("should handle SVG logos correctly", async () => {
      const svgContent = '<svg xmlns="http://www.w3.org/2000/svg"><circle cx="50" cy="50" r="40"/></svg>';
      const mockBuffer = Buffer.from(svgContent);
      const mockStream = {
        [Symbol.asyncIterator]: async function* () {
          yield mockBuffer;
        },
      };

      mockS3Send.mockResolvedValue({
        Body: mockStream,
        ContentType: "image/svg+xml",
      });

      mockGetCompanySettings.mockResolvedValue({
        ...mockCompanySettings,
        logo_file: {
          bucket: "test-bucket",
          file_name: "logo.svg",
          type: "image/svg+xml",
        },
      });

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.branch.logo_is_svg).toBe(true);
      expect(result.branch.logo_svg_content).toContain("<svg");
      expect(result.branch.logo_url).toContain("data:image/svg+xml;base64,");
    });

    it("should handle S3 fetch errors gracefully", async () => {
      mockS3Send.mockRejectedValue(new Error("S3 access denied"));

      mockGetCompanySettings.mockResolvedValue({
        ...mockCompanySettings,
        logo_file: {
          bucket: "test-bucket",
          file_name: "logo.png",
          type: "image/png",
        },
      });

      // Should not throw, should return empty logo
      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.branch.logo_url).toBeUndefined();
    });

    it("should handle empty S3 response body", async () => {
      mockS3Send.mockResolvedValue({
        Body: null,
      });

      mockGetCompanySettings.mockResolvedValue({
        ...mockCompanySettings,
        logo_file: {
          bucket: "test-bucket",
          file_name: "logo.png",
          type: "image/png",
        },
      });

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      expect(result.branch.logo_url).toBeUndefined();
    });
  });

  // ===========================================================================
  // Training Duration Calculation Tests
  // ===========================================================================
  describe("Training Duration Calculation", () => {
    it("should calculate theory lesson duration in minutes", async () => {
      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      // 18:00 to 19:30 = 90 minutes
      expect(result.theory_lessons[0].duration).toBe("90");
    });

    it("should calculate practical lesson duration in minutes", async () => {
      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      // 10:00 to 11:30 = 90 minutes
      expect(result.practical_lessons[0].duration).toBe("90");
    });

    it("should handle lesson without dates gracefully", async () => {
      mockPrisma.lessonAttendance.findMany.mockResolvedValue([
        {
          ...mockLessonAttendance[0],
          lesson: null,
        },
      ]);

      const result = await ausbildungsnachweisService.getStudentTrainingData(
        "student-1",
        "class-b",
        "branch-1"
      );

      // Should default to 90 minutes when lesson is null
      expect(result.theory_lessons[0].duration).toBe("90");
      expect(result.theory_lessons[0].date).toBe("");
    });
  });
});
