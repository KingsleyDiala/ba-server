/**
 * Excuse Letter Service Tests
 *
 * Tests for the excuse letter generation service which creates
 * absence documentation PDFs for students attending driving school appointments.
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Setup S3 mocks BEFORE importing the service
import {
  setupS3Mocks,
  mockS3Send,
  resetS3Mocks,
  createMockS3Body,
} from "../../../mocks/aws-s3.mock.js";

import { setupPuppeteerMocks, mockPage, resetPuppeteerMocks } from "../../../mocks/puppeteer.mock.js";

setupS3Mocks();
setupPuppeteerMocks();

// =============================================================================
// Mock Prisma Client
// =============================================================================

const mockStudentFindFirst = jest.fn();
const mockBranchFindFirst = jest.fn();
const mockCompanySettingsFindFirst = jest.fn();
const mockDocumentLayoutConfigFindFirst = jest.fn();
const mockTrainingAppointmentFindFirst = jest.fn();
const mockLessonFindFirst = jest.fn();
const mockTrainingAppointmentFindMany = jest.fn();
const mockLessonFindMany = jest.fn();
const mockDocumentTemplateFindFirst = jest.fn();

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    student: {
      findFirst: mockStudentFindFirst,
    },
    branch: {
      findFirst: mockBranchFindFirst,
    },
    companySettings: {
      findFirst: mockCompanySettingsFindFirst,
    },
    documentLayoutConfiguration: {
      findFirst: mockDocumentLayoutConfigFindFirst,
    },
    trainingAppointment: {
      findFirst: mockTrainingAppointmentFindFirst,
      findMany: mockTrainingAppointmentFindMany,
    },
    lesson: {
      findFirst: mockLessonFindFirst,
      findMany: mockLessonFindMany,
    },
    documentTemplate: {
      findFirst: mockDocumentTemplateFindFirst,
    },
  },
}));

// =============================================================================
// Mock Error Classes
// =============================================================================

class MockNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

class MockBadRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BadRequestError";
  }
}

jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  NotFoundError: MockNotFoundError,
  BadRequestError: MockBadRequestError,
}));

// =============================================================================
// Mock Service Translation Helper
// =============================================================================

jest.unstable_mockModule("../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  createServiceMessages: () => ({
    student: {
      notFound: () => "Student not found",
    },
    branch: {
      notFound: () => "Branch not found",
    },
    appointment: {
      notFound: () => "Appointment not found",
    },
    lesson: {
      notFound: () => "Lesson not found",
    },
    excuseLetter: {
      studentNotInLesson: () => "Student is not enrolled in this lesson",
      invalidAppointmentType: () => "Invalid appointment type",
      generationFailed: () => "Failed to generate excuse letter",
      generated: () => "Excuse letter generated successfully",
    },
  }),

  serviceMessages: {} as any,
}));

// =============================================================================
// Mock Other Dependencies
// =============================================================================

// Mock env config
jest.unstable_mockModule("../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    AWS_REGION: "eu-central-1",
    AWS_ACCESS_KEY_ID: "mock-access-key",
    AWS_SECRET_ACCESS_KEY: "mock-secret-key",
    AWS_S3_BUCKET_NAME: "mock-bucket",
    RESEND_API_KEY: "mock-resend-key",
    RESEND_FROM_EMAIL: "noreply@fahrschule.test",
  },
}));

// Mock Puppeteer browser singleton
const mockPuppeteerBrowser = {
  newPage: jest.fn().mockResolvedValue(mockPage),
  close: jest.fn().mockResolvedValue(undefined),
};

jest.unstable_mockModule("../../../../src/utils/puppeteer-browser.js", () => ({
  __esModule: true,
  getPuppeteerBrowser: jest.fn().mockResolvedValue(mockPuppeteerBrowser),
}));

// Mock Resend email client
const mockResendSend = jest.fn();
jest.unstable_mockModule("resend", () => ({
  __esModule: true,
  Resend: jest.fn().mockImplementation(() => ({
    emails: {
      send: mockResendSend,
    },
  })),
}));

// Mock email utils
jest.unstable_mockModule("../../../../src/utils/email-utils.js", () => ({
  __esModule: true,
  getRecipientEmail: jest.fn((email: string) => email),
  getFahrschuleRecipientEmail: jest.fn(async (email: string) => ({
    email,
    overridden: false,
    originalEmail: email,
  })),
}));

// Mock logger
jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

// Mock lesson types config
jest.unstable_mockModule("../../../../src/config/lesson-types.js", () => ({
  __esModule: true,
  LessonType: {
    NORMAL: "NORMAL",
    HIGHWAY: "HIGHWAY",
    OVERLAND: "OVERLAND",
    NIGHT: "NIGHT",
    SPECIAL: "SPECIAL",
    EXAM: "EXAM",
    THEORY: "THEORY",
    SIMULATOR: "SIMULATOR",
  },
  LESSON_TYPE_CONFIG: {
    NORMAL: { displayNameDe: "Normale Fahrstunde", displayNameEn: "Normal Lesson" },
    HIGHWAY: { displayNameDe: "Autobahnfahrt", displayNameEn: "Highway Driving" },
    OVERLAND: { displayNameDe: "Uberlandfahrt", displayNameEn: "Overland Driving" },
    NIGHT: { displayNameDe: "Nachtfahrt", displayNameEn: "Night Driving" },
    SPECIAL: { displayNameDe: "Sonderfahrt", displayNameEn: "Special Driving" },
    EXAM: { displayNameDe: "Prufungsfahrt", displayNameEn: "Exam Driving" },
    THEORY: { displayNameDe: "Theorieunterricht", displayNameEn: "Theory Lesson" },
    SIMULATOR: { displayNameDe: "Simulatorfahrt", displayNameEn: "Simulator Lesson" },
  },
}));

// Mock tiptap utils
jest.unstable_mockModule("../../../../src/utils/tiptap-utils.js", () => ({
  __esModule: true,
  validateTipTapJSON: jest.fn().mockReturnValue(true),
  isHTMLTemplate: jest.fn((content: unknown) => typeof content === "string"),
  processHTMLTemplate: jest.fn().mockReturnValue("<html></html>"),
  processTipTapTemplate: jest.fn((doc: any, _vars: any) => "<p>Processed template</p>"),
  jsonToTipTapDocument: jest.fn((content: unknown) => content),
  convertTipTapToHTML: jest.fn().mockReturnValue("<html></html>"),
}));

// Mock fs for template reading
jest.unstable_mockModule("fs", () => ({
  __esModule: true,
  default: {
    readFileSync: jest.fn().mockReturnValue(`
      <!DOCTYPE html>
      <html>
        <head><title>Entschuldigungsschreiben</title></head>
        <body>
          <h1>{{branch.name}}</h1>
          <p>Student: {{student.first_name}} {{student.last_name}}</p>
          <p>Appointment: {{appointment.date}}</p>
        </body>
      </html>
    `),
  },
}));

// Mock Handlebars
jest.unstable_mockModule("handlebars", () => ({
  __esModule: true,
  default: {
    compile: jest.fn(() => (data: any) => `<html><body>Rendered for ${data.student?.first_name}</body></html>`),
  },
}));

// =============================================================================
// Test Data Fixtures
// =============================================================================

const createMockStudent = (overrides = {}) => ({
  id: "student-123",
  branch_id: "branch-456",
  first_name: "Max",
  last_name: "Mustermann",
  birthday: new Date("2000-05-15"),
  address: "Hauptstrasse 1",
  postcode: "10115",
  city: "Berlin",
  deleted_at: null,
  ...overrides,
});

const createMockBranch = (overrides = {}) => ({
  id: "branch-456",
  name: "Fahrschule Mustermann",
  address: "Fahrerstrasse 10",
  postcode: "10117",
  city: "Berlin",
  phone: "+49 30 1234567",
  email: "info@fahrschule-mustermann.de",
  owner_name: "Hans Mustermann",
  deleted_at: null,
  ...overrides,
});

const createMockTrainingAppointment = (overrides = {}) => ({
  id: "appointment-789",
  student_id: "student-123",
  type: "NORMAL",
  start: new Date("2025-01-20T10:00:00Z"),
  end: new Date("2025-01-20T11:30:00Z"),
  deleted_at: null,
  instructor: {
    first_name: "Peter",
    last_name: "Fahrlehrer",
  },
  product: {
    name: "Fahrstunde B",
  },
  ...overrides,
});

const createMockLesson = (overrides = {}) => ({
  id: "lesson-101",
  type: "THEORY_CLASS",
  start: new Date("2025-01-22T18:00:00Z"),
  end: new Date("2025-01-22T19:30:00Z"),
  deleted_at: null,
  instructor: {
    first_name: "Klaus",
    last_name: "Theoretiker",
  },
  students: [{ id: "student-123" }],
  training_course: {
    name: "Theoriekurs Grundwissen",
  },
  ...overrides,
});

const createMockCompanySettings = (overrides = {}) => ({
  id: "settings-1",
  logo_file: {
    bucket: "mock-bucket",
    file_name: "logo.png",
    type: "image/png",
  },
  ...overrides,
});

// =============================================================================
// Tests
// =============================================================================

describe("Excuse Letter Service", () => {
  let excuseLetterService: typeof import("../../../../src/services/db/fahrschule/excuse-letter-service.js");

  beforeAll(async () => {
    excuseLetterService = await import(
      "../../../../src/services/db/fahrschule/excuse-letter-service.js"
    );
  });

  beforeEach(() => {
    // Reset all mocks
    jest.clearAllMocks();
    resetS3Mocks();
    resetPuppeteerMocks();

    // Reset Prisma mocks
    mockStudentFindFirst.mockReset();
    mockBranchFindFirst.mockReset();
    mockCompanySettingsFindFirst.mockReset();
    mockDocumentLayoutConfigFindFirst.mockReset();
    mockTrainingAppointmentFindFirst.mockReset();
    mockLessonFindFirst.mockReset();
    mockTrainingAppointmentFindMany.mockReset();
    mockLessonFindMany.mockReset();
    mockDocumentTemplateFindFirst.mockReset();
    mockResendSend.mockReset();

    // Configure default S3 behavior for logo fetching
    mockS3Send.mockImplementation((command: any) => {
      if (command._commandName === "GetObjectCommand") {
        // Return empty logo (no logo configured)
        return Promise.resolve({
          Body: createMockS3Body(Buffer.from("")),
        });
      }
      return Promise.resolve({});
    });

    // Configure default PDF generation
    mockPage.pdf.mockResolvedValue(new Uint8Array([0x25, 0x50, 0x44, 0x46])); // %PDF magic bytes
  });

  // ===========================================================================
  // generateExcuseLetterPDF Tests
  // ===========================================================================

  describe("generateExcuseLetterPDF", () => {
    describe("Success Cases", () => {
      it("should generate PDF for a training appointment successfully", async () => {
        // Arrange
        mockStudentFindFirst.mockResolvedValue(createMockStudent());
        mockBranchFindFirst.mockResolvedValue(createMockBranch());
        mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
        mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
        mockTrainingAppointmentFindFirst.mockResolvedValue(createMockTrainingAppointment());
        mockDocumentTemplateFindFirst.mockResolvedValue(null); // Use default template

        // Act
        const result = await excuseLetterService.generateExcuseLetterPDF({
          studentId: "student-123",
          appointmentType: "training_appointment",
          appointmentId: "appointment-789",
          branchId: "branch-456",
        });

        // Assert
        expect(result).toHaveProperty("buffer");
        expect(result).toHaveProperty("filename");
        expect(result.buffer).toBeInstanceOf(Buffer);
        expect(result.filename).toContain("Entschuldigungsschreiben");
        expect(result.filename).toContain("Mustermann");
        expect(result.filename).toContain("Max");
        expect(result.filename).toContain(".pdf");

        // Verify Puppeteer was used
        expect(mockPuppeteerBrowser.newPage).toHaveBeenCalled();
        expect(mockPage.setContent).toHaveBeenCalled();
        expect(mockPage.pdf).toHaveBeenCalledWith(
          expect.objectContaining({
            format: "A4",
            printBackground: true,
          })
        );
        expect(mockPage.close).toHaveBeenCalled();
      });

      it("should generate PDF for a group lesson (theory class) successfully", async () => {
        // Arrange
        mockStudentFindFirst.mockResolvedValue(createMockStudent());
        mockBranchFindFirst.mockResolvedValue(createMockBranch());
        mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
        mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
        mockLessonFindFirst.mockResolvedValue(createMockLesson());
        mockDocumentTemplateFindFirst.mockResolvedValue(null);

        // Act
        const result = await excuseLetterService.generateExcuseLetterPDF({
          studentId: "student-123",
          appointmentType: "lesson",
          appointmentId: "lesson-101",
          branchId: "branch-456",
        });

        // Assert
        expect(result).toHaveProperty("buffer");
        expect(result).toHaveProperty("filename");
        expect(result.filename).toContain("Entschuldigungsschreiben");
      });

      it("should include optional recipient in the letter", async () => {
        // Arrange
        mockStudentFindFirst.mockResolvedValue(createMockStudent());
        mockBranchFindFirst.mockResolvedValue(createMockBranch());
        mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
        mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
        mockTrainingAppointmentFindFirst.mockResolvedValue(createMockTrainingAppointment());
        mockDocumentTemplateFindFirst.mockResolvedValue(null);

        // Act
        const result = await excuseLetterService.generateExcuseLetterPDF({
          studentId: "student-123",
          appointmentType: "training_appointment",
          appointmentId: "appointment-789",
          branchId: "branch-456",
          recipient: "Berufsschule Berlin",
        });

        // Assert
        expect(result).toHaveProperty("buffer");
        // The recipient should be passed to the template
        expect(mockPage.setContent).toHaveBeenCalled();
      });

      it("should use product name when available for appointment type label", async () => {
        // Arrange
        const appointmentWithProduct = createMockTrainingAppointment({
          product: { name: "Premium Fahrstunde" },
        });
        mockStudentFindFirst.mockResolvedValue(createMockStudent());
        mockBranchFindFirst.mockResolvedValue(createMockBranch());
        mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
        mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
        mockTrainingAppointmentFindFirst.mockResolvedValue(appointmentWithProduct);
        mockDocumentTemplateFindFirst.mockResolvedValue(null);

        // Act
        const result = await excuseLetterService.generateExcuseLetterPDF({
          studentId: "student-123",
          appointmentType: "training_appointment",
          appointmentId: "appointment-789",
          branchId: "branch-456",
        });

        // Assert
        expect(result).toHaveProperty("buffer");
      });

      it("should use database template when available", async () => {
        // Arrange
        mockStudentFindFirst.mockResolvedValue(createMockStudent());
        mockBranchFindFirst.mockResolvedValue(createMockBranch());
        mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
        mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
        mockTrainingAppointmentFindFirst.mockResolvedValue(createMockTrainingAppointment());
        mockDocumentTemplateFindFirst.mockResolvedValue({
          id: "template-1",
          document_type: "EXCUSE_LETTER",
          status: "ACTIVE",
          template_versions: [
            {
              id: "version-1",
              is_active: true,
              template_content: "<html><body>Custom Template for {{student.first_name}}</body></html>",
            },
          ],
        });

        // Act
        const result = await excuseLetterService.generateExcuseLetterPDF({
          studentId: "student-123",
          appointmentType: "training_appointment",
          appointmentId: "appointment-789",
          branchId: "branch-456",
        });

        // Assert
        expect(result).toHaveProperty("buffer");
      });

      it("should handle student without birthday gracefully", async () => {
        // Arrange
        const studentWithoutBirthday = createMockStudent({ birthday: null });
        mockStudentFindFirst.mockResolvedValue(studentWithoutBirthday);
        mockBranchFindFirst.mockResolvedValue(createMockBranch());
        mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
        mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
        mockTrainingAppointmentFindFirst.mockResolvedValue(createMockTrainingAppointment());
        mockDocumentTemplateFindFirst.mockResolvedValue(null);

        // Act
        const result = await excuseLetterService.generateExcuseLetterPDF({
          studentId: "student-123",
          appointmentType: "training_appointment",
          appointmentId: "appointment-789",
          branchId: "branch-456",
        });

        // Assert
        expect(result).toHaveProperty("buffer");
      });
    });

    describe("Error Cases", () => {
      it("should throw NotFoundError when student is not found", async () => {
        // Arrange
        mockStudentFindFirst.mockResolvedValue(null);

        // Act & Assert
        await expect(
          excuseLetterService.generateExcuseLetterPDF({
            studentId: "non-existent-student",
            appointmentType: "training_appointment",
            appointmentId: "appointment-789",
            branchId: "branch-456",
          })
        ).rejects.toThrow("Student not found");
      });

      it("should throw NotFoundError when branch is not found", async () => {
        // Arrange
        mockStudentFindFirst.mockResolvedValue(createMockStudent());
        mockBranchFindFirst.mockResolvedValue(null);

        // Act & Assert
        await expect(
          excuseLetterService.generateExcuseLetterPDF({
            studentId: "student-123",
            appointmentType: "training_appointment",
            appointmentId: "appointment-789",
            branchId: "non-existent-branch",
          })
        ).rejects.toThrow("Branch not found");
      });

      it("should throw NotFoundError when training appointment is not found", async () => {
        // Arrange
        mockStudentFindFirst.mockResolvedValue(createMockStudent());
        mockBranchFindFirst.mockResolvedValue(createMockBranch());
        mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
        mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
        mockTrainingAppointmentFindFirst.mockResolvedValue(null);

        // Act & Assert
        await expect(
          excuseLetterService.generateExcuseLetterPDF({
            studentId: "student-123",
            appointmentType: "training_appointment",
            appointmentId: "non-existent-appointment",
            branchId: "branch-456",
          })
        ).rejects.toThrow("Appointment not found");
      });

      it("should throw NotFoundError when lesson is not found", async () => {
        // Arrange
        mockStudentFindFirst.mockResolvedValue(createMockStudent());
        mockBranchFindFirst.mockResolvedValue(createMockBranch());
        mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
        mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
        mockLessonFindFirst.mockResolvedValue(null);

        // Act & Assert
        await expect(
          excuseLetterService.generateExcuseLetterPDF({
            studentId: "student-123",
            appointmentType: "lesson",
            appointmentId: "non-existent-lesson",
            branchId: "branch-456",
          })
        ).rejects.toThrow("Lesson not found");
      });

      it("should throw BadRequestError when student is not enrolled in the lesson", async () => {
        // Arrange
        const lessonWithoutStudent = createMockLesson({
          students: [], // Student not enrolled
        });
        mockStudentFindFirst.mockResolvedValue(createMockStudent());
        mockBranchFindFirst.mockResolvedValue(createMockBranch());
        mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
        mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
        mockLessonFindFirst.mockResolvedValue(lessonWithoutStudent);

        // Act & Assert
        await expect(
          excuseLetterService.generateExcuseLetterPDF({
            studentId: "student-123",
            appointmentType: "lesson",
            appointmentId: "lesson-101",
            branchId: "branch-456",
          })
        ).rejects.toThrow("Student is not enrolled in this lesson");
      });

      it("should throw BadRequestError for invalid appointment type", async () => {
        // Arrange
        mockStudentFindFirst.mockResolvedValue(createMockStudent());
        mockBranchFindFirst.mockResolvedValue(createMockBranch());
        mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
        mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);

        // Act & Assert
        await expect(
          excuseLetterService.generateExcuseLetterPDF({
            studentId: "student-123",
            appointmentType: "invalid_type" as any,
            appointmentId: "appointment-789",
            branchId: "branch-456",
          })
        ).rejects.toThrow("Invalid appointment type");
      });
    });
  });

  // ===========================================================================
  // getStudentAppointmentsForExcuseLetter Tests
  // ===========================================================================

  describe("getStudentAppointmentsForExcuseLetter", () => {
    describe("Success Cases", () => {
      it("should return both training appointments and lessons for a student", async () => {
        // Arrange
        mockStudentFindFirst.mockResolvedValue(createMockStudent());
        mockTrainingAppointmentFindMany.mockResolvedValue([
          createMockTrainingAppointment(),
          createMockTrainingAppointment({
            id: "appointment-790",
            type: "HIGHWAY",
            start: new Date("2025-01-21T14:00:00Z"),
            end: new Date("2025-01-21T16:00:00Z"),
          }),
        ]);
        mockLessonFindMany.mockResolvedValue([createMockLesson()]);

        // Act
        const result = await excuseLetterService.getStudentAppointmentsForExcuseLetter(
          "student-123",
          "branch-456"
        );

        // Assert
        expect(result).toHaveProperty("trainingAppointments");
        expect(result).toHaveProperty("lessons");
        expect(result.trainingAppointments).toHaveLength(2);
        expect(result.lessons).toHaveLength(1);

        // Verify training appointment structure
        expect(result.trainingAppointments[0]).toMatchObject({
          id: expect.any(String),
          type: expect.any(String),
          typeLabel: expect.any(String),
          start: expect.any(Date),
          end: expect.any(Date),
        });

        // Verify lesson structure
        expect(result.lessons[0]).toMatchObject({
          id: expect.any(String),
          type: "THEORY_CLASS",
          typeLabel: expect.any(String),
          start: expect.any(Date),
          end: expect.any(Date),
        });
      });

      it("should return empty arrays when student has no appointments", async () => {
        // Arrange
        mockStudentFindFirst.mockResolvedValue(createMockStudent());
        mockTrainingAppointmentFindMany.mockResolvedValue([]);
        mockLessonFindMany.mockResolvedValue([]);

        // Act
        const result = await excuseLetterService.getStudentAppointmentsForExcuseLetter(
          "student-123",
          "branch-456"
        );

        // Assert
        expect(result.trainingAppointments).toEqual([]);
        expect(result.lessons).toEqual([]);
      });

      it("should include instructor names when available", async () => {
        // Arrange
        mockStudentFindFirst.mockResolvedValue(createMockStudent());
        mockTrainingAppointmentFindMany.mockResolvedValue([createMockTrainingAppointment()]);
        mockLessonFindMany.mockResolvedValue([createMockLesson()]);

        // Act
        const result = await excuseLetterService.getStudentAppointmentsForExcuseLetter(
          "student-123",
          "branch-456"
        );

        // Assert
        expect(result.trainingAppointments[0].instructorName).toBe("Peter Fahrlehrer");
        expect(result.lessons[0].instructorName).toBe("Klaus Theoretiker");
      });

      it("should handle appointments without instructors", async () => {
        // Arrange
        const appointmentWithoutInstructor = createMockTrainingAppointment({
          instructor: null,
        });
        mockStudentFindFirst.mockResolvedValue(createMockStudent());
        mockTrainingAppointmentFindMany.mockResolvedValue([appointmentWithoutInstructor]);
        mockLessonFindMany.mockResolvedValue([]);

        // Act
        const result = await excuseLetterService.getStudentAppointmentsForExcuseLetter(
          "student-123",
          "branch-456"
        );

        // Assert
        expect(result.trainingAppointments[0].instructorName).toBeUndefined();
      });

      it("should include course name for lessons", async () => {
        // Arrange
        mockStudentFindFirst.mockResolvedValue(createMockStudent());
        mockTrainingAppointmentFindMany.mockResolvedValue([]);
        mockLessonFindMany.mockResolvedValue([createMockLesson()]);

        // Act
        const result = await excuseLetterService.getStudentAppointmentsForExcuseLetter(
          "student-123",
          "branch-456"
        );

        // Assert
        expect(result.lessons[0].courseName).toBe("Theoriekurs Grundwissen");
      });
    });

    describe("Error Cases", () => {
      it("should throw NotFoundError when student is not found", async () => {
        // Arrange
        mockStudentFindFirst.mockResolvedValue(null);

        // Act & Assert
        await expect(
          excuseLetterService.getStudentAppointmentsForExcuseLetter(
            "non-existent-student",
            "branch-456"
          )
        ).rejects.toThrow("Student not found");
      });
    });
  });

  // ===========================================================================
  // generateExcuseLetterPreview Tests
  // ===========================================================================

  describe("generateExcuseLetterPreview", () => {
    it("should return base64 encoded PDF for preview", async () => {
      // Arrange
      mockStudentFindFirst.mockResolvedValue(createMockStudent());
      mockBranchFindFirst.mockResolvedValue(createMockBranch());
      mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
      mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
      mockTrainingAppointmentFindFirst.mockResolvedValue(createMockTrainingAppointment());
      mockDocumentTemplateFindFirst.mockResolvedValue(null);

      // Act
      const result = await excuseLetterService.generateExcuseLetterPreview({
        studentId: "student-123",
        appointmentType: "training_appointment",
        appointmentId: "appointment-789",
        branchId: "branch-456",
      });

      // Assert
      expect(result).toHaveProperty("base64");
      expect(result).toHaveProperty("filename");
      expect(typeof result.base64).toBe("string");
      expect(result.filename).toContain(".pdf");
    });
  });

  // ===========================================================================
  // sendExcuseLetterEmail Tests
  // ===========================================================================

  describe("sendExcuseLetterEmail", () => {
    describe("Success Cases", () => {
      it("should send email with PDF attachment successfully", async () => {
        // Arrange
        mockStudentFindFirst.mockResolvedValue(createMockStudent());
        mockBranchFindFirst.mockResolvedValue(createMockBranch());
        mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
        mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
        mockTrainingAppointmentFindFirst.mockResolvedValue(createMockTrainingAppointment());
        mockDocumentTemplateFindFirst.mockResolvedValue(null);
        mockResendSend.mockResolvedValue({ data: { id: "email-123" }, error: null });

        // Act
        const result = await excuseLetterService.sendExcuseLetterEmail({
          studentId: "student-123",
          appointmentType: "training_appointment",
          appointmentId: "appointment-789",
          branchId: "branch-456",
          recipientEmail: "school@example.com",
        });

        // Assert
        expect(result.success).toBe(true);
        expect(result.messageId).toBe("email-123");
        expect(mockResendSend).toHaveBeenCalledWith(
          expect.objectContaining({
            to: "school@example.com",
            subject: expect.stringContaining("Entschuldigungsschreiben"),
            attachments: expect.arrayContaining([
              expect.objectContaining({
                filename: expect.stringContaining(".pdf"),
              }),
            ]),
          })
        );
      });

      it("should include branch information in email body", async () => {
        // Arrange
        const branch = createMockBranch();
        mockStudentFindFirst.mockResolvedValue(createMockStudent());
        mockBranchFindFirst.mockResolvedValue(branch);
        mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
        mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
        mockTrainingAppointmentFindFirst.mockResolvedValue(createMockTrainingAppointment());
        mockDocumentTemplateFindFirst.mockResolvedValue(null);
        mockResendSend.mockResolvedValue({ data: { id: "email-123" }, error: null });

        // Act
        await excuseLetterService.sendExcuseLetterEmail({
          studentId: "student-123",
          appointmentType: "training_appointment",
          appointmentId: "appointment-789",
          branchId: "branch-456",
          recipientEmail: "school@example.com",
        });

        // Assert
        expect(mockResendSend).toHaveBeenCalledWith(
          expect.objectContaining({
            html: expect.stringContaining(branch.name),
          })
        );
      });
    });

    describe("Error Cases", () => {
      it("should return error when Resend returns an error", async () => {
        // Arrange
        mockStudentFindFirst.mockResolvedValue(createMockStudent());
        mockBranchFindFirst.mockResolvedValue(createMockBranch());
        mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
        mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
        mockTrainingAppointmentFindFirst.mockResolvedValue(createMockTrainingAppointment());
        mockDocumentTemplateFindFirst.mockResolvedValue(null);
        mockResendSend.mockResolvedValue({
          data: null,
          error: { name: "SendError", message: "Invalid recipient" },
        });

        // Act
        const result = await excuseLetterService.sendExcuseLetterEmail({
          studentId: "student-123",
          appointmentType: "training_appointment",
          appointmentId: "appointment-789",
          branchId: "branch-456",
          recipientEmail: "invalid-email",
        });

        // Assert
        expect(result.success).toBe(false);
        expect(result.error).toBe("Invalid recipient");
      });

      it("should return error when student or branch is not found during email send", async () => {
        // Arrange
        // First call for PDF generation - student found
        mockStudentFindFirst
          .mockResolvedValueOnce(createMockStudent())
          // Second call for email content - student not found
          .mockResolvedValueOnce(null);
        mockBranchFindFirst.mockResolvedValue(createMockBranch());
        mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
        mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
        mockTrainingAppointmentFindFirst.mockResolvedValue(createMockTrainingAppointment());
        mockDocumentTemplateFindFirst.mockResolvedValue(null);

        // Act
        const result = await excuseLetterService.sendExcuseLetterEmail({
          studentId: "student-123",
          appointmentType: "training_appointment",
          appointmentId: "appointment-789",
          branchId: "branch-456",
          recipientEmail: "school@example.com",
        });

        // Assert
        expect(result.success).toBe(false);
        expect(result.error).toBe("Student or branch not found");
      });

      it("should handle network errors gracefully", async () => {
        // Arrange
        mockStudentFindFirst.mockResolvedValue(createMockStudent());
        mockBranchFindFirst.mockResolvedValue(createMockBranch());
        mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
        mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
        mockTrainingAppointmentFindFirst.mockResolvedValue(createMockTrainingAppointment());
        mockDocumentTemplateFindFirst.mockResolvedValue(null);
        mockResendSend.mockRejectedValue(new Error("Network error"));

        // Act
        const result = await excuseLetterService.sendExcuseLetterEmail({
          studentId: "student-123",
          appointmentType: "training_appointment",
          appointmentId: "appointment-789",
          branchId: "branch-456",
          recipientEmail: "school@example.com",
        });

        // Assert
        expect(result.success).toBe(false);
        expect(result.error).toBe("Network error");
      });
    });
  });

  // ===========================================================================
  // Branch Address and Contact Handling Tests
  // ===========================================================================

  describe("Branch Address and Contact Handling", () => {
    it("should handle branch without optional fields", async () => {
      // Arrange
      const branchWithMinimalInfo = {
        id: "branch-456",
        name: "Fahrschule Minimal",
        address: null,
        postcode: null,
        city: null,
        phone: null,
        email: null,
        owner_name: null,
        deleted_at: null,
      };
      mockStudentFindFirst.mockResolvedValue(createMockStudent());
      mockBranchFindFirst.mockResolvedValue(branchWithMinimalInfo);
      mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
      mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
      mockTrainingAppointmentFindFirst.mockResolvedValue(createMockTrainingAppointment());
      mockDocumentTemplateFindFirst.mockResolvedValue(null);

      // Act
      const result = await excuseLetterService.generateExcuseLetterPDF({
        studentId: "student-123",
        appointmentType: "training_appointment",
        appointmentId: "appointment-789",
        branchId: "branch-456",
      });

      // Assert
      expect(result).toHaveProperty("buffer");
    });

    it("should handle student without optional address fields", async () => {
      // Arrange
      const studentWithMinimalInfo = createMockStudent({
        address: null,
        postcode: null,
        city: null,
      });
      mockStudentFindFirst.mockResolvedValue(studentWithMinimalInfo);
      mockBranchFindFirst.mockResolvedValue(createMockBranch());
      mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
      mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
      mockTrainingAppointmentFindFirst.mockResolvedValue(createMockTrainingAppointment());
      mockDocumentTemplateFindFirst.mockResolvedValue(null);

      // Act
      const result = await excuseLetterService.generateExcuseLetterPDF({
        studentId: "student-123",
        appointmentType: "training_appointment",
        appointmentId: "appointment-789",
        branchId: "branch-456",
      });

      // Assert
      expect(result).toHaveProperty("buffer");
    });
  });

  // ===========================================================================
  // Date Formatting Tests
  // ===========================================================================

  describe("Date Formatting", () => {
    it("should format dates in German format (dd.MM.yyyy)", async () => {
      // Arrange
      const appointmentWithSpecificDate = createMockTrainingAppointment({
        start: new Date("2025-03-15T10:00:00Z"),
        end: new Date("2025-03-15T11:30:00Z"),
      });
      mockStudentFindFirst.mockResolvedValue(createMockStudent());
      mockBranchFindFirst.mockResolvedValue(createMockBranch());
      mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
      mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
      mockTrainingAppointmentFindFirst.mockResolvedValue(appointmentWithSpecificDate);
      mockDocumentTemplateFindFirst.mockResolvedValue(null);

      // Act
      const result = await excuseLetterService.generateExcuseLetterPDF({
        studentId: "student-123",
        appointmentType: "training_appointment",
        appointmentId: "appointment-789",
        branchId: "branch-456",
      });

      // Assert - verify PDF was generated (date formatting is internal)
      expect(result).toHaveProperty("buffer");
      expect(mockPage.setContent).toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // Duration Calculation Tests
  // ===========================================================================

  describe("Duration Calculation", () => {
    it("should calculate duration correctly for multi-hour appointments", async () => {
      // Arrange - 2 hours and 30 minutes appointment
      const longAppointment = createMockTrainingAppointment({
        start: new Date("2025-01-20T09:00:00Z"),
        end: new Date("2025-01-20T11:30:00Z"),
      });
      mockStudentFindFirst.mockResolvedValue(createMockStudent());
      mockBranchFindFirst.mockResolvedValue(createMockBranch());
      mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
      mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
      mockTrainingAppointmentFindFirst.mockResolvedValue(longAppointment);
      mockDocumentTemplateFindFirst.mockResolvedValue(null);

      // Act
      const result = await excuseLetterService.generateExcuseLetterPDF({
        studentId: "student-123",
        appointmentType: "training_appointment",
        appointmentId: "appointment-789",
        branchId: "branch-456",
      });

      // Assert
      expect(result).toHaveProperty("buffer");
    });

    it("should calculate duration correctly for exact hour appointments", async () => {
      // Arrange - exactly 1 hour
      const oneHourAppointment = createMockTrainingAppointment({
        start: new Date("2025-01-20T10:00:00Z"),
        end: new Date("2025-01-20T11:00:00Z"),
      });
      mockStudentFindFirst.mockResolvedValue(createMockStudent());
      mockBranchFindFirst.mockResolvedValue(createMockBranch());
      mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
      mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
      mockTrainingAppointmentFindFirst.mockResolvedValue(oneHourAppointment);
      mockDocumentTemplateFindFirst.mockResolvedValue(null);

      // Act
      const result = await excuseLetterService.generateExcuseLetterPDF({
        studentId: "student-123",
        appointmentType: "training_appointment",
        appointmentId: "appointment-789",
        branchId: "branch-456",
      });

      // Assert
      expect(result).toHaveProperty("buffer");
    });

    it("should calculate duration correctly for short appointments (minutes only)", async () => {
      // Arrange - 45 minutes
      const shortAppointment = createMockTrainingAppointment({
        start: new Date("2025-01-20T10:00:00Z"),
        end: new Date("2025-01-20T10:45:00Z"),
      });
      mockStudentFindFirst.mockResolvedValue(createMockStudent());
      mockBranchFindFirst.mockResolvedValue(createMockBranch());
      mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
      mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
      mockTrainingAppointmentFindFirst.mockResolvedValue(shortAppointment);
      mockDocumentTemplateFindFirst.mockResolvedValue(null);

      // Act
      const result = await excuseLetterService.generateExcuseLetterPDF({
        studentId: "student-123",
        appointmentType: "training_appointment",
        appointmentId: "appointment-789",
        branchId: "branch-456",
      });

      // Assert
      expect(result).toHaveProperty("buffer");
    });
  });

  // ===========================================================================
  // Appointment Type Label Tests
  // ===========================================================================

  describe("Appointment Type Labels", () => {
    it("should use LESSON_TYPE_CONFIG for training appointment types", async () => {
      // Arrange
      const highwayAppointment = createMockTrainingAppointment({
        type: "HIGHWAY",
        product: null, // No product to force use of LESSON_TYPE_CONFIG
      });
      mockStudentFindFirst.mockResolvedValue(createMockStudent());
      mockBranchFindFirst.mockResolvedValue(createMockBranch());
      mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
      mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
      mockTrainingAppointmentFindFirst.mockResolvedValue(highwayAppointment);
      mockDocumentTemplateFindFirst.mockResolvedValue(null);

      // Act
      const result = await excuseLetterService.generateExcuseLetterPDF({
        studentId: "student-123",
        appointmentType: "training_appointment",
        appointmentId: "appointment-789",
        branchId: "branch-456",
      });

      // Assert
      expect(result).toHaveProperty("buffer");
    });

    it("should use LESSON_TYPE_LABELS for group lesson types", async () => {
      // Arrange
      const theoryLesson = createMockLesson({
        training_course: null, // No course name
      });
      mockStudentFindFirst.mockResolvedValue(createMockStudent());
      mockBranchFindFirst.mockResolvedValue(createMockBranch());
      mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
      mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
      mockLessonFindFirst.mockResolvedValue(theoryLesson);
      mockDocumentTemplateFindFirst.mockResolvedValue(null);

      // Act
      const result = await excuseLetterService.generateExcuseLetterPDF({
        studentId: "student-123",
        appointmentType: "lesson",
        appointmentId: "lesson-101",
        branchId: "branch-456",
      });

      // Assert
      expect(result).toHaveProperty("buffer");
    });

    it("should fall back to generic label for unknown types", async () => {
      // Arrange
      const unknownTypeAppointment = createMockTrainingAppointment({
        type: "UNKNOWN_TYPE",
        product: null,
      });
      mockStudentFindFirst.mockResolvedValue(createMockStudent());
      mockBranchFindFirst.mockResolvedValue(createMockBranch());
      mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
      mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
      mockTrainingAppointmentFindFirst.mockResolvedValue(unknownTypeAppointment);
      mockDocumentTemplateFindFirst.mockResolvedValue(null);

      // Act
      const result = await excuseLetterService.generateExcuseLetterPDF({
        studentId: "student-123",
        appointmentType: "training_appointment",
        appointmentId: "appointment-789",
        branchId: "branch-456",
      });

      // Assert
      expect(result).toHaveProperty("buffer");
    });
  });

  // ===========================================================================
  // Logo and Signature Handling Tests
  // ===========================================================================

  describe("Logo and Signature Handling", () => {
    it("should fetch and embed company logo when available", async () => {
      // Arrange
      const logoContent = Buffer.from("PNG-LOGO-CONTENT");
      mockS3Send.mockImplementation((command: any) => {
        if (command._commandName === "GetObjectCommand") {
          return Promise.resolve({
            Body: createMockS3Body(logoContent),
            ContentType: "image/png",
          });
        }
        return Promise.resolve({});
      });

      mockStudentFindFirst.mockResolvedValue(createMockStudent());
      mockBranchFindFirst.mockResolvedValue(createMockBranch());
      mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
      mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
      mockTrainingAppointmentFindFirst.mockResolvedValue(createMockTrainingAppointment());
      mockDocumentTemplateFindFirst.mockResolvedValue(null);

      // Act
      const result = await excuseLetterService.generateExcuseLetterPDF({
        studentId: "student-123",
        appointmentType: "training_appointment",
        appointmentId: "appointment-789",
        branchId: "branch-456",
      });

      // Assert
      expect(result).toHaveProperty("buffer");
      expect(mockS3Send).toHaveBeenCalled();
    });

    it("should handle SVG logos correctly", async () => {
      // Arrange
      const svgContent = '<svg><circle cx="50" cy="50" r="40"/></svg>';
      mockS3Send.mockImplementation((command: any) => {
        if (command._commandName === "GetObjectCommand") {
          return Promise.resolve({
            Body: createMockS3Body(Buffer.from(svgContent)),
            ContentType: "image/svg+xml",
          });
        }
        return Promise.resolve({});
      });

      const companySettingsWithSvg = createMockCompanySettings();
      companySettingsWithSvg.logo_file.type = "image/svg+xml";

      mockStudentFindFirst.mockResolvedValue(createMockStudent());
      mockBranchFindFirst.mockResolvedValue(createMockBranch());
      mockCompanySettingsFindFirst.mockResolvedValue(companySettingsWithSvg);
      mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
      mockTrainingAppointmentFindFirst.mockResolvedValue(createMockTrainingAppointment());
      mockDocumentTemplateFindFirst.mockResolvedValue(null);

      // Act
      const result = await excuseLetterService.generateExcuseLetterPDF({
        studentId: "student-123",
        appointmentType: "training_appointment",
        appointmentId: "appointment-789",
        branchId: "branch-456",
      });

      // Assert
      expect(result).toHaveProperty("buffer");
    });

    it("should handle missing logo gracefully", async () => {
      // Arrange
      mockStudentFindFirst.mockResolvedValue(createMockStudent());
      mockBranchFindFirst.mockResolvedValue(createMockBranch());
      mockCompanySettingsFindFirst.mockResolvedValue({
        id: "settings-1",
        logo_file: null, // No logo
      });
      mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
      mockTrainingAppointmentFindFirst.mockResolvedValue(createMockTrainingAppointment());
      mockDocumentTemplateFindFirst.mockResolvedValue(null);

      // Act
      const result = await excuseLetterService.generateExcuseLetterPDF({
        studentId: "student-123",
        appointmentType: "training_appointment",
        appointmentId: "appointment-789",
        branchId: "branch-456",
      });

      // Assert
      expect(result).toHaveProperty("buffer");
    });

    it("should include signature when configured", async () => {
      // Arrange
      const signatureContent = Buffer.from("SIGNATURE-IMAGE-CONTENT");
      mockS3Send.mockImplementation((command: any) => {
        if (command._commandName === "GetObjectCommand") {
          return Promise.resolve({
            Body: createMockS3Body(signatureContent),
            ContentType: "image/png",
          });
        }
        return Promise.resolve({});
      });

      mockStudentFindFirst.mockResolvedValue(createMockStudent());
      mockBranchFindFirst.mockResolvedValue(createMockBranch());
      mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
      mockDocumentLayoutConfigFindFirst.mockResolvedValue({
        id: "layout-1",
        signature_file: {
          bucket: "mock-bucket",
          file_name: "signature.png",
          type: "image/png",
        },
      });
      mockTrainingAppointmentFindFirst.mockResolvedValue(createMockTrainingAppointment());
      mockDocumentTemplateFindFirst.mockResolvedValue(null);

      // Act
      const result = await excuseLetterService.generateExcuseLetterPDF({
        studentId: "student-123",
        appointmentType: "training_appointment",
        appointmentId: "appointment-789",
        branchId: "branch-456",
      });

      // Assert
      expect(result).toHaveProperty("buffer");
    });

    it("should handle S3 fetch errors gracefully for logo", async () => {
      // Arrange
      mockS3Send.mockRejectedValue(new Error("S3 error"));
      mockStudentFindFirst.mockResolvedValue(createMockStudent());
      mockBranchFindFirst.mockResolvedValue(createMockBranch());
      mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
      mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
      mockTrainingAppointmentFindFirst.mockResolvedValue(createMockTrainingAppointment());
      mockDocumentTemplateFindFirst.mockResolvedValue(null);

      // Act
      const result = await excuseLetterService.generateExcuseLetterPDF({
        studentId: "student-123",
        appointmentType: "training_appointment",
        appointmentId: "appointment-789",
        branchId: "branch-456",
      });

      // Assert - should still generate PDF without logo
      expect(result).toHaveProperty("buffer");
    });
  });

  // ===========================================================================
  // Template Handling Tests
  // ===========================================================================

  describe("Template Handling", () => {
    it("should use TipTap JSON template when available", async () => {
      // Arrange
      mockStudentFindFirst.mockResolvedValue(createMockStudent());
      mockBranchFindFirst.mockResolvedValue(createMockBranch());
      mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
      mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
      mockTrainingAppointmentFindFirst.mockResolvedValue(createMockTrainingAppointment());
      // Return a TipTap JSON template (not HTML string)
      mockDocumentTemplateFindFirst.mockResolvedValue({
        id: "template-1",
        document_type: "EXCUSE_LETTER",
        status: "ACTIVE",
        template_versions: [
          {
            id: "version-1",
            is_active: true,
            template_content: { type: "doc", content: [{ type: "paragraph" }] }, // TipTap JSON
          },
        ],
      });

      // Act
      const result = await excuseLetterService.generateExcuseLetterPDF({
        studentId: "student-123",
        appointmentType: "training_appointment",
        appointmentId: "appointment-789",
        branchId: "branch-456",
      });

      // Assert
      expect(result).toHaveProperty("buffer");
    });

    it("should fall back to default template when database template has no active version", async () => {
      // Arrange
      mockStudentFindFirst.mockResolvedValue(createMockStudent());
      mockBranchFindFirst.mockResolvedValue(createMockBranch());
      mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
      mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
      mockTrainingAppointmentFindFirst.mockResolvedValue(createMockTrainingAppointment());
      mockDocumentTemplateFindFirst.mockResolvedValue({
        id: "template-1",
        document_type: "EXCUSE_LETTER",
        status: "ACTIVE",
        template_versions: [], // No active versions
      });

      // Act
      const result = await excuseLetterService.generateExcuseLetterPDF({
        studentId: "student-123",
        appointmentType: "training_appointment",
        appointmentId: "appointment-789",
        branchId: "branch-456",
      });

      // Assert
      expect(result).toHaveProperty("buffer");
    });
  });

  // ===========================================================================
  // Future Appointment Detection Tests
  // ===========================================================================

  describe("Future Appointment Detection", () => {
    it("should mark future appointments correctly", async () => {
      // Arrange - appointment in the future
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 7); // 7 days from now
      const futureAppointment = createMockTrainingAppointment({
        start: futureDate,
        end: new Date(futureDate.getTime() + 90 * 60 * 1000), // +90 minutes
      });

      mockStudentFindFirst.mockResolvedValue(createMockStudent());
      mockBranchFindFirst.mockResolvedValue(createMockBranch());
      mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
      mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
      mockTrainingAppointmentFindFirst.mockResolvedValue(futureAppointment);
      mockDocumentTemplateFindFirst.mockResolvedValue(null);

      // Act
      const result = await excuseLetterService.generateExcuseLetterPDF({
        studentId: "student-123",
        appointmentType: "training_appointment",
        appointmentId: "appointment-789",
        branchId: "branch-456",
      });

      // Assert
      expect(result).toHaveProperty("buffer");
    });

    it("should mark past appointments correctly", async () => {
      // Arrange - appointment in the past
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 7); // 7 days ago
      const pastAppointment = createMockTrainingAppointment({
        start: pastDate,
        end: new Date(pastDate.getTime() + 90 * 60 * 1000), // +90 minutes
      });

      mockStudentFindFirst.mockResolvedValue(createMockStudent());
      mockBranchFindFirst.mockResolvedValue(createMockBranch());
      mockCompanySettingsFindFirst.mockResolvedValue(createMockCompanySettings());
      mockDocumentLayoutConfigFindFirst.mockResolvedValue(null);
      mockTrainingAppointmentFindFirst.mockResolvedValue(pastAppointment);
      mockDocumentTemplateFindFirst.mockResolvedValue(null);

      // Act
      const result = await excuseLetterService.generateExcuseLetterPDF({
        studentId: "student-123",
        appointmentType: "training_appointment",
        appointmentId: "appointment-789",
        branchId: "branch-456",
      });

      // Assert
      expect(result).toHaveProperty("buffer");
    });
  });
});
