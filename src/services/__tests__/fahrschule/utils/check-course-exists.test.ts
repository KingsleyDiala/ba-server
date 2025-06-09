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

import checkCourseExist from "../../../utils/course/check-course-exists.js";
import {
  BadRequestError,
  NotFoundError,
} from "../../../../middleware/appError.js";

describe("checkCourseExist", () => {
  let prisma: any;
  let checkCourseExist: typeof import("../../../utils/course/check-course-exists.js").default;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  beforeAll(async () => {
    prisma = (await import("../../../../prismaClient.js")).default;
    checkCourseExist = (
      await import("../../../utils/course/check-course-exists.js")
    ).default;
  });

  it("throws if id is an empty string", async () => {
    await expect(checkCourseExist("")).rejects.toThrow(
      "ID is required to check if course exists!"
    );
  });

  it("throws NotFoundError if course not found for string id", async () => {
    (prisma.trainingCourse.findUnique as jest.Mock).mockResolvedValue(
      null as never
    );
    await expect(checkCourseExist("course1")).rejects.toThrow(NotFoundError);
    await expect(checkCourseExist("course1")).rejects.toThrow(
      "Invalid course id: course1."
    );
  });

  it("returns true if course exists for string id", async () => {
    (prisma.trainingCourse.findUnique as jest.Mock).mockResolvedValue({
      id: "course1",
    } as never);
    await expect(checkCourseExist("course1")).resolves.toBe(true);
  });

  it("throws BadRequestError if id array is empty", async () => {
    await expect(checkCourseExist([])).rejects.toThrow(BadRequestError);
    await expect(checkCourseExist([])).rejects.toThrow(
      "No course id provided."
    );
  });

  it("throws NotFoundError if any id in array is missing", async () => {
    // Only "a" exists, so "b" is missing
    (prisma.trainingCourse.findMany as jest.Mock).mockResolvedValue([
      { id: "a" },
    ] as never);
    await expect(checkCourseExist(["a", "b"])).rejects.toThrow(NotFoundError);
    await expect(checkCourseExist(["a", "b"])).rejects.toThrow(
      "Invalid course ids: b."
    );

    // Neither "a" nor "b" exist
    (prisma.trainingCourse.findMany as jest.Mock).mockResolvedValue(
      [] as never
    );
    await expect(checkCourseExist(["a", "b"])).rejects.toThrow(
      "Invalid course ids: a,b."
    );
  });

  it("returns true if all ids in array exist", async () => {
    (prisma.trainingCourse.findMany as jest.Mock).mockResolvedValue([
      { id: "a" },
      { id: "b" },
    ] as never);
    await expect(checkCourseExist(["a", "b"])).resolves.toBe(true);
  });
});
