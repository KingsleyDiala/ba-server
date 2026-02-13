import { jest } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  trainingCourse: {
    findMany: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
    findFirst: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
    updateMany: jest.fn() as jest.Mock<any>,
  },
  student: {
    findUnique: jest.fn() as jest.Mock<any>,
    findMany: jest.fn() as jest.Mock<any>,
  },
  lesson: {
    findUnique: jest.fn() as jest.Mock<any>,
    findMany: jest.fn() as jest.Mock<any>,
    count: jest.fn() as jest.Mock<any>,
    updateMany: jest.fn() as jest.Mock<any>,
  },
  lessonAttendance: {
    count: jest.fn() as jest.Mock<any>,
  },
  chapterCompletion: {
    count: jest.fn() as jest.Mock<any>,
    groupBy: jest.fn() as jest.Mock<any>,
  },
  chapter: {
    findMany: jest.fn() as jest.Mock<any>,
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock appError
jest.unstable_mockModule("../../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
  NotFoundError: class NotFoundError extends Error {
    statusCode = 404;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
  ConflictError: class ConflictError extends Error {
    statusCode = 409;
    constructor(message: string, public extra?: object) {
      super(message);
      this.name = "ConflictError";
    }
  },
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      idRequired: (entity: string) => `${entity} ID is required`,
      idsRequired: (entity: string) => `${entity} IDs are required`,
      recordNotFound: (entity: string) => `${entity} not found`,
      fieldsRequired: (fields: string) => `${fields} are required`,
      lessonsOutsideNewCourseDates: (count: number, start: string, end: string) =>
        `${count} lessons would fall outside new date range ${start} - ${end}`,
      cannotCompleteCourseWithPendingAttendances: (count: number) =>
        `Cannot complete course: ${count} lessons have pending attendances`,
      cannotRemoveClassWithLessonChapters: (name: string, count: number) =>
        `Cannot remove class ${name}: ${count} lessons have chapters in this class`,
      cannotRemoveStudentWithSignatures: (name: string, count: number) =>
        `Cannot remove ${name}: has ${count} signed attendances`,
      cannotRemoveStudentWithProgress: (name: string, count: number) =>
        `Cannot remove ${name}: has ${count} chapter completions`,
      cannotDeleteCourseWithSignatures: (count: number) =>
        `Cannot delete: ${count} lessons have signatures`,
      cannotDeleteCompletedCourse: () => "Cannot delete completed course",
      cannotDeleteCourseWithProgress: (count: number) =>
        `Cannot delete: ${count} students have progress`,
      invalidStatusTransition: (from: string, to: string) =>
        `Invalid status transition from ${from} to ${to}`,
    },
  },
}));

// Mock classes validation
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/classes.js", () => ({
  __esModule: true,
  validateClasses: jest.fn().mockResolvedValue(true),
}));

// Mock students validation
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/students.js", () => ({
  __esModule: true,
  validateStudents: jest.fn().mockResolvedValue(true),
}));

// Mock course utilities
const mockGenerateUniqueCourseId = jest.fn() as jest.Mock<any>;
const mockPrepareCourseCreateData = jest.fn() as jest.Mock<any>;
const mockPrepareCourseUpdateData = jest.fn() as jest.Mock<any>;
const mockValidateCourseDates = jest.fn() as jest.Mock<any>;
const mockValidateInstructorAvailability = jest.fn() as jest.Mock<any>;
const mockValidateStudentAvailability = jest.fn() as jest.Mock<any>;

jest.unstable_mockModule("../../../../../src/utils/fahrschule/course.js", () => ({
  __esModule: true,
  generateUniqueCourseId: mockGenerateUniqueCourseId,
  prepareCourseCreateData: mockPrepareCourseCreateData,
  prepareCourseUpdateData: mockPrepareCourseUpdateData,
  validateCourseDates: mockValidateCourseDates,
  validateInstructorAvailability: mockValidateInstructorAvailability,
  validateStudentAvailability: mockValidateStudentAvailability,
}));

// Mock validate lesson
jest.unstable_mockModule("../../../../../src/services/utils/course/validate-lesson.js", () => ({
  __esModule: true,
  default: jest.fn().mockResolvedValue(true),
}));

// Mock course date no overlap validation
jest.unstable_mockModule(
  "../../../../../src/services/utils/course/validate-course-date-no-overlap.js",
  () => ({
    __esModule: true,
    validateCourseDateNoOverlap: jest.fn().mockResolvedValue(true),
  })
);

// Mock check course exists
const mockCheckCourseExist = jest.fn() as jest.Mock<any>;
jest.unstable_mockModule("../../../../../src/services/utils/course/check-course-exists.js", () => ({
  __esModule: true,
  default: mockCheckCourseExist,
}));

// Mock get current max participants
jest.unstable_mockModule(
  "../../../../../src/services/utils/course/get-course-max-participant.js",
  () => ({
    __esModule: true,
    default: jest.fn().mockResolvedValue(30),
  })
);

// Import error classes and service functions
const { BadRequestError, NotFoundError, ConflictError } = await import(
  "../../../../../src/middleware/appError.js"
);

const {
  getAllCourses,
  getCourse,
  createCourse,
  updateCourse,
  deleteCourses,
  getLessonChaptersService,
} = await import("../../../../../src/services/db/fahrschule/courses.js");

describe("Courses Service Tests", () => {
  const mockBranch = {
    id: "branch-1",
    name: "Hauptfiliale",
    deleted_at: null,
  };

  const mockClass = {
    id: "class-1",
    name: "B",
    category: "PKW",
    deleted_at: null,
  };

  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    middle_name: null,
    last_name: "Mustermann",
    deleted_at: null,
    image: null,
    classes: [mockClass],
  };

  const mockCourse = {
    id: "course-1",
    name: "Grundkurs B Mai 2024",
    start_date: new Date("2024-05-01"),
    end_date: new Date("2024-05-31"),
    branch_id: "branch-1",
    max_participants: 20,
    overbooking: false,
    status: "PLANNED",
    created_at: new Date(),
    updated_at: new Date(),
    deleted_at: null,
    archived_at: null,
    branch: mockBranch,
    classes: [mockClass],
    students: [mockStudent],
    lessons: [],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockCheckCourseExist.mockResolvedValue(true);
    mockGenerateUniqueCourseId.mockResolvedValue("course-new");
    mockPrepareCourseCreateData.mockReturnValue({
      id: "course-new",
      name: "Test Course",
      branch_id: "branch-1",
      start_date: new Date("2024-05-01"),
      end_date: new Date("2024-05-31"),
    });
    mockPrepareCourseUpdateData.mockResolvedValue({
      name: "Updated Course",
    });
    mockValidateCourseDates.mockReturnValue(undefined);
  });

  describe("getAllCourses", () => {
    it("should return all courses", async () => {
      const courses = [mockCourse, { ...mockCourse, id: "course-2", name: "Kurs 2" }];
      mockPrisma.trainingCourse.findMany.mockResolvedValue(courses);

      const result = await getAllCourses();

      expect(mockPrisma.trainingCourse.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: expect.any(Object),
        orderBy: { start_date: "desc" },
      });
      expect(result).toHaveLength(2);
    });

    it("should return empty array when no courses exist", async () => {
      mockPrisma.trainingCourse.findMany.mockResolvedValue([]);

      const result = await getAllCourses();

      expect(result).toEqual([]);
    });
  });

  describe("getCourse", () => {
    it("should return a single course by ID", async () => {
      mockPrisma.trainingCourse.findUnique.mockResolvedValue(mockCourse);

      const result = await getCourse("course-1");

      expect(mockCheckCourseExist).toHaveBeenCalledWith("course-1");
      expect(mockPrisma.trainingCourse.findUnique).toHaveBeenCalledWith({
        where: { id: "course-1" },
        include: expect.any(Object),
      });
      expect(result).toEqual(mockCourse);
    });

    it("should throw BadRequestError when ID is not provided", async () => {
      await expect(getCourse("")).rejects.toThrow(BadRequestError);
    });
  });

  describe("createCourse", () => {
    const validPayload = {
      name: "New Course",
      start_date: "2024-05-01",
      end_date: "2024-05-31",
      branch_id: "branch-1",
      max_participants: 20,
      classes: ["class-1"],
      students: ["student-1"],
    };

    it("should create a new course", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.trainingCourse.create.mockResolvedValue(mockCourse);

      const result = await createCourse({ payload: validPayload });

      expect(mockValidateCourseDates).toHaveBeenCalled();
      expect(mockGenerateUniqueCourseId).toHaveBeenCalled();
      expect(mockPrepareCourseCreateData).toHaveBeenCalled();
      expect(mockPrisma.trainingCourse.create).toHaveBeenCalled();
      expect(result).toEqual(mockCourse);
    });

    it("should throw BadRequestError when required fields are missing", async () => {
      const invalidPayload = {
        name: "Test",
      };

      await expect(createCourse({ payload: invalidPayload as any })).rejects.toThrow(
        BadRequestError
      );
    });

    it("should throw ConflictError when students exceed max participants without overbooking", async () => {
      const payload = {
        ...validPayload,
        max_participants: 1,
        students: ["student-1", "student-2"],
        overbooking: false,
      };

      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

      await expect(createCourse({ payload })).rejects.toThrow(ConflictError);
    });

    it("should throw NotFoundError when student is not found", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      await expect(createCourse({ payload: validPayload })).rejects.toThrow(NotFoundError);
    });

    it("should throw ConflictError when student is not enrolled in course classes", async () => {
      const studentWithDifferentClass = {
        ...mockStudent,
        classes: [{ id: "class-different", name: "A" }],
      };
      mockPrisma.student.findUnique.mockResolvedValue(studentWithDifferentClass);

      await expect(createCourse({ payload: validPayload })).rejects.toThrow(ConflictError);
    });
  });

  describe("updateCourse", () => {
    beforeEach(() => {
      mockPrisma.trainingCourse.findUnique.mockResolvedValue(mockCourse);
      mockPrisma.trainingCourse.update.mockResolvedValue({ ...mockCourse, name: "Updated Course" });
    });

    it("should update a course", async () => {
      const result = await updateCourse({
        id: "course-1",
        data: { name: "Updated Course" },
      });

      expect(mockCheckCourseExist).toHaveBeenCalledWith("course-1");
      expect(mockPrisma.trainingCourse.update).toHaveBeenCalled();
      expect(result.name).toBe("Updated Course");
    });

    it("should throw BadRequestError when ID is not provided", async () => {
      await expect(updateCourse({ id: "", data: { name: "Test" } })).rejects.toThrow(
        BadRequestError
      );
    });

    it("should throw BadRequestError when completing course with pending attendances", async () => {
      mockPrisma.lesson.count.mockResolvedValue(3);

      await expect(
        updateCourse({
          id: "course-1",
          data: { status: "COMPLETED" },
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError when changing dates would leave lessons outside", async () => {
      const courseWithLessons = {
        ...mockCourse,
        lessons: [
          {
            id: "lesson-1",
            start: new Date("2024-05-15"),
            end: new Date("2024-05-15"),
            chapters: [],
          },
        ],
      };
      mockPrisma.trainingCourse.findUnique.mockResolvedValue(courseWithLessons);

      await expect(
        updateCourse({
          id: "course-1",
          data: { start_date: "2024-05-20" }, // Would leave lesson-1 outside
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should archive lessons when archiving course", async () => {
      mockPrisma.lesson.updateMany.mockResolvedValue({ count: 5 });

      await updateCourse({
        id: "course-1",
        data: { archived_at: "2024-06-01" },
      });

      expect(mockPrisma.lesson.updateMany).toHaveBeenCalledWith({
        where: {
          training_course_id: "course-1",
          deleted_at: null,
          archived_at: null,
        },
        data: {
          archived_at: expect.any(Date),
        },
      });
    });

    it("should throw BadRequestError when removing class with lesson chapters", async () => {
      const courseWithChapters = {
        ...mockCourse,
        classes: [mockClass],
        lessons: [
          {
            id: "lesson-1",
            start: new Date("2024-05-15"),
            end: new Date("2024-05-15"),
            chapters: [
              {
                id: "chapter-1",
                classes: [{ id: "class-1" }],
              },
            ],
          },
        ],
      };
      mockPrisma.trainingCourse.findUnique.mockResolvedValue(courseWithChapters);

      await expect(
        updateCourse({
          id: "course-1",
          data: { classes: [] }, // Removing class-1
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError when removing student with signatures", async () => {
      mockPrisma.lessonAttendance.count.mockResolvedValue(2);

      await expect(
        updateCourse({
          id: "course-1",
          data: { students: [] }, // Removing student-1
        })
      ).rejects.toThrow(BadRequestError);
    });
  });

  describe("deleteCourses", () => {
    beforeEach(() => {
      mockPrisma.lesson.count.mockResolvedValue(0);
      mockPrisma.lesson.findMany.mockResolvedValue([]);
      mockPrisma.lesson.updateMany.mockResolvedValue({ count: 0 });
      mockPrisma.trainingCourse.findFirst.mockResolvedValue(null);
      mockPrisma.trainingCourse.findMany.mockResolvedValue([mockCourse]);
      mockPrisma.chapterCompletion.groupBy.mockResolvedValue([]);
      mockPrisma.trainingCourse.updateMany.mockResolvedValue({ count: 1 });
    });

    it("should soft delete courses", async () => {
      const result = await deleteCourses(["course-1"]);

      expect(mockCheckCourseExist).toHaveBeenCalledWith(["course-1"]);
      expect(mockPrisma.trainingCourse.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["course-1"] } },
        data: { deleted_at: expect.any(Date) },
      });
      expect(result.count).toBe(1);
    });

    it("should throw BadRequestError when IDs array is empty", async () => {
      await expect(deleteCourses([])).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError when IDs is not provided", async () => {
      await expect(deleteCourses(null as any)).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError when courses have lessons with signatures", async () => {
      mockPrisma.lesson.count.mockResolvedValue(2);

      await expect(deleteCourses(["course-1"])).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError when trying to delete completed course", async () => {
      mockPrisma.trainingCourse.findFirst.mockResolvedValue({ id: "course-1", status: "COMPLETED" });

      await expect(deleteCourses(["course-1"])).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError when students have progress", async () => {
      mockPrisma.lesson.findMany.mockResolvedValue([
        { chapters: [{ id: "ch-1" }] },
      ]);
      mockPrisma.chapterCompletion.groupBy.mockResolvedValue([
        { student_id: "student-1" },
        { student_id: "student-2" },
      ]);

      await expect(deleteCourses(["course-1"])).rejects.toThrow(BadRequestError);
    });
  });

  describe("getLessonChaptersService", () => {
    const mockChapters = [
      {
        id: "chapter-1",
        name: "Kapitel 1",
        description: "Erste Lektion",
        updated_at: new Date("2024-05-01"),
        classes: [{ id: "class-1", name: "B" }],
        lessons: [],
        deleted_at: null,
      },
      {
        id: "chapter-2",
        name: "Kapitel 1",
        description: "Erste Lektion",
        updated_at: new Date("2024-05-02"),
        classes: [{ id: "class-2", name: "A" }],
        lessons: [],
        deleted_at: null,
      },
    ];

    it("should return all chapters", async () => {
      mockPrisma.chapter.findMany.mockResolvedValue(mockChapters);

      const result = await getLessonChaptersService({ class_id: [], duplicate: true });

      expect(mockPrisma.chapter.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: expect.any(Object),
      });
      expect(result).toHaveLength(2);
    });

    it("should filter chapters by class IDs", async () => {
      mockPrisma.chapter.findMany.mockResolvedValue([mockChapters[0]]);

      await getLessonChaptersService({ class_id: ["class-1"], duplicate: true });

      expect(mockPrisma.chapter.findMany).toHaveBeenCalledWith({
        where: {
          deleted_at: null,
          classes: {
            some: {
              id: { in: ["class-1"] },
              deleted_at: null,
            },
          },
        },
        include: expect.any(Object),
      });
    });

    it("should deduplicate chapters when duplicate is false", async () => {
      mockPrisma.chapter.findMany.mockResolvedValue(mockChapters);

      const result = await getLessonChaptersService({ class_id: [], duplicate: false });

      // Should deduplicate by name_description and aggregate class names
      expect(result).toHaveLength(1);
      expect(result[0].classNames).toContain("A");
      expect(result[0].classNames).toContain("B");
    });

    it("should return duplicates when duplicate is true", async () => {
      mockPrisma.chapter.findMany.mockResolvedValue(mockChapters);

      const result = await getLessonChaptersService({ class_id: [], duplicate: true });

      expect(result).toHaveLength(2);
    });
  });
});
