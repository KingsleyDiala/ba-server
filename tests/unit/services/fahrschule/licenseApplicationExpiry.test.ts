import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";

// Silence console.warn and console.error during tests
const originalWarn = console.warn;
const originalError = console.error;
beforeAll(() => {
  console.warn = jest.fn();
  console.error = jest.fn();
});
afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
});

// Mock Prisma client
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    student: {
      findUnique: jest.fn() as jest.Mock<any>,
      findFirst: jest.fn() as jest.Mock<any>,
    },
    class: {
      findUnique: jest.fn() as jest.Mock<any>,
    },
    licenseApplication: {
      findFirst: jest.fn() as jest.Mock<any>,
      findMany: jest.fn() as jest.Mock<any>,
      updateMany: jest.fn() as jest.Mock<any>,
      create: jest.fn() as jest.Mock<any>,
    },
  },
}));

// ===================================    EXPIRY CHECK TESTS    ======================================
describe("checkAndUpdateExpiredApplications", () => {
  let checkAndUpdateExpiredApplications: typeof import("../../../../src/services/db/fahrschule/studentLicenseService.js").checkAndUpdateExpiredApplications;
  let prisma: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import(
      "../../../../src/services/db/fahrschule/studentLicenseService.js"
    );
    checkAndUpdateExpiredApplications = service.checkAndUpdateExpiredApplications;
  });

  it("should return empty array when no expired applications exist", async () => {
    prisma.licenseApplication.findMany.mockResolvedValue([]);

    const result = await checkAndUpdateExpiredApplications("student-1");

    expect(result).toEqual([]);
    expect(prisma.licenseApplication.updateMany).not.toHaveBeenCalled();
  });

  it("should update status to EXPIRED for approved applications with past expiry date", async () => {
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 10); // 10 days ago

    prisma.licenseApplication.findMany.mockResolvedValue([
      { id: "app-1" },
      { id: "app-2" },
    ]);
    prisma.licenseApplication.updateMany.mockResolvedValue({ count: 2 });

    const result = await checkAndUpdateExpiredApplications("student-1");

    expect(result).toEqual(["app-1", "app-2"]);
    expect(prisma.licenseApplication.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["app-1", "app-2"] } },
      data: { status: "EXPIRED" },
    });
  });

  it("should not update applications that are not yet expired", async () => {
    prisma.licenseApplication.findMany.mockResolvedValue([]);

    const result = await checkAndUpdateExpiredApplications("student-1");

    expect(result).toEqual([]);
    expect(prisma.licenseApplication.updateMany).not.toHaveBeenCalled();
  });
});

// ===================================    EXPIRED APPLICATIONS TESTS    ======================================
describe("getExpiredApplications", () => {
  let getExpiredApplications: typeof import("../../../../src/services/db/fahrschule/studentLicenseService.js").getExpiredApplications;
  let prisma: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import(
      "../../../../src/services/db/fahrschule/studentLicenseService.js"
    );
    getExpiredApplications = service.getExpiredApplications;
  });

  const mockExpiredApplication = {
    id: "app-1",
    student_id: "student-1",
    class_id: "class-B",
    status: "EXPIRED",
    submission_date: new Date("2023-01-15"),
    approval_date: new Date("2023-02-01"),
    expiry_date: new Date("2024-02-01"),
    created_at: new Date("2023-01-10"),
    class: { id: "class-B", name: "B" },
  };

  it("should return expired applications with can_reapply true when no newer application exists", async () => {
    prisma.licenseApplication.findMany
      .mockResolvedValueOnce([]) // No approved applications to mark as expired
      .mockResolvedValueOnce([mockExpiredApplication]); // Get expired applications
    prisma.licenseApplication.findFirst.mockResolvedValue(null); // No newer application

    const result = await getExpiredApplications("student-1");

    expect(result).toHaveLength(1);
    expect(result[0].can_reapply).toBe(true);
    expect(result[0].class_name).toBe("B");
  });

  it("should return expired applications with can_reapply false when newer application exists", async () => {
    prisma.licenseApplication.findMany
      .mockResolvedValueOnce([]) // No approved applications to mark as expired
      .mockResolvedValueOnce([mockExpiredApplication]); // Get expired applications
    prisma.licenseApplication.findFirst.mockResolvedValue({
      id: "app-2",
      status: "NOT_STARTED",
    }); // Newer application exists

    const result = await getExpiredApplications("student-1");

    expect(result).toHaveLength(1);
    expect(result[0].can_reapply).toBe(false);
  });

  it("should return empty array when no expired applications exist", async () => {
    prisma.licenseApplication.findMany
      .mockResolvedValueOnce([]) // No approved applications to mark as expired
      .mockResolvedValueOnce([]); // No expired applications

    const result = await getExpiredApplications("student-1");

    expect(result).toHaveLength(0);
  });
});

// ===================================    REAPPLY ELIGIBILITY TESTS    ======================================
describe("checkReapplyEligibility", () => {
  let checkReapplyEligibility: typeof import("../../../../src/services/db/fahrschule/studentLicenseService.js").checkReapplyEligibility;
  let prisma: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import(
      "../../../../src/services/db/fahrschule/studentLicenseService.js"
    );
    checkReapplyEligibility = service.checkReapplyEligibility;
  });

  const mockClass = { id: "class-B", name: "B" };
  const mockExpiredApp = {
    id: "app-1",
    student_id: "student-1",
    class_id: "class-B",
    status: "EXPIRED",
    expiry_date: new Date("2024-02-01"),
    created_at: new Date("2023-01-10"),
  };

  it("should return eligible true when expired application exists and no newer application", async () => {
    prisma.licenseApplication.findMany.mockResolvedValue([]); // No applications to update
    prisma.class.findUnique.mockResolvedValue(mockClass);
    prisma.student.findFirst.mockResolvedValue({ id: "student-1" }); // Student enrolled
    prisma.licenseApplication.findFirst
      .mockResolvedValueOnce(mockExpiredApp) // Expired application
      .mockResolvedValueOnce(null); // No newer application

    const result = await checkReapplyEligibility("student-1", "class-B");

    expect(result.eligible).toBe(true);
    expect(result.class_name).toBe("B");
    expect(result.expired_application_id).toBe("app-1");
  });

  it("should return eligible false when class not found", async () => {
    prisma.licenseApplication.findMany.mockResolvedValue([]);
    prisma.class.findUnique.mockResolvedValue(null);

    const result = await checkReapplyEligibility("student-1", "class-unknown");

    expect(result.eligible).toBe(false);
    expect(result.reason).toBe("Class not found");
  });

  it("should return eligible false when student not enrolled", async () => {
    prisma.licenseApplication.findMany.mockResolvedValue([]);
    prisma.class.findUnique.mockResolvedValue(mockClass);
    prisma.student.findFirst.mockResolvedValue(null);

    const result = await checkReapplyEligibility("student-1", "class-B");

    expect(result.eligible).toBe(false);
    expect(result.reason).toBe("Student is not enrolled in this class");
  });

  it("should return eligible false when no expired application exists", async () => {
    prisma.licenseApplication.findMany.mockResolvedValue([]);
    prisma.class.findUnique.mockResolvedValue(mockClass);
    prisma.student.findFirst.mockResolvedValue({ id: "student-1" });
    prisma.licenseApplication.findFirst.mockResolvedValue(null);

    const result = await checkReapplyEligibility("student-1", "class-B");

    expect(result.eligible).toBe(false);
    expect(result.reason).toBe("No expired application found for this class");
  });

  it("should return eligible false when newer application already exists", async () => {
    prisma.licenseApplication.findMany.mockResolvedValue([]);
    prisma.class.findUnique.mockResolvedValue(mockClass);
    prisma.student.findFirst.mockResolvedValue({ id: "student-1" });
    prisma.licenseApplication.findFirst
      .mockResolvedValueOnce(mockExpiredApp) // Expired application
      .mockResolvedValueOnce({ id: "app-2", status: "NOT_STARTED" }); // Newer application exists

    const result = await checkReapplyEligibility("student-1", "class-B");

    expect(result.eligible).toBe(false);
    expect(result.has_new_application).toBe(true);
    expect(result.reason).toBe("A new application already exists for this class");
  });
});

// ===================================    REAPPLY TESTS    ======================================
describe("reapplyForClass", () => {
  let reapplyForClass: typeof import("../../../../src/services/db/fahrschule/studentLicenseService.js").reapplyForClass;
  let prisma: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import(
      "../../../../src/services/db/fahrschule/studentLicenseService.js"
    );
    reapplyForClass = service.reapplyForClass;
  });

  const mockClass = { id: "class-B", name: "B" };
  const mockExpiredApp = {
    id: "app-1",
    student_id: "student-1",
    class_id: "class-B",
    status: "EXPIRED",
    expiry_date: new Date("2024-02-01"),
    created_at: new Date("2023-01-10"),
  };

  it("should create new application when eligible to reapply", async () => {
    prisma.licenseApplication.findMany.mockResolvedValue([]);
    prisma.class.findUnique.mockResolvedValue(mockClass);
    prisma.student.findFirst.mockResolvedValue({ id: "student-1" });
    prisma.licenseApplication.findFirst
      .mockResolvedValueOnce(mockExpiredApp)
      .mockResolvedValueOnce(null);
    prisma.licenseApplication.create.mockResolvedValue({
      id: "app-2",
      student_id: "student-1",
      class_id: "class-B",
      status: "NOT_STARTED",
      notes: null,
      class: mockClass,
    });

    const result = await reapplyForClass("student-1", "class-B");

    expect(result.id).toBe("app-2");
    expect(result.status).toBe("NOT_STARTED");
    expect(prisma.licenseApplication.create).toHaveBeenCalledWith({
      data: {
        student_id: "student-1",
        class_id: "class-B",
        status: "NOT_STARTED",
        notes: null,
      },
      include: { class: true },
    });
  });

  it("should create application with notes when provided", async () => {
    prisma.licenseApplication.findMany.mockResolvedValue([]);
    prisma.class.findUnique.mockResolvedValue(mockClass);
    prisma.student.findFirst.mockResolvedValue({ id: "student-1" });
    prisma.licenseApplication.findFirst
      .mockResolvedValueOnce(mockExpiredApp)
      .mockResolvedValueOnce(null);
    prisma.licenseApplication.create.mockResolvedValue({
      id: "app-2",
      status: "NOT_STARTED",
      notes: "Reapplying after expiry",
      class: mockClass,
    });

    await reapplyForClass("student-1", "class-B", "Reapplying after expiry");

    expect(prisma.licenseApplication.create).toHaveBeenCalledWith({
      data: {
        student_id: "student-1",
        class_id: "class-B",
        status: "NOT_STARTED",
        notes: "Reapplying after expiry",
      },
      include: { class: true },
    });
  });

  it("should throw error when not eligible to reapply", async () => {
    prisma.licenseApplication.findMany.mockResolvedValue([]);
    prisma.class.findUnique.mockResolvedValue(mockClass);
    prisma.student.findFirst.mockResolvedValue({ id: "student-1" });
    prisma.licenseApplication.findFirst.mockResolvedValue(null); // No expired app

    await expect(reapplyForClass("student-1", "class-B")).rejects.toThrow(
      "No expired application found for this class"
    );
  });

  it("should throw error when newer application already exists", async () => {
    prisma.licenseApplication.findMany.mockResolvedValue([]);
    prisma.class.findUnique.mockResolvedValue(mockClass);
    prisma.student.findFirst.mockResolvedValue({ id: "student-1" });
    prisma.licenseApplication.findFirst
      .mockResolvedValueOnce(mockExpiredApp)
      .mockResolvedValueOnce({ id: "app-2", status: "NOT_STARTED" });

    await expect(reapplyForClass("student-1", "class-B")).rejects.toThrow(
      "A new application already exists for this class"
    );
  });
});
