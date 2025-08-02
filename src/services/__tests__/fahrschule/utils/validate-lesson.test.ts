import { jest } from "@jest/globals";
import {
  BadRequestError,
  NotFoundError,
} from "../../../../middleware/appError.js";

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    lesson: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
  },
}));

describe("validateLesson", () => {
  let prisma: any;
  let validateLesson: typeof import("../../../utils/course/validate-lesson.js").default;

  beforeAll(async () => {
    prisma = (await import("../../../../../src/prismaClient.js")).default;
    validateLesson = (await import("../../../utils/course/validate-lesson.js"))
      .default;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("throws BadRequestError if id is an empty string", async () => {
    await expect(validateLesson("")).rejects.toThrow(BadRequestError);
    await expect(validateLesson("")).rejects.toThrow(
      "ID is required to check if lesson exists!"
    );
  });

  it("throws NotFoundError if lesson not found for string id", async () => {
    (prisma.lesson.findUnique as jest.Mock).mockResolvedValue(null as never);
    await expect(validateLesson("lesson1")).rejects.toThrow(NotFoundError);
    await expect(validateLesson("lesson1")).rejects.toThrow(
      "Invalid lesson id: lesson1."
    );
  });

  it("returns true if lesson exists for string id", async () => {
    (prisma.lesson.findUnique as jest.Mock).mockResolvedValue({
      id: "lesson1",
    } as never);
    await expect(validateLesson("lesson1")).resolves.toBe(true);
  });

  it("throws BadRequestError if id array is empty", async () => {
    await expect(validateLesson([])).rejects.toThrow(BadRequestError);
    await expect(validateLesson([])).rejects.toThrow("No lesson IDs provided.");
  });

  it("throws NotFoundError if any id in array is missing", async () => {
    (prisma.lesson.findMany as jest.Mock).mockResolvedValue([
      { id: "a" },
    ] as never);
    await expect(validateLesson(["a", "b"])).rejects.toThrow(NotFoundError);
    await expect(validateLesson(["a", "b"])).rejects.toThrow(
      "Invalid lesson IDs: b."
    );
  });

  it("returns true if all ids in array exist", async () => {
    (prisma.lesson.findMany as jest.Mock).mockResolvedValue([
      { id: "a" },
      { id: "b" },
    ] as never);
    await expect(validateLesson(["a", "b"])).resolves.toBe(true);
  });
});
