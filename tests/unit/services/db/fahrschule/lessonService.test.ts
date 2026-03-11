import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { appErrorMock } from "../../../../helpers/app-error.mock.js";
import { LessonStatus, AttendanceStatus } from "@prisma/client";

// Mock app errors
jest.unstable_mockModule("@/middleware/appError.js", () => appErrorMock);

// Mock service translation helper
const mockServiceMessages = {
  validation: {
    fieldRequired: (field: string) => `${field} is required`,
    idRequired: (entity: string) => `${entity} ID is required`,
    idsRequired: (entity: string) => `${entity} IDs are required`,
    recordNotFound: (entity: string) => `${entity} not found`,
    invalidIds: (entity: string, ids: string) => `Invalid ${entity} IDs: ${ids}`,
    cannotCancelLessonWithSignatures: (count: number) =>
      `Cannot cancel lesson with ${count} signed attendance(s)`,
    cannotDeleteLessonWithSignatures: (count: number) =>
      `Cannot delete lesson with ${count} signed attendance(s)`,
    cannotRemoveChaptersWithSignatures: (count: number) =>
      `Cannot remove chapters with ${count} signed attendance(s)`,
    cannotAddStudentsWithSignatures: (count: number) =>
      `Cannot add students with ${count} signed attendance(s)`,
    cannotChangeInstructorWithSignatures: (count: number) =>
      `Cannot change instructor with ${count} signed attendance(s)`,
    cannotChangeDatetimeWithSignatures: (count: number) =>
      `Cannot change date/time with ${count} signed attendance(s)`,
    lessonOutsideCourseDates: (start: string, end: string) =>
      `Lesson dates must be within course dates (${start} - ${end})`,
  },
};
jest.unstable_mockModule("@/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: mockServiceMessages,
  createServiceMessages: () => mockServiceMessages,
}));

// Mock i18next
jest.unstable_mockModule("i18next", () => ({
  __esModule: true,
  default: {
    t: (key: string, options?: any) => `Translated: ${key}`,
  },
}));

// Mock date-fns
jest.unstable_mockModule("date-fns", () => ({
  __esModule: true,
  format: jest.fn().mockReturnValue("01.01.2024"),
}));

// Mock document validation helper
jest.unstable_mockModule("@/utils/document-validation-helper.js", () => ({
  __esModule: true,
  validateMultipleStudentsDocumentsForActivity: jest.fn().mockResolvedValue(undefined),
}));

// Mock students service
const mockValidateStudents = jest.fn();
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/students.js", () => ({
  __esModule: true,
  validateStudents: mockValidateStudents,
}));

// Mock course utils
const mockValidateTrainingCourse = jest.fn();
const mockValidateInstructorAvailability = jest.fn();
const mockValidateStudentAvailability = jest.fn();
jest.unstable_mockModule("@/utils/fahrschule/course.js", () => ({
  __esModule: true,
  validateTrainingCourse: mockValidateTrainingCourse,
  validateInstructorAvailability: mockValidateInstructorAvailability,
  validateStudentAvailability: mockValidateStudentAvailability,
}));

// Mock lesson attendance service
const mockSyncLessonAttendances = jest.fn();
const mockCountSignedAttendances = jest.fn();
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/lessonAttendanceService.js", () => ({
  __esModule: true,
  syncLessonAttendances: mockSyncLessonAttendances,
  countSignedAttendances: mockCountSignedAttendances,
}));

jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/regulatoryValidationService.js",
  () => ({
    __esModule: true,
    validateTheoryLessonDuration: jest.fn(),
    validateMaxTheoryLessonsPerDay: jest.fn(),
  })
);

// Mock prisma
const mockPrisma = {
  lesson: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
  trainingCourse: {
    findUnique: jest.fn(),
  },
  chapter: {
    findMany: jest.fn(),
  },
  lessonAttendance: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    count: jest.fn(),
  },
  student: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
  },
  drivingInstructor: {
    findUnique: jest.fn(),
  },
  $transaction: jest.fn((callback: any) => callback(mockPrisma)),
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

describe("Lesson Service", () => {
  let getAllLessonsService: typeof import("../../../../../src/services/db/fahrschule/lessonService.js").getAllLessonsService;
  let getLessonService: typeof import("../../../../../src/services/db/fahrschule/lessonService.js").getLessonService;
  let createLessonService: typeof import("../../../../../src/services/db/fahrschule/lessonService.js").createLessonService;
  let updateLessonService: typeof import("../../../../../src/services/db/fahrschule/lessonService.js").updateLessonService;
  let deleteLessonsService: typeof import("../../../../../src/services/db/fahrschule/lessonService.js").deleteLessonsService;
  let checkLessonExist: typeof import("../../../../../src/services/db/fahrschule/lessonService.js").checkLessonExist;
  let getStudentTheoryLessonsService: typeof import("../../../../../src/services/db/fahrschule/lessonService.js").getStudentTheoryLessonsService;
  let getStudentTheoryLessonDetailService: typeof import("../../../../../src/services/db/fahrschule/lessonService.js").getStudentTheoryLessonDetailService;

  const mockLesson = {
    id: "lesson-123",
    description: "Theory Lesson 1",
    start: new Date("2024-01-15T09:00:00Z"),
    end: new Date("2024-01-15T10:30:00Z"),
    status: LessonStatus.SCHEDULED,
    instructor_id: "instructor-123",
    training_course_id: "course-123",
    progress_counted: false,
    deleted_at: null,
    created_at: new Date(),
    updated_at: new Date(),
    instructor: {
      id: "instructor-123",
      first_name: "Max",
      last_name: "Mustermann",
      email: "max@fahrschule.de",
    },
    chapters: [],
    students: [],
    attendances: [],
    training_course: {
      id: "course-123",
      classes: [],
      students: [],
    },
  };

  beforeAll(async () => {
    const module = await import("../../../../../src/services/db/fahrschule/lessonService.js");
    getAllLessonsService = module.getAllLessonsService;
    getLessonService = module.getLessonService;
    createLessonService = module.createLessonService;
    updateLessonService = module.updateLessonService;
    deleteLessonsService = module.deleteLessonsService;
    checkLessonExist = module.checkLessonExist;
    getStudentTheoryLessonsService = module.getStudentTheoryLessonsService;
    getStudentTheoryLessonDetailService = module.getStudentTheoryLessonDetailService;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockValidateStudents.mockResolvedValue(undefined);
    mockValidateTrainingCourse.mockResolvedValue(undefined);
    mockValidateInstructorAvailability.mockResolvedValue(undefined);
    mockValidateStudentAvailability.mockResolvedValue(undefined);
    mockSyncLessonAttendances.mockResolvedValue({ created: 0, removed: 0 });
    mockCountSignedAttendances.mockResolvedValue(0);
    // Default: instructor exists, is active, and has no expiry
    mockPrisma.drivingInstructor.findUnique.mockResolvedValue({
      status: "ACTIVE",
      active_till: null,
    });
  });

  describe("getAllLessonsService", () => {
    it("should return all non-deleted lessons ordered by start date descending", async () => {
      const mockLessons = [mockLesson, { ...mockLesson, id: "lesson-456" }];
      mockPrisma.lesson.findMany.mockResolvedValue(mockLessons);

      const result = await getAllLessonsService();

      expect(result).toEqual(mockLessons);
      expect(mockPrisma.lesson.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { deleted_at: null },
          orderBy: { start: "desc" },
        })
      );
    });

    it("should return empty array when no lessons exist", async () => {
      mockPrisma.lesson.findMany.mockResolvedValue([]);

      const result = await getAllLessonsService();

      expect(result).toEqual([]);
    });

    it("should include instructor, chapters, students, attendances, and training_course", async () => {
      mockPrisma.lesson.findMany.mockResolvedValue([mockLesson]);

      await getAllLessonsService();

      expect(mockPrisma.lesson.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            instructor: true,
            chapters: expect.any(Object),
            students: expect.any(Object),
            attendances: expect.any(Object),
            training_course: expect.any(Object),
          }),
        })
      );
    });
  });

  describe("getLessonService", () => {
    it("should return a single lesson by ID", async () => {
      mockPrisma.lesson.findUnique
        .mockResolvedValueOnce(mockLesson) // For checkLessonExist
        .mockResolvedValueOnce(mockLesson); // For actual fetch

      const result = await getLessonService("lesson-123");

      expect(result).toEqual(mockLesson);
    });

    it("should throw BadRequestError when ID is not provided", async () => {
      await expect(getLessonService("")).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw NotFoundError when lesson does not exist", async () => {
      mockPrisma.lesson.findUnique.mockResolvedValue(null);

      await expect(getLessonService("non-existent")).rejects.toThrow(appErrorMock.NotFoundError);
    });
  });

  describe("createLessonService", () => {
    const createPayload = {
      instructor_id: "instructor-123",
      training_course_id: "course-123",
      start: "2024-01-15T09:00:00Z",
      end: "2024-01-15T10:30:00Z",
      description: "Theory Lesson",
    };

    it("should create a new lesson successfully", async () => {
      mockPrisma.trainingCourse.findUnique.mockResolvedValue({
        id: "course-123",
        start_date: new Date("2024-01-01"),
        end_date: new Date("2024-12-31"),
        classes: [],
      });
      mockPrisma.lesson.create.mockResolvedValue(mockLesson);

      const result = await createLessonService({
        payload: createPayload,
      });

      expect(result).toEqual(mockLesson);
      expect(mockPrisma.lesson.create).toHaveBeenCalled();
    });

    it("should throw BadRequestError when instructor_id is missing", async () => {
      await expect(
        createLessonService({
          payload: { ...createPayload, instructor_id: "" },
        })
      ).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should validate training course exists", async () => {
      mockPrisma.trainingCourse.findUnique.mockResolvedValue({
        id: "course-123",
        start_date: new Date("2024-01-01"),
        end_date: new Date("2024-12-31"),
        classes: [],
      });
      mockPrisma.lesson.create.mockResolvedValue(mockLesson);

      await createLessonService({ payload: createPayload });

      expect(mockValidateTrainingCourse).toHaveBeenCalledWith("course-123");
    });

    it("should validate instructor availability", async () => {
      mockPrisma.trainingCourse.findUnique.mockResolvedValue({
        id: "course-123",
        start_date: new Date("2024-01-01"),
        end_date: new Date("2024-12-31"),
        classes: [],
      });
      mockPrisma.lesson.create.mockResolvedValue(mockLesson);

      await createLessonService({ payload: createPayload });

      expect(mockValidateInstructorAvailability).toHaveBeenCalled();
    });

    it("should validate students when provided", async () => {
      const payloadWithStudents = {
        ...createPayload,
        students_id: ["student-1", "student-2"],
      };
      mockPrisma.trainingCourse.findUnique.mockResolvedValue({
        id: "course-123",
        start_date: new Date("2024-01-01"),
        end_date: new Date("2024-12-31"),
        classes: [],
      });
      mockPrisma.lesson.create.mockResolvedValue(mockLesson);

      await createLessonService({ payload: payloadWithStudents });

      expect(mockValidateStudents).toHaveBeenCalledWith(["student-1", "student-2"]);
    });

    it("should sync lesson attendances when students are assigned", async () => {
      const payloadWithStudents = {
        ...createPayload,
        students_id: ["student-1"],
      };
      mockPrisma.trainingCourse.findUnique.mockResolvedValue({
        id: "course-123",
        start_date: new Date("2024-01-01"),
        end_date: new Date("2024-12-31"),
        classes: [],
      });
      mockPrisma.lesson.create.mockResolvedValue(mockLesson);

      await createLessonService({ payload: payloadWithStudents });

      expect(mockSyncLessonAttendances).toHaveBeenCalledWith(mockLesson.id);
    });

    it("should set default status to SCHEDULED", async () => {
      mockPrisma.trainingCourse.findUnique.mockResolvedValue({
        id: "course-123",
        start_date: new Date("2024-01-01"),
        end_date: new Date("2024-12-31"),
        classes: [],
      });
      mockPrisma.lesson.create.mockResolvedValue(mockLesson);

      await createLessonService({ payload: createPayload });

      expect(mockPrisma.lesson.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: LessonStatus.SCHEDULED,
          }),
        })
      );
    });

    it("should validate chapters belong to course classes", async () => {
      const payloadWithChapters = {
        ...createPayload,
        chapter_id: ["chapter-1", "chapter-2"],
      };

      // Mock course with classes
      mockPrisma.trainingCourse.findUnique.mockResolvedValue({
        id: "course-123",
        start_date: new Date("2024-01-01"),
        end_date: new Date("2024-12-31"),
        classes: [{ id: "class-1" }],
      });

      // Mock chapters - all belong to course classes
      mockPrisma.chapter.findMany.mockResolvedValue([
        { id: "chapter-1", name: "Chapter 1", classes: [{ id: "class-1" }] },
        { id: "chapter-2", name: "Chapter 2", classes: [{ id: "class-1" }] },
      ]);

      mockPrisma.lesson.create.mockResolvedValue(mockLesson);

      await createLessonService({ payload: payloadWithChapters });

      expect(mockPrisma.chapter.findMany).toHaveBeenCalled();
    });
  });

  describe("updateLessonService", () => {
    const updateData = {
      description: "Updated Theory Lesson",
    };

    beforeEach(() => {
      mockPrisma.lesson.findUnique.mockResolvedValue({
        ...mockLesson,
        chapters: [],
        attendances: [],
      });
    });

    it("should update an existing lesson", async () => {
      mockPrisma.lesson.update.mockResolvedValue({ ...mockLesson, ...updateData });

      const result = await updateLessonService({
        id: "lesson-123",
        data: updateData,
      });

      expect(result.description).toBe("Updated Theory Lesson");
    });

    it("should throw BadRequestError when ID is not provided", async () => {
      await expect(
        updateLessonService({ id: "", data: updateData })
      ).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw NotFoundError when lesson does not exist", async () => {
      mockPrisma.lesson.findUnique.mockResolvedValue(null);

      await expect(
        updateLessonService({ id: "non-existent", data: updateData })
      ).rejects.toThrow(appErrorMock.NotFoundError);
    });

    it("should prevent cancellation when there are signed attendances", async () => {
      mockCountSignedAttendances.mockResolvedValue(2);
      mockPrisma.lesson.findUnique.mockResolvedValue({
        ...mockLesson,
        status: LessonStatus.SCHEDULED,
        chapters: [],
        attendances: [],
      });

      await expect(
        updateLessonService({
          id: "lesson-123",
          data: { status: LessonStatus.CANCELLED },
        })
      ).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should prevent removing chapters when there are signed attendances", async () => {
      mockCountSignedAttendances.mockResolvedValue(1);
      mockPrisma.lesson.findUnique.mockResolvedValue({
        ...mockLesson,
        chapters: [{ id: "chapter-1", classes: [] }],
        attendances: [],
      });

      await expect(
        updateLessonService({
          id: "lesson-123",
          data: { chapter_id: [] }, // Removing all chapters
        })
      ).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should prevent adding students when there are signed attendances", async () => {
      mockCountSignedAttendances.mockResolvedValue(1);
      mockPrisma.lesson.findUnique.mockResolvedValue({
        ...mockLesson,
        chapters: [],
        attendances: [{ id: "att-1", student_id: "student-1", status: AttendanceStatus.PRESENT }],
      });

      await expect(
        updateLessonService({
          id: "lesson-123",
          data: { students_id: ["student-1", "student-new"] }, // Adding a new student
        })
      ).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should prevent changing instructor when there are signed attendances", async () => {
      mockCountSignedAttendances.mockResolvedValue(1);
      mockPrisma.lesson.findUnique.mockResolvedValue({
        ...mockLesson,
        instructor_id: "instructor-123",
        chapters: [],
        attendances: [],
      });

      await expect(
        updateLessonService({
          id: "lesson-123",
          data: { instructor_id: "instructor-456" },
        })
      ).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should prevent changing date/time when there are signed attendances", async () => {
      mockCountSignedAttendances.mockResolvedValue(1);
      mockPrisma.lesson.findUnique.mockResolvedValue({
        ...mockLesson,
        start: new Date("2024-01-15T09:00:00Z"),
        end: new Date("2024-01-15T10:30:00Z"),
        chapters: [],
        attendances: [],
      });

      await expect(
        updateLessonService({
          id: "lesson-123",
          data: { start: "2024-01-16T09:00:00Z" },
        })
      ).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should set status to RESCHEDULED when date/time changes", async () => {
      mockCountSignedAttendances.mockResolvedValue(0);
      const originalStart = new Date("2024-01-15T09:00:00Z");
      const originalEnd = new Date("2024-01-15T10:30:00Z");
      mockPrisma.lesson.findUnique.mockResolvedValue({
        ...mockLesson,
        start: originalStart,
        end: originalEnd,
        chapters: [],
        attendances: [],
      });
      mockPrisma.lesson.update.mockResolvedValue({
        ...mockLesson,
        status: LessonStatus.RESCHEDULED,
        prev_start: originalStart,
        prev_end: originalEnd,
      });

      await updateLessonService({
        id: "lesson-123",
        data: { start: "2024-01-16T09:00:00Z" },
      });

      expect(mockPrisma.lesson.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: LessonStatus.RESCHEDULED,
            prev_start: originalStart,
            prev_end: originalEnd,
          }),
        })
      );
    });

    it("should sync attendances when students are modified", async () => {
      mockCountSignedAttendances.mockResolvedValue(0);
      mockPrisma.lesson.findUnique.mockResolvedValue({
        ...mockLesson,
        chapters: [],
        attendances: [],
      });
      mockPrisma.lesson.update.mockResolvedValue(mockLesson);

      await updateLessonService({
        id: "lesson-123",
        data: { students_id: ["student-1"] },
      });

      expect(mockSyncLessonAttendances).toHaveBeenCalledWith("lesson-123", expect.anything());
    });
  });

  describe("deleteLessonsService", () => {
    it("should soft delete multiple lessons", async () => {
      mockPrisma.lesson.findMany.mockResolvedValue([
        { id: "lesson-1" },
        { id: "lesson-2" },
      ]);
      mockPrisma.lesson.updateMany.mockResolvedValue({ count: 2 });

      const result = await deleteLessonsService(["lesson-1", "lesson-2"]);

      expect(result.count).toBe(2);
      expect(mockPrisma.lesson.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["lesson-1", "lesson-2"] } },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should throw BadRequestError when ids array is empty", async () => {
      await expect(deleteLessonsService([])).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw BadRequestError when ids is null/undefined", async () => {
      await expect(deleteLessonsService(null as any)).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw NotFoundError when some lessons do not exist", async () => {
      mockPrisma.lesson.findMany.mockResolvedValue([{ id: "lesson-1" }]); // Only one found

      await expect(
        deleteLessonsService(["lesson-1", "lesson-2", "lesson-3"])
      ).rejects.toThrow(appErrorMock.NotFoundError);
    });

    it("should prevent deletion when there are signed attendances", async () => {
      mockPrisma.lesson.findMany.mockResolvedValue([{ id: "lesson-1" }]);
      mockCountSignedAttendances.mockResolvedValue(3);

      await expect(deleteLessonsService(["lesson-1"])).rejects.toThrow(
        appErrorMock.BadRequestError
      );
    });
  });

  describe("checkLessonExist", () => {
    it("should return true when lesson exists (single ID)", async () => {
      mockPrisma.lesson.findUnique.mockResolvedValue(mockLesson);

      const result = await checkLessonExist("lesson-123");

      expect(result).toBe(true);
    });

    it("should throw BadRequestError when ID is empty (single ID)", async () => {
      await expect(checkLessonExist("")).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw NotFoundError when lesson does not exist (single ID)", async () => {
      mockPrisma.lesson.findUnique.mockResolvedValue(null);

      await expect(checkLessonExist("non-existent")).rejects.toThrow(appErrorMock.NotFoundError);
    });

    it("should return true when all lessons exist (array of IDs)", async () => {
      mockPrisma.lesson.findMany.mockResolvedValue([
        { id: "lesson-1" },
        { id: "lesson-2" },
      ]);

      const result = await checkLessonExist(["lesson-1", "lesson-2"]);

      expect(result).toBe(true);
    });

    it("should throw BadRequestError when array is empty", async () => {
      await expect(checkLessonExist([])).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw NotFoundError when some lessons do not exist (array of IDs)", async () => {
      mockPrisma.lesson.findMany.mockResolvedValue([{ id: "lesson-1" }]);

      await expect(checkLessonExist(["lesson-1", "lesson-2"])).rejects.toThrow(
        appErrorMock.NotFoundError
      );
    });
  });

  describe("getStudentTheoryLessonsService", () => {
    const mockStudentId = "student-123";
    const now = new Date();
    const futureDate = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const pastDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    beforeEach(() => {
      mockPrisma.student.findUnique.mockResolvedValue({
        classes: [{ id: "class-1" }],
      });
    });

    const mockAttendance = {
      id: "att-123",
      student_id: mockStudentId,
      status: AttendanceStatus.PENDING,
      signed_at: null,
      progress_counted: false,
      lesson: {
        ...mockLesson,
        start: futureDate,
        end: new Date(futureDate.getTime() + 90 * 60 * 1000),
        training_course: {
          classes: [{ id: "class-1", name: "B" }],
        },
      },
    };

    it("should return student theory lessons with pagination", async () => {
      mockPrisma.lessonAttendance.findMany.mockResolvedValue([mockAttendance]);
      mockPrisma.lessonAttendance.count
        .mockResolvedValueOnce(1) // total
        .mockResolvedValueOnce(1) // upcoming
        .mockResolvedValueOnce(0) // past
        .mockResolvedValueOnce(0); // completed

      const result = await getStudentTheoryLessonsService(mockStudentId);

      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
      expect(result.upcoming_count).toBe(1);
      expect(result.past_count).toBe(0);
    });

    it("should filter by upcoming status", async () => {
      mockPrisma.lessonAttendance.findMany.mockResolvedValue([]);
      mockPrisma.lessonAttendance.count.mockResolvedValue(0);

      await getStudentTheoryLessonsService(mockStudentId, { status: "upcoming" });

      expect(mockPrisma.lessonAttendance.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            lesson: expect.objectContaining({
              start: expect.any(Object),
            }),
          }),
        })
      );
    });

    it("should filter by past status", async () => {
      mockPrisma.lessonAttendance.findMany.mockResolvedValue([]);
      mockPrisma.lessonAttendance.count.mockResolvedValue(0);

      await getStudentTheoryLessonsService(mockStudentId, { status: "past" });

      expect(mockPrisma.lessonAttendance.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            lesson: expect.objectContaining({
              end: expect.any(Object),
            }),
          }),
        })
      );
    });

    it("should filter by class_id", async () => {
      mockPrisma.lessonAttendance.findMany.mockResolvedValue([]);
      mockPrisma.lessonAttendance.count.mockResolvedValue(0);

      await getStudentTheoryLessonsService(mockStudentId, { class_id: "class-123" });

      expect(mockPrisma.lessonAttendance.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            lesson: expect.objectContaining({
              training_course: expect.objectContaining({
                classes: expect.objectContaining({
                  some: { id: "class-123" },
                }),
              }),
            }),
          }),
        })
      );
    });

    it("should apply pagination correctly", async () => {
      mockPrisma.lessonAttendance.findMany.mockResolvedValue([]);
      mockPrisma.lessonAttendance.count.mockResolvedValue(100);

      await getStudentTheoryLessonsService(mockStudentId, {}, { page: 2, limit: 10 });

      expect(mockPrisma.lessonAttendance.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 10,
          take: 10,
        })
      );
    });
  });

  describe("getStudentTheoryLessonDetailService", () => {
    const mockStudentId = "student-123";
    const mockLessonId = "lesson-123";

    it("should return lesson detail for a student", async () => {
      const mockAttendance = {
        status: AttendanceStatus.PRESENT,
        signed_at: new Date(),
        progress_counted: true,
        lesson: {
          ...mockLesson,
          instructor: {
            id: "instructor-123",
            first_name: "Max",
            last_name: "Mustermann",
            email: "max@fahrschule.de",
            telephone: "+49 123 456789",
            image: null,
          },
          chapters: [{ id: "chapter-1", name: "Chapter 1" }],
          training_course: {
            classes: [{ id: "class-1", name: "B" }],
          },
        },
      };
      mockPrisma.lessonAttendance.findFirst.mockResolvedValue(mockAttendance);

      const result = await getStudentTheoryLessonDetailService(mockLessonId, mockStudentId);

      expect(result).not.toBeNull();
      expect(result!.id).toBe(mockLesson.id);
      expect(result!.attendance_status).toBe(AttendanceStatus.PRESENT);
      expect(result!.progress_counted).toBe(true);
    });

    it("should return null when attendance not found", async () => {
      mockPrisma.lessonAttendance.findFirst.mockResolvedValue(null);

      const result = await getStudentTheoryLessonDetailService(mockLessonId, mockStudentId);

      expect(result).toBeNull();
    });

    it("should correctly determine is_past based on lesson end time", async () => {
      const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const mockAttendance = {
        status: AttendanceStatus.PRESENT,
        signed_at: null,
        progress_counted: false,
        lesson: {
          ...mockLesson,
          end: pastDate,
          training_course: {
            classes: [{ id: "class-1", name: "B" }],
          },
        },
      };
      mockPrisma.lessonAttendance.findFirst.mockResolvedValue(mockAttendance);

      const result = await getStudentTheoryLessonDetailService(mockLessonId, mockStudentId);

      expect(result!.is_past).toBe(true);
    });
  });
});
