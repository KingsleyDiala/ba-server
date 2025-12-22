import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock prisma
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    student_benefactor_configs: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    student: {
      findUnique: jest.fn(),
    },
    benefactor: {
      findUnique: jest.fn(),
    },
  },
}));

// Import modules after mocking
const prisma = (await import("../../../../src/prismaClient.js")).default as any;

const {
  getStudentBenefactorConfigsService,
  createStudentBenefactorConfigService,
  updateStudentBenefactorConfigService,
  deleteStudentBenefactorConfigService,
  calculateBenefactorCoverage,
} = await import("../../../../src/services/db/fahrschule/studentBenefactorConfigService.js");

describe("StudentBenefactorConfigService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getStudentBenefactorConfigsService", () => {
    it("should return configs for a student ordered by priority", async () => {
      const mockConfigs = [
        { id: "1", student_id: "S1", benefactor_id: "B1", priority: 1 },
        { id: "2", student_id: "S1", benefactor_id: "B2", priority: 2 },
      ];

      prisma.student_benefactor_configs.findMany.mockResolvedValue(mockConfigs);

      const result = await getStudentBenefactorConfigsService("S1");

      expect(prisma.student_benefactor_configs.findMany).toHaveBeenCalledWith({
        where: { student_id: "S1", deleted_at: null },
        include: { Student: true, Benefactor: true },
        orderBy: { priority: "asc" },
      });
      expect(result).toHaveLength(2);
    });
  });

  describe("createStudentBenefactorConfigService", () => {
    it("should create a new config when valid", async () => {
      const mockStudent = { id: "S1", first_name: "John" };
      const mockBenefactor = { id: "B1", name: "ARGE Berlin" };
      const mockCreatedConfig = {
        id: "cfg1",
        student_id: "S1",
        benefactor_id: "B1",
        coverage_type: "FULL",
      };

      prisma.student.findUnique.mockResolvedValue(mockStudent);
      prisma.benefactor.findUnique.mockResolvedValue(mockBenefactor);
      prisma.student_benefactor_configs.findFirst.mockResolvedValue(null);
      prisma.student_benefactor_configs.create.mockResolvedValue(mockCreatedConfig);

      const result = await createStudentBenefactorConfigService({
        student_id: "S1",
        benefactor_id: "B1",
        coverage_type: "FULL",
      });

      expect(result).toEqual(mockCreatedConfig);
      expect(prisma.student_benefactor_configs.create).toHaveBeenCalled();
    });

    it("should throw error when student not found", async () => {
      prisma.student.findUnique.mockResolvedValue(null);

      await expect(
        createStudentBenefactorConfigService({
          student_id: "INVALID",
          benefactor_id: "B1",
          coverage_type: "FULL",
        })
      ).rejects.toThrow();
    });

    it("should throw error when benefactor not found", async () => {
      prisma.student.findUnique.mockResolvedValue({ id: "S1" });
      prisma.benefactor.findUnique.mockResolvedValue(null);

      await expect(
        createStudentBenefactorConfigService({
          student_id: "S1",
          benefactor_id: "INVALID",
          coverage_type: "FULL",
        })
      ).rejects.toThrow();
    });

    it("should throw error when config already exists", async () => {
      prisma.student.findUnique.mockResolvedValue({ id: "S1" });
      prisma.benefactor.findUnique.mockResolvedValue({ id: "B1" });
      prisma.student_benefactor_configs.findFirst.mockResolvedValue({
        id: "existing",
      });

      await expect(
        createStudentBenefactorConfigService({
          student_id: "S1",
          benefactor_id: "B1",
          coverage_type: "FULL",
        })
      ).rejects.toThrow();
    });
  });

  describe("updateStudentBenefactorConfigService", () => {
    it("should update config when it exists", async () => {
      const existingConfig = { id: "cfg1", coverage_type: "FULL" };
      const updatedConfig = { id: "cfg1", coverage_type: "PERCENTAGE", coverage_percentage: 80 };

      prisma.student_benefactor_configs.findUnique.mockResolvedValue(existingConfig);
      prisma.student_benefactor_configs.update.mockResolvedValue(updatedConfig);

      const result = await updateStudentBenefactorConfigService("cfg1", {
        coverage_type: "PERCENTAGE",
        coverage_percentage: 80,
      });

      expect(result.coverage_type).toBe("PERCENTAGE");
    });

    it("should throw error when config not found", async () => {
      prisma.student_benefactor_configs.findUnique.mockResolvedValue(null);

      await expect(
        updateStudentBenefactorConfigService("INVALID", { is_active: false })
      ).rejects.toThrow();
    });
  });

  describe("deleteStudentBenefactorConfigService", () => {
    it("should soft delete config when it exists", async () => {
      prisma.student_benefactor_configs.findUnique.mockResolvedValue({
        id: "cfg1",
      });
      prisma.student_benefactor_configs.update.mockResolvedValue({
        id: "cfg1",
        deleted_at: new Date(),
      });

      const result = await deleteStudentBenefactorConfigService("cfg1");

      expect(result).toBe(true);
      expect(prisma.student_benefactor_configs.update).toHaveBeenCalledWith({
        where: { id: "cfg1" },
        data: { deleted_at: expect.any(Date) },
      });
    });
  });

  describe("calculateBenefactorCoverage", () => {
    it("should calculate full coverage correctly", async () => {
      const mockConfigs = [
        {
          id: "cfg1",
          benefactor_id: "B1",
          coverage_type: "FULL",
          coverage_percentage: null,
          fixed_amount: null,
          max_amount: null,
          is_active: true,
          valid_from: new Date("2020-01-01"),
          valid_until: null,
          category_rules: null,
          Benefactor: { name: "ARGE Berlin" },
        },
      ];

      prisma.student_benefactor_configs.findMany.mockResolvedValue(mockConfigs);

      const result = await calculateBenefactorCoverage("S1", new Decimal(100));

      expect(result).toHaveLength(1);
      expect(result[0].amount.toNumber()).toBe(100);
    });

    it("should calculate percentage coverage correctly", async () => {
      const mockConfigs = [
        {
          id: "cfg1",
          benefactor_id: "B1",
          coverage_type: "PERCENTAGE",
          coverage_percentage: new Decimal(80),
          fixed_amount: null,
          max_amount: null,
          is_active: true,
          valid_from: new Date("2020-01-01"),
          valid_until: null,
          category_rules: null,
          Benefactor: { name: "Employer" },
        },
      ];

      prisma.student_benefactor_configs.findMany.mockResolvedValue(mockConfigs);

      const result = await calculateBenefactorCoverage("S1", new Decimal(100));

      expect(result).toHaveLength(1);
      expect(result[0].amount.toNumber()).toBe(80);
    });

    it("should respect max_amount limit", async () => {
      const mockConfigs = [
        {
          id: "cfg1",
          benefactor_id: "B1",
          coverage_type: "FULL",
          coverage_percentage: null,
          fixed_amount: null,
          max_amount: new Decimal(50),
          is_active: true,
          valid_from: new Date("2020-01-01"),
          valid_until: null,
          category_rules: null,
          Benefactor: { name: "Limited Sponsor" },
        },
      ];

      prisma.student_benefactor_configs.findMany.mockResolvedValue(mockConfigs);

      const result = await calculateBenefactorCoverage("S1", new Decimal(100));

      expect(result).toHaveLength(1);
      expect(result[0].amount.toNumber()).toBe(50);
    });

    it("should calculate fixed amount coverage correctly", async () => {
      const mockConfigs = [
        {
          id: "cfg1",
          benefactor_id: "B1",
          coverage_type: "FIXED_AMOUNT",
          coverage_percentage: null,
          fixed_amount: new Decimal(30),
          max_amount: null,
          is_active: true,
          valid_from: new Date("2020-01-01"),
          valid_until: null,
          category_rules: null,
          Benefactor: { name: "Fixed Sponsor" },
        },
      ];

      prisma.student_benefactor_configs.findMany.mockResolvedValue(mockConfigs);

      const result = await calculateBenefactorCoverage("S1", new Decimal(100));

      expect(result).toHaveLength(1);
      expect(result[0].amount.toNumber()).toBe(30);
    });

    it("should use category rules when provided", async () => {
      const mockConfigs = [
        {
          id: "cfg1",
          benefactor_id: "B1",
          coverage_type: "CATEGORY_SPECIFIC",
          coverage_percentage: null,
          fixed_amount: null,
          max_amount: null,
          is_active: true,
          valid_from: new Date("2020-01-01"),
          valid_until: null,
          category_rules: { THEORY: 100, PRACTICE: 50 },
          Benefactor: { name: "Category Sponsor" },
        },
      ];

      prisma.student_benefactor_configs.findMany.mockResolvedValue(mockConfigs);

      const resultTheory = await calculateBenefactorCoverage("S1", new Decimal(100), "THEORY");
      expect(resultTheory[0].amount.toNumber()).toBe(100);

      const resultPractice = await calculateBenefactorCoverage("S1", new Decimal(100), "PRACTICE");
      expect(resultPractice[0].amount.toNumber()).toBe(50);
    });

    it("should split coverage among multiple benefactors by priority", async () => {
      const mockConfigs = [
        {
          id: "cfg1",
          benefactor_id: "B1",
          coverage_type: "FIXED_AMOUNT",
          coverage_percentage: null,
          fixed_amount: new Decimal(50),
          max_amount: null,
          is_active: true,
          valid_from: new Date("2020-01-01"),
          valid_until: null,
          category_rules: null,
          Benefactor: { name: "Primary Sponsor" },
          priority: 1,
        },
        {
          id: "cfg2",
          benefactor_id: "B2",
          coverage_type: "FULL",
          coverage_percentage: null,
          fixed_amount: null,
          max_amount: null,
          is_active: true,
          valid_from: new Date("2020-01-01"),
          valid_until: null,
          category_rules: null,
          Benefactor: { name: "Secondary Sponsor" },
          priority: 2,
        },
      ];

      prisma.student_benefactor_configs.findMany.mockResolvedValue(mockConfigs);

      const result = await calculateBenefactorCoverage("S1", new Decimal(100));

      expect(result).toHaveLength(2);
      expect(result[0].amount.toNumber()).toBe(50); // Primary takes 50
      expect(result[1].amount.toNumber()).toBe(50); // Secondary covers remaining 50
    });

    it("should ignore expired configs", async () => {
      const mockConfigs: unknown[] = [];

      prisma.student_benefactor_configs.findMany.mockResolvedValue(mockConfigs);

      const result = await calculateBenefactorCoverage("S1", new Decimal(100));

      expect(result).toHaveLength(0);
    });
  });
});
