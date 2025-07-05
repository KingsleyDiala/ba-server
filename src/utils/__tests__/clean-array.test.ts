import { jest } from "@jest/globals";

describe("validateTrainingCourse", () => {
  let validateTrainingCourse: typeof import("../fahrschule/course.js").validateTrainingCourse;
  let prisma: any;
  let BadRequestError: any;
  let NotFoundError: any;

  beforeAll(async () => {
    prisma = (await import("../../prismaClient.js")).default;
    BadRequestError = (await import("../../middleware/appError.js"))
      .BadRequestError;
    NotFoundError = (await import("../../middleware/appError.js"))
      .NotFoundError;
    validateTrainingCourse = (await import("../fahrschule/course.js"))
      .validateTrainingCourse;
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
    await expect(validateTrainingCourse("invalid")).rejects.toThrow(
      NotFoundError
    );
  });

  it("resolves if all ids in array are valid", async () => {
    prisma.trainingCourse = {
      findMany: jest
        .fn()
        .mockResolvedValue([{ id: "a" }, { id: "b" }] as never),
    };
    await expect(validateTrainingCourse(["a", "b"])).resolves.toBeUndefined();
  });

  it("throws NotFoundError if some ids in array are invalid", async () => {
    prisma.trainingCourse = {
      findMany: jest.fn().mockResolvedValue([{ id: "a" }] as never),
    };
    await expect(validateTrainingCourse(["a", "b"])).rejects.toThrow(
      NotFoundError
    );
    await expect(validateTrainingCourse(["a", "b"])).rejects.toThrow(/b/);
  });
});
