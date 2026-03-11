import { jest } from "@jest/globals";
import { BadRequestError, NotFoundError } from "../../../../src/middleware/appError.js";

// Mock prisma client
const mockPrisma = {
  trainingCourse: {
    findUnique: jest.fn() as jest.Mock<any>,
  },
  chapter: {
    findMany: jest.fn() as jest.Mock<any>,
  },
  lesson: {
    findUnique: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  lessonAttendance: {
    update: jest.fn() as jest.Mock<any>,
    count: jest.fn() as jest.Mock<any>,
  },
  student: {
    findUnique: jest.fn() as jest.Mock<any>,
  },
  drivingInstructor: {
    findUnique: jest.fn() as jest.Mock<any>,
  },
  trainingProgress: {
    findFirst: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  $transaction: jest.fn() as jest.Mock<any>,
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock i18next
const mockI18next = {
  t: jest.fn((key: string, options?: any) => {
    if (key === "errors:lesson.invalid_chapters_for_course") {
      return `The following chapters do not belong to any class in this course: ${options?.chapterNames}. Please select chapters that belong to the course classes.`;
    }
    return key;
  }),
};

jest.unstable_mockModule("i18next", () => ({
  __esModule: true,
  default: mockI18next,
}));

// Mock other dependencies
jest.unstable_mockModule("../../../../src/utils/fahrschule/course.js", () => ({
  validateTrainingCourse: jest.fn() as jest.Mock<any>,
  validateInstructorAvailability: jest.fn() as jest.Mock<any>,
  validateStudentAvailability: jest.fn() as jest.Mock<any>,
}));

jest.unstable_mockModule("../../../../src/services/db/fahrschule/students.js", () => ({
  validateStudents: jest.fn() as jest.Mock<any>,
}));

const mockServiceMessages = {
  validation: {
    recordNotFound: (entity: string) => `${entity} not found`,
    fieldRequired: (field: string) => `${field} is required`,
    cannotCancelLessonWithSignatures: (count: number) =>
      `Cannot cancel lesson - ${count} student(s) have already signed their attendance`,
    cannotDeleteLessonWithSignatures: (count: number) =>
      `Cannot delete lesson - ${count} student(s) have already signed their attendance`,
    lessonOutsideCourseDates: (courseStart: string, courseEnd: string) =>
      `Lesson dates must fall within the course period (${courseStart} - ${courseEnd})`,
    cannotRemoveChaptersWithSignatures: (count: number) =>
      `Cannot remove chapters from lesson - ${count} student(s) have already signed their attendance`,
    cannotAddStudentsWithSignatures: (count: number) =>
      `Cannot add students to lesson - ${count} student(s) have already signed their attendance`,
    cannotChangeInstructorWithSignatures: (count: number) =>
      `Cannot change instructor - ${count} student(s) have already signed their attendance`,
    cannotChangeDatetimeWithSignatures: (count: number) =>
      `Cannot change lesson date/time - ${count} student(s) have already signed their attendance`,
  },
};
jest.unstable_mockModule("../../../../src/utils/service-translation-helper.js", () => ({
  serviceMessages: mockServiceMessages,
  createServiceMessages: () => mockServiceMessages,
}));

jest.unstable_mockModule("../../../../src/utils/document-validation-helper.js", () => ({
  validateMultipleStudentsDocumentsForActivity: jest.fn() as jest.Mock<any>,
}));

jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/lessonAttendanceService.js",
  () => ({
    syncLessonAttendances: jest.fn() as jest.Mock<any>,
    countSignedAttendances: jest.fn() as jest.Mock<any>,
  })
);

jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/regulatoryValidationService.js",
  () => ({
    validateTheoryLessonDuration: jest.fn() as jest.Mock<any>,
    validateMaxTheoryLessonsPerDay: jest.fn() as jest.Mock<any>,
  })
);

describe("Lesson Service - Chapter Validation", () => {
  let lessonService: any;
  let prisma: any;
  let i18next: any;
  let courseUtils: any;
  let lessonAttendanceService: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    i18next = (await import("i18next")).default;
    courseUtils = await import("../../../../src/utils/fahrschule/course.js");
    lessonAttendanceService = await import(
      "../../../../src/services/db/fahrschule/lessonAttendanceService.js"
    );
    lessonService = await import("../../../../src/services/db/fahrschule/lessonService.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Mock countSignedAttendances to return 0 by default (no signed attendances)
    (lessonAttendanceService.countSignedAttendances as jest.Mock<any>).mockResolvedValue(0);
    // Default: instructor exists, is active, and has no expiry
    (prisma.drivingInstructor.findUnique as jest.Mock<any>).mockResolvedValue({
      status: "ACTIVE",
      active_till: null,
    });
  });

  describe("validateChaptersForCourse", () => {
    const mockCourse = {
      id: "course-1",
      classes: [{ id: "class-1" }, { id: "class-2" }, { id: "class-3" }],
    };

    it("should pass validation when all chapters belong to course classes", async () => {
      const chapterIds = ["chapter-1", "chapter-2"];
      const mockChapters = [
        { id: "chapter-1", name: "Traffic Rules", classes: [{ id: "class-1" }] },
        { id: "chapter-2", name: "Road Signs", classes: [{ id: "class-2" }] },
      ];

      (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue(mockCourse);
      (prisma.chapter.findMany as jest.Mock<any>).mockResolvedValue(mockChapters);
      (courseUtils.validateTrainingCourse as jest.Mock<any>).mockResolvedValue(undefined);

      const payload = {
        training_course_id: "course-1",
        chapter_id: chapterIds,
        start: "2025-12-10T10:00:00Z",
        end: "2025-12-10T12:00:00Z",
        instructor_id: "instructor-1",
        status: "scheduled",
      };

      await expect(
        lessonService.createLessonService({ payload, language: "en" })
      ).resolves.not.toThrow();

      expect(prisma.trainingCourse.findUnique).toHaveBeenCalledWith({
        where: { id: "course-1" },
        include: {
          classes: {
            where: { deleted_at: null },
            select: { id: true },
          },
        },
      });

      expect(prisma.chapter.findMany).toHaveBeenCalledWith({
        where: {
          id: { in: chapterIds },
          deleted_at: null,
        },
        select: {
          id: true,
          name: true,
          classes: {
            select: { id: true },
          },
        },
      });
    });

    it("should throw BadRequestError when chapters belong to classes not in the course", async () => {
      const chapterIds = ["chapter-1", "chapter-2", "chapter-3"];
      const mockChapters = [
        { id: "chapter-1", name: "Traffic Rules", classes: [{ id: "class-1" }] },
        { id: "chapter-2", name: "Advanced Parking", classes: [{ id: "class-4" }] }, // Invalid class
        { id: "chapter-3", name: "Highway Driving", classes: [{ id: "class-5" }] }, // Invalid class
      ];

      (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue(mockCourse);
      (prisma.chapter.findMany as jest.Mock<any>).mockResolvedValue(mockChapters);
      (courseUtils.validateTrainingCourse as jest.Mock<any>).mockResolvedValue(undefined);

      const payload = {
        training_course_id: "course-1",
        chapter_id: chapterIds,
        start: "2025-12-10T10:00:00Z",
        end: "2025-12-10T12:00:00Z",
        instructor_id: "instructor-1",
        status: "scheduled",
      };

      await expect(lessonService.createLessonService({ payload, language: "en" })).rejects.toThrow(
        BadRequestError
      );

      await expect(lessonService.createLessonService({ payload, language: "en" })).rejects.toThrow(
        /Advanced Parking, Highway Driving/
      );
    });

    it("should include chapter names (not IDs) in error message", async () => {
      const chapterIds = ["chapter-1"];
      const mockChapters = [
        { id: "chapter-1", name: "Emergency Procedures", classes: [{ id: "class-99" }] }, // Invalid class
      ];

      (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue(mockCourse);
      (prisma.chapter.findMany as jest.Mock<any>).mockResolvedValue(mockChapters);
      (courseUtils.validateTrainingCourse as jest.Mock<any>).mockResolvedValue(undefined);

      const payload = {
        training_course_id: "course-1",
        chapter_id: chapterIds,
        start: "2025-12-10T10:00:00Z",
        end: "2025-12-10T12:00:00Z",
        instructor_id: "instructor-1",
        status: "scheduled",
      };

      await expect(lessonService.createLessonService({ payload, language: "en" })).rejects.toThrow(
        /Emergency Procedures/
      );

      // Verify it doesn't include the ID
      try {
        await lessonService.createLessonService({ payload, language: "en" });
      } catch (error: any) {
        expect(error.message).not.toContain("chapter-1");
      }
    });

    it("should list ALL invalid chapters in error message", async () => {
      const chapterIds = ["chapter-1", "chapter-2", "chapter-3", "chapter-4"];
      const mockChapters = [
        { id: "chapter-1", name: "Valid Chapter", classes: [{ id: "class-1" }] },
        { id: "chapter-2", name: "Invalid One", classes: [{ id: "class-10" }] },
        { id: "chapter-3", name: "Invalid Two", classes: [{ id: "class-11" }] },
        { id: "chapter-4", name: "Invalid Three", classes: [{ id: "class-12" }] },
      ];

      (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue(mockCourse);
      (prisma.chapter.findMany as jest.Mock<any>).mockResolvedValue(mockChapters);
      (courseUtils.validateTrainingCourse as jest.Mock<any>).mockResolvedValue(undefined);

      const payload = {
        training_course_id: "course-1",
        chapter_id: chapterIds,
        start: "2025-12-10T10:00:00Z",
        end: "2025-12-10T12:00:00Z",
        instructor_id: "instructor-1",
        status: "scheduled",
      };

      try {
        await lessonService.createLessonService({ payload, language: "en" });
        fail("Should have thrown BadRequestError");
      } catch (error: any) {
        expect(error.message).toContain("Invalid One");
        expect(error.message).toContain("Invalid Two");
        expect(error.message).toContain("Invalid Three");
        expect(error.message).not.toContain("Valid Chapter");
      }
    });

    it("should use localized error message based on language parameter", async () => {
      const chapterIds = ["chapter-1"];
      const mockChapters = [
        { id: "chapter-1", name: "Test Chapter", classes: [{ id: "class-99" }] },
      ];

      (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue(mockCourse);
      (prisma.chapter.findMany as jest.Mock<any>).mockResolvedValue(mockChapters);
      (courseUtils.validateTrainingCourse as jest.Mock<any>).mockResolvedValue(undefined);

      const payload = {
        training_course_id: "course-1",
        chapter_id: chapterIds,
        start: "2025-12-10T10:00:00Z",
        end: "2025-12-10T12:00:00Z",
        instructor_id: "instructor-1",
        status: "scheduled",
      };

      try {
        await lessonService.createLessonService({ payload, language: "de" });
      } catch (error) {
        // Verify i18next was called with German language
        expect(i18next.t).toHaveBeenCalledWith(
          "errors:lesson.invalid_chapters_for_course",
          expect.objectContaining({ lng: "de" })
        );
      }
    });

    it("should throw NotFoundError when training course does not exist", async () => {
      const chapterIds = ["chapter-1"];

      (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue(null);
      (courseUtils.validateTrainingCourse as jest.Mock<any>).mockResolvedValue(undefined);

      const payload = {
        training_course_id: "non-existent-course",
        chapter_id: chapterIds,
        start: "2025-12-10T10:00:00Z",
        end: "2025-12-10T12:00:00Z",
        instructor_id: "instructor-1",
        status: "scheduled",
      };

      await expect(lessonService.createLessonService({ payload, language: "en" })).rejects.toThrow(
        NotFoundError
      );

      await expect(lessonService.createLessonService({ payload, language: "en" })).rejects.toThrow(
        /Training Course not found/
      );
    });

    it("should skip chapter validation when no chapters are provided", async () => {
      // Course date validation will still call findUnique
      const mockCourseForDates = {
        id: "course-1",
        start_date: new Date("2025-01-01"),
        end_date: new Date("2025-12-31"),
      };

      (courseUtils.validateTrainingCourse as jest.Mock<any>).mockResolvedValue(undefined);
      (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue(mockCourseForDates);
      (prisma.lesson.create as jest.Mock<any>).mockResolvedValue({
        id: "lesson-1",
        training_course_id: "course-1",
      });

      const payload = {
        training_course_id: "course-1",
        chapter_id: [],
        start: "2025-12-10T10:00:00Z",
        end: "2025-12-10T12:00:00Z",
        instructor_id: "instructor-1",
        status: "scheduled",
      };

      await lessonService.createLessonService({ payload, language: "en" });

      // Chapter validation should not be called (no chapters), but course date validation is called
      expect(prisma.chapter.findMany).not.toHaveBeenCalled();
    });

    it("should skip chapter validation when chapter_id is undefined", async () => {
      // Course date validation will still call findUnique
      const mockCourseForDates = {
        id: "course-1",
        start_date: new Date("2025-01-01"),
        end_date: new Date("2025-12-31"),
      };

      (courseUtils.validateTrainingCourse as jest.Mock<any>).mockResolvedValue(undefined);
      (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue(mockCourseForDates);
      (prisma.lesson.create as jest.Mock<any>).mockResolvedValue({
        id: "lesson-1",
        training_course_id: "course-1",
      });

      const payload = {
        training_course_id: "course-1",
        start: "2025-12-10T10:00:00Z",
        end: "2025-12-10T12:00:00Z",
        instructor_id: "instructor-1",
        status: "scheduled",
      };

      await lessonService.createLessonService({ payload, language: "en" });

      // Chapter validation should not be called (no chapters), but course date validation is called
      expect(prisma.chapter.findMany).not.toHaveBeenCalled();
    });

    it("should only validate non-deleted classes and chapters", async () => {
      const chapterIds = ["chapter-1"];

      (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue(mockCourse);
      (prisma.chapter.findMany as jest.Mock<any>).mockResolvedValue([]);
      (courseUtils.validateTrainingCourse as jest.Mock<any>).mockResolvedValue(undefined);

      const payload = {
        training_course_id: "course-1",
        chapter_id: chapterIds,
        start: "2025-12-10T10:00:00Z",
        end: "2025-12-10T12:00:00Z",
        instructor_id: "instructor-1",
        status: "scheduled",
      };

      await lessonService.createLessonService({ payload, language: "en" });

      // Verify soft-delete filter was applied
      expect(prisma.trainingCourse.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            classes: expect.objectContaining({
              where: { deleted_at: null },
            }),
          }),
        })
      );

      expect(prisma.chapter.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
          }),
        })
      );
    });
  });

  describe("updateLessonService - Chapter Validation", () => {
    const mockCourse = {
      id: "course-1",
      classes: [{ id: "class-1" }, { id: "class-2" }],
    };

    const mockLesson = {
      id: "lesson-1",
      training_course_id: "course-1",
      start: new Date("2025-12-10T10:00:00Z"),
      end: new Date("2025-12-10T11:00:00Z"),
      status: "SCHEDULED",
      progress_counted: false,
      chapters: [],
      attendances: [],
    };

    beforeEach(() => {
      // Setup transaction mock to execute the callback
      (prisma.$transaction as jest.Mock<any>).mockImplementation(async (callback: any) => {
        return callback(prisma);
      });
    });

    it("should validate chapters when updating lesson with new chapters", async () => {
      const chapterIds = ["chapter-1", "chapter-2"];
      const mockChapters = [
        { id: "chapter-1", name: "Chapter 1", classes: [{ id: "class-1" }] },
        { id: "chapter-2", name: "Chapter 2", classes: [{ id: "class-2" }] },
      ];

      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLesson);
      (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue(mockCourse);
      (prisma.chapter.findMany as jest.Mock<any>).mockResolvedValue(mockChapters);
      (prisma.lesson.update as jest.Mock<any>).mockResolvedValue({
        ...mockLesson,
        chapter_id: chapterIds,
      });

      await lessonService.updateLessonService({
        id: "lesson-1",
        data: { chapter_id: chapterIds },
        language: "en",
      });

      expect(prisma.lesson.findUnique).toHaveBeenCalledWith({
        where: { id: "lesson-1" },
        select: {
          training_course_id: true,
          start: true,
          end: true,
          status: true,
          instructor_id: true,
          progress_counted: true,
          chapters: { select: { id: true, classes: { select: { id: true } } } },
          attendances: {
            where: { deleted_at: null },
            select: { id: true, student_id: true, status: true, progress_counted: true },
          },
        },
      });

      expect(prisma.trainingCourse.findUnique).toHaveBeenCalled();
      expect(prisma.chapter.findMany).toHaveBeenCalled();
    });

    it("should throw error when updating with invalid chapters", async () => {
      const chapterIds = ["chapter-1"];
      const mockChapters = [
        { id: "chapter-1", name: "Invalid Chapter", classes: [{ id: "class-99" }] },
      ];

      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLesson);
      (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue(mockCourse);
      (prisma.chapter.findMany as jest.Mock<any>).mockResolvedValue(mockChapters);

      await expect(
        lessonService.updateLessonService({
          id: "lesson-1",
          data: { chapter_id: chapterIds },
          language: "en",
        })
      ).rejects.toThrow(BadRequestError);

      await expect(
        lessonService.updateLessonService({
          id: "lesson-1",
          data: { chapter_id: chapterIds },
          language: "en",
        })
      ).rejects.toThrow(/Invalid Chapter/);
    });

    it("should skip validation when updating without chapters", async () => {
      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLesson);
      (prisma.lesson.update as jest.Mock<any>).mockResolvedValue({
        ...mockLesson,
        status: "SCHEDULED",
      });

      await lessonService.updateLessonService({
        id: "lesson-1",
        data: { description: "updated" },
        language: "en",
      });

      // Validation should not be called when chapters aren't being updated
      expect(prisma.trainingCourse.findUnique).not.toHaveBeenCalled();
      expect(prisma.chapter.findMany).not.toHaveBeenCalled();
    });

    it("should skip validation when chapter_id is empty array", async () => {
      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLesson);
      (prisma.lesson.update as jest.Mock<any>).mockResolvedValue({ ...mockLesson });

      await lessonService.updateLessonService({
        id: "lesson-1",
        data: { chapter_id: [] },
        language: "en",
      });

      // Validation should not be called for empty array
      expect(prisma.trainingCourse.findUnique).not.toHaveBeenCalled();
      expect(prisma.chapter.findMany).not.toHaveBeenCalled();
    });
  });

  describe("Edge Cases", () => {
    it("should handle course with no classes", async () => {
      const mockCourseNoClasses = {
        id: "course-empty",
        classes: [],
      };

      const chapterIds = ["chapter-1"];
      const mockChapters = [{ id: "chapter-1", name: "Any Chapter", classes: [{ id: "class-1" }] }];

      (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue(mockCourseNoClasses);
      (prisma.chapter.findMany as jest.Mock<any>).mockResolvedValue(mockChapters);
      (courseUtils.validateTrainingCourse as jest.Mock<any>).mockResolvedValue(undefined);

      const payload = {
        training_course_id: "course-empty",
        chapter_id: chapterIds,
        start: "2025-12-10T10:00:00Z",
        end: "2025-12-10T12:00:00Z",
        instructor_id: "instructor-1",
        status: "scheduled",
      };

      // Should throw because course has no classes
      await expect(lessonService.createLessonService({ payload, language: "en" })).rejects.toThrow(
        BadRequestError
      );

      await expect(lessonService.createLessonService({ payload, language: "en" })).rejects.toThrow(
        /Any Chapter/
      );
    });

    it("should handle chapters that don't exist in database", async () => {
      const mockCourse = {
        id: "course-1",
        classes: [{ id: "class-1" }],
      };

      const chapterIds = ["non-existent-chapter"];
      const mockChapters: any[] = []; // Chapter not found

      (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue(mockCourse);
      (prisma.chapter.findMany as jest.Mock<any>).mockResolvedValue(mockChapters);
      (courseUtils.validateTrainingCourse as jest.Mock<any>).mockResolvedValue(undefined);

      const payload = {
        training_course_id: "course-1",
        chapter_id: chapterIds,
        start: "2025-12-10T10:00:00Z",
        end: "2025-12-10T12:00:00Z",
        instructor_id: "instructor-1",
        status: "scheduled",
      };

      // Should pass validation because chapter doesn't exist (will fail at Prisma level)
      // This is acceptable because Prisma will handle the foreign key constraint
      await lessonService.createLessonService({ payload, language: "en" });

      expect(prisma.chapter.findMany).toHaveBeenCalled();
    });
  });

  describe("Selective Protection with Signed Attendances", () => {
    const mockLesson = {
      id: "lesson-1",
      training_course_id: "course-1",
      start: new Date("2025-12-10T10:00:00Z"),
      end: new Date("2025-12-10T12:00:00Z"),
      status: "SCHEDULED",
      instructor_id: "instructor-1",
      progress_counted: false,
      chapters: [{ id: "chapter-1", classes: [{ id: "class-1" }] }],
      attendances: [
        {
          id: "attendance-1",
          student_id: "student-1",
          status: "PRESENT",
          progress_counted: false,
        },
      ],
    };

    it("should block removing chapters when lesson has signed attendances", async () => {
      (lessonAttendanceService.countSignedAttendances as jest.Mock<any>).mockResolvedValue(1); // 1 signed
      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLesson);

      await expect(
        lessonService.updateLessonService({
          id: "lesson-1",
          data: { chapter_id: [] }, // Removing all chapters
          language: "en",
        })
      ).rejects.toThrow(
        "Cannot remove chapters from lesson - 1 student(s) have already signed their attendance"
      );
    });

    it("should allow adding chapters when lesson has signed attendances", async () => {
      (lessonAttendanceService.countSignedAttendances as jest.Mock<any>).mockResolvedValue(1); // 1 signed
      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLesson);
      (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue({
        id: "course-1",
        start_date: new Date("2025-01-01"),
        end_date: new Date("2025-12-31"),
        classes: [{ id: "class-1" }],
      });
      (prisma.chapter.findMany as jest.Mock<any>).mockResolvedValue([
        { id: "chapter-1", name: "Chapter 1", classes: [{ id: "class-1" }] },
        { id: "chapter-2", name: "Chapter 2", classes: [{ id: "class-1" }] },
      ]);
      (mockPrisma.$transaction as jest.Mock<any>).mockImplementation((callback: any) =>
        callback(mockPrisma)
      );
      (prisma.lesson.update as jest.Mock<any>).mockResolvedValue({
        ...mockLesson,
        chapters: [{ id: "chapter-1" }, { id: "chapter-2" }],
      });

      await lessonService.updateLessonService({
        id: "lesson-1",
        data: { chapter_id: ["chapter-1", "chapter-2"] }, // Adding chapter-2
        language: "en",
      });

      expect(prisma.lesson.update).toHaveBeenCalled();
    });

    it("should block adding students when lesson has signed attendances", async () => {
      (lessonAttendanceService.countSignedAttendances as jest.Mock<any>).mockResolvedValue(1); // 1 signed
      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLesson);

      await expect(
        lessonService.updateLessonService({
          id: "lesson-1",
          data: { students_id: ["student-1", "student-2"] }, // Adding student-2
          language: "en",
        })
      ).rejects.toThrow(
        "Cannot add students to lesson - 1 student(s) have already signed their attendance"
      );
    });

    it("should allow removing students when lesson has signed attendances (handled by sync)", async () => {
      (lessonAttendanceService.countSignedAttendances as jest.Mock<any>).mockResolvedValue(1); // 1 signed
      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLesson);
      (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue({
        id: "course-1",
        start_date: new Date("2025-01-01"),
        end_date: new Date("2025-12-31"),
      });
      (mockPrisma.$transaction as jest.Mock<any>).mockImplementation((callback: any) =>
        callback(mockPrisma)
      );
      (prisma.lesson.update as jest.Mock<any>).mockResolvedValue({
        ...mockLesson,
        attendances: [],
      });

      // This should pass validation (removal is blocked in syncLessonAttendances if signed)
      await lessonService.updateLessonService({
        id: "lesson-1",
        data: { students_id: [] }, // Removing all students
        language: "en",
      });

      expect(prisma.lesson.update).toHaveBeenCalled();
    });

    it("should block changing instructor when lesson has signed attendances", async () => {
      (lessonAttendanceService.countSignedAttendances as jest.Mock<any>).mockResolvedValue(1); // 1 signed
      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLesson);

      await expect(
        lessonService.updateLessonService({
          id: "lesson-1",
          data: { instructor_id: "instructor-2" },
          language: "en",
        })
      ).rejects.toThrow(
        "Cannot change instructor - 1 student(s) have already signed their attendance"
      );
    });

    it("should block changing lesson start time when lesson has signed attendances", async () => {
      (lessonAttendanceService.countSignedAttendances as jest.Mock<any>).mockResolvedValue(1); // 1 signed
      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLesson);

      await expect(
        lessonService.updateLessonService({
          id: "lesson-1",
          data: { start: new Date("2025-12-11T10:00:00Z").toISOString() },
          language: "en",
        })
      ).rejects.toThrow(
        "Cannot change lesson date/time - 1 student(s) have already signed their attendance"
      );
    });

    it("should block changing lesson end time when lesson has signed attendances", async () => {
      (lessonAttendanceService.countSignedAttendances as jest.Mock<any>).mockResolvedValue(1); // 1 signed
      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLesson);

      await expect(
        lessonService.updateLessonService({
          id: "lesson-1",
          data: { end: new Date("2025-12-10T14:00:00Z").toISOString() },
          language: "en",
        })
      ).rejects.toThrow(
        "Cannot change lesson date/time - 1 student(s) have already signed their attendance"
      );
    });

    it("should allow updating description when lesson has signed attendances", async () => {
      (lessonAttendanceService.countSignedAttendances as jest.Mock<any>).mockResolvedValue(1); // 1 signed
      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLesson);
      (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue({
        id: "course-1",
        start_date: new Date("2025-01-01"),
        end_date: new Date("2025-12-31"),
      });
      (mockPrisma.$transaction as jest.Mock<any>).mockImplementation((callback: any) =>
        callback(mockPrisma)
      );
      (prisma.lesson.update as jest.Mock<any>).mockResolvedValue({
        ...mockLesson,
        description: "Updated description",
      });

      await lessonService.updateLessonService({
        id: "lesson-1",
        data: { description: "Updated description" },
        language: "en",
      });

      expect(prisma.lesson.update).toHaveBeenCalled();
    });
  });

  // NOTE: Progress tracking tests have been moved to lessonAttendanceService.test.ts
  // Progress is now handled in the attendance service when a student signs their attendance
  // rather than when the lesson is marked as completed.
});
