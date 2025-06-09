import { jest } from "@jest/globals";

jest.unstable_mockModule("../../../../prismaClient.js", () => ({
  __esModule: true,
  default: {
    trainingCourse: {
      findMany: jest.fn(),
    },
  },
}));

import { ConflictError } from "../../../../middleware/appError.js";

describe("validateCourseDateNoOverlap", () => {
  let prisma: any;
  let validateCourseDateNoOverlap: typeof import("../../../utils/course/validate-course-date-no-overlap.js").validateCourseDateNoOverlap;

  beforeAll(async () => {
    prisma = (await import("../../../../prismaClient.js")).default;
    validateCourseDateNoOverlap = (
      await import("../../../utils/course/validate-course-date-no-overlap.js")
    ).validateCourseDateNoOverlap;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const params = {
    branch_id: "branch1",
    class_ids: ["class1", "class2"],
    start_date: "2024-06-01",
    end_date: "2024-06-10",
  };

  it("does not throw if there are no overlapping courses", async () => {
    (prisma.trainingCourse.findMany as jest.Mock).mockResolvedValue(
      [] as never
    );
    await expect(validateCourseDateNoOverlap(params)).resolves.toBeUndefined();
  });

  it("throws ConflictError if there are overlapping courses", async () => {
    const overlap = [
      {
        id: "c2",
        name: "Overlap",
        start_date: "2024-06-05",
        end_date: "2024-06-12",
      },
    ];
    (prisma.trainingCourse.findMany as jest.Mock).mockResolvedValue(
      overlap as never
    );
    await expect(validateCourseDateNoOverlap(params)).rejects.toThrow(
      ConflictError
    );
    await expect(validateCourseDateNoOverlap(params)).rejects.toThrow(
      "Die Kurstermine überschneiden sich mit einem anderen Kurs in dieser Filiale und Klasse."
    );
  });

  it("excludes the current course id when updating", async () => {
    (prisma.trainingCourse.findMany as jest.Mock).mockResolvedValue(
      [] as never
    );
    await expect(
      validateCourseDateNoOverlap({ ...params, id: "c1" })
    ).resolves.toBeUndefined();
    expect(prisma.trainingCourse.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          NOT: { id: "c1" },
        }),
      })
    );
  });

  it("passes correct query to prisma", async () => {
    (prisma.trainingCourse.findMany as jest.Mock).mockResolvedValue(
      [] as never
    );
    await validateCourseDateNoOverlap(params);
    expect(prisma.trainingCourse.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          branch_id: params.branch_id,
          classes: expect.any(Object),
          AND: [
            { start_date: { lt: params.end_date } },
            { end_date: { gt: params.start_date } },
          ],
        }),
      })
    );
  });
});
