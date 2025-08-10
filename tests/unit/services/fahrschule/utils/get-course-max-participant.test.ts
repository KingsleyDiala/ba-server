import { jest } from "@jest/globals";

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    trainingCourse: {
      findUnique: jest.fn(),
    },
  },
}));

describe("getCurrentMaxParticipants", () => {
  let prisma: any;
  let getCurrentMaxParticipants: typeof import("../../../../../src/utils/fahrschule/get-course-max-participant.js").default;

  beforeAll(async () => {
    prisma = (await import("../../../../../src/prismaClient.js")).default;
    getCurrentMaxParticipants = (
      await import("../../../../../src/utils/fahrschule/get-course-max-participant.js")
    ).default;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns the max_participants if course exists", async () => {
    (prisma.trainingCourse.findUnique as jest.Mock).mockResolvedValue({
      max_participants: 15,
    } as never);
    const result = await getCurrentMaxParticipants("course1");
    expect(prisma.trainingCourse.findUnique).toHaveBeenCalledWith({
      where: { id: "course1" },
      select: { max_participants: true },
    });
    expect(result).toBe(15);
  });

  it("returns 0 if course does not exist", async () => {
    (prisma.trainingCourse.findUnique as jest.Mock).mockResolvedValue(null as never);
    const result = await getCurrentMaxParticipants("course2");
    expect(result).toBe(0);
  });

  it("returns 0 if max_participants is undefined", async () => {
    (prisma.trainingCourse.findUnique as jest.Mock).mockResolvedValue({} as never);
    const result = await getCurrentMaxParticipants("course3");
    expect(result).toBe(0);
  });
});
