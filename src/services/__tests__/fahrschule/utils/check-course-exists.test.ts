import { jest } from "@jest/globals";

jest.unstable_mockModule("../../../../prismaClient.js", () => ({
  __esModule: true,
  default: {
    trainingCourse: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    class: {
      findMany: jest.fn(),
    },
  },
}));

import { validateTrainingCourse } from "../../../../utils/fahrschule/course.js";
import {
  BadRequestError,
  NotFoundError,
} from "../../../../middleware/appError.js";

describe("validateTrainingCourse", () => {
  let prisma: any;
  let validateTrainingCourseFn: typeof import("../../../../utils/fahrschule/course.js").validateTrainingCourse;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  beforeAll(async () => {
    prisma = (await import("../../../../prismaClient.js")).default;
    validateTrainingCourseFn = (
      await import("../../../../utils/fahrschule/course.js")
    ).validateTrainingCourse;
  });

  it("throws if id is an empty string", async () => {
    await expect(validateTrainingCourseFn("")).rejects.toThrow(
      "Provide a course id."
    );
  });

  it("throws NotFoundError if course not found for string id", async () => {
    (prisma.trainingCourse.findUnique as jest.Mock).mockResolvedValue(
      null as never
    );
    await expect(validateTrainingCourseFn("course1")).rejects.toThrow(
      NotFoundError
    );
    await expect(validateTrainingCourseFn("course1")).rejects.toThrow(
      "Invalid course id: null"
    );
  });

  it("returns true if course exists for string id", async () => {
    (prisma.trainingCourse.findUnique as jest.Mock).mockResolvedValue({
      id: "course1",
    } as never);
    await expect(validateTrainingCourseFn("course1")).resolves.toBeUndefined();
  });

  it("throws BadRequestError if id array is empty", async () => {
    await expect(validateTrainingCourseFn([])).rejects.toThrow(BadRequestError);
    await expect(validateTrainingCourseFn([])).rejects.toThrow(
      "Provide a course id."
    );
  });

  it("throws NotFoundError if any id in array is missing", async () => {
    // Only "a" exists, so "b" is missing
    (prisma.trainingCourse.findMany as jest.Mock).mockResolvedValue([
      { id: "a" },
    ] as never);
    await expect(validateTrainingCourseFn(["a", "b"])).rejects.toThrow(
      NotFoundError
    );
    await expect(validateTrainingCourseFn(["a", "b"])).rejects.toThrow(
      "Invalid course ids: b"
    );

    // Neither "a" nor "b" exist
    (prisma.trainingCourse.findMany as jest.Mock).mockResolvedValue(
      [] as never
    );
    await expect(validateTrainingCourseFn(["a", "b"])).rejects.toThrow(
      "Invalid course ids: a, b"
    );
  });

  it("returns true if all ids in array exist", async () => {
    (prisma.trainingCourse.findMany as jest.Mock).mockResolvedValue([
      { id: "a" },
      { id: "b" },
    ] as never);
    await expect(validateTrainingCourseFn(["a", "b"])).resolves.toBeUndefined();
  });
});
