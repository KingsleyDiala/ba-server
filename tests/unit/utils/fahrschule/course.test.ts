import { jest } from "@jest/globals";

// Mock dependencies
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  default: {
    drivingInstructor: {
      findUnique: jest.fn(),
    },
    student: {
      findUnique: jest.fn(),
    },
    availabilityOverride: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    trainingCourse: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
  },
}));

jest.unstable_mockModule("@/middleware/appError.js", () => ({
  ConflictError: class ConflictError extends Error {
    constructor(message: string, meta?: any) {
      super(message);
      this.name = "ConflictError";
    }
  },
  BadRequestError: class BadRequestError extends Error {
    constructor(message: string, meta?: any) {
      super(message);
      this.name = "BadRequestError";
    }
  },
  NotFoundError: class NotFoundError extends Error {
    constructor(message: string, meta?: any) {
      super(message);
      this.name = "NotFoundError";
    }
  },
  UnauthorizedError: class UnauthorizedError extends Error {
    constructor(message: string, meta?: any) {
      super(message);
      this.name = "UnauthorizedError";
    }
  },
  ForbiddenError: class ForbiddenError extends Error {
    constructor(message: string, meta?: any) {
      super(message);
      this.name = "ForbiddenError";
    }
  },
  // ErrorFactory is used by account-service which is in the import chain
  ErrorFactory: {
    accountDeactivated: (id: string) => new Error(`Account ${id} is deactivated`),
    accountNotFound: (id: string) => new Error(`Account ${id} not found`),
    invalidCredentials: () => new Error("Invalid credentials"),
    emailNotVerified: () => new Error("Email not verified"),
    sessionExpired: () => new Error("Session expired"),
    tokenInvalid: () => new Error("Token invalid"),
    tokenExpired: () => new Error("Token expired"),
    refreshTokenReused: () => new Error("Refresh token reused"),
    insufficientPermissions: () => new Error("Insufficient permissions"),
  },
}));

let validateInstructorAvailability: typeof import("../../../../src/utils/fahrschule/course.js").validateInstructorAvailability;
let prisma: any;
let ConflictError: any;

beforeAll(async () => {
  prisma = (await import("../../../../src/prismaClient.js")).default;
  ConflictError = (await import("@/middleware/appError.js")).ConflictError;
  validateInstructorAvailability = (await import("../../../../src/utils/fahrschule/course.js"))
    .validateInstructorAvailability;
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe("validateInstructorAvailability", () => {
  const baseInstructor = {
    id: "inst1",
    first_name: "Max",
    last_name: "Mustermann",
    availability: [],
    training_appointments: [],
    lessons: [],
  };

  it("does nothing if no instructor_id is provided", async () => {
    await expect(validateInstructorAvailability({})).resolves.toBeUndefined();
    expect(prisma.drivingInstructor.findUnique).not.toHaveBeenCalled();
  });

  it("throws ConflictError if instructor is unavailable on the day", async () => {
    prisma.drivingInstructor.findUnique.mockResolvedValue({
      ...baseInstructor,
      availability: [{ day: "Samstag", is_available: false }],
      training_appointments: [],
      lessons: [],
    });
    const lesson = {
      instructor_id: "inst1",
      start: "2023-06-10T08:00:00Z",
      end: "2023-06-10T09:00:00Z",
    };
    await expect(validateInstructorAvailability(lesson)).rejects.toMatchObject({
      name: "ConflictError",
      message: expect.stringContaining("ist am Samstag nicht verfügbar"),
    });
  });

  it("throws ConflictError if overlapping training appointment exists", async () => {
    prisma.drivingInstructor.findUnique.mockResolvedValue({
      ...baseInstructor,
      availability: [{ day: "Samstag", is_available: true }],
      training_appointments: [
        {
          start: new Date("2023-06-10T08:00:00Z"),
          end: new Date("2023-06-10T09:00:00Z"),
        },
      ],
    });
    const lesson = {
      instructor_id: "inst1",
      start: "2023-06-10T08:30:00Z",
      end: "2023-06-10T09:30:00Z",
    };
    await expect(validateInstructorAvailability(lesson)).rejects.toMatchObject({
      name: "ConflictError",
      message: expect.stringContaining("überschneidet sich mit einem bereits bestehenden Termin"),
    });
  });

  it("throws ConflictError if overlapping lesson exists", async () => {
    prisma.drivingInstructor.findUnique.mockResolvedValue({
      ...baseInstructor,
      availability: [{ day: "Samstag", is_available: true }],
      training_appointments: [],
      lessons: [
        {
          id: "other-lesson",
          start: new Date("2023-06-10T08:00:00Z"),
          end: new Date("2023-06-10T09:00:00Z"),
        },
      ],
    });
    const lesson = {
      instructor_id: "inst1",
      start: "2023-06-10T08:30:00Z",
      end: "2023-06-10T09:30:00Z",
    };
    await expect(validateInstructorAvailability(lesson)).rejects.toMatchObject({
      name: "ConflictError",
      message: expect.stringContaining("überschneidet sich mit einem bereits bestehenden Termin"),
    });
  });

  it("resolves if no conflicts are found", async () => {
    prisma.drivingInstructor.findUnique.mockResolvedValue({
      ...baseInstructor,
      availability: [{ day: "Samstag", is_available: true }],
      training_appointments: [],
      lessons: [],
    });
    const lesson = {
      instructor_id: "inst1",
      start: "2023-06-10T10:00:00Z",
      end: "2023-06-10T11:00:00Z",
    };
    await expect(validateInstructorAvailability(lesson)).resolves.toBeUndefined();
  });
});

// =======================  validateStudentAvailability tests ============================
describe("validateStudentAvailability", () => {
  let validateStudentAvailability: typeof import("../../../../src/utils/fahrschule/course.js").validateStudentAvailability;
  let prisma: any;
  let ConflictError: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    ConflictError = (await import("@/middleware/appError.js")).ConflictError;
    validateStudentAvailability = (await import("../../../../src/utils/fahrschule/course.js"))
      .validateStudentAvailability;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const baseStudent = {
    id: "student1",
    first_name: "Anna",
    middle_name: "",
    last_name: "Schmidt",
    appointments: [],
    lessons: [],
  };

  it("does nothing if no students_id is provided", async () => {
    await expect(validateStudentAvailability({})).resolves.toBeUndefined();
    expect(prisma.student?.findUnique).not.toHaveBeenCalled();
  });

  it("throws ConflictError if overlapping appointment exists", async () => {
    prisma.student.findUnique.mockResolvedValue({
      ...baseStudent,
      appointments: [
        {
          start: new Date("2023-06-10T08:00:00Z"),
          end: new Date("2023-06-10T09:00:00Z"),
          type: "Fahrstunde",
        },
      ],
      lessons: [],
    });
    const lesson = {
      students_id: ["student1"],
      start: "2023-06-10T08:30:00Z",
      end: "2023-06-10T09:30:00Z",
    };
    await expect(validateStudentAvailability(lesson)).rejects.toMatchObject({
      name: "ConflictError",
      message: expect.stringContaining("überschneidet sich mit einem bereits bestehenden Termin"),
    });
  });

  it("throws ConflictError if overlapping lesson exists", async () => {
    prisma.student.findUnique.mockResolvedValue({
      ...baseStudent,
      appointments: [],
      lessons: [
        {
          id: "other-lesson",
          start: new Date("2023-06-10T08:00:00Z"),
          end: new Date("2023-06-10T09:00:00Z"),
        },
      ],
    });
    const lesson = {
      id: "lesson1",
      students_id: ["student1"],
      start: "2023-06-10T08:30:00Z",
      end: "2023-06-10T09:30:00Z",
    };
    await expect(validateStudentAvailability(lesson)).rejects.toMatchObject({
      name: "ConflictError",
      message: expect.stringContaining("überschneidet sich mit einem bereits bestehenden Termin"),
    });
  });

  it("resolves if no conflicts are found", async () => {
    prisma.student.findUnique.mockResolvedValue({
      ...baseStudent,
      appointments: [],
      lessons: [],
    });
    const lesson = {
      students_id: ["student1"],
      start: "2023-06-10T10:00:00Z",
      end: "2023-06-10T11:00:00Z",
    };
    await expect(validateStudentAvailability(lesson)).resolves.toBeUndefined();
  });
});

// =======================  prepareCourseUpdateData tests ============================
describe("prepareCourseUpdateData", () => {
  let prepareCourseUpdateData: typeof import("../../../../src/utils/fahrschule/course.js").prepareCourseUpdateData;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    prepareCourseUpdateData = (await import("../../../../src/utils/fahrschule/course.js")).prepareCourseUpdateData;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("prepares update data for updating an existing lesson", async () => {
    // Mock the lesson lookup
    prisma.lesson = {
      findUnique: jest.fn().mockResolvedValue({
        id: "lesson1",
        start: "2023-06-10T08:00:00Z",
        end: "2023-06-10T09:00:00Z",
      } as never),
    };

    const data: any = {
      lesson: {
        id: "lesson1",
        instructor_id: "inst1",
        chapter_id: ["ch1", "ch2"],
        students_id: ["student1", "student2"],
        description: "Updated lesson",
        start: "2023-06-10T10:00:00Z",
        end: "2023-06-10T11:00:00Z",
        status: "RESCHEDULED",
        archived_at: null,
        deleted_at: null,
      },
      classes: ["class1"],
      students: ["student1", "student2"],
    };

    const result: any = await prepareCourseUpdateData("course1", data);

    expect(result).toHaveProperty("lessons.update");
    expect(result.lessons?.update?.where).toEqual({ id: "lesson1" });
    expect(result.lessons?.update?.data).toMatchObject({
      instructor: { connect: { id: "inst1" } },
      chapters: { set: [{ id: "ch1" }, { id: "ch2" }] },
      students: { set: [{ id: "student1" }, { id: "student2" }] },
      description: "Updated lesson",
      start: "2023-06-10T10:00:00Z",
      end: "2023-06-10T11:00:00Z",
      status: "RESCHEDULED",
      archived_at: null,
      deleted_at: null,
    });
    expect(result).not.toHaveProperty("lesson");
  });

  it("prepares update data for creating a new lesson", async () => {
    const data = {
      lesson: {
        instructor_id: "inst1",
        chapter_id: ["ch1"],
        students_id: ["student1"],
        description: "New lesson",
        start: "2023-06-11T10:00:00Z",
        end: "2023-06-11T11:00:00Z",
      },
      classes: [],
      students: [],
    };

    const result = await prepareCourseUpdateData("course1", data);

    expect(result).toHaveProperty("lessons.create");
    expect(result.lessons?.create).toMatchObject({
      instructor_id: "inst1",
      end: "2023-06-11T11:00:00Z",
      start: "2023-06-11T10:00:00Z",
      chapters: { connect: [{ id: "ch1" }] },
      students: { connect: [{ id: "student1" }] },
      description: "New lesson",
    });
    expect(result).not.toHaveProperty("lesson");
  });

  it("handles missing optional fields", async () => {
    const data = {
      lesson: {
        instructor_id: "inst1",
        chapter_id: [],
        students_id: [],
        start: "2023-06-12T10:00:00Z",
        end: "2023-06-12T11:00:00Z",
      },
      classes: [],
      students: [],
    };

    const result: any = await prepareCourseUpdateData("course1", data);

    expect(result.lessons?.create?.chapters).toEqual({ connect: [] });
    expect(result.lessons?.create?.students).toEqual({ connect: [] });
    expect(result).not.toHaveProperty("lesson");
  });
});

// =======================  generateUniqueCourseId tests ============================
describe("generateUniqueCourseId", () => {
  let generateUniqueCourseId: typeof import("../../../../src/utils/fahrschule/course.js").generateUniqueCourseId;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    generateUniqueCourseId = (await import("../../../../src/utils/fahrschule/course.js")).generateUniqueCourseId;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns a unique course ID if the first generated ID does not exist", async () => {
    // Mock: ID does not exist
    prisma.trainingCourse = {
      findUnique: jest.fn().mockResolvedValue(null as never),
    };

    const id = await generateUniqueCourseId();
    expect(typeof id).toBe("string");
    expect(id.length).toBe(10);
    expect(prisma.trainingCourse.findUnique).toHaveBeenCalledTimes(1);
  });

  it("retries if the generated ID already exists", async () => {
    // Mock: First call returns an existing course, second call returns null
    prisma.trainingCourse = {
      findUnique: jest
        .fn()
        .mockResolvedValueOnce({ id: "duplicate" } as never)
        .mockResolvedValueOnce(null as never),
    };

    const id = await generateUniqueCourseId();
    expect(typeof id).toBe("string");
    expect(id.length).toBe(10);
    expect(prisma.trainingCourse.findUnique).toHaveBeenCalledTimes(2);
  });
});

// =======================  validateCourseDates tests ============================
describe("validateCourseDates", () => {
  let validateCourseDates: typeof import("../../../../src/utils/fahrschule/course.js").validateCourseDates;
  let BadRequestError: any;

  beforeAll(async () => {
    validateCourseDates = (await import("../../../../src/utils/fahrschule/course.js")).validateCourseDates;
    BadRequestError = (await import("@/middleware/appError.js")).BadRequestError;
  });

  it("throws if start_date is not a valid ISO string", () => {
    expect(() => validateCourseDates("invalid-date", "2023-06-10T10:00:00Z")).toThrow(
      BadRequestError
    );
  });

  it("throws if end_date is not a valid ISO string", () => {
    expect(() => validateCourseDates("2023-06-10T10:00:00Z", "invalid-date")).toThrow(
      BadRequestError
    );
  });

  it("throws if start_date is after end_date", () => {
    expect(() => validateCourseDates("2023-06-12T10:00:00Z", "2023-06-10T10:00:00Z")).toThrow(
      BadRequestError
    );
  });

  it("throws if start_date is in the past", () => {
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    expect(() => validateCourseDates(yesterday, tomorrow)).toThrow(BadRequestError);
  });

  it("throws if end_date is in the past", () => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    expect(() => validateCourseDates(tomorrow, yesterday)).toThrow(BadRequestError);
  });

  it("does not throw for valid future dates", () => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const inTwoDays = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
    expect(() => validateCourseDates(tomorrow, inTwoDays)).not.toThrow();
  });
});

// =======================  prepareCourseCreateData tests ============================
describe("prepareCourseCreateData", () => {
  let prepareCourseCreateData: typeof import("../../../../src/utils/fahrschule/course.js").prepareCourseCreateData;

  beforeAll(async () => {
    prepareCourseCreateData = (await import("../../../../src/utils/fahrschule/course.js")).prepareCourseCreateData;
  });

  it("prepares create data for a course with all fields", async () => {
    const data = {
      name: "Test Course",
      description: "A test course",
      branch_id: "branch1",
      start_date: "2023-07-01T10:00:00Z",
      end_date: "2023-07-10T10:00:00Z",
      max_participants: 10,
      overbooking: true,
      bookable_online: true,
      classes: ["class1", "class2"],
      students: ["student1", "student2"],
    };

    const result = prepareCourseCreateData("course1", data);

    expect(result).toMatchObject({
      id: "course1",
      name: "Test Course",
      description: "A test course",
      branch: { connect: { id: "branch1" } },
      start_date: "2023-07-01T10:00:00Z",
      end_date: "2023-07-10T10:00:00Z",
      max_participants: 10,
      overbooking: true,
      bookable_online: true,
      classes: { connect: [{ id: "class1" }, { id: "class2" }] },
      students: { connect: [{ id: "student1" }, { id: "student2" }] },
    });
  });

  it("handles missing optional fields", async () => {
    const data = {
      name: "Test Course",
      branch_id: "branch1",
      start_date: "2023-07-01T10:00:00Z",
      end_date: "2023-07-10T10:00:00Z",
    };

    const result = prepareCourseCreateData("course1", data);

    expect(result).toMatchObject({
      id: "course1",
      name: "Test Course",
      branch: { connect: { id: "branch1" } },
      start_date: "2023-07-01T10:00:00Z",
      end_date: "2023-07-10T10:00:00Z",
      max_participants: 0,
      overbooking: false,
      bookable_online: false,
    });
    expect(result.classes).toBeUndefined();
    expect(result.students).toBeUndefined();
  });
});

// =======================  validateTrainingCourse tests ============================
describe("validateTrainingCourse", () => {
  let validateTrainingCourse: typeof import("../../../../src/utils/fahrschule/course.js").validateTrainingCourse;
  let prisma: any;
  let BadRequestError: any;
  let NotFoundError: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    BadRequestError = (await import("@/middleware/appError.js")).BadRequestError;
    NotFoundError = (await import("@/middleware/appError.js")).NotFoundError;
    validateTrainingCourse = (await import("../../../../src/utils/fahrschule/course.js")).validateTrainingCourse;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("throws BadRequestError if no id is provided", async () => {
    // @ts-expect-error
    await expect(validateTrainingCourse()).rejects.toThrow(BadRequestError);
  });

  it("resolves if a single valid id is provided", async () => {
    prisma.trainingCourse = {
      findUnique: jest.fn().mockResolvedValue({ id: "course1" } as never),
    };
    await expect(validateTrainingCourse("course1")).resolves.toBeUndefined();
  });

  it("throws NotFoundError if a single invalid id is provided", async () => {
    prisma.trainingCourse = {
      findUnique: jest.fn().mockResolvedValue(null as never),
    };
    await expect(validateTrainingCourse("invalid")).rejects.toThrow(NotFoundError);
  });

  it("resolves if all ids in array are valid", async () => {
    prisma.trainingCourse = {
      findMany: jest.fn().mockResolvedValue([{ id: "a" }, { id: "b" }] as never),
    };
    await expect(validateTrainingCourse(["a", "b"])).resolves.toBeUndefined();
  });

  it("throws NotFoundError if some ids in array are invalid", async () => {
    prisma.trainingCourse = {
      findMany: jest.fn().mockResolvedValue([{ id: "a" }] as never),
    };
    await expect(validateTrainingCourse(["a", "b"])).rejects.toThrow(NotFoundError);
    await expect(validateTrainingCourse(["a", "b"])).rejects.toThrow(/b/);
  });
});
