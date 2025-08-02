import { jest } from "@jest/globals";

// Mock Prisma client
jest.unstable_mockModule("../../../prismaClient.js", () => ({
  __esModule: true,
  default: {
    trainingCourse: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
    },
    lesson: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    chapter: {
      findMany: jest.fn(),
    },
    student: {
      findUnique: jest.fn(),
    },
  },
}));

// Mock course utility functions
jest.unstable_mockModule("@/utils/fahrschule/course.js", () => ({
  generateUniqueCourseId: jest.fn(),
  prepareCourseCreateData: jest.fn(),
  validateCourseDates: jest.fn(),
  prepareCourseUpdateData: jest.fn(),
  validateInstructorAvailability: jest.fn(),
  validateStudentAvailability: jest.fn(),
}));

// Mock only checkCourseExist
jest.unstable_mockModule("@/utils/course/check-course-exists.js", () => ({
  default: jest.fn(),
}));

jest.unstable_mockModule("../../db/fahrschule/classes.js", () => ({
  validateClasses: jest.fn(),
}));

jest.unstable_mockModule("../../db/fahrschule/students.js", () => ({
  validateStudents: jest.fn(),
}));
jest.unstable_mockModule(
  "@/utils/course/get-course-max-participant.js",
  () => ({
    default: jest.fn(),
  })
);

jest.unstable_mockModule("@/utils/course/validate-lesson.js", () => ({
  default: jest.fn(),
}));

describe("getAllCourses", () => {
  let getAllCourses: typeof import("../../db/fahrschule/courses.js").getAllCourses;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../prismaClient.js")).default;
    getAllCourses = (await import("../../db/fahrschule/courses.js"))
      .getAllCourses;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should call prisma.trainingCourse.findMany with correct arguments and return the result", async () => {
    const mockResult = [{ id: "course1" }, { id: "course2" }];
    (prisma.trainingCourse.findMany as jest.Mock).mockResolvedValue(
      mockResult as never
    );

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
  let getCourse: typeof import("../../db/fahrschule/courses.js").getCourse;
  let checkCourseExist: jest.Mock;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../prismaClient.js")).default;
    getCourse = (await import("../../db/fahrschule/courses.js")).getCourse;
    checkCourseExist = (
      await import("../../utils/course/check-course-exists.js")
    ).default as jest.Mock;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("throws BadRequestError if no id is provided", async () => {
    await expect(getCourse("")).rejects.toThrow(
      "ID is required to get course!"
    );
  });

  it("throws NotFoundError if course does not exist", async () => {
    checkCourseExist.mockImplementation(async () => {
      throw new (await import("../../../middleware/appError")).NotFoundError(
        "Invalid class id: fakeid."
      );
    });
    await expect(getCourse("fakeid")).rejects.toThrow(
      "Invalid class id: fakeid."
    );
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
});

// ===================================    TEST FOR CREATE COURSE    ======================================
describe("createCourse", () => {
  let createCourse: typeof import("../../db/fahrschule/courses.js").createCourse;
  let prisma: any;
  let generateUniqueCourseId: jest.Mock;
  let prepareCourseCreateData: jest.Mock;
  let validateCourseDates: jest.Mock;
  let validateClasses: jest.Mock;
  let validateStudents: jest.Mock;

  beforeAll(async () => {
    prisma = (await import("../../../prismaClient.js")).default;
    createCourse = (await import("../../db/fahrschule/courses.js"))
      .createCourse;
    // Use absolute path alias with .js extension for ESM and Jest compatibility
    // Use absolute path alias with .js extension for ESM and Jest compatibility
    const utils = await import("@/utils/fahrschule/course.js");
    generateUniqueCourseId = utils.generateUniqueCourseId as jest.Mock;
    prepareCourseCreateData = utils.prepareCourseCreateData as jest.Mock;
    validateCourseDates = utils.validateCourseDates as jest.Mock;
    validateClasses = (await import("../../db/fahrschule/classes.js"))
      .validateClasses as jest.Mock;
    validateStudents = (await import("../../db/fahrschule/students.js"))
      .validateStudents as jest.Mock;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("throws BadRequestError if required fields are missing", async () => {
    await expect(createCourse({ payload: {} as any })).rejects.toThrow(
      "Name, start_date, end_date, and branch_id are required"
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
    await expect(createCourse({ payload } as any)).rejects.toThrow(
      "Invalid dates"
    );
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

    await expect(createCourse({ payload } as any)).rejects.toBeDefined();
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
    await expect(createCourse({ payload } as any)).rejects.toThrow(
      "maximale Teilnehmerzahl"
    );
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
      "Student with ID s1 not found."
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
      "keiner der Klassen des Kurses"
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
      "Die Kurstermine überschneiden sich mit einem anderen Kurs in dieser Filiale und Klasse."
    );
  });
});

// ===================================    TEST FOR UPDATE COURSE    ======================================
describe("updateCourse", () => {
  let updateCourse: typeof import("../../db/fahrschule/courses.js").updateCourse;
  let prisma: any;
  let checkCourseExist: jest.Mock;
  let validateClasses: jest.Mock;
  let validateStudents: jest.Mock;
  let validateLesson: jest.Mock;
  let prepareCourseUpdateData: jest.Mock;
  let validateInstructorAvailability: jest.Mock;
  let validateStudentAvailability: jest.Mock;
  let getCurrentMaxParticipants: jest.Mock;

  beforeAll(async () => {
    prisma = (await import("../../../prismaClient.js")).default;
    updateCourse = (await import("../../db/fahrschule/courses.js"))
      .updateCourse;
    checkCourseExist = (
      await import("../../utils/course/check-course-exists.js")
    ).default as jest.Mock;
    validateClasses = (await import("../../db/fahrschule/classes.js"))
      .validateClasses as jest.Mock;
    validateStudents = (await import("../../db/fahrschule/students.js"))
      .validateStudents as jest.Mock;
    validateLesson = (await import("../../utils/course/validate-lesson.js"))
      .default as jest.Mock;
    prepareCourseUpdateData = (
      await import("../../../utils/fahrschule/course.js")
    ).prepareCourseUpdateData as jest.Mock;
    validateInstructorAvailability = (
      await import("../../../utils/fahrschule/course.js")
    ).validateInstructorAvailability as jest.Mock;
    validateStudentAvailability = (
      await import("../../../utils/fahrschule/course.js")
    ).validateStudentAvailability as jest.Mock;
    getCurrentMaxParticipants = (
      await import("../../utils/course/get-course-max-participant.js")
    ).default as jest.Mock;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("throws BadRequestError if no id is provided", async () => {
    await expect(updateCourse({ id: "", data: {} })).rejects.toThrow(
      "Course id is required!"
    );
  });

  it("calls checkCourseExist with the id", async () => {
    checkCourseExist.mockResolvedValue(true as never);
    prepareCourseUpdateData.mockResolvedValue({} as never);
    prisma.trainingCourse.update.mockResolvedValue({ id: "course1" });
    prisma.trainingCourse.findMany.mockResolvedValue([]);
    await updateCourse({
      id: "course1",
      data: { start_date: "2024-01-01", end_date: "2024-01-02" },
    });
    expect(checkCourseExist).toHaveBeenCalledWith("course1");
  });

  it("calls validateClasses if classes are provided", async () => {
    checkCourseExist.mockResolvedValue(true as never);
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
    checkCourseExist.mockResolvedValue(true as never);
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
    checkCourseExist.mockResolvedValue(true as never);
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
    checkCourseExist.mockResolvedValue(true as never);
    await expect(
      updateCourse({
        id: "course1",
        data: {
          lesson: { start: "", end: "", instructor_id: "", chapter_id: [] },
        },
      })
    ).rejects.toThrow("All fields must be provided to create a lesson");
  });

  it("throws ConflictError if students exceed max participants and overbooking is false", async () => {
    checkCourseExist.mockResolvedValue(true as never);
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
    ).rejects.toThrow("maximale Teilnehmerzahl");
  });

  it("calls prepareCourseUpdateData and prisma.trainingCourse.update", async () => {
    checkCourseExist.mockResolvedValue(true as never);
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
});

// ===================================    TEST FOR DELETING COURSES    ======================================
describe("deleteCourses", () => {
  let deleteCourses: typeof import("../../db/fahrschule/courses.js").deleteCourses;
  let prisma: any;
  let checkCourseExist: jest.Mock;

  beforeAll(async () => {
    prisma = (await import("../../../prismaClient.js")).default;
    deleteCourses = (await import("../../db/fahrschule/courses.js"))
      .deleteCourses;
    checkCourseExist = (
      await import("../../utils/course/check-course-exists.js")
    ).default as jest.Mock;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("throws BadRequestError if ids is missing, not an array, or empty", async () => {
    await expect(deleteCourses(undefined as any)).rejects.toThrow(
      "Invalid or missing course IDs."
    );
    await expect(deleteCourses([])).rejects.toThrow(
      "Invalid or missing course IDs."
    );
    await expect(deleteCourses("" as any)).rejects.toThrow(
      "Invalid or missing course IDs."
    );
  });

  it("calls checkCourseExist with the ids", async () => {
    checkCourseExist.mockResolvedValue(true as never);
    prisma.trainingCourse.updateMany.mockResolvedValue({ count: 2 });
    await deleteCourses(["id1", "id2"]);
    expect(checkCourseExist).toHaveBeenCalledWith(["id1", "id2"]);
  });

  it("calls prisma.trainingCourse.updateMany with correct arguments", async () => {
    checkCourseExist.mockResolvedValue(true as never);
    prisma.trainingCourse.updateMany.mockResolvedValue({ count: 2 });
    const ids = ["id1", "id2"];
    await deleteCourses(ids);
    expect(prisma.trainingCourse.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ids } },
      data: { deleted_at: expect.any(Date) },
    });
  });

  it("returns the result from prisma", async () => {
    checkCourseExist.mockResolvedValue(true as never);
    const mockResult = { count: 2 };
    prisma.trainingCourse.updateMany.mockResolvedValue(mockResult);
    const result = await deleteCourses(["id1", "id2"]);
    expect(result).toBe(mockResult);
  });
});

// ===================================    TEST FOR getLessonChaptersService FUNCTION    ======================================
describe("getLessonChaptersService", () => {
  let getLessonChaptersService: typeof import("../../db/fahrschule/courses.js").getLessonChaptersService;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../prismaClient.js")).default;
    getLessonChaptersService = (await import("../../db/fahrschule/courses.js"))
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
        class: { name: "Class A" },
        lessons: [],
      },
    ];
    prisma.chapter.findMany.mockResolvedValue(mockChapters);

    await getLessonChaptersService({ class_id: ["c1"], duplicate: true });

    expect(prisma.chapter.findMany).toHaveBeenCalledWith({
      where: {
        deleted_at: null,
        class: { id: { in: ["c1"] }, deleted_at: null },
      },
      include: {
        lessons: {
          where: { deleted_at: null },
          include: {
            chapters: { where: { deleted_at: null } },
            students: { where: { deleted_at: null }, include: { image: true } },
          },
        },
        class: true,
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
        class: { name: "Class A" },
        lessons: [],
      },
      {
        id: "ch2",
        name: "Chapter 1",
        description: "Desc",
        updated_at: now,
        class: { name: "Class B" },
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
        classes: expect.stringContaining("Class A"),
      }),
    ]);
    expect((result[0] as any).classes).toContain("Class A");
    expect((result[0] as any).classes).toContain("Class B");
  });

  it("returns all chapters if duplicate is true", async () => {
    const mockChapters = [
      {
        id: "ch1",
        name: "Chapter 1",
        description: "Desc",
        updated_at: new Date(),
        class: { name: "Class A" },
        lessons: [],
      },
      {
        id: "ch2",
        name: "Chapter 2",
        description: "Desc2",
        updated_at: new Date(),
        class: { name: "Class B" },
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
