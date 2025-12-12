import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock Prisma client
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    drivingInstructor: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
    lesson: {
      count: jest.fn(),
    },
  },
}));

// ===================================    TEST FOR deleteInstructors FUNCTION    ======================================
describe("deleteInstructors", () => {
  let deleteInstructors: typeof import("../../../../src/services/db/fahrschule/instructors.js").deleteInstructors;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    deleteInstructors = (await import("../../../../src/services/db/fahrschule/instructors.js"))
      .deleteInstructors;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("throws BadRequestError if ids is missing, not an array, or empty", async () => {
    await expect(deleteInstructors(undefined as any)).rejects.toThrow(/field_required/i);
    await expect(deleteInstructors([])).rejects.toThrow(/field_required/i);
    await expect(deleteInstructors("" as any)).rejects.toThrow(/field_required/i);
  });

  it("throws NotFoundError if any instructor ID does not exist", async () => {
    jest.spyOn(prisma.drivingInstructor, "findMany").mockResolvedValue([{ id: "id1" }] as any);

    await expect(deleteInstructors(["id1", "id2"])).rejects.toThrow(/id2/i);
  });

  it("successfully deletes instructors when no protections are triggered", async () => {
    // Mock instructor existence check
    jest
      .spyOn(prisma.drivingInstructor, "findMany")
      .mockResolvedValue([{ id: "id1" }, { id: "id2" }] as any);
    // Mock future lessons count (none)
    prisma.lesson.count = jest.fn<any>().mockResolvedValue(0);
    // Mock update
    (prisma.drivingInstructor.updateMany as jest.Mock<any>).mockResolvedValue({ count: 2 });

    const result = await deleteInstructors(["id1", "id2"]);
    expect(result).toBe(true);
    expect(prisma.drivingInstructor.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["id1", "id2"] } },
      data: { deleted_at: expect.any(Date) },
    });
  });

  // Protection Rule 1: Cannot delete instructor with future lessons
  it("throws BadRequestError when instructor has future lessons", async () => {
    jest.spyOn(prisma.drivingInstructor, "findMany").mockResolvedValue([{ id: "id1" }] as any);
    prisma.lesson.count = jest.fn<any>().mockResolvedValueOnce(5); // 5 future lessons

    await expect(deleteInstructors(["id1"])).rejects.toThrow(
      /cannot_delete_instructor_with_future_lessons/i
    );
  });

  // Protection Rule 2: Cannot delete instructor with signed attendances
  it("throws BadRequestError when instructor has lessons with signed attendances", async () => {
    jest.spyOn(prisma.drivingInstructor, "findMany").mockResolvedValue([{ id: "id1" }] as any);
    prisma.lesson.count = jest
      .fn<any>()
      .mockResolvedValueOnce(0) // No future lessons (passes Rule 1)
      .mockResolvedValueOnce(3); // 3 lessons with signatures (fails Rule 2)

    await expect(deleteInstructors(["id1"])).rejects.toThrow(
      /cannot_delete_instructor_with_signatures/i
    );
  });

  it("allows deletion when instructor has only past lessons without signatures", async () => {
    jest.spyOn(prisma.drivingInstructor, "findMany").mockResolvedValue([{ id: "id1" }] as any);
    prisma.lesson.count = jest
      .fn<any>()
      .mockResolvedValueOnce(0) // No future lessons
      .mockResolvedValueOnce(0); // No lessons with signatures
    (prisma.drivingInstructor.updateMany as jest.Mock<any>).mockResolvedValue({ count: 1 });

    const result = await deleteInstructors(["id1"]);
    expect(result).toBe(true);
    expect(prisma.drivingInstructor.updateMany).toHaveBeenCalled();
  });

  it("checks future lessons first, then signatures", async () => {
    jest.spyOn(prisma.drivingInstructor, "findMany").mockResolvedValue([{ id: "id1" }] as any);

    // Setup to track call order
    const callOrder: string[] = [];
    prisma.lesson.count = jest.fn<any>().mockImplementation(({ where }: any) => {
      if (where.start) {
        callOrder.push("future_lessons");
        return Promise.resolve(0);
      }
      if (where.attendances) {
        callOrder.push("signatures");
        return Promise.resolve(0);
      }
      return Promise.resolve(0);
    });
    (prisma.drivingInstructor.updateMany as jest.Mock<any>).mockResolvedValue({ count: 1 });

    await deleteInstructors(["id1"]);

    expect(callOrder).toEqual(["future_lessons", "signatures"]);
  });

  it("deletes multiple instructors in one call", async () => {
    // Mock instructor existence check
    jest
      .spyOn(prisma.drivingInstructor, "findMany")
      .mockResolvedValue([{ id: "id1" }, { id: "id2" }, { id: "id3" }] as any);
    // Mock future lessons count (none)
    prisma.lesson.count = jest.fn<any>().mockResolvedValue(0);
    // Mock update
    (prisma.drivingInstructor.updateMany as jest.Mock<any>).mockResolvedValue({ count: 3 });

    const result = await deleteInstructors(["id1", "id2", "id3"]);

    expect(result).toBe(true);
    expect(prisma.drivingInstructor.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["id1", "id2", "id3"] } },
      data: { deleted_at: expect.any(Date) },
    });
  });
});
