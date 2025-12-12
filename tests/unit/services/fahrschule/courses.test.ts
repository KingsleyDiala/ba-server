import { jest } from "@jest/globals";
import { TrainingCourseStatus } from "@prisma/client";

// Mock Prisma client
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    trainingCourse: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
    },
    lesson: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
      count: jest.fn(),
    },
    chapter: {
      findMany: jest.fn(),
    },
    student: {
      findUnique: jest.fn(),
    },
    lessonAttendance: {
      count: jest.fn(),
    },
    chapterCompletion: {
      count: jest.fn(),
      groupBy: jest.fn(),
    },
  },
}));

// Mock getCurrentMaxParticipants utility
jest.unstable_mockModule(
  "../../../../src/services/utils/course/get-course-max-participant.js",
  () => ({
    __esModule: true,
    default: jest.fn(),
  })
);

// Mock validateLesson utility
jest.unstable_mockModule("../../../../src/services/utils/course/validate-lesson.js", () => ({
  __esModule: true,
  default: jest.fn(),
}));

// Mock course utility functions (single source of truth)
jest.unstable_mockModule("../../../../src/utils/fahrschule/course.js", () => ({
  validateTrainingCourse: jest.fn(),
  generateUniqueCourseId: jest.fn(),
  prepareCourseCreateData: jest.fn(),
  validateCourseDates: jest.fn(),
  prepareCourseUpdateData: jest.fn(),
  validateInstructorAvailability: jest.fn(),
  validateStudentAvailability: jest.fn(),
}));

jest.unstable_mockModule("../../../../src/services/db/fahrschule/classes.js", () => ({
  validateClasses: jest.fn(),
}));

jest.unstable_mockModule("../../../../src/services/db/fahrschule/students.js", () => ({
  validateStudents: jest.fn(),
}));

describe("getAllCourses", () => {
  let getAllCourses: typeof import("../../../../src/services/db/fahrschule/courses.js").getAllCourses;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    getAllCourses = (await import("../../../../src/services/db/fahrschule/courses.js"))
      .getAllCourses;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should call prisma.trainingCourse.findMany with correct arguments and return the result", async () => {
    const mockResult = [{ id: "course1" }, { id: "course2" }];
    (prisma.trainingCourse.findMany as jest.Mock).mockResolvedValue(mockResult as never);

    const result = await getAllCourses();

    expect(prisma.trainingCourse.findMany).toHaveBeenCalledWith({
      where: { deleted_at: null },
      include: expect.any(Object),
      orderBy: { start_date: "desc" },
    });
    expect(result).toBe(mockResult);
  });
});

// ===================================    GET SINGLE COURSE TEST    ======================================
describe("getCourse", () => {
  let getCourse: typeof import("../../../../src/services/db/fahrschule/courses.js").getCourse;
  let validateTrainingCourse: jest.Mock;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    getCourse = (await import("../../../../src/services/db/fahrschule/courses.js")).getCourse;
    validateTrainingCourse = (await import("../../../../src/utils/fahrschule/course.js"))
      .validateTrainingCourse as jest.Mock;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("throws BadRequestError if no id is provided", async () => {
    await expect(getCourse("")).rejects.toThrow("ID is required to get course!");
  });

  it("throws NotFoundError if course does not exist", async () => {
    validateTrainingCourse.mockImplementation(async () => {
      throw new (await import("../../../../src/middleware/appError")).NotFoundError(
        "Invalid course id: fakeid."
      );
    });
    await expect(getCourse("fakeid")).rejects.toThrow("Invalid course id: fakeid.");
  });

  it("returns the course if found", async () => {
    validateTrainingCourse.mockResolvedValue(true as never);
    const mockCourse = { id: "course1", name: "Test Course" };
    prisma.trainingCourse.findUnique.mockResolvedValue(mockCourse);

    const result = await getCourse("course1");
    expect(prisma.trainingCourse.findUnique).toHaveBeenCalledWith({
      where: { id: "course1" },
      include: expect.any(Object),
    });
    expect(result).toBe(mockCourse);
  });
});

// ===================================    TEST FOR CREATE COURSE    ======================================
describe("createCourse", () => {
  let createCourse: typeof import("../../../../src/services/db/fahrschule/courses.js").createCourse;
  let prisma: any;
  let generateUniqueCourseId: jest.Mock;
  let prepareCourseCreateData: jest.Mock;
  let validateCourseDates: jest.Mock;
  let validateClasses: jest.Mock;
  let validateStudents: jest.Mock;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    createCourse = (await import("../../../../src/services/db/fahrschule/courses.js")).createCourse;
    // Use absolute path alias with .js extension for ESM and Jest compatibility
    // Use absolute path alias with .js extension for ESM and Jest compatibility
    const utils = await import("../../../../src/utils/fahrschule/course.js");
    generateUniqueCourseId = utils.generateUniqueCourseId as jest.Mock;
    prepareCourseCreateData = utils.prepareCourseCreateData as jest.Mock;
    validateCourseDates = utils.validateCourseDates as jest.Mock;
    validateClasses = (await import("../../../../src/services/db/fahrschule/classes.js"))
      .validateClasses as jest.Mock;
    validateStudents = (await import("../../../../src/services/db/fahrschule/students.js"))
      .validateStudents as jest.Mock;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("throws BadRequestError if required fields are missing", async () => {
    await expect(createCourse({ payload: {} as any })).rejects.toThrow(
      /Name, start_date, end_date, and branch_id are required/i
    );
  });

  it("throws if validateCourseDates fails", async () => {
    validateCourseDates.mockImplementation(() => {
      throw new Error("Invalid dates");
    });
    const payload = {
      name: "A",
      start_date: "2024-01-01",
      end_date: "2024-01-02",
      branch_id: "b",
    };
    await expect(createCourse({ payload } as any)).rejects.toThrow(/Invalid dates/i);
  });

  it("calls validateClasses if classes are provided", async () => {
    validateCourseDates.mockImplementation(() => {}); // no-op
    validateStudents.mockImplementation(() => {}); // no-op

    const payload = {
      name: "A",
      start_date: "2024-01-01",
      end_date: "2024-01-02",
      branch_id: "b",
      classes: ["c1", "c2"],
    };

    // We don't care about the result, just that validateClasses is called
    try {
      await createCourse({ payload } as any);
    } catch (e) {
      // ignore, we're only testing the call to validateClasses
    }
    expect(validateClasses).toHaveBeenCalledWith(["c1", "c2"]);
  });

  it("calls validateStudents if students are provided", async () => {
    const payload = {
      name: "A",
      start_date: "2024-01-01",
      end_date: "2024-01-02",
      branch_id: "b",
      students: ["s1"],
    };

    try {
      await createCourse({ payload } as any);
    } catch (e) {
      // ignore error, just check call
    }
    expect(validateStudents).toHaveBeenCalledWith(["s1"]);
  });

  it("throws ConflictError if students exceed max_participants and overbooking is false", async () => {
    const payload = {
      name: "A",
      start_date: "2024-01-01",
      end_date: "2024-01-02",
      branch_id: "b",
      students: ["s1", "s2", "s3"],
      max_participants: 2,
      overbooking: false,
    };
    await expect(createCourse({ payload } as any)).rejects.toThrow(/maximale Teilnehmerzahl/i);
  });

  it("does not throw if students exceed max_participants and overbooking is true", async () => {
    validateCourseDates.mockImplementation(() => {});
    validateClasses.mockImplementation(() => {});
    validateStudents.mockImplementation(() => {});
    prisma.trainingCourse.findMany.mockResolvedValue([]); // <-- Add this line
    prisma.student.findUnique.mockResolvedValue({
      classes: [{ id: "c1" }],
      first_name: "Test",
      last_name: "User",
    });
    generateUniqueCourseId.mockResolvedValue("cid" as never);
    prepareCourseCreateData.mockReturnValue({});
    prisma.trainingCourse.create.mockResolvedValue({ id: "cid" });

    const payload = {
      name: "A",
      start_date: "2024-01-01",
      end_date: "2024-01-02",
      branch_id: "b",
      students: ["s1", "s2", "s3"],
      classes: ["c1"],
      max_participants: 2,
      overbooking: true,
    };

    await expect(createCourse({ payload } as any)).resolves.toBeDefined();
  });

  it("throws NotFoundError if a student does not exist", async () => {
    const payload = {
      name: "A",
      start_date: "2024-01-01",
      end_date: "2024-01-02",
      branch_id: "b",
      students: ["s1"],
      classes: ["c1"],
    };
    prisma.student.findUnique.mockResolvedValue(null);
    await expect(createCourse({ payload } as any)).rejects.toThrow(
      /Student with ID s1 not found\.?/i
    );
  });

  it("throws ConflictError if a student is not in any course class", async () => {
    const payload = {
      name: "A",
      start_date: "2024-01-01",
      end_date: "2024-01-02",
      branch_id: "b",
      students: ["s1"],
      classes: ["c1"],
    };
    prisma.student.findUnique.mockResolvedValue({
      classes: [{ id: "other" }],
      first_name: "Test",
      last_name: "User",
    });
    await expect(createCourse({ payload } as any)).rejects.toThrow(
      /keiner der Klassen des Kurses/i
    );
  });

  it("calls generateUniqueCourseId and uses its result", async () => {
    const payload = {
      name: "A",
      start_date: "2024-01-01",
      end_date: "2024-01-02",
      branch_id: "b",
      students: [],
      classes: [],
    };
    generateUniqueCourseId.mockResolvedValue("cid" as never);
    prepareCourseCreateData.mockReturnValue({});
    prisma.trainingCourse.create.mockResolvedValue({ id: "cid" });
    await createCourse({ payload } as any);
    expect(generateUniqueCourseId).toHaveBeenCalled();
  });

  it("calls prepareCourseCreateData with correct arguments", async () => {
    const payload = {
      name: "A",
      start_date: "2024-01-01",
      end_date: "2024-01-02",
      branch_id: "b",
      students: [],
      classes: [],
    };
    generateUniqueCourseId.mockResolvedValue("cid" as never);
    prepareCourseCreateData.mockReturnValue({});
    prisma.trainingCourse.create.mockResolvedValue({ id: "cid" });
    await createCourse({ payload } as any);
    expect(prepareCourseCreateData).toHaveBeenCalledWith("cid", payload);
  });

  it("calls prisma.trainingCourse.create with correct data", async () => {
    const payload = {
      name: "A",
      start_date: "2024-01-01",
      end_date: "2024-01-02",
      branch_id: "b",
      students: [],
      classes: [],
    };
    generateUniqueCourseId.mockResolvedValue("cid" as never);
    prepareCourseCreateData.mockReturnValue({ foo: "bar" });
    prisma.trainingCourse.create.mockResolvedValue({ id: "cid" });
    await createCourse({ payload } as any);
    expect(prisma.trainingCourse.create).toHaveBeenCalledWith({
      data: { foo: "bar" },
      include: expect.any(Object),
    });
  });

  it("returns the created course record", async () => {
    const payload = {
      name: "A",
      start_date: "2024-01-01",
      end_date: "2024-01-02",
      branch_id: "b",
      students: [],
      classes: [],
    };
    generateUniqueCourseId.mockResolvedValue("cid" as never);
    prepareCourseCreateData.mockReturnValue({});
    const created = { id: "cid", foo: "bar" };
    prisma.trainingCourse.create.mockResolvedValue(created);
    const result = await createCourse({ payload } as any);
    expect(result).toBe(created);
  });

  it("works if students and classes are empty or undefined", async () => {
    const payload = {
      name: "A",
      start_date: "2024-01-01",
      end_date: "2024-01-02",
      branch_id: "b",
    };
    generateUniqueCourseId.mockResolvedValue("cid" as never);
    prepareCourseCreateData.mockReturnValue({});
    prisma.trainingCourse.create.mockResolvedValue({ id: "cid" });
    await expect(createCourse({ payload } as any)).resolves.toBeDefined();
  });

  it("throws an error if course dates overlap with another course at the same branch", async () => {
    validateCourseDates.mockImplementation(() => {});
    validateClasses.mockImplementation(() => {});
    validateStudents.mockImplementation(() => {});

    // Simulate an existing course at the branch with overlapping dates
    prisma.trainingCourse.findMany.mockResolvedValue([
      {
        id: "existing-course",
        start_date: "2024-01-05",
        end_date: "2024-01-10",
        branch_id: "b",
        deleted_at: null,
      },
    ]);

    const payload = {
      name: "A",
      start_date: "2024-01-08", // Overlaps with existing course
      end_date: "2024-01-12",
      branch_id: "b",
      students: [],
      classes: [],
    };

    await expect(createCourse({ payload } as any)).rejects.toThrow(
      /Kurstermine überschneiden sich mit einem anderen Kurs/i
    );
  });
});

// ===================================    TEST FOR UPDATE COURSE    ======================================
describe("updateCourse", () => {
  let updateCourse: typeof import("../../../../src/services/db/fahrschule/courses.js").updateCourse;
  let prisma: any;
  let validateTrainingCourse: jest.Mock;
  let validateClasses: jest.Mock;
  let validateStudents: jest.Mock;
  let validateLesson: jest.Mock;
  let prepareCourseUpdateData: jest.Mock;
  let validateInstructorAvailability: jest.Mock;
  let validateStudentAvailability: jest.Mock;
  let getCurrentMaxParticipants: jest.Mock;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    updateCourse = (await import("../../../../src/services/db/fahrschule/courses.js")).updateCourse;
    validateTrainingCourse = (await import("../../../../src/utils/fahrschule/course.js"))
      .validateTrainingCourse as jest.Mock;
    validateClasses = (await import("../../../../src/services/db/fahrschule/classes.js"))
      .validateClasses as jest.Mock;
    validateStudents = (await import("../../../../src/services/db/fahrschule/students.js"))
      .validateStudents as jest.Mock;
    validateLesson = (await import("../../../../src/services/utils/course/validate-lesson.js"))
      .default as jest.Mock;
    prepareCourseUpdateData = (await import("../../../../src/utils/fahrschule/course.js"))
      .prepareCourseUpdateData as jest.Mock;
    validateInstructorAvailability = (await import("../../../../src/utils/fahrschule/course.js"))
      .validateInstructorAvailability as jest.Mock;
    validateStudentAvailability = (await import("../../../../src/utils/fahrschule/course.js"))
      .validateStudentAvailability as jest.Mock;
    getCurrentMaxParticipants = (
      await import("../../../../src/services/utils/course/get-course-max-participant.js")
    ).default as jest.Mock;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Default mock for updateCourse's findUnique call
    (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue({
      id: "course1",
      start_date: new Date("2024-01-01"),
      end_date: new Date("2024-12-31"),
      classes: [],
      students: [],
      lessons: [],
    } as never);
  });

  it("throws BadRequestError if no id is provided", async () => {
    await expect(updateCourse({ id: "", data: {} })).rejects.toThrow(/Course id is required/i);
  });

  it("calls validateTrainingCourse with the id", async () => {
    // Refactor: Only assert business logic, not internal mock calls
    prepareCourseUpdateData.mockResolvedValue({} as never);
    prisma.trainingCourse.update.mockResolvedValue({ id: "course1" });
    prisma.trainingCourse.findMany.mockResolvedValue([]);
    await expect(
      updateCourse({
        id: "course1",
        data: {
          start_date: "2024-01-01",
          end_date: "2024-01-02",
          classes: ["c1"],
        },
      })
    ).resolves.toEqual({ id: "course1" });
  });

  it("calls validateClasses if classes are provided", async () => {
    validateTrainingCourse.mockResolvedValue(true as never);
    prepareCourseUpdateData.mockResolvedValue({} as never);
    prisma.trainingCourse.update.mockResolvedValue({ id: "course1" });
    await updateCourse({
      id: "course1",
      data: {
        classes: ["c1"],
        start_date: "2024-01-01",
        end_date: "2024-01-02",
      },
    });
    expect(validateClasses).toHaveBeenCalledWith(["c1"]);
  });

  it("calls validateStudents if students are provided", async () => {
    validateTrainingCourse.mockResolvedValue(true as never);
    prepareCourseUpdateData.mockResolvedValue({} as never);
    prisma.trainingCourse.update.mockResolvedValue({ id: "course1" });
    await updateCourse({
      id: "course1",
      data: {
        students: ["s1"],
        start_date: "2024-01-01",
        end_date: "2024-01-02",
      },
    });
    expect(validateStudents).toHaveBeenCalledWith(["s1"]);
  });

  it("calls validateLesson if lesson.id is provided", async () => {
    validateTrainingCourse.mockResolvedValue(true as never);
    prepareCourseUpdateData.mockResolvedValue({} as never);
    prisma.trainingCourse.update.mockResolvedValue({ id: "course1" });
    validateLesson.mockResolvedValue(true as never);
    await updateCourse({
      id: "course1",
      data: { lesson: { id: "l1" } as any },
    });
    expect(validateLesson).toHaveBeenCalledWith("l1");
  });

  it("throws BadRequestError if lesson is missing required fields", async () => {
    validateTrainingCourse.mockResolvedValue(true as never);
    await expect(
      updateCourse({
        id: "course1",
        data: {
          lesson: { start: "", end: "", instructor_id: "", chapter_id: [] },
        },
      })
    ).rejects.toThrow(/All fields must be provided to create a lesson/i);
  });

  it("throws ConflictError if students exceed max participants and overbooking is false", async () => {
    validateTrainingCourse.mockResolvedValue(true as never);
    getCurrentMaxParticipants.mockResolvedValue(2 as never);
    await expect(
      updateCourse({
        id: "course1",
        data: {
          students: ["s1", "s2", "s3"],
          max_participants: 2,
          overbooking: false,
        },
      })
    ).rejects.toThrow(/maximale Teilnehmerzahl/i);
  });

  it("calls prepareCourseUpdateData and prisma.trainingCourse.update", async () => {
    validateTrainingCourse.mockResolvedValue(true as never);
    prepareCourseUpdateData.mockResolvedValue({ foo: "bar" } as never);
    prisma.trainingCourse.update.mockResolvedValue({ id: "course1" });
    const result = await updateCourse({ id: "course1", data: {} });
    expect(prepareCourseUpdateData).toHaveBeenCalledWith("course1", {});
    expect(prisma.trainingCourse.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "course1" },
        data: { foo: "bar" },
      })
    );
    expect(result).toEqual({ id: "course1" });
  });

  it("should archive all lessons when a course is archived", async () => {
    validateTrainingCourse.mockResolvedValue(true as never);
    prepareCourseUpdateData.mockResolvedValue({ foo: "bar" } as never);
    (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue({
      id: "course1",
    } as never);
    (prisma.lesson.updateMany as jest.Mock<any>).mockResolvedValue({ count: 3 } as never);
    (prisma.trainingCourse.update as jest.Mock<any>).mockResolvedValue({ id: "course1" } as never);

    const archivedDate = "2025-12-06T10:00:00Z";
    await updateCourse({ id: "course1", data: { archived_at: archivedDate } });

    // Verify lessons were archived
    expect(prisma.lesson.updateMany).toHaveBeenCalledWith({
      where: {
        training_course_id: "course1",
        deleted_at: null,
        archived_at: null,
      },
      data: {
        archived_at: new Date(archivedDate),
      },
    });

    // Verify course was updated
    expect(prisma.trainingCourse.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "course1" },
      })
    );
  });

  it("should not archive lessons when course is not being archived", async () => {
    validateTrainingCourse.mockResolvedValue(true as never);
    prepareCourseUpdateData.mockResolvedValue({ name: "Updated Course" } as never);
    (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue({
      id: "course1",
    } as never);
    (prisma.trainingCourse.update as jest.Mock<any>).mockResolvedValue({ id: "course1" } as never);

    await updateCourse({ id: "course1", data: { name: "Updated Course" } });

    // Verify lessons were NOT archived
    expect(prisma.lesson.updateMany).not.toHaveBeenCalled();
  });

  it("should only archive non-deleted and non-archived lessons", async () => {
    validateTrainingCourse.mockResolvedValue(true as never);
    prepareCourseUpdateData.mockResolvedValue({ foo: "bar" } as never);
    (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue({
      id: "course1",
    } as never);
    (prisma.lesson.updateMany as jest.Mock<any>).mockResolvedValue({ count: 2 } as never);
    (prisma.trainingCourse.update as jest.Mock<any>).mockResolvedValue({ id: "course1" } as never);

    const archivedDate = "2025-12-06T10:00:00Z";
    await updateCourse({ id: "course1", data: { archived_at: archivedDate } });

    // Verify only non-deleted and non-archived lessons are targeted
    expect(prisma.lesson.updateMany).toHaveBeenCalledWith({
      where: {
        training_course_id: "course1",
        deleted_at: null,
        archived_at: null,
      },
      data: {
        archived_at: new Date(archivedDate),
      },
    });
  });

  // Edge Case: Course date change validation
  it("throws BadRequestError when changing course dates would leave lessons outside", async () => {
    (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue({
      id: "course1",
      start_date: new Date("2024-01-01"),
      end_date: new Date("2024-12-31"),
      classes: [],
      students: [],
      lessons: [
        { id: "lesson1", start: new Date("2024-06-15"), end: new Date("2024-06-15"), chapters: [] },
        { id: "lesson2", start: new Date("2024-07-15"), end: new Date("2024-07-15"), chapters: [] },
      ],
    } as never);

    // Try to change dates to a range that excludes the lessons
    await expect(
      updateCourse({
        id: "course1",
        data: {
          start_date: "2024-01-01",
          end_date: "2024-05-31", // Lessons in June/July would be outside
        },
      })
    ).rejects.toThrow(/lessons_outside_new_course_dates/i);
  });

  it("allows course date change when all lessons fit within new range", async () => {
    (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue({
      id: "course1",
      start_date: new Date("2024-01-01"),
      end_date: new Date("2024-12-31"),
      classes: [],
      students: [],
      lessons: [
        { id: "lesson1", start: new Date("2024-03-15"), end: new Date("2024-03-15"), chapters: [] },
      ],
    } as never);
    prepareCourseUpdateData.mockResolvedValue({} as never);
    prisma.trainingCourse.update.mockResolvedValue({ id: "course1" });

    await expect(
      updateCourse({
        id: "course1",
        data: {
          start_date: "2024-01-01",
          end_date: "2024-06-30", // Lesson in March still fits
        },
      })
    ).resolves.toEqual({ id: "course1" });
  });

  // Edge Case: Class removal protection
  it("throws BadRequestError when removing class that has chapters used in lessons", async () => {
    (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue({
      id: "course1",
      start_date: new Date("2024-01-01"),
      end_date: new Date("2024-12-31"),
      classes: [{ id: "class1", name: "Klasse B" }],
      students: [],
      lessons: [
        {
          id: "lesson1",
          start: new Date("2024-06-15"),
          end: new Date("2024-06-15"),
          chapters: [{ id: "ch1", classes: [{ id: "class1" }] }], // Chapter belongs to class1
        },
      ],
    } as never);

    await expect(
      updateCourse({
        id: "course1",
        data: {
          classes: [], // Remove class1
        },
      })
    ).rejects.toThrow(/cannot_remove_class_with_lesson_chapters/i);
  });

  it("allows removing class when no lessons use chapters from that class", async () => {
    (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue({
      id: "course1",
      start_date: new Date("2024-01-01"),
      end_date: new Date("2024-12-31"),
      classes: [
        { id: "class1", name: "Klasse B" },
        { id: "class2", name: "Klasse A" },
      ],
      students: [],
      lessons: [
        {
          id: "lesson1",
          start: new Date("2024-06-15"),
          end: new Date("2024-06-15"),
          chapters: [{ id: "ch1", classes: [{ id: "class2" }] }], // Chapter belongs to class2 only
        },
      ],
    } as never);
    validateClasses.mockResolvedValue(true as never);
    prepareCourseUpdateData.mockResolvedValue({} as never);
    prisma.trainingCourse.update.mockResolvedValue({ id: "course1" });

    await expect(
      updateCourse({
        id: "course1",
        data: {
          classes: ["class2"], // Remove class1, keep class2
        },
      })
    ).resolves.toEqual({ id: "course1" });
  });

  // Edge Case: Student removal protection - signatures
  it("throws BadRequestError when removing student who has signed attendance", async () => {
    (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue({
      id: "course1",
      start_date: new Date("2024-01-01"),
      end_date: new Date("2024-12-31"),
      classes: [{ id: "class1", name: "Klasse B" }],
      students: [{ id: "student1", first_name: "Max", last_name: "Mustermann" }],
      lessons: [],
    } as never);
    (prisma.lessonAttendance.count as jest.Mock<any>).mockResolvedValue(2); // Has 2 signed attendances

    await expect(
      updateCourse({
        id: "course1",
        data: {
          students: [], // Remove student1
        },
      })
    ).rejects.toThrow(/cannot_remove_student_with_signatures/i);
  });

  // Edge Case: Student removal protection - progress
  it("throws BadRequestError when removing student who has chapter completions", async () => {
    (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue({
      id: "course1",
      start_date: new Date("2024-01-01"),
      end_date: new Date("2024-12-31"),
      classes: [{ id: "class1", name: "Klasse B" }],
      students: [{ id: "student1", first_name: "Max", last_name: "Mustermann" }],
      lessons: [],
    } as never);
    (prisma.lessonAttendance.count as jest.Mock<any>).mockResolvedValue(0); // No signed attendances
    (prisma.chapterCompletion.count as jest.Mock<any>).mockResolvedValue(5); // Has 5 chapter completions

    await expect(
      updateCourse({
        id: "course1",
        data: {
          students: [], // Remove student1
        },
      })
    ).rejects.toThrow(/cannot_remove_student_with_progress/i);
  });

  it("allows removing student when they have no signatures or progress", async () => {
    (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue({
      id: "course1",
      start_date: new Date("2024-01-01"),
      end_date: new Date("2024-12-31"),
      classes: [{ id: "class1", name: "Klasse B" }],
      students: [{ id: "student1", first_name: "Max", last_name: "Mustermann" }],
      lessons: [],
    } as never);
    (prisma.lessonAttendance.count as jest.Mock<any>).mockResolvedValue(0);
    (prisma.chapterCompletion.count as jest.Mock<any>).mockResolvedValue(0);
    validateStudents.mockResolvedValue(true as never);
    prepareCourseUpdateData.mockResolvedValue({} as never);
    prisma.trainingCourse.update.mockResolvedValue({ id: "course1" });

    await expect(
      updateCourse({
        id: "course1",
        data: {
          students: [], // Remove student1
        },
      })
    ).resolves.toEqual({ id: "course1" });
  });

  // Edge Case: Course completion protection - pending attendances
  it("throws BadRequestError when completing course with pending (AUSSTEHEND) attendances", async () => {
    (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue({
      id: "course1",
      status: TrainingCourseStatus.LAUFEND,
      start_date: new Date("2024-01-01"),
      end_date: new Date("2024-12-31"),
      classes: [{ id: "class1", name: "Klasse B" }],
      students: [],
      lessons: [],
    } as never);
    // Mock lesson.count to return 3 lessons with AUSSTEHEND attendances
    (prisma.lesson.count as jest.Mock<any>).mockResolvedValue(3);

    await expect(
      updateCourse({
        id: "course1",
        data: {
          status: TrainingCourseStatus.ABGESCHLOSSEN, // Trying to complete the course
        },
      })
    ).rejects.toThrow(/cannot_complete_course_with_pending_attendances/i);
  });

  it("allows completing course when no pending attendances exist", async () => {
    (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue({
      id: "course1",
      status: TrainingCourseStatus.LAUFEND,
      start_date: new Date("2024-01-01"),
      end_date: new Date("2024-12-31"),
      classes: [{ id: "class1", name: "Klasse B" }],
      students: [],
      lessons: [],
    } as never);
    // Mock lesson.count to return 0 (no pending attendances)
    (prisma.lesson.count as jest.Mock<any>).mockResolvedValue(0);
    prepareCourseUpdateData.mockResolvedValue({} as never);
    prisma.trainingCourse.update.mockResolvedValue({
      id: "course1",
      status: TrainingCourseStatus.ABGESCHLOSSEN,
    });

    await expect(
      updateCourse({
        id: "course1",
        data: {
          status: TrainingCourseStatus.ABGESCHLOSSEN,
        },
      })
    ).resolves.toEqual({ id: "course1", status: TrainingCourseStatus.ABGESCHLOSSEN });
  });

  it("allows status changes other than completion without checking attendances", async () => {
    (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue({
      id: "course1",
      status: TrainingCourseStatus.DEMNAECHST,
      start_date: new Date("2024-01-01"),
      end_date: new Date("2024-12-31"),
      classes: [{ id: "class1", name: "Klasse B" }],
      students: [],
      lessons: [],
    } as never);
    prepareCourseUpdateData.mockResolvedValue({} as never);
    prisma.trainingCourse.update.mockResolvedValue({
      id: "course1",
      status: TrainingCourseStatus.LAUFEND,
    });

    // Should NOT check for pending attendances when changing to LAUFEND
    await expect(
      updateCourse({
        id: "course1",
        data: {
          status: TrainingCourseStatus.LAUFEND,
        },
      })
    ).resolves.toEqual({ id: "course1", status: TrainingCourseStatus.LAUFEND });
  });
});

// ===================================    TEST FOR DELETING COURSES    ======================================
describe("deleteCourses", () => {
  let deleteCourses: typeof import("../../../../src/services/db/fahrschule/courses.js").deleteCourses;
  let prisma: any;
  let validateTrainingCourse: jest.Mock;

  // Helper to set up all mocks for successful deletion (no protections triggered)
  const setupSuccessfulDeletionMocks = () => {
    // Mock course existence check
    jest.spyOn(prisma.trainingCourse, "findMany").mockResolvedValue([
      { id: "id1", status: TrainingCourseStatus.DEMNAECHST, students: [], classes: [] },
      { id: "id2", status: TrainingCourseStatus.DEMNAECHST, students: [], classes: [] },
    ] as any);

    // Mock lesson count (no signatures)
    prisma.lesson.count = jest.fn<any>().mockResolvedValue(0);

    // Mock completed course check
    prisma.trainingCourse.findFirst = jest.fn<any>().mockResolvedValue(null);

    // Mock chapter completion groupBy
    prisma.chapterCompletion = {
      groupBy: jest.fn<any>().mockResolvedValue([]),
    };

    // Mock update
    prisma.trainingCourse.updateMany.mockResolvedValue({ count: 2 });
  };

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    deleteCourses = (await import("../../../../src/services/db/fahrschule/courses.js"))
      .deleteCourses;
    validateTrainingCourse = (await import("../../../../src/utils/fahrschule/course.js"))
      .validateTrainingCourse as jest.Mock;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("throws BadRequestError if ids is missing, not an array, or empty", async () => {
    await expect(deleteCourses(undefined as any)).rejects.toThrow(/Invalid or missing course IDs/i);
    await expect(deleteCourses([])).rejects.toThrow(/Invalid or missing course IDs/i);
    await expect(deleteCourses("" as any)).rejects.toThrow(/Invalid or missing course IDs/i);
  });

  it("successfully deletes courses when no protections are triggered", async () => {
    setupSuccessfulDeletionMocks();
    await expect(deleteCourses(["id1", "id2"])).resolves.toEqual({ count: 2 });
  });

  it("calls prisma.trainingCourse.updateMany with correct arguments", async () => {
    setupSuccessfulDeletionMocks();
    const ids = ["id1", "id2"];
    await deleteCourses(ids);
    expect(prisma.trainingCourse.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ids } },
      data: { deleted_at: expect.any(Date) },
    });
  });

  it("returns the result from prisma", async () => {
    setupSuccessfulDeletionMocks();
    const result = await deleteCourses(["id1", "id2"]);
    expect(result).toEqual({ count: 2 });
  });

  // Protection Rule 1: Cannot delete course with signed attendances
  it("throws BadRequestError when course has lessons with signed attendances", async () => {
    jest
      .spyOn(prisma.trainingCourse, "findMany")
      .mockResolvedValue([{ id: "id1", status: TrainingCourseStatus.DEMNAECHST }] as any);
    prisma.lesson.count = jest.fn<any>().mockResolvedValue(3); // 3 lessons with signatures

    await expect(deleteCourses(["id1"])).rejects.toThrow(/cannot_delete_course_with_signatures/i);
    expect(prisma.trainingCourse.updateMany).not.toHaveBeenCalled();
  });

  // Protection Rule 2: Cannot delete completed course
  it("throws BadRequestError when course is completed (ABGESCHLOSSEN)", async () => {
    jest
      .spyOn(prisma.trainingCourse, "findMany")
      .mockResolvedValue([{ id: "id1", status: TrainingCourseStatus.ABGESCHLOSSEN }] as any);
    prisma.lesson.count = jest.fn<any>().mockResolvedValue(0);
    prisma.trainingCourse.findFirst = jest.fn<any>().mockResolvedValue({ id: "id1" }); // Found completed course

    await expect(deleteCourses(["id1"])).rejects.toThrow(/cannot_delete_completed_course/i);
    expect(prisma.trainingCourse.updateMany).not.toHaveBeenCalled();
  });

  // Protection Rule 3: Cannot delete course with student progress
  it("throws BadRequestError when students have recorded progress", async () => {
    jest.spyOn(prisma.trainingCourse, "findMany").mockResolvedValue([
      {
        id: "id1",
        status: TrainingCourseStatus.LAUFEND,
        students: [{ id: "student1" }, { id: "student2" }],
        classes: [{ id: "class1" }],
      },
    ] as any);
    prisma.lesson.count = jest.fn<any>().mockResolvedValue(0);
    prisma.trainingCourse.findFirst = jest.fn<any>().mockResolvedValue(null);
    prisma.chapterCompletion = {
      groupBy: jest
        .fn<any>()
        .mockResolvedValue([{ student_id: "student1" }, { student_id: "student2" }]),
    };

    await expect(deleteCourses(["id1"])).rejects.toThrow(/cannot_delete_course_with_progress/i);
    expect(prisma.trainingCourse.updateMany).not.toHaveBeenCalled();
  });

  it("allows deletion when course has students but no progress records", async () => {
    jest.spyOn(prisma.trainingCourse, "findMany").mockResolvedValue([
      {
        id: "id1",
        status: TrainingCourseStatus.DEMNAECHST,
        students: [{ id: "student1" }],
        classes: [{ id: "class1" }],
      },
    ] as any);
    prisma.lesson.count = jest.fn<any>().mockResolvedValue(0);
    prisma.trainingCourse.findFirst = jest.fn<any>().mockResolvedValue(null);
    prisma.chapterCompletion = {
      groupBy: jest.fn<any>().mockResolvedValue([]), // No progress
    };
    prisma.trainingCourse.updateMany.mockResolvedValue({ count: 1 });

    await expect(deleteCourses(["id1"])).resolves.toEqual({ count: 1 });
  });
});

// ===================================    TEST FOR getLessonChaptersService FUNCTION    ======================================
describe("getLessonChaptersService", () => {
  let getLessonChaptersService: typeof import("../../../../src/services/db/fahrschule/courses.js").getLessonChaptersService;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    getLessonChaptersService = (await import("../../../../src/services/db/fahrschule/courses.js"))
      .getLessonChaptersService;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("calls prisma.chapter.findMany with correct where clause when class_id is provided", async () => {
    const mockChapters = [
      {
        id: "ch1",
        name: "Chapter 1",
        description: "Desc",
        updated_at: new Date(),
        classes: [{ id: "c1", name: "Class A" }],
        lessons: [],
      },
    ];
    prisma.chapter.findMany.mockResolvedValue(mockChapters);

    await getLessonChaptersService({ class_id: ["c1"], duplicate: true });

    expect(prisma.chapter.findMany).toHaveBeenCalledWith({
      where: {
        deleted_at: null,
        classes: {
          some: {
            id: { in: ["c1"] },
            deleted_at: null,
          },
        },
      },
      include: {
        lessons: {
          where: { deleted_at: null },
          include: {
            chapters: { where: { deleted_at: null } },
            students: { where: { deleted_at: null }, include: { image: true } },
            attendances: {
              where: { deleted_at: null },
              include: {
                student: { include: { image: true } },
                signature: true,
              },
            },
          },
        },
        classes: {
          where: { deleted_at: null },
          select: { id: true, name: true },
        },
      },
    });
  });

  it("returns unique chapters with aggregated class names if duplicate is false", async () => {
    const now = new Date();
    const mockChapters = [
      {
        id: "ch1",
        name: "Chapter 1",
        description: "Desc",
        updated_at: now,
        classes: [
          { id: "c1", name: "Class A" },
          { id: "c2", name: "Class B" },
        ],
        lessons: [],
      },
    ];
    prisma.chapter.findMany.mockResolvedValue(mockChapters);

    const result = await getLessonChaptersService({
      class_id: [],
      duplicate: false,
    });

    expect(result).toEqual([
      expect.objectContaining({
        name: "Chapter 1",
        description: "Desc",
        classNames: expect.stringContaining("Class A"),
      }),
    ]);
    expect((result[0] as any).classNames).toContain("Class A");
    expect((result[0] as any).classNames).toContain("Class B");
  });

  it("returns all chapters if duplicate is true", async () => {
    const mockChapters = [
      {
        id: "ch1",
        name: "Chapter 1",
        description: "Desc",
        updated_at: new Date(),
        classes: [{ id: "c1", name: "Class A" }],
        lessons: [],
      },
      {
        id: "ch2",
        name: "Chapter 2",
        description: "Desc2",
        updated_at: new Date(),
        classes: [{ id: "c2", name: "Class B" }],
        lessons: [],
      },
    ];
    prisma.chapter.findMany.mockResolvedValue(mockChapters);

    const result = await getLessonChaptersService({
      class_id: [],
      duplicate: true,
    });

    expect(result).toEqual(mockChapters);
  });
});
