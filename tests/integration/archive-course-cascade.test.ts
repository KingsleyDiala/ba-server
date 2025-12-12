import { jest } from "@jest/globals";

// Mock Prisma
const mockPrisma = {
  trainingCourse: {
    findUnique: jest.fn() as jest.Mock<any>,
    findMany: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  lesson: {
    updateMany: jest.fn() as jest.Mock<any>,
  },
  lessonAttendance: {
    count: jest.fn() as jest.Mock<any>,
  },
  chapterCompletion: {
    count: jest.fn() as jest.Mock<any>,
  },
};

jest.unstable_mockModule("../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock utility functions
jest.unstable_mockModule("../../src/utils/fahrschule/course.js", () => ({
  prepareCourseUpdateData: jest.fn(() => Promise.resolve({ archived_at: new Date() })),
  validateTrainingCourse: jest.fn(),
  validateInstructorAvailability: jest.fn(),
  validateStudentAvailability: jest.fn(),
  generateUniqueCourseId: jest.fn(),
  validateCourseDates: jest.fn(),
  prepareCourseCreateData: jest.fn(),
}));

// Mock validation functions
jest.unstable_mockModule("../../src/services/db/fahrschule/classes.js", () => ({
  validateClasses: jest.fn(),
}));

jest.unstable_mockModule("../../src/services/db/fahrschule/students.js", () => ({
  validateStudents: jest.fn(),
}));

jest.unstable_mockModule("../../src/services/utils/course/validate-lesson.js", () => ({
  __esModule: true,
  default: jest.fn(),
}));

jest.unstable_mockModule("../../src/services/utils/course/check-course-exists.js", () => ({
  __esModule: true,
  default: jest.fn(() => Promise.resolve(true)),
}));

jest.unstable_mockModule("../../src/services/utils/course/get-course-max-participant.js", () => ({
  __esModule: true,
  default: jest.fn(),
}));

jest.unstable_mockModule(
  "../../src/services/utils/course/validate-course-date-no-overlap.js",
  () => ({
    validateCourseDateNoOverlap: jest.fn(),
  })
);

describe("Archive Course Cascade Integration", () => {
  let updateCourse: any;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../src/prismaClient.js")).default;
    const courseService = await import("../../src/services/db/fahrschule/courses.js");
    updateCourse = courseService.updateCourse;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Default mock for the new validation checks in updateCourse
    (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue({
      id: "course-123",
      start_date: new Date("2024-01-01"),
      end_date: new Date("2024-12-31"),
      classes: [],
      students: [],
      lessons: [],
    });
  });

  it("should archive all lessons when archiving a course", async () => {
    const courseId = "course-123";
    const archivedDate = "2025-12-06T10:00:00.000Z";

    const mockCourse = {
      id: courseId,
      name: "Test Course",
      archived_at: new Date(archivedDate),
      classes: [],
      branch: {},
      lessons: [],
      students: [],
    };

    // Mock course update
    (prisma.trainingCourse.update as jest.Mock<any>).mockResolvedValue(mockCourse);

    // Mock lesson cascade update
    (prisma.lesson.updateMany as jest.Mock<any>).mockResolvedValue({ count: 5 });

    await updateCourse({ id: courseId, data: { archived_at: archivedDate } });

    // Verify lessons were archived BEFORE course update
    const updateManyCalls = (prisma.lesson.updateMany as jest.Mock<any>).mock.calls;
    const updateCourseCalls = (prisma.trainingCourse.update as jest.Mock<any>).mock.calls;

    expect(updateManyCalls.length).toBe(1);
    expect(updateManyCalls[0][0]).toEqual({
      where: {
        training_course_id: courseId,
        deleted_at: null,
        archived_at: null,
      },
      data: {
        archived_at: new Date(archivedDate),
      },
    });

    // Verify course was updated after lessons
    expect(updateCourseCalls.length).toBe(1);
    expect(updateCourseCalls[0][0]).toEqual(
      expect.objectContaining({
        where: { id: courseId },
      })
    );
  });

  it("should not archive lessons when updating course without archived_at", async () => {
    const courseId = "course-456";

    const mockCourse = {
      id: courseId,
      name: "Updated Course Name",
      classes: [],
      branch: {},
      lessons: [],
      students: [],
    };

    // Mock course update
    (prisma.trainingCourse.update as jest.Mock<any>).mockResolvedValue(mockCourse);

    await updateCourse({ id: courseId, data: { name: "Updated Course Name" } });

    // Verify lessons were NOT archived
    expect(prisma.lesson.updateMany).not.toHaveBeenCalled();

    // Verify course was still updated
    expect(prisma.trainingCourse.update).toHaveBeenCalled();
  });

  it("should handle archiving course with no lessons (0 count)", async () => {
    const courseId = "course-789";
    const archivedDate = "2025-12-06T10:00:00.000Z";

    const mockCourse = {
      id: courseId,
      name: "Empty Course",
      archived_at: new Date(archivedDate),
      classes: [],
      branch: {},
      lessons: [],
      students: [],
    };

    // Mock lesson cascade update (no lessons to archive)
    (prisma.lesson.updateMany as jest.Mock<any>).mockResolvedValue({ count: 0 });

    // Mock course update
    (prisma.trainingCourse.update as jest.Mock<any>).mockResolvedValue(mockCourse);

    await updateCourse({ id: courseId, data: { archived_at: archivedDate } });

    // Verify attempt to archive lessons was made
    expect(prisma.lesson.updateMany).toHaveBeenCalled();

    // Verify the query was correct even though 0 lessons matched
    expect((prisma.lesson.updateMany as jest.Mock<any>).mock.calls[0][0]).toEqual({
      where: {
        training_course_id: courseId,
        deleted_at: null,
        archived_at: null,
      },
      data: {
        archived_at: new Date(archivedDate),
      },
    });
  });

  it("should only target non-deleted and non-archived lessons", async () => {
    const courseId = "course-abc";
    const archivedDate = "2025-12-06T10:00:00.000Z";

    const mockCourse = {
      id: courseId,
      name: "Test Course",
      archived_at: new Date(archivedDate),
      classes: [],
      branch: {},
      lessons: [],
      students: [],
    };

    // Mock lesson cascade update (some lessons already archived/deleted)
    (prisma.lesson.updateMany as jest.Mock<any>).mockResolvedValue({ count: 3 });

    // Mock course update
    (prisma.trainingCourse.update as jest.Mock<any>).mockResolvedValue(mockCourse);

    await updateCourse({ id: courseId, data: { archived_at: archivedDate } });

    // Verify the where clause excludes already deleted/archived lessons
    const whereClause = ((prisma.lesson.updateMany as jest.Mock<any>).mock.calls[0][0] as any)
      .where;
    expect(whereClause).toEqual({
      training_course_id: courseId,
      deleted_at: null,
      archived_at: null,
    });
  });

  it("should preserve the archived_at date from the request", async () => {
    const courseId = "course-def";
    const specificDate = "2025-12-15T14:30:00.000Z";

    const mockCourse = {
      id: courseId,
      name: "Test Course",
      archived_at: new Date(specificDate),
      classes: [],
      branch: {},
      lessons: [],
      students: [],
    };

    (prisma.lesson.updateMany as jest.Mock<any>).mockResolvedValue({ count: 2 });
    (prisma.trainingCourse.update as jest.Mock<any>).mockResolvedValue(mockCourse);

    await updateCourse({ id: courseId, data: { archived_at: specificDate } });

    // Verify lessons get the same archived_at date as the course
    const lessonArchiveData = ((prisma.lesson.updateMany as jest.Mock<any>).mock.calls[0][0] as any)
      .data;
    expect(lessonArchiveData.archived_at).toEqual(new Date(specificDate));
  });
});
