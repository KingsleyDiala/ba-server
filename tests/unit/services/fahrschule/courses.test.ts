import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { TrainingCourseStatus, AttendanceStatus } from "@prisma/client";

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

// Mock error classes
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode: number;
    meta?: Record<string, unknown>;
    constructor(message: string, statusCode = 400, meta?: Record<string, unknown>) {
      super(message);
      this.name = "BadRequestError";
      this.statusCode = statusCode;
      this.meta = meta;
    }
  },
  NotFoundError: class NotFoundError extends Error {
    statusCode: number;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
      this.statusCode = 404;
    }
  },
  ConflictError: class ConflictError extends Error {
    statusCode: number;
    meta?: Record<string, unknown>;
    constructor(message: string, meta?: Record<string, unknown>) {
      super(message);
      this.name = "ConflictError";
      this.statusCode = 409;
      this.meta = meta;
    }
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

// Mock checkCourseExist utility
jest.unstable_mockModule("../../../../src/services/utils/course/check-course-exists.js", () => ({
  __esModule: true,
  default: jest.fn(),
}));

// Mock validateCourseDateNoOverlap utility
jest.unstable_mockModule(
  "../../../../src/services/utils/course/validate-course-date-no-overlap.js",
  () => ({
    __esModule: true,
    validateCourseDateNoOverlap: jest.fn(),
  })
);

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

// Mock service translation helper
jest.unstable_mockModule("../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      idRequired: (entity: string) => `ID is required to get ${entity}!`,
      idsRequired: (entity: string) => `Invalid or missing ${entity} IDs.`,
      fieldsRequired: (fields: string) => `${fields} are required!`,
      recordNotFound: (entity: string) => `${entity} with ID not found.`,
      cannotCompleteCourseWithPendingAttendances: (count: number) =>
        `cannot_complete_course_with_pending_attendances: ${count} lessons`,
      lessonsOutsideNewCourseDates: (count: number, start: string, end: string) =>
        `lessons_outside_new_course_dates: ${count} lessons outside ${start} - ${end}`,
      cannotRemoveClassWithLessonChapters: (className: string, count: number) =>
        `cannot_remove_class_with_lesson_chapters: ${className} has ${count} lessons`,
      cannotRemoveStudentWithSignatures: (name: string, count: number) =>
        `cannot_remove_student_with_signatures: ${name} has ${count} signatures`,
      cannotRemoveStudentWithProgress: (name: string, count: number) =>
        `cannot_remove_student_with_progress: ${name} has ${count} completions`,
      cannotDeleteCourseWithSignatures: (count: number) =>
        `cannot_delete_course_with_signatures: ${count} lessons`,
      cannotDeleteCompletedCourse: () => `cannot_delete_completed_course`,
      cannotDeleteCourseWithProgress: (count: number) =>
        `cannot_delete_course_with_progress: ${count} students`,
    },
  },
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

  it("should return an empty array when no courses exist", async () => {
    (prisma.trainingCourse.findMany as jest.Mock).mockResolvedValue([] as never);

    const result = await getAllCourses();

    expect(result).toEqual([]);
  });

  it("should include all required relations in the query", async () => {
    (prisma.trainingCourse.findMany as jest.Mock).mockResolvedValue([] as never);

    await getAllCourses();

    const callArg = (prisma.trainingCourse.findMany as jest.Mock).mock.calls[0][0];
    expect(callArg.include).toHaveProperty("classes");
    expect(callArg.include).toHaveProperty("lessons");
    expect(callArg.include).toHaveProperty("branch");
    expect(callArg.include).toHaveProperty("students");
  });

  it("should filter out soft-deleted records in includes", async () => {
    (prisma.trainingCourse.findMany as jest.Mock).mockResolvedValue([] as never);

    await getAllCourses();

    const callArg = (prisma.trainingCourse.findMany as jest.Mock).mock.calls[0][0];
    // Classes should filter deleted_at
    expect(callArg.include.classes.where).toEqual({ deleted_at: null });
    // Lessons should filter deleted_at
    expect(callArg.include.lessons.where).toEqual({ deleted_at: null });
    // Students should filter deleted_at
    expect(callArg.include.students.where).toEqual({ deleted_at: null });
  });
});

// ===================================    GET SINGLE COURSE TEST    ======================================
describe("getCourse", () => {
  let getCourse: typeof import("../../../../src/services/db/fahrschule/courses.js").getCourse;
  let checkCourseExist: jest.Mock;
  let prisma: any;
  let BadRequestError: any;
  let NotFoundError: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    getCourse = (await import("../../../../src/services/db/fahrschule/courses.js")).getCourse;
    checkCourseExist = (await import("../../../../src/services/utils/course/check-course-exists.js"))
      .default as jest.Mock;
    const appError = await import("../../../../src/middleware/appError.js");
    BadRequestError = appError.BadRequestError;
    NotFoundError = appError.NotFoundError;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("throws BadRequestError if no id is provided", async () => {
    await expect(getCourse("")).rejects.toThrow("ID is required to get course!");
  });

  it("throws NotFoundError if course does not exist", async () => {
    checkCourseExist.mockImplementation(async () => {
      throw new NotFoundError("Invalid course id: fakeid.");
    });
    await expect(getCourse("fakeid")).rejects.toThrow("Invalid course id: fakeid.");
  });

  it("returns the course if found", async () => {
    checkCourseExist.mockResolvedValue(true as never);
    const mockCourse = { id: "course1", name: "Test Course" };
    prisma.trainingCourse.findUnique.mockResolvedValue(mockCourse);

    const result = await getCourse("course1");
    expect(prisma.trainingCourse.findUnique).toHaveBeenCalledWith({
      where: { id: "course1" },
      include: expect.any(Object),
    });
    expect(result).toBe(mockCourse);
  });

  it("includes all required relations in the query", async () => {
    checkCourseExist.mockResolvedValue(true as never);
    prisma.trainingCourse.findUnique.mockResolvedValue({ id: "course1" });

    await getCourse("course1");

    const callArg = (prisma.trainingCourse.findUnique as jest.Mock).mock.calls[0][0];
    expect(callArg.include).toHaveProperty("classes");
    expect(callArg.include).toHaveProperty("lessons");
    expect(callArg.include).toHaveProperty("branch");
    expect(callArg.include).toHaveProperty("students");
  });

  it("filters out soft-deleted records in nested relations", async () => {
    checkCourseExist.mockResolvedValue(true as never);
    prisma.trainingCourse.findUnique.mockResolvedValue({ id: "course1" });

    await getCourse("course1");

    const callArg = (prisma.trainingCourse.findUnique as jest.Mock).mock.calls[0][0];
    expect(callArg.include.classes.where).toEqual({ deleted_at: null });
    expect(callArg.include.lessons.where).toEqual({ deleted_at: null });
    expect(callArg.include.students.where).toEqual({ deleted_at: null });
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
  let validateCourseDateNoOverlap: jest.Mock;
  let ConflictError: any;
  let NotFoundError: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    createCourse = (await import("../../../../src/services/db/fahrschule/courses.js")).createCourse;
    const utils = await import("../../../../src/utils/fahrschule/course.js");
    generateUniqueCourseId = utils.generateUniqueCourseId as jest.Mock;
    prepareCourseCreateData = utils.prepareCourseCreateData as jest.Mock;
    validateCourseDates = utils.validateCourseDates as jest.Mock;
    validateClasses = (await import("../../../../src/services/db/fahrschule/classes.js"))
      .validateClasses as jest.Mock;
    validateStudents = (await import("../../../../src/services/db/fahrschule/students.js"))
      .validateStudents as jest.Mock;
    validateCourseDateNoOverlap = (
      await import("../../../../src/services/utils/course/validate-course-date-no-overlap.js")
    ).validateCourseDateNoOverlap as jest.Mock;
    const appError = await import("../../../../src/middleware/appError.js");
    ConflictError = appError.ConflictError;
    NotFoundError = appError.NotFoundError;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Default mocks for successful course creation
    validateCourseDates.mockImplementation(() => {});
    validateClasses.mockResolvedValue(undefined as never);
    validateStudents.mockResolvedValue(undefined as never);
    validateCourseDateNoOverlap.mockResolvedValue(undefined as never);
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
      /Student.*not found/i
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
    validateCourseDateNoOverlap.mockImplementation(async () => {
      throw new ConflictError(
        "Die Kurstermine überschneiden sich mit einem anderen Kurs in dieser Filiale und Klasse."
      );
    });

    const payload = {
      name: "A",
      start_date: "2024-01-08", // Overlaps with existing course
      end_date: "2024-01-12",
      branch_id: "b",
      students: [],
      classes: ["c1"],
    };

    await expect(createCourse({ payload } as any)).rejects.toThrow(
      /Kurstermine überschneiden sich mit einem anderen Kurs/i
    );
  });

  it("validates course date overlap with correct parameters", async () => {
    generateUniqueCourseId.mockResolvedValue("cid" as never);
    prepareCourseCreateData.mockReturnValue({});
    prisma.trainingCourse.create.mockResolvedValue({ id: "cid" });

    const payload = {
      name: "A",
      start_date: "2024-01-01",
      end_date: "2024-01-02",
      branch_id: "b",
      students: [],
      classes: ["c1", "c2"],
    };

    await createCourse({ payload } as any);

    expect(validateCourseDateNoOverlap).toHaveBeenCalledWith({
      branch_id: "b",
      class_ids: ["c1", "c2"],
      end_date: "2024-01-02",
      start_date: "2024-01-01",
    });
  });

  it("handles the case when student is not found during validation", async () => {
    const payload = {
      name: "A",
      start_date: "2024-01-01",
      end_date: "2024-01-02",
      branch_id: "b",
      students: ["nonexistent-student"],
      classes: ["c1"],
    };

    prisma.student.findUnique.mockResolvedValue(null);

    await expect(createCourse({ payload } as any)).rejects.toThrow(/not found/i);
  });

  it("throws error when students exceed max_participants even if overbooking is undefined", async () => {
    const payload = {
      name: "A",
      start_date: "2024-01-01",
      end_date: "2024-01-02",
      branch_id: "b",
      students: ["s1", "s2", "s3"],
      classes: ["c1"],
      max_participants: 2,
      // overbooking is undefined but check still applies
    };

    prisma.student.findUnique.mockResolvedValue({
      classes: [{ id: "c1" }],
      first_name: "Test",
      last_name: "User",
    });
    generateUniqueCourseId.mockResolvedValue("cid" as never);
    prepareCourseCreateData.mockReturnValue({});
    prisma.trainingCourse.create.mockResolvedValue({ id: "cid" });

    // Should throw because max_participants (2) is exceeded by students (3)
    await expect(createCourse({ payload } as any)).rejects.toThrow(
      /maximale Teilnehmerzahl/i
    );
  });

  it("validates that student has at least one class in common with course classes", async () => {
    const payload = {
      name: "A",
      start_date: "2024-01-01",
      end_date: "2024-01-02",
      branch_id: "b",
      students: ["s1"],
      classes: ["c1", "c2"],
    };

    // Student is only in class c3, which is not in the course
    prisma.student.findUnique.mockResolvedValue({
      id: "s1",
      classes: [{ id: "c3" }],
      first_name: "Max",
      middle_name: null,
      last_name: "Mustermann",
    });

    await expect(createCourse({ payload } as any)).rejects.toThrow(
      /Max Mustermann.*keiner der Klassen/i
    );
  });

  it("validates all students have valid class assignments", async () => {
    const payload = {
      name: "A",
      start_date: "2024-01-01",
      end_date: "2024-01-02",
      branch_id: "b",
      students: ["s1", "s2"],
      classes: ["c1"],
    };

    // First student is valid
    prisma.student.findUnique
      .mockResolvedValueOnce({
        id: "s1",
        classes: [{ id: "c1" }],
        first_name: "Valid",
        last_name: "Student",
      })
      // Second student is not in the right class
      .mockResolvedValueOnce({
        id: "s2",
        classes: [{ id: "c2" }],
        first_name: "Invalid",
        last_name: "Student",
      });

    await expect(createCourse({ payload } as any)).rejects.toThrow(
      /Invalid Student.*keiner der Klassen/i
    );
  });
});

// ===================================    TEST FOR UPDATE COURSE    ======================================
describe("updateCourse", () => {
  let updateCourse: typeof import("../../../../src/services/db/fahrschule/courses.js").updateCourse;
  let prisma: any;
  let checkCourseExist: jest.Mock;
  let validateClasses: jest.Mock;
  let validateStudents: jest.Mock;
  let validateLesson: jest.Mock;
  let prepareCourseUpdateData: jest.Mock;
  let validateInstructorAvailability: jest.Mock;
  let validateStudentAvailability: jest.Mock;
  let getCurrentMaxParticipants: jest.Mock;
  let validateCourseDateNoOverlap: jest.Mock;
  let NotFoundError: any;
  let BadRequestError: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    updateCourse = (await import("../../../../src/services/db/fahrschule/courses.js")).updateCourse;
    checkCourseExist = (await import("../../../../src/services/utils/course/check-course-exists.js"))
      .default as jest.Mock;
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
    validateCourseDateNoOverlap = (
      await import("../../../../src/services/utils/course/validate-course-date-no-overlap.js")
    ).validateCourseDateNoOverlap as jest.Mock;
    const appError = await import("../../../../src/middleware/appError.js");
    NotFoundError = appError.NotFoundError;
    BadRequestError = appError.BadRequestError;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Default mocks
    checkCourseExist.mockResolvedValue(true as never);
    validateCourseDateNoOverlap.mockResolvedValue(undefined as never);
    validateInstructorAvailability.mockResolvedValue(undefined as never);
    validateStudentAvailability.mockResolvedValue(undefined as never);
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
    await expect(updateCourse({ id: "", data: {} })).rejects.toThrow(/id.*(is )?required/i);
  });

  it("calls checkCourseExist with the id", async () => {
    prepareCourseUpdateData.mockResolvedValue({} as never);
    prisma.trainingCourse.update.mockResolvedValue({ id: "course1" });
    prisma.trainingCourse.findMany.mockResolvedValue([]);

    await updateCourse({
      id: "course1",
      data: {
        start_date: "2024-01-01",
        end_date: "2024-01-02",
        classes: ["c1"],
      },
    });

    expect(checkCourseExist).toHaveBeenCalledWith("course1");
  });

  it("throws NotFoundError if course does not exist", async () => {
    checkCourseExist.mockImplementation(async () => {
      throw new NotFoundError("Invalid course id: nonexistent.");
    });

    await expect(
      updateCourse({
        id: "nonexistent",
        data: { name: "Updated" },
      })
    ).rejects.toThrow("Invalid course id: nonexistent.");
  });

  it("calls validateClasses if classes are provided", async () => {
    // checkCourseExist is already mocked to return true in beforeEach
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
    // checkCourseExist is already mocked to return true in beforeEach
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
    // checkCourseExist is already mocked to return true in beforeEach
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
    // checkCourseExist is already mocked to return true in beforeEach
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
    // checkCourseExist is already mocked to return true in beforeEach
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
    // checkCourseExist is already mocked to return true in beforeEach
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
    // checkCourseExist is already mocked to return true in beforeEach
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
    // checkCourseExist is already mocked to return true in beforeEach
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
    // checkCourseExist is already mocked to return true in beforeEach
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
  it("throws BadRequestError when completing course with pending (PENDING) attendances", async () => {
    (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue({
      id: "course1",
      status: TrainingCourseStatus.IN_PROGRESS,
      start_date: new Date("2024-01-01"),
      end_date: new Date("2024-12-31"),
      classes: [{ id: "class1", name: "Klasse B" }],
      students: [],
      lessons: [],
    } as never);
    // Mock lesson.count to return 3 lessons with PENDING attendances
    (prisma.lesson.count as jest.Mock<any>).mockResolvedValue(3);

    await expect(
      updateCourse({
        id: "course1",
        data: {
          status: TrainingCourseStatus.COMPLETED, // Trying to complete the course
        },
      })
    ).rejects.toThrow(/cannot_complete_course_with_pending_attendances/i);
  });

  it("allows completing course when no pending attendances exist", async () => {
    (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue({
      id: "course1",
      status: TrainingCourseStatus.IN_PROGRESS,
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
      status: TrainingCourseStatus.COMPLETED,
    });

    await expect(
      updateCourse({
        id: "course1",
        data: {
          status: TrainingCourseStatus.COMPLETED,
        },
      })
    ).resolves.toEqual({ id: "course1", status: TrainingCourseStatus.COMPLETED });
  });

  it("allows status changes other than completion without checking attendances", async () => {
    (prisma.trainingCourse.findUnique as jest.Mock<any>).mockResolvedValue({
      id: "course1",
      status: TrainingCourseStatus.UPCOMING,
      start_date: new Date("2024-01-01"),
      end_date: new Date("2024-12-31"),
      classes: [{ id: "class1", name: "Klasse B" }],
      students: [],
      lessons: [],
    } as never);
    prepareCourseUpdateData.mockResolvedValue({} as never);
    prisma.trainingCourse.update.mockResolvedValue({
      id: "course1",
      status: TrainingCourseStatus.IN_PROGRESS,
    });

    // Should NOT check for pending attendances when changing to IN_PROGRESS
    await expect(
      updateCourse({
        id: "course1",
        data: {
          status: TrainingCourseStatus.IN_PROGRESS,
        },
      })
    ).resolves.toEqual({ id: "course1", status: TrainingCourseStatus.IN_PROGRESS });
  });
});

// ===================================    TEST FOR DELETING COURSES    ======================================
describe("deleteCourses", () => {
  let deleteCourses: typeof import("../../../../src/services/db/fahrschule/courses.js").deleteCourses;
  let prisma: any;
  let checkCourseExist: jest.Mock;

  // Helper to set up all mocks for successful deletion (no protections triggered)
  const setupSuccessfulDeletionMocks = () => {
    // Mock course existence check
    checkCourseExist.mockResolvedValue(true as never);

    // Mock findMany to return courses with students/classes for protection checks
    jest.spyOn(prisma.trainingCourse, "findMany").mockResolvedValue([
      { id: "id1", status: TrainingCourseStatus.UPCOMING, students: [], classes: [] },
      { id: "id2", status: TrainingCourseStatus.UPCOMING, students: [], classes: [] },
    ] as any);

    // Mock lesson count (no signatures)
    prisma.lesson.count = jest.fn<any>().mockResolvedValue(0);

    // Mock lesson findMany for chapter protection check (flatMap)
    prisma.lesson.findMany = jest.fn<any>().mockResolvedValue([]);

    // Mock completed course check
    prisma.trainingCourse.findFirst = jest.fn<any>().mockResolvedValue(null);

    // Mock chapter completion groupBy
    prisma.chapterCompletion = {
      groupBy: jest.fn<any>().mockResolvedValue([]),
    };

    // Mock lesson updateMany for cascade soft-delete
    prisma.lesson.updateMany = jest.fn<any>().mockResolvedValue({ count: 0 });

    // Mock update
    prisma.trainingCourse.updateMany.mockResolvedValue({ count: 2 });
  };

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    deleteCourses = (await import("../../../../src/services/db/fahrschule/courses.js"))
      .deleteCourses;
    checkCourseExist = (await import("../../../../src/services/utils/course/check-course-exists.js"))
      .default as jest.Mock;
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
    checkCourseExist.mockResolvedValue(true as never);
    jest
      .spyOn(prisma.trainingCourse, "findMany")
      .mockResolvedValue([{ id: "id1", status: TrainingCourseStatus.UPCOMING }] as any);
    prisma.lesson.count = jest.fn<any>().mockResolvedValue(3); // 3 lessons with signatures

    await expect(deleteCourses(["id1"])).rejects.toThrow(/cannot_delete_course_with_signatures/i);
    expect(prisma.trainingCourse.updateMany).not.toHaveBeenCalled();
  });

  // Protection Rule 2: Cannot delete completed course
  it("throws BadRequestError when course is completed (COMPLETED)", async () => {
    checkCourseExist.mockResolvedValue(true as never);
    jest
      .spyOn(prisma.trainingCourse, "findMany")
      .mockResolvedValue([{ id: "id1", status: TrainingCourseStatus.COMPLETED }] as any);
    prisma.lesson.count = jest.fn<any>().mockResolvedValue(0);
    prisma.trainingCourse.findFirst = jest.fn<any>().mockResolvedValue({ id: "id1" }); // Found completed course

    await expect(deleteCourses(["id1"])).rejects.toThrow(/cannot_delete_completed_course/i);
    expect(prisma.trainingCourse.updateMany).not.toHaveBeenCalled();
  });

  // Protection Rule 3: Cannot delete course with student progress
  it("throws BadRequestError when students have recorded progress", async () => {
    checkCourseExist.mockResolvedValue(true as never);
    jest.spyOn(prisma.trainingCourse, "findMany").mockResolvedValue([
      {
        id: "id1",
        status: TrainingCourseStatus.IN_PROGRESS,
        students: [{ id: "student1" }, { id: "student2" }],
        classes: [{ id: "class1" }],
      },
    ] as any);
    prisma.lesson.count = jest.fn<any>().mockResolvedValue(0);
    prisma.lesson.findMany = jest.fn<any>().mockResolvedValue([
      { chapters: [{ id: "ch1" }] },
    ]);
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
    checkCourseExist.mockResolvedValue(true as never);
    jest.spyOn(prisma.trainingCourse, "findMany").mockResolvedValue([
      {
        id: "id1",
        status: TrainingCourseStatus.UPCOMING,
        students: [{ id: "student1" }],
        classes: [{ id: "class1" }],
      },
    ] as any);
    prisma.lesson.count = jest.fn<any>().mockResolvedValue(0);
    prisma.lesson.findMany = jest.fn<any>().mockResolvedValue([]);
    prisma.lesson.updateMany = jest.fn<any>().mockResolvedValue({ count: 0 });
    prisma.trainingCourse.findFirst = jest.fn<any>().mockResolvedValue(null);
    prisma.chapterCompletion = {
      groupBy: jest.fn<any>().mockResolvedValue([]), // No progress
    };
    prisma.trainingCourse.updateMany.mockResolvedValue({ count: 1 });

    await expect(deleteCourses(["id1"])).resolves.toEqual({ count: 1 });
  });

  it("calls checkCourseExist with the array of ids", async () => {
    setupSuccessfulDeletionMocks();
    await deleteCourses(["id1", "id2"]);
    expect(checkCourseExist).toHaveBeenCalledWith(["id1", "id2"]);
  });

  it("throws NotFoundError if any course id is invalid", async () => {
    const NotFoundError = (await import("../../../../src/middleware/appError.js")).NotFoundError;
    checkCourseExist.mockImplementation(async () => {
      throw new NotFoundError("Invalid course ids: nonexistent.");
    });

    await expect(deleteCourses(["id1", "nonexistent"])).rejects.toThrow(
      "Invalid course ids: nonexistent."
    );
  });

  it("performs soft delete by setting deleted_at timestamp", async () => {
    setupSuccessfulDeletionMocks();
    await deleteCourses(["id1"]);

    expect(prisma.trainingCourse.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["id1"] } },
      data: { deleted_at: expect.any(Date) },
    });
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

  it("queries without class filter when class_id is empty", async () => {
    prisma.chapter.findMany.mockResolvedValue([]);

    await getLessonChaptersService({ class_id: [], duplicate: true });

    const callArg = (prisma.chapter.findMany as jest.Mock).mock.calls[0][0];
    expect(callArg.where).toEqual({ deleted_at: null });
    expect(callArg.where.classes).toBeUndefined();
  });

  it("deduplicates chapters with same name and description when duplicate is false", async () => {
    const olderDate = new Date("2024-01-01");
    const newerDate = new Date("2024-06-01");

    const mockChapters = [
      {
        id: "ch1-old",
        name: "Same Chapter",
        description: "Same Description",
        updated_at: olderDate,
        classes: [{ id: "c1", name: "Class A" }],
        lessons: [],
      },
      {
        id: "ch1-new",
        name: "Same Chapter",
        description: "Same Description",
        updated_at: newerDate,
        classes: [{ id: "c2", name: "Class B" }],
        lessons: [],
      },
    ];
    prisma.chapter.findMany.mockResolvedValue(mockChapters);

    const result = await getLessonChaptersService({
      class_id: [],
      duplicate: false,
    });

    // Should return only one chapter (the most recently updated one)
    expect(result).toHaveLength(1);
    expect((result[0] as any).id).toBe("ch1-new");
    // Should aggregate class names from both
    expect((result[0] as any).classNames).toContain("Class A");
    expect((result[0] as any).classNames).toContain("Class B");
  });

  it("keeps chapters with different names as separate entries when duplicate is false", async () => {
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
        description: "Desc",
        updated_at: new Date(),
        classes: [{ id: "c1", name: "Class A" }],
        lessons: [],
      },
    ];
    prisma.chapter.findMany.mockResolvedValue(mockChapters);

    const result = await getLessonChaptersService({
      class_id: [],
      duplicate: false,
    });

    expect(result).toHaveLength(2);
  });

  it("handles chapters with null description when deduplicating", async () => {
    const mockChapters = [
      {
        id: "ch1",
        name: "Chapter",
        description: null,
        updated_at: new Date(),
        classes: [{ id: "c1", name: "Class A" }],
        lessons: [],
      },
      {
        id: "ch2",
        name: "Chapter",
        description: null,
        updated_at: new Date(),
        classes: [{ id: "c2", name: "Class B" }],
        lessons: [],
      },
    ];
    prisma.chapter.findMany.mockResolvedValue(mockChapters);

    const result = await getLessonChaptersService({
      class_id: [],
      duplicate: false,
    });

    // Both have same name and null description, so they should be merged
    expect(result).toHaveLength(1);
  });

  it("returns empty array when no chapters exist", async () => {
    prisma.chapter.findMany.mockResolvedValue([]);

    const result = await getLessonChaptersService({
      class_id: ["c1"],
      duplicate: false,
    });

    expect(result).toEqual([]);
  });

  it("sorts class names alphabetically in aggregated classNames", async () => {
    const mockChapters = [
      {
        id: "ch1",
        name: "Chapter 1",
        description: "Desc",
        updated_at: new Date(),
        classes: [
          { id: "c3", name: "Zebra Class" },
          { id: "c1", name: "Alpha Class" },
          { id: "c2", name: "Beta Class" },
        ],
        lessons: [],
      },
    ];
    prisma.chapter.findMany.mockResolvedValue(mockChapters);

    const result = await getLessonChaptersService({
      class_id: [],
      duplicate: false,
    });

    // Class names should be sorted alphabetically
    expect((result[0] as any).classNames).toBe("Alpha Class, Beta Class, Zebra Class");
  });

  it("filters chapters by multiple class IDs", async () => {
    prisma.chapter.findMany.mockResolvedValue([]);

    await getLessonChaptersService({ class_id: ["c1", "c2", "c3"], duplicate: true });

    const callArg = (prisma.chapter.findMany as jest.Mock).mock.calls[0][0];
    expect(callArg.where.classes.some.id.in).toEqual(["c1", "c2", "c3"]);
  });
});
