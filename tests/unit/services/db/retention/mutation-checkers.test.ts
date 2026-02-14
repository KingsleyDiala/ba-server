import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock Prisma client
jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    account: {
      findFirst: jest.fn(),
    },
    auditLog: {
      count: jest.fn(),
    },
    session: {
      count: jest.fn(),
    },
    accountRole: {
      count: jest.fn(),
    },
    drivingInstructor: {
      count: jest.fn(),
    },
    student: {
      count: jest.fn(),
    },
    theme: {
      count: jest.fn(),
    },
    availability: {
      count: jest.fn(),
    },
    trainingInvoice: {
      count: jest.fn(),
    },
    creditTransaction: {
      count: jest.fn(),
    },
    bookingRequest: {
      findUnique: jest.fn(),
      count: jest.fn(),
    },
    trainingAppointment: {
      count: jest.fn(),
    },
    lessonAttendance: {
      count: jest.fn(),
    },
    chapterCompletion: {
      count: jest.fn(),
    },
    lesson: {
      count: jest.fn(),
    },
    availabilityOverride: {
      count: jest.fn(),
    },
    rolePermission: {
      count: jest.fn(),
    },
  },
}));

describe("Mutation Checkers", () => {
  let userHasMutations: typeof import("../../../../../src/services/db/retention/mutation-checkers.js").userHasMutations;
  let accountHasMutations: typeof import("../../../../../src/services/db/retention/mutation-checkers.js").accountHasMutations;
  let studentHasMutations: typeof import("../../../../../src/services/db/retention/mutation-checkers.js").studentHasMutations;
  let instructorHasMutations: typeof import("../../../../../src/services/db/retention/mutation-checkers.js").instructorHasMutations;
  let roleHasMutations: typeof import("../../../../../src/services/db/retention/mutation-checkers.js").roleHasMutations;
  let entityHasMutations: typeof import("../../../../../src/services/db/retention/mutation-checkers.js").entityHasMutations;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../../src/prismaClient.js")).default;
    const mutationCheckers = await import(
      "../../../../../src/services/db/retention/mutation-checkers.js"
    );

    userHasMutations = mutationCheckers.userHasMutations;
    accountHasMutations = mutationCheckers.accountHasMutations;
    studentHasMutations = mutationCheckers.studentHasMutations;
    instructorHasMutations = mutationCheckers.instructorHasMutations;
    roleHasMutations = mutationCheckers.roleHasMutations;
    entityHasMutations = mutationCheckers.entityHasMutations;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("userHasMutations", () => {
    const mockUserId = "user-123";

    it("returns false when user has no account or related records", async () => {
      prisma.account.findFirst.mockResolvedValue(null);
      prisma.drivingInstructor.count.mockResolvedValue(0);
      prisma.student.count.mockResolvedValue(0);
      prisma.theme.count.mockResolvedValue(0);
      prisma.availability.count.mockResolvedValue(0);

      const result = await userHasMutations(mockUserId);

      expect(result).toBe(false);
    });

    it("returns true when user has an account with audit logs", async () => {
      prisma.account.findFirst.mockResolvedValue({ id: "account-123" });
      prisma.auditLog.count.mockResolvedValue(5);

      const result = await userHasMutations(mockUserId);

      expect(result).toBe(true);
    });

    it("returns true when user has an instructor profile", async () => {
      prisma.account.findFirst.mockResolvedValue(null);
      prisma.drivingInstructor.count.mockResolvedValue(1);

      const result = await userHasMutations(mockUserId);

      expect(result).toBe(true);
    });

    it("returns true when user has a student profile", async () => {
      prisma.account.findFirst.mockResolvedValue(null);
      prisma.drivingInstructor.count.mockResolvedValue(0);
      prisma.student.count.mockResolvedValue(1);

      const result = await userHasMutations(mockUserId);

      expect(result).toBe(true);
    });

    it("returns true when user has theme preferences", async () => {
      prisma.account.findFirst.mockResolvedValue(null);
      prisma.drivingInstructor.count.mockResolvedValue(0);
      prisma.student.count.mockResolvedValue(0);
      prisma.theme.count.mockResolvedValue(1);

      const result = await userHasMutations(mockUserId);

      expect(result).toBe(true);
    });

    it("returns true when user has availability entries", async () => {
      prisma.account.findFirst.mockResolvedValue(null);
      prisma.drivingInstructor.count.mockResolvedValue(0);
      prisma.student.count.mockResolvedValue(0);
      prisma.theme.count.mockResolvedValue(0);
      prisma.availability.count.mockResolvedValue(1);

      const result = await userHasMutations(mockUserId);

      expect(result).toBe(true);
    });
  });

  describe("accountHasMutations", () => {
    const mockAccountId = "account-123";

    it("returns false when account has no related records", async () => {
      prisma.auditLog.count.mockResolvedValue(0);
      prisma.session.count.mockResolvedValue(0);
      prisma.accountRole.count.mockResolvedValue(0);

      const result = await accountHasMutations(mockAccountId);

      expect(result).toBe(false);
    });

    it("returns true when account has audit logs", async () => {
      prisma.auditLog.count.mockResolvedValue(1);

      const result = await accountHasMutations(mockAccountId);

      expect(result).toBe(true);
    });

    it("returns true when account has sessions", async () => {
      prisma.auditLog.count.mockResolvedValue(0);
      prisma.session.count.mockResolvedValue(3);

      const result = await accountHasMutations(mockAccountId);

      expect(result).toBe(true);
    });

    it("returns true when account has role assignments", async () => {
      prisma.auditLog.count.mockResolvedValue(0);
      prisma.session.count.mockResolvedValue(0);
      prisma.accountRole.count.mockResolvedValue(2);

      const result = await accountHasMutations(mockAccountId);

      expect(result).toBe(true);
    });
  });

  describe("studentHasMutations", () => {
    const mockStudentId = "student-123";

    it("returns false when student has no related records", async () => {
      prisma.trainingInvoice.count.mockResolvedValue(0);
      prisma.creditTransaction.count.mockResolvedValue(0);
      prisma.bookingRequest.count.mockResolvedValue(0);
      prisma.trainingAppointment.count.mockResolvedValue(0);
      prisma.lessonAttendance.count.mockResolvedValue(0);
      prisma.chapterCompletion.count.mockResolvedValue(0);

      const result = await studentHasMutations(mockStudentId);

      expect(result).toBe(false);
    });

    it("returns true when student has invoices", async () => {
      prisma.trainingInvoice.count.mockResolvedValue(1);

      const result = await studentHasMutations(mockStudentId);

      expect(result).toBe(true);
    });

    it("returns true when student has credit transactions", async () => {
      prisma.trainingInvoice.count.mockResolvedValue(0);
      prisma.creditTransaction.count.mockResolvedValue(5);

      const result = await studentHasMutations(mockStudentId);

      expect(result).toBe(true);
    });

    it("returns true when student has booking requests", async () => {
      prisma.trainingInvoice.count.mockResolvedValue(0);
      prisma.creditTransaction.count.mockResolvedValue(0);
      prisma.bookingRequest.count.mockResolvedValue(2);

      const result = await studentHasMutations(mockStudentId);

      expect(result).toBe(true);
    });
  });

  describe("instructorHasMutations", () => {
    const mockInstructorId = "instructor-123";

    it("returns false when instructor has no related records", async () => {
      prisma.lesson.count.mockResolvedValue(0);
      prisma.trainingAppointment.count.mockResolvedValue(0);
      prisma.bookingRequest.count.mockResolvedValue(0);
      prisma.availability.count.mockResolvedValue(0);
      prisma.availabilityOverride.count.mockResolvedValue(0);

      const result = await instructorHasMutations(mockInstructorId);

      expect(result).toBe(false);
    });

    it("returns true when instructor has lessons", async () => {
      prisma.lesson.count.mockResolvedValue(10);

      const result = await instructorHasMutations(mockInstructorId);

      expect(result).toBe(true);
    });

    it("returns true when instructor has appointments", async () => {
      prisma.lesson.count.mockResolvedValue(0);
      prisma.trainingAppointment.count.mockResolvedValue(5);

      const result = await instructorHasMutations(mockInstructorId);

      expect(result).toBe(true);
    });
  });

  describe("roleHasMutations", () => {
    const mockRoleId = "role-123";

    it("returns false when role has no accounts or permissions", async () => {
      prisma.accountRole.count.mockResolvedValue(0);
      prisma.rolePermission.count.mockResolvedValue(0);

      const result = await roleHasMutations(mockRoleId);

      expect(result).toBe(false);
    });

    it("returns true when role has account assignments", async () => {
      prisma.accountRole.count.mockResolvedValue(3);

      const result = await roleHasMutations(mockRoleId);

      expect(result).toBe(true);
    });

    it("returns true when role has permission assignments", async () => {
      prisma.accountRole.count.mockResolvedValue(0);
      prisma.rolePermission.count.mockResolvedValue(5);

      const result = await roleHasMutations(mockRoleId);

      expect(result).toBe(true);
    });
  });

  describe("entityHasMutations", () => {
    it("uses the correct checker for each entity type", async () => {
      // For User entity
      prisma.account.findFirst.mockResolvedValue(null);
      prisma.drivingInstructor.count.mockResolvedValue(0);
      prisma.student.count.mockResolvedValue(0);
      prisma.theme.count.mockResolvedValue(0);
      prisma.availability.count.mockResolvedValue(0);

      const userResult = await entityHasMutations("User", "user-123");
      expect(userResult).toBe(false);
    });

    it("returns true for unknown entity types (safer default)", async () => {
      const result = await entityHasMutations("UnknownEntity", "id-123");
      expect(result).toBe(true);
    });
  });
});
