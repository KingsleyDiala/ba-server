import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock Prisma client
const mockPrisma = {
  student_benefactor_configs: {
    findMany: jest.fn() as jest.Mock<any>,
    findFirst: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  student: {
    findUnique: jest.fn() as jest.Mock<any>,
  },
  benefactor: {
    findUnique: jest.fn() as jest.Mock<any>,
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock appError
jest.unstable_mockModule("../../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  NotFoundError: class NotFoundError extends Error {
    statusCode = 404;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
    },
  },
}));

// Import error classes and service functions
const { NotFoundError } = await import("../../../../../src/middleware/appError.js");

const {
  getStudentBenefactorConfigsService,
  getBenefactorStudentConfigsService,
  getStudentBenefactorConfigService,
  createStudentBenefactorConfigService,
  updateStudentBenefactorConfigService,
  deleteStudentBenefactorConfigService,
  calculateBenefactorCoverage,
  isPriorityTaken,
  shiftPrioritiesForStudent,
} = await import("../../../../../src/services/db/fahrschule/studentBenefactorConfigService.js");

describe("Student Benefactor Config Service Tests", () => {
  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
  };

  const mockBenefactor = {
    id: "benefactor-1",
    name: "Eltern Mustermann",
  };

  const mockConfig = {
    id: "config-1",
    student_id: "student-1",
    benefactor_id: "benefactor-1",
    coverage_type: "FULL",
    coverage_percentage: null,
    fixed_amount: null,
    max_amount: null,
    category_rules: null,
    priority: 1,
    is_active: true,
    valid_from: new Date(),
    valid_until: null,
    deleted_at: null,
    Student: mockStudent,
    Benefactor: mockBenefactor,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getStudentBenefactorConfigsService", () => {
    it("should return all configs for a student ordered by priority", async () => {
      const configs = [mockConfig, { ...mockConfig, id: "config-2", priority: 2 }];
      mockPrisma.student_benefactor_configs.findMany.mockResolvedValue(configs);

      const result = await getStudentBenefactorConfigsService("student-1");

      expect(mockPrisma.student_benefactor_configs.findMany).toHaveBeenCalledWith({
        where: { student_id: "student-1", deleted_at: null },
        include: expect.any(Object),
        orderBy: { priority: "asc" },
      });
      expect(result).toHaveLength(2);
    });
  });

  describe("getBenefactorStudentConfigsService", () => {
    it("should return all configs for a benefactor", async () => {
      mockPrisma.student_benefactor_configs.findMany.mockResolvedValue([mockConfig]);

      const result = await getBenefactorStudentConfigsService("benefactor-1");

      expect(mockPrisma.student_benefactor_configs.findMany).toHaveBeenCalledWith({
        where: { benefactor_id: "benefactor-1", deleted_at: null },
        include: expect.any(Object),
        orderBy: { created_at: "desc" },
      });
      expect(result).toHaveLength(1);
    });
  });

  describe("getStudentBenefactorConfigService", () => {
    it("should return a single config by ID", async () => {
      mockPrisma.student_benefactor_configs.findUnique.mockResolvedValue(mockConfig);

      const result = await getStudentBenefactorConfigService("config-1");

      expect(result).toEqual(mockConfig);
    });

    it("should throw NotFoundError when config not found", async () => {
      mockPrisma.student_benefactor_configs.findUnique.mockResolvedValue(null);

      await expect(getStudentBenefactorConfigService("nonexistent")).rejects.toThrow(
        NotFoundError
      );
    });
  });

  describe("createStudentBenefactorConfigService", () => {
    beforeEach(() => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.benefactor.findUnique.mockResolvedValue(mockBenefactor);
      mockPrisma.student_benefactor_configs.findFirst.mockResolvedValue(null);
      mockPrisma.student_benefactor_configs.findMany.mockResolvedValue([]);
      mockPrisma.student_benefactor_configs.create.mockResolvedValue(mockConfig);
    });

    it("should create a new config", async () => {
      const result = await createStudentBenefactorConfigService({
        student_id: "student-1",
        benefactor_id: "benefactor-1",
        coverage_type: "FULL",
      });

      expect(mockPrisma.student_benefactor_configs.create).toHaveBeenCalled();
      expect(result).toEqual(mockConfig);
    });

    it("should throw NotFoundError when student not found", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      await expect(
        createStudentBenefactorConfigService({
          student_id: "invalid",
          benefactor_id: "benefactor-1",
          coverage_type: "FULL",
        })
      ).rejects.toThrow(NotFoundError);
    });

    it("should throw NotFoundError when benefactor not found", async () => {
      mockPrisma.benefactor.findUnique.mockResolvedValue(null);

      await expect(
        createStudentBenefactorConfigService({
          student_id: "student-1",
          benefactor_id: "invalid",
          coverage_type: "FULL",
        })
      ).rejects.toThrow(NotFoundError);
    });

    it("should throw error when config already exists", async () => {
      mockPrisma.student_benefactor_configs.findFirst.mockResolvedValue(mockConfig);

      await expect(
        createStudentBenefactorConfigService({
          student_id: "student-1",
          benefactor_id: "benefactor-1",
          coverage_type: "FULL",
        })
      ).rejects.toThrow();
    });

    it("should shift priorities when priority is already taken", async () => {
      // Priority is taken
      mockPrisma.student_benefactor_configs.findFirst
        .mockResolvedValueOnce(null) // No existing config
        .mockResolvedValueOnce(mockConfig); // Priority taken check
      mockPrisma.student_benefactor_configs.findMany.mockResolvedValue([mockConfig]);
      mockPrisma.student_benefactor_configs.update.mockResolvedValue(mockConfig);

      await createStudentBenefactorConfigService({
        student_id: "student-1",
        benefactor_id: "benefactor-1",
        coverage_type: "FULL",
        priority: 1,
      });

      // Should have shifted the existing config
      expect(mockPrisma.student_benefactor_configs.update).toHaveBeenCalled();
    });
  });

  describe("updateStudentBenefactorConfigService", () => {
    it("should update a config", async () => {
      mockPrisma.student_benefactor_configs.findUnique.mockResolvedValue(mockConfig);
      mockPrisma.student_benefactor_configs.findFirst.mockResolvedValue(null);
      mockPrisma.student_benefactor_configs.update.mockResolvedValue({
        ...mockConfig,
        coverage_type: "PERCENTAGE",
      });

      const result = await updateStudentBenefactorConfigService("config-1", {
        coverage_type: "PERCENTAGE",
        coverage_percentage: 50,
      });

      expect(mockPrisma.student_benefactor_configs.update).toHaveBeenCalled();
      expect(result.coverage_type).toBe("PERCENTAGE");
    });

    it("should throw NotFoundError when config not found", async () => {
      mockPrisma.student_benefactor_configs.findUnique.mockResolvedValue(null);

      await expect(
        updateStudentBenefactorConfigService("nonexistent", { coverage_type: "FULL" })
      ).rejects.toThrow(NotFoundError);
    });

    it("should shift priorities when changing to taken priority", async () => {
      mockPrisma.student_benefactor_configs.findUnique.mockResolvedValue(mockConfig);
      mockPrisma.student_benefactor_configs.findFirst.mockResolvedValue({
        ...mockConfig,
        id: "other-config",
      }); // Priority taken
      mockPrisma.student_benefactor_configs.findMany.mockResolvedValue([
        { ...mockConfig, id: "other-config" },
      ]);
      mockPrisma.student_benefactor_configs.update.mockResolvedValue(mockConfig);

      await updateStudentBenefactorConfigService("config-1", { priority: 2 });

      // Should shift other configs
      expect(mockPrisma.student_benefactor_configs.update).toHaveBeenCalledTimes(2);
    });
  });

  describe("deleteStudentBenefactorConfigService", () => {
    it("should soft delete a config", async () => {
      mockPrisma.student_benefactor_configs.findUnique.mockResolvedValue(mockConfig);
      mockPrisma.student_benefactor_configs.update.mockResolvedValue({
        ...mockConfig,
        deleted_at: new Date(),
      });

      const result = await deleteStudentBenefactorConfigService("config-1");

      expect(mockPrisma.student_benefactor_configs.update).toHaveBeenCalledWith({
        where: { id: "config-1" },
        data: { deleted_at: expect.any(Date) },
      });
      expect(result).toBe(true);
    });

    it("should throw NotFoundError when config not found", async () => {
      mockPrisma.student_benefactor_configs.findUnique.mockResolvedValue(null);

      await expect(deleteStudentBenefactorConfigService("nonexistent")).rejects.toThrow(
        NotFoundError
      );
    });
  });

  describe("calculateBenefactorCoverage", () => {
    it("should calculate FULL coverage correctly", async () => {
      const fullCoverageConfig = {
        ...mockConfig,
        coverage_type: "FULL",
        Benefactor: mockBenefactor,
      };
      mockPrisma.student_benefactor_configs.findMany.mockResolvedValue([fullCoverageConfig]);

      const result = await calculateBenefactorCoverage("student-1", new Decimal(100));

      expect(result).toHaveLength(1);
      expect(result[0].amount.toString()).toBe("100");
    });

    it("should calculate PERCENTAGE coverage correctly", async () => {
      const percentageConfig = {
        ...mockConfig,
        coverage_type: "PERCENTAGE",
        coverage_percentage: new Decimal(50),
        Benefactor: mockBenefactor,
      };
      mockPrisma.student_benefactor_configs.findMany.mockResolvedValue([percentageConfig]);

      const result = await calculateBenefactorCoverage("student-1", new Decimal(100));

      expect(result).toHaveLength(1);
      expect(result[0].amount.toString()).toBe("50");
    });

    it("should calculate FIXED_AMOUNT coverage correctly", async () => {
      const fixedConfig = {
        ...mockConfig,
        coverage_type: "FIXED_AMOUNT",
        fixed_amount: new Decimal(30),
        Benefactor: mockBenefactor,
      };
      mockPrisma.student_benefactor_configs.findMany.mockResolvedValue([fixedConfig]);

      const result = await calculateBenefactorCoverage("student-1", new Decimal(100));

      expect(result).toHaveLength(1);
      expect(result[0].amount.toString()).toBe("30");
    });

    it("should apply max_amount limit", async () => {
      const limitedConfig = {
        ...mockConfig,
        coverage_type: "FULL",
        max_amount: new Decimal(50),
        Benefactor: mockBenefactor,
      };
      mockPrisma.student_benefactor_configs.findMany.mockResolvedValue([limitedConfig]);

      const result = await calculateBenefactorCoverage("student-1", new Decimal(100));

      expect(result).toHaveLength(1);
      expect(result[0].amount.toString()).toBe("50");
    });

    it("should split coverage across multiple benefactors by priority", async () => {
      const firstBenefactor = {
        ...mockConfig,
        id: "config-1",
        priority: 1,
        coverage_type: "FIXED_AMOUNT",
        fixed_amount: new Decimal(60),
        Benefactor: { id: "benefactor-1", name: "First" },
      };
      const secondBenefactor = {
        ...mockConfig,
        id: "config-2",
        benefactor_id: "benefactor-2",
        priority: 2,
        coverage_type: "FULL",
        Benefactor: { id: "benefactor-2", name: "Second" },
      };
      mockPrisma.student_benefactor_configs.findMany.mockResolvedValue([
        firstBenefactor,
        secondBenefactor,
      ]);

      const result = await calculateBenefactorCoverage("student-1", new Decimal(100));

      expect(result).toHaveLength(2);
      expect(result[0].amount.toString()).toBe("60"); // First benefactor covers 60
      expect(result[1].amount.toString()).toBe("40"); // Second covers remaining 40
    });

    it("should respect category rules", async () => {
      const configWithRules = {
        ...mockConfig,
        coverage_type: "FULL",
        category_rules: { THEORY: 100, PRACTICE: 50 },
        Benefactor: mockBenefactor,
      };
      mockPrisma.student_benefactor_configs.findMany.mockResolvedValue([configWithRules]);

      const theoryResult = await calculateBenefactorCoverage(
        "student-1",
        new Decimal(100),
        "THEORY"
      );
      expect(theoryResult[0].amount.toString()).toBe("100");

      const practiceResult = await calculateBenefactorCoverage(
        "student-1",
        new Decimal(100),
        "PRACTICE"
      );
      expect(practiceResult[0].amount.toString()).toBe("50");
    });

    it("should return empty array when no active configs", async () => {
      mockPrisma.student_benefactor_configs.findMany.mockResolvedValue([]);

      const result = await calculateBenefactorCoverage("student-1", new Decimal(100));

      expect(result).toHaveLength(0);
    });
  });

  describe("isPriorityTaken", () => {
    it("should return true when priority is taken", async () => {
      mockPrisma.student_benefactor_configs.findFirst.mockResolvedValue(mockConfig);

      const result = await isPriorityTaken("student-1", 1);

      expect(result).toBe(true);
    });

    it("should return false when priority is available", async () => {
      mockPrisma.student_benefactor_configs.findFirst.mockResolvedValue(null);

      const result = await isPriorityTaken("student-1", 1);

      expect(result).toBe(false);
    });

    it("should exclude specified config from check", async () => {
      mockPrisma.student_benefactor_configs.findFirst.mockResolvedValue(null);

      await isPriorityTaken("student-1", 1, "config-to-exclude");

      expect(mockPrisma.student_benefactor_configs.findFirst).toHaveBeenCalledWith({
        where: expect.objectContaining({
          id: { not: "config-to-exclude" },
        }),
      });
    });
  });

  describe("shiftPrioritiesForStudent", () => {
    it("should shift all configs with priority >= target", async () => {
      const configsToShift = [
        { ...mockConfig, id: "config-3", priority: 3 },
        { ...mockConfig, id: "config-2", priority: 2 },
        { ...mockConfig, id: "config-1", priority: 1 },
      ];
      mockPrisma.student_benefactor_configs.findMany.mockResolvedValue(configsToShift);
      mockPrisma.student_benefactor_configs.update.mockResolvedValue(mockConfig);

      await shiftPrioritiesForStudent("student-1", 1);

      // Should update 3 configs, incrementing their priorities
      expect(mockPrisma.student_benefactor_configs.update).toHaveBeenCalledTimes(3);
    });

    it("should exclude specified config from shifting", async () => {
      mockPrisma.student_benefactor_configs.findMany.mockResolvedValue([]);

      await shiftPrioritiesForStudent("student-1", 1, "config-to-exclude");

      expect(mockPrisma.student_benefactor_configs.findMany).toHaveBeenCalledWith({
        where: expect.objectContaining({
          id: { not: "config-to-exclude" },
        }),
        orderBy: { priority: "desc" },
      });
    });
  });
});
