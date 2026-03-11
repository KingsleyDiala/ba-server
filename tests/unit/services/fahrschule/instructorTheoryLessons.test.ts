/**
 * Instructor Theory Lessons Service Tests
 * Tests for getInstructorTheoryLessonsService
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock prisma client
const mockLesson = {
  findMany: jest.fn() as jest.Mock<any>,
  count: jest.fn() as jest.Mock<any>,
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    lesson: mockLesson,
  },
}));

// Mock dependencies that lessonService imports
jest.unstable_mockModule("../../../../src/utils/fahrschule/course.js", () => ({
  validateTrainingCourse: jest.fn(),
  validateInstructorAvailability: jest.fn(),
  validateStudentAvailability: jest.fn(),
}));

jest.unstable_mockModule("../../../../src/services/db/fahrschule/students.js", () => ({
  validateStudents: jest.fn(),
}));

const mockServiceMessages = {
  validation: {
    recordNotFound: (entity: string) => `${entity} not found`,
    fieldRequired: (field: string) => `${field} is required`,
    cannotCancelLessonWithSignatures: jest.fn(),
    cannotDeleteLessonWithSignatures: jest.fn(),
    lessonOutsideCourseDates: jest.fn(),
    cannotRemoveChaptersWithSignatures: jest.fn(),
    cannotAddStudentsWithSignatures: jest.fn(),
    cannotChangeInstructorWithSignatures: jest.fn(),
    cannotChangeDatetimeWithSignatures: jest.fn(),
  },
};
jest.unstable_mockModule("../../../../src/utils/service-translation-helper.js", () => ({
  serviceMessages: mockServiceMessages,
  createServiceMessages: () => mockServiceMessages,
}));

jest.unstable_mockModule("../../../../src/utils/document-validation-helper.js", () => ({
  validateMultipleStudentsDocumentsForActivity: jest.fn(),
}));

jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/lessonAttendanceService.js",
  () => ({
    syncLessonAttendances: jest.fn(),
    countSignedAttendances: jest.fn(),
  })
);

jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/regulatoryValidationService.js",
  () => ({
    validateTheoryLessonDuration: jest.fn(),
    validateMaxTheoryLessonsPerDay: jest.fn(),
  })
);

jest.unstable_mockModule("i18next", () => ({
  __esModule: true,
  default: { t: jest.fn((key: string) => key) },
}));

jest.unstable_mockModule("date-fns", () => ({
  format: jest.fn((date: Date) => date.toISOString()),
}));

describe("getInstructorTheoryLessonsService", () => {
  let getInstructorTheoryLessonsService: any;

  beforeAll(async () => {
    const lessonService = await import("../../../../src/services/db/fahrschule/lessonService.js");
    getInstructorTheoryLessonsService = lessonService.getInstructorTheoryLessonsService;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const createMockLesson = (overrides: Record<string, any> = {}) => ({
    id: "lesson-1",
    description: "Theory lesson 1",
    start: new Date("2025-06-01T14:00:00Z"),
    end: new Date("2025-06-01T15:30:00Z"),
    status: "SCHEDULED",
    instructor_id: "instructor-1",
    training_course_id: "course-1",
    chapters: [{ id: "ch-1", name: "Road Safety" }],
    training_course: {
      classes: [{ id: "class-1", name: "Class B" }],
    },
    attendances: [
      { id: "att-1", status: "PRESENT", signature_id: "sig-1" },
      { id: "att-2", status: "PENDING", signature_id: null },
      { id: "att-3", status: "ABSENT", signature_id: null },
    ],
    ...overrides,
  });

  it("should return theory lessons for an instructor", async () => {
    const mockLessonData = createMockLesson();

    mockLesson.findMany.mockResolvedValue([mockLessonData]);
    mockLesson.count
      .mockResolvedValueOnce(1) // total
      .mockResolvedValueOnce(1) // upcoming
      .mockResolvedValueOnce(0); // past

    const result = await getInstructorTheoryLessonsService("instructor-1");

    expect(result.data).toHaveLength(1);
    expect(result.total).toBe(1);
    expect(result.upcoming_count).toBe(1);
    expect(result.past_count).toBe(0);
  });

  it("should include attendance summary with correct counts", async () => {
    const mockLessonData = createMockLesson({
      attendances: [
        { id: "att-1", status: "PRESENT", signature_id: "sig-1" },
        { id: "att-2", status: "PRESENT", signature_id: "sig-2" },
        { id: "att-3", status: "PENDING", signature_id: null },
        { id: "att-4", status: "ABSENT", signature_id: null },
        { id: "att-5", status: "EXCUSED", signature_id: null },
      ],
    });

    mockLesson.findMany.mockResolvedValue([mockLessonData]);
    mockLesson.count.mockResolvedValue(1);

    const result = await getInstructorTheoryLessonsService("instructor-1");
    const summary = result.data[0].attendance_summary;

    expect(summary.total).toBe(5);
    expect(summary.present).toBe(2);
    expect(summary.pending).toBe(1);
    expect(summary.absent).toBe(1);
    expect(summary.excused).toBe(1);
    expect(summary.signed).toBe(2);
  });

  it("should filter upcoming lessons by status", async () => {
    mockLesson.findMany.mockResolvedValue([]);
    mockLesson.count.mockResolvedValue(0);

    await getInstructorTheoryLessonsService("instructor-1", { status: "upcoming" });

    const findManyCall = mockLesson.findMany.mock.calls[0][0];
    expect(findManyCall.where.start).toBeDefined();
    expect(findManyCall.where.start.gte).toBeInstanceOf(Date);
  });

  it("should filter past lessons by status", async () => {
    mockLesson.findMany.mockResolvedValue([]);
    mockLesson.count.mockResolvedValue(0);

    await getInstructorTheoryLessonsService("instructor-1", { status: "past" });

    const findManyCall = mockLesson.findMany.mock.calls[0][0];
    expect(findManyCall.where.end).toBeDefined();
    expect(findManyCall.where.end.lt).toBeInstanceOf(Date);
  });

  it("should return all lessons when status is 'all'", async () => {
    mockLesson.findMany.mockResolvedValue([]);
    mockLesson.count.mockResolvedValue(0);

    await getInstructorTheoryLessonsService("instructor-1", { status: "all" });

    const findManyCall = mockLesson.findMany.mock.calls[0][0];
    expect(findManyCall.where.start).toBeUndefined();
    expect(findManyCall.where.end).toBeUndefined();
  });

  it("should handle pagination correctly", async () => {
    mockLesson.findMany.mockResolvedValue([]);
    mockLesson.count.mockResolvedValue(0);

    await getInstructorTheoryLessonsService(
      "instructor-1",
      {},
      { page: 2, limit: 10 }
    );

    const findManyCall = mockLesson.findMany.mock.calls[0][0];
    expect(findManyCall.skip).toBe(10); // (page 2 - 1) * limit 10
    expect(findManyCall.take).toBe(10);
  });

  it("should return empty results when no lessons exist", async () => {
    mockLesson.findMany.mockResolvedValue([]);
    mockLesson.count.mockResolvedValue(0);

    const result = await getInstructorTheoryLessonsService("instructor-1");

    expect(result.data).toHaveLength(0);
    expect(result.total).toBe(0);
  });

  it("should extract class from training_course", async () => {
    const mockLessonData = createMockLesson({
      training_course: {
        classes: [{ id: "class-b", name: "Klasse B" }],
      },
    });

    mockLesson.findMany.mockResolvedValue([mockLessonData]);
    mockLesson.count.mockResolvedValue(1);

    const result = await getInstructorTheoryLessonsService("instructor-1");

    expect(result.data[0].class).toEqual({ id: "class-b", name: "Klasse B" });
  });

  it("should handle lessons with no training_course classes", async () => {
    const mockLessonData = createMockLesson({
      training_course: { classes: [] },
    });

    mockLesson.findMany.mockResolvedValue([mockLessonData]);
    mockLesson.count.mockResolvedValue(1);

    const result = await getInstructorTheoryLessonsService("instructor-1");

    expect(result.data[0].class).toBeNull();
  });

  it("should handle lessons with no attendances", async () => {
    const mockLessonData = createMockLesson({ attendances: [] });

    mockLesson.findMany.mockResolvedValue([mockLessonData]);
    mockLesson.count.mockResolvedValue(1);

    const result = await getInstructorTheoryLessonsService("instructor-1");
    const summary = result.data[0].attendance_summary;

    expect(summary.total).toBe(0);
    expect(summary.present).toBe(0);
    expect(summary.signed).toBe(0);
  });

  it("should mark past lessons with is_past = true", async () => {
    const pastLesson = createMockLesson({
      start: new Date("2020-01-01T14:00:00Z"),
      end: new Date("2020-01-01T15:30:00Z"),
    });

    mockLesson.findMany.mockResolvedValue([pastLesson]);
    mockLesson.count.mockResolvedValue(1);

    const result = await getInstructorTheoryLessonsService("instructor-1");

    expect(result.data[0].is_past).toBe(true);
  });

  it("should query lessons filtered by instructor_id and not deleted", async () => {
    mockLesson.findMany.mockResolvedValue([]);
    mockLesson.count.mockResolvedValue(0);

    await getInstructorTheoryLessonsService("instructor-1");

    const findManyCall = mockLesson.findMany.mock.calls[0][0];
    // training_course_id is a required (non-nullable) field, so no explicit filter needed
    expect(findManyCall.where.instructor_id).toBe("instructor-1");
    expect(findManyCall.where.deleted_at).toBeNull();
  });
});
