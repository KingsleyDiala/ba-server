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
  },
  student: {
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

jest.unstable_mockModule("../../../../src/utils/service-translation-helper.js", () => ({
  serviceMessages: {
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
      fieldRequired: (field: string) => `${field} is required`,
    },
  },
}));

jest.unstable_mockModule("../../../../src/utils/document-validation-helper.js", () => ({
  validateMultipleStudentsDocumentsForActivity: jest.fn() as jest.Mock<any>,
}));

describe("Lesson Service - Chapter Validation", () => {
  let lessonService: any;
  let prisma: any;
  let i18next: any;
  let courseUtils: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    i18next = (await import("i18next")).default;
    courseUtils = await import("../../../../src/utils/fahrschule/course.js");
    lessonService = await import("../../../../src/services/db/fahrschule/lessonService.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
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

    it("should skip validation when no chapters are provided", async () => {
      (courseUtils.validateTrainingCourse as jest.Mock<any>).mockResolvedValue(undefined);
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

      // Validation should not be called
      expect(prisma.trainingCourse.findUnique).not.toHaveBeenCalled();
      expect(prisma.chapter.findMany).not.toHaveBeenCalled();
    });

    it("should skip validation when chapter_id is undefined", async () => {
      (courseUtils.validateTrainingCourse as jest.Mock<any>).mockResolvedValue(undefined);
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

      // Validation should not be called
      expect(prisma.trainingCourse.findUnique).not.toHaveBeenCalled();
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
      status: "GEPLANT",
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
        status: "GEPLANT",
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

  describe("Progress Tracking on Lesson Completion", () => {
    const mockCourse = {
      id: "course-1",
      classes: [{ id: "class-1" }, { id: "class-2" }],
    };

    beforeEach(() => {
      // Setup transaction mock to execute the callback with the same prisma mock
      (prisma.$transaction as jest.Mock<any>).mockImplementation(async (callback: any) => {
        return callback(prisma);
      });
    });

    it("should update progress for present students when lesson is marked ABGESCHLOSSEN", async () => {
      const mockLessonWithAttendances = {
        id: "lesson-1",
        training_course_id: "course-1",
        start: new Date("2025-12-10T10:00:00Z"),
        end: new Date("2025-12-10T11:30:00Z"),
        status: "GEPLANT",
        progress_counted: false,
        chapters: [
          { id: "chapter-1", classes: [{ id: "class-1" }] },
          { id: "chapter-2", classes: [{ id: "class-1" }, { id: "class-2" }] },
        ],
        attendances: [
          { id: "att-1", student_id: "student-1", status: "ANWESEND", progress_counted: false },
          { id: "att-2", student_id: "student-2", status: "ABWESEND", progress_counted: false },
        ],
      };

      const mockStudent = {
        id: "student-1",
        classes: [{ id: "class-1" }],
      };

      const mockTrainingProgress = {
        id: "progress-1",
        student_id: "student-1",
        class_id: "class-1",
        type: "Theorie",
        completed_hours: 5,
      };

      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLessonWithAttendances);
      (prisma.student.findUnique as jest.Mock<any>).mockResolvedValue(mockStudent);
      (prisma.trainingProgress.findFirst as jest.Mock<any>).mockResolvedValue(mockTrainingProgress);
      (prisma.trainingProgress.update as jest.Mock<any>).mockResolvedValue({
        ...mockTrainingProgress,
        completed_hours: 7,
      });
      (prisma.lessonAttendance.update as jest.Mock<any>).mockResolvedValue({});
      (prisma.lesson.update as jest.Mock<any>).mockResolvedValue({
        ...mockLessonWithAttendances,
        status: "ABGESCHLOSSEN",
        progress_counted: true,
      });

      await lessonService.updateLessonService({
        id: "lesson-1",
        data: { status: "ABGESCHLOSSEN" },
        language: "en",
      });

      // Verify student lookup was called for present student only
      expect(prisma.student.findUnique).toHaveBeenCalledWith({
        where: { id: "student-1" },
        select: { classes: { select: { id: true } } },
      });

      // Verify training progress was found
      expect(prisma.trainingProgress.findFirst).toHaveBeenCalledWith({
        where: {
          student_id: "student-1",
          class_id: "class-1",
          type: "Theorie",
          deleted_at: null,
        },
      });

      // Verify progress was incremented by chapter count (2 chapters)
      expect(prisma.trainingProgress.update).toHaveBeenCalledWith({
        where: { id: "progress-1" },
        data: { completed_hours: { increment: 2 } },
      });

      // Verify attendance was marked as progress_counted
      expect(prisma.lessonAttendance.update).toHaveBeenCalledWith({
        where: { id: "att-1" },
        data: { progress_counted: true },
      });

      // Verify lesson was updated with progress_counted = true
      expect(prisma.lesson.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "ABGESCHLOSSEN",
            progress_counted: true,
          }),
        })
      );
    });

    it("should NOT update progress for absent students", async () => {
      const mockLessonWithAbsentStudent = {
        id: "lesson-1",
        training_course_id: "course-1",
        start: new Date("2025-12-10T10:00:00Z"),
        end: new Date("2025-12-10T11:30:00Z"),
        status: "GEPLANT",
        progress_counted: false,
        chapters: [{ id: "chapter-1", classes: [{ id: "class-1" }] }],
        attendances: [
          { id: "att-1", student_id: "student-1", status: "ABWESEND", progress_counted: false },
        ],
      };

      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLessonWithAbsentStudent);
      (prisma.lesson.update as jest.Mock<any>).mockResolvedValue({
        ...mockLessonWithAbsentStudent,
        status: "ABGESCHLOSSEN",
        progress_counted: true,
      });

      await lessonService.updateLessonService({
        id: "lesson-1",
        data: { status: "ABGESCHLOSSEN" },
        language: "en",
      });

      // Student lookup should NOT be called for absent students
      expect(prisma.student.findUnique).not.toHaveBeenCalled();
      expect(prisma.trainingProgress.findFirst).not.toHaveBeenCalled();
      expect(prisma.trainingProgress.update).not.toHaveBeenCalled();
    });

    it("should NOT update progress for excused students (ENTSCHULDIGT)", async () => {
      const mockLessonWithExcusedStudent = {
        id: "lesson-1",
        training_course_id: "course-1",
        start: new Date("2025-12-10T10:00:00Z"),
        end: new Date("2025-12-10T11:30:00Z"),
        status: "GEPLANT",
        progress_counted: false,
        chapters: [{ id: "chapter-1", classes: [{ id: "class-1" }] }],
        attendances: [
          { id: "att-1", student_id: "student-1", status: "ENTSCHULDIGT", progress_counted: false },
        ],
      };

      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLessonWithExcusedStudent);
      (prisma.lesson.update as jest.Mock<any>).mockResolvedValue({
        ...mockLessonWithExcusedStudent,
        status: "ABGESCHLOSSEN",
        progress_counted: true,
      });

      await lessonService.updateLessonService({
        id: "lesson-1",
        data: { status: "ABGESCHLOSSEN" },
        language: "en",
      });

      // Progress should NOT be updated for excused students
      expect(prisma.student.findUnique).not.toHaveBeenCalled();
      expect(prisma.trainingProgress.update).not.toHaveBeenCalled();
    });

    it("should NOT double-count progress if already counted", async () => {
      const mockLessonAlreadyCounted = {
        id: "lesson-1",
        training_course_id: "course-1",
        start: new Date("2025-12-10T10:00:00Z"),
        end: new Date("2025-12-10T11:30:00Z"),
        status: "GEPLANT",
        progress_counted: true, // Already counted!
        chapters: [{ id: "chapter-1", classes: [{ id: "class-1" }] }],
        attendances: [
          { id: "att-1", student_id: "student-1", status: "ANWESEND", progress_counted: true },
        ],
      };

      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLessonAlreadyCounted);
      (prisma.lesson.update as jest.Mock<any>).mockResolvedValue({
        ...mockLessonAlreadyCounted,
        status: "ABGESCHLOSSEN",
      });

      await lessonService.updateLessonService({
        id: "lesson-1",
        data: { status: "ABGESCHLOSSEN" },
        language: "en",
      });

      // Should NOT update progress since it was already counted
      expect(prisma.student.findUnique).not.toHaveBeenCalled();
      expect(prisma.trainingProgress.update).not.toHaveBeenCalled();
    });

    it("should skip progress update if lesson has no chapters", async () => {
      const mockLessonNoChapters = {
        id: "lesson-1",
        training_course_id: "course-1",
        start: new Date("2025-12-10T10:00:00Z"),
        end: new Date("2025-12-10T11:30:00Z"),
        status: "GEPLANT",
        progress_counted: false,
        chapters: [], // No chapters
        attendances: [
          { id: "att-1", student_id: "student-1", status: "ANWESEND", progress_counted: false },
        ],
      };

      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLessonNoChapters);
      (prisma.lesson.update as jest.Mock<any>).mockResolvedValue({
        ...mockLessonNoChapters,
        status: "ABGESCHLOSSEN",
        progress_counted: true,
      });

      await lessonService.updateLessonService({
        id: "lesson-1",
        data: { status: "ABGESCHLOSSEN" },
        language: "en",
      });

      // Should not attempt to update progress when there are no chapters
      expect(prisma.student.findUnique).not.toHaveBeenCalled();
      expect(prisma.trainingProgress.update).not.toHaveBeenCalled();
    });

    it("should update progress for multiple students in same lesson", async () => {
      const mockLessonMultipleStudents = {
        id: "lesson-1",
        training_course_id: "course-1",
        start: new Date("2025-12-10T10:00:00Z"),
        end: new Date("2025-12-10T11:30:00Z"),
        status: "GEPLANT",
        progress_counted: false,
        chapters: [{ id: "chapter-1", classes: [{ id: "class-1" }] }],
        attendances: [
          { id: "att-1", student_id: "student-1", status: "ANWESEND", progress_counted: false },
          { id: "att-2", student_id: "student-2", status: "ANWESEND", progress_counted: false },
          { id: "att-3", student_id: "student-3", status: "ABWESEND", progress_counted: false },
        ],
      };

      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLessonMultipleStudents);
      (prisma.student.findUnique as jest.Mock<any>).mockImplementation(
        ({ where }: { where: { id: string } }) => {
          return Promise.resolve({ id: where.id, classes: [{ id: "class-1" }] });
        }
      );
      (prisma.trainingProgress.findFirst as jest.Mock<any>).mockResolvedValue({
        id: "progress-1",
        completed_hours: 0,
      });
      (prisma.trainingProgress.update as jest.Mock<any>).mockResolvedValue({});
      (prisma.lessonAttendance.update as jest.Mock<any>).mockResolvedValue({});
      (prisma.lesson.update as jest.Mock<any>).mockResolvedValue({
        ...mockLessonMultipleStudents,
        status: "ABGESCHLOSSEN",
        progress_counted: true,
      });

      await lessonService.updateLessonService({
        id: "lesson-1",
        data: { status: "ABGESCHLOSSEN" },
        language: "en",
      });

      // Should lookup 2 students (the ones who attended)
      expect(prisma.student.findUnique).toHaveBeenCalledTimes(2);
      expect(prisma.student.findUnique).toHaveBeenCalledWith({
        where: { id: "student-1" },
        select: { classes: { select: { id: true } } },
      });
      expect(prisma.student.findUnique).toHaveBeenCalledWith({
        where: { id: "student-2" },
        select: { classes: { select: { id: true } } },
      });

      // Should update progress for both present students
      expect(prisma.trainingProgress.update).toHaveBeenCalledTimes(2);
      expect(prisma.lessonAttendance.update).toHaveBeenCalledTimes(2);
    });
  });

  describe("Progress Undo on Lesson Un-completion", () => {
    beforeEach(() => {
      (prisma.$transaction as jest.Mock<any>).mockImplementation(async (callback: any) => {
        return callback(prisma);
      });
    });

    it("should reverse progress when lesson status changes FROM ABGESCHLOSSEN", async () => {
      const mockCompletedLesson = {
        id: "lesson-1",
        training_course_id: "course-1",
        start: new Date("2025-12-10T10:00:00Z"),
        end: new Date("2025-12-10T11:30:00Z"),
        status: "ABGESCHLOSSEN",
        progress_counted: true,
        chapters: [
          { id: "chapter-1", classes: [{ id: "class-1" }] },
          { id: "chapter-2", classes: [{ id: "class-1" }] },
        ],
        attendances: [
          { id: "att-1", student_id: "student-1", status: "ANWESEND", progress_counted: true },
        ],
      };

      const mockStudent = {
        id: "student-1",
        classes: [{ id: "class-1" }],
      };

      const mockTrainingProgress = {
        id: "progress-1",
        student_id: "student-1",
        class_id: "class-1",
        type: "Theorie",
        completed_hours: 10,
      };

      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockCompletedLesson);
      (prisma.student.findUnique as jest.Mock<any>).mockResolvedValue(mockStudent);
      (prisma.trainingProgress.findFirst as jest.Mock<any>).mockResolvedValue(mockTrainingProgress);
      (prisma.trainingProgress.update as jest.Mock<any>).mockResolvedValue({
        ...mockTrainingProgress,
        completed_hours: 8,
      });
      (prisma.lessonAttendance.update as jest.Mock<any>).mockResolvedValue({});
      (prisma.lesson.update as jest.Mock<any>).mockResolvedValue({
        ...mockCompletedLesson,
        status: "GEPLANT",
        progress_counted: false,
      });

      await lessonService.updateLessonService({
        id: "lesson-1",
        data: { status: "GEPLANT" }, // Changing back from ABGESCHLOSSEN
        language: "en",
      });

      // Verify progress was decremented by chapter count (2 chapters): 10 - 2 = 8
      expect(prisma.trainingProgress.update).toHaveBeenCalledWith({
        where: { id: "progress-1" },
        data: { completed_hours: 8 }, // Math.max(0, 10 - 2) = 8
      });

      // Verify attendance progress_counted was reset
      expect(prisma.lessonAttendance.update).toHaveBeenCalledWith({
        where: { id: "att-1" },
        data: { progress_counted: false },
      });

      // Verify lesson was updated with progress_counted = false
      expect(prisma.lesson.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "GEPLANT",
            progress_counted: false,
          }),
        })
      );
    });

    it("should NOT reverse progress if lesson was not progress_counted", async () => {
      const mockLessonNotCounted = {
        id: "lesson-1",
        training_course_id: "course-1",
        start: new Date("2025-12-10T10:00:00Z"),
        end: new Date("2025-12-10T11:30:00Z"),
        status: "ABGESCHLOSSEN",
        progress_counted: false, // Was never counted
        chapters: [{ id: "chapter-1", classes: [{ id: "class-1" }] }],
        attendances: [
          { id: "att-1", student_id: "student-1", status: "ANWESEND", progress_counted: false },
        ],
      };

      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLessonNotCounted);
      (prisma.lesson.update as jest.Mock<any>).mockResolvedValue({
        ...mockLessonNotCounted,
        status: "GEPLANT",
      });

      await lessonService.updateLessonService({
        id: "lesson-1",
        data: { status: "GEPLANT" },
        language: "en",
      });

      // Should NOT attempt to reverse progress
      expect(prisma.student.findUnique).not.toHaveBeenCalled();
      expect(prisma.trainingProgress.update).not.toHaveBeenCalled();
    });

    it("should only reverse progress for students whose attendance was counted", async () => {
      const mockLessonMixedAttendance = {
        id: "lesson-1",
        training_course_id: "course-1",
        start: new Date("2025-12-10T10:00:00Z"),
        end: new Date("2025-12-10T11:30:00Z"),
        status: "ABGESCHLOSSEN",
        progress_counted: true,
        chapters: [{ id: "chapter-1", classes: [{ id: "class-1" }] }],
        attendances: [
          { id: "att-1", student_id: "student-1", status: "ANWESEND", progress_counted: true },
          { id: "att-2", student_id: "student-2", status: "ANWESEND", progress_counted: false }, // Late addition, not counted
        ],
      };

      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLessonMixedAttendance);
      (prisma.student.findUnique as jest.Mock<any>).mockResolvedValue({
        id: "student-1",
        classes: [{ id: "class-1" }],
      });
      (prisma.trainingProgress.findFirst as jest.Mock<any>).mockResolvedValue({
        id: "progress-1",
        completed_hours: 5,
      });
      (prisma.trainingProgress.update as jest.Mock<any>).mockResolvedValue({});
      (prisma.lessonAttendance.update as jest.Mock<any>).mockResolvedValue({});
      (prisma.lesson.update as jest.Mock<any>).mockResolvedValue({
        ...mockLessonMixedAttendance,
        status: "GEPLANT",
        progress_counted: false,
      });

      await lessonService.updateLessonService({
        id: "lesson-1",
        data: { status: "GEPLANT" },
        language: "en",
      });

      // Should only process student-1 (the one whose progress was counted)
      expect(prisma.student.findUnique).toHaveBeenCalledTimes(1);
      expect(prisma.student.findUnique).toHaveBeenCalledWith({
        where: { id: "student-1" },
        select: { classes: { select: { id: true } } },
      });
    });
  });

  describe("Progress Tracking - Class Matching", () => {
    beforeEach(() => {
      (prisma.$transaction as jest.Mock<any>).mockImplementation(async (callback: any) => {
        return callback(prisma);
      });
    });

    it("should only update progress for classes that match chapter classes", async () => {
      const mockLessonWithSpecificChapterClasses = {
        id: "lesson-1",
        training_course_id: "course-1",
        start: new Date("2025-12-10T10:00:00Z"),
        end: new Date("2025-12-10T11:30:00Z"),
        status: "GEPLANT",
        progress_counted: false,
        chapters: [
          { id: "chapter-1", classes: [{ id: "class-1" }] }, // Only class-1
        ],
        attendances: [
          { id: "att-1", student_id: "student-1", status: "ANWESEND", progress_counted: false },
        ],
      };

      // Student enrolled in both class-1 and class-2
      const mockStudentMultipleClasses = {
        id: "student-1",
        classes: [{ id: "class-1" }, { id: "class-2" }],
      };

      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(
        mockLessonWithSpecificChapterClasses
      );
      (prisma.student.findUnique as jest.Mock<any>).mockResolvedValue(mockStudentMultipleClasses);
      (prisma.trainingProgress.findFirst as jest.Mock<any>).mockResolvedValue({
        id: "progress-1",
        completed_hours: 0,
      });
      (prisma.trainingProgress.update as jest.Mock<any>).mockResolvedValue({});
      (prisma.lessonAttendance.update as jest.Mock<any>).mockResolvedValue({});
      (prisma.lesson.update as jest.Mock<any>).mockResolvedValue({
        ...mockLessonWithSpecificChapterClasses,
        status: "ABGESCHLOSSEN",
        progress_counted: true,
      });

      await lessonService.updateLessonService({
        id: "lesson-1",
        data: { status: "ABGESCHLOSSEN" },
        language: "en",
      });

      // Should only query progress for class-1 (the chapter's class), not class-2
      expect(prisma.trainingProgress.findFirst).toHaveBeenCalledTimes(1);
      expect(prisma.trainingProgress.findFirst).toHaveBeenCalledWith({
        where: {
          student_id: "student-1",
          class_id: "class-1", // Only class-1
          type: "Theorie",
          deleted_at: null,
        },
      });
    });

    it("should update progress for multiple classes if chapter belongs to multiple classes", async () => {
      const mockLessonChapterMultipleClasses = {
        id: "lesson-1",
        training_course_id: "course-1",
        start: new Date("2025-12-10T10:00:00Z"),
        end: new Date("2025-12-10T11:30:00Z"),
        status: "GEPLANT",
        progress_counted: false,
        chapters: [
          { id: "chapter-1", classes: [{ id: "class-1" }, { id: "class-2" }] }, // Chapter in both classes
        ],
        attendances: [
          { id: "att-1", student_id: "student-1", status: "ANWESEND", progress_counted: false },
        ],
      };

      // Student enrolled in both classes
      const mockStudentBothClasses = {
        id: "student-1",
        classes: [{ id: "class-1" }, { id: "class-2" }],
      };

      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(
        mockLessonChapterMultipleClasses
      );
      (prisma.student.findUnique as jest.Mock<any>).mockResolvedValue(mockStudentBothClasses);
      (prisma.trainingProgress.findFirst as jest.Mock<any>).mockResolvedValue({
        id: "progress-1",
        completed_hours: 0,
      });
      (prisma.trainingProgress.update as jest.Mock<any>).mockResolvedValue({});
      (prisma.lessonAttendance.update as jest.Mock<any>).mockResolvedValue({});
      (prisma.lesson.update as jest.Mock<any>).mockResolvedValue({
        ...mockLessonChapterMultipleClasses,
        status: "ABGESCHLOSSEN",
        progress_counted: true,
      });

      await lessonService.updateLessonService({
        id: "lesson-1",
        data: { status: "ABGESCHLOSSEN" },
        language: "en",
      });

      // Should query progress for both class-1 and class-2
      expect(prisma.trainingProgress.findFirst).toHaveBeenCalledTimes(2);
      expect(prisma.trainingProgress.findFirst).toHaveBeenCalledWith({
        where: {
          student_id: "student-1",
          class_id: "class-1",
          type: "Theorie",
          deleted_at: null,
        },
      });
      expect(prisma.trainingProgress.findFirst).toHaveBeenCalledWith({
        where: {
          student_id: "student-1",
          class_id: "class-2",
          type: "Theorie",
          deleted_at: null,
        },
      });
    });

    it("should skip progress update if student is not enrolled in chapter classes", async () => {
      const mockLessonDifferentClasses = {
        id: "lesson-1",
        training_course_id: "course-1",
        start: new Date("2025-12-10T10:00:00Z"),
        end: new Date("2025-12-10T11:30:00Z"),
        status: "GEPLANT",
        progress_counted: false,
        chapters: [
          { id: "chapter-1", classes: [{ id: "class-1" }] }, // Chapter for class-1
        ],
        attendances: [
          { id: "att-1", student_id: "student-1", status: "ANWESEND", progress_counted: false },
        ],
      };

      // Student only enrolled in class-2, not class-1
      const mockStudentDifferentClass = {
        id: "student-1",
        classes: [{ id: "class-2" }],
      };

      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLessonDifferentClasses);
      (prisma.student.findUnique as jest.Mock<any>).mockResolvedValue(mockStudentDifferentClass);
      (prisma.lessonAttendance.update as jest.Mock<any>).mockResolvedValue({});
      (prisma.lesson.update as jest.Mock<any>).mockResolvedValue({
        ...mockLessonDifferentClasses,
        status: "ABGESCHLOSSEN",
        progress_counted: true,
      });

      await lessonService.updateLessonService({
        id: "lesson-1",
        data: { status: "ABGESCHLOSSEN" },
        language: "en",
      });

      // Should NOT query/update training progress since classes don't match
      expect(prisma.trainingProgress.findFirst).not.toHaveBeenCalled();
      expect(prisma.trainingProgress.update).not.toHaveBeenCalled();

      // But attendance should still be marked as progress_counted
      expect(prisma.lessonAttendance.update).toHaveBeenCalledWith({
        where: { id: "att-1" },
        data: { progress_counted: true },
      });
    });
  });
});
