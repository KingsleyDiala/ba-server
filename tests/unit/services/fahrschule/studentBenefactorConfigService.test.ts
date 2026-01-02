import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";
import { CoverageType } from "@prisma/client";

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
const mockPrisma = {
  student_benefactor_configs: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  student: {
    findUnique: jest.fn(),
  },
  benefactor: {
    findUnique: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock uuid
jest.unstable_mockModule("uuid", () => ({
  __esModule: true,
  v4: jest.fn(() => "test-uuid-123"),
}));

// Mock the service translation helper
jest.unstable_mockModule("../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
      alreadyExists: (entity: string) => `${entity} already exists`,
    },
  },
}));

// Import the service after mocks are set up
const {
  createStudentBenefactorConfigService,
  updateStudentBenefactorConfigService,
  isPriorityTaken,
  shiftPrioritiesForStudent,
} = await import("../../../../src/services/db/fahrschule/studentBenefactorConfigService.js");

describe("StudentBenefactorConfigService - Priority Management", () => {
  const mockStudent = {
    id: "student-1",
    first_name: "John",
    last_name: "Doe",
  };

  const mockBenefactor1 = {
    id: "benefactor-1",
    name: "Youth Program",
  };

  const mockBenefactor2 = {
    id: "benefactor-2",
    name: "City Support",
  };

  const mockBenefactor3 = {
    id: "benefactor-3",
    name: "State Fund",
  };

  const createMockConfig = (
    id: string,
    benefactorId: string,
    priority: number,
    benefactor: any
  ) => ({
    id,
    student_id: "student-1",
    benefactor_id: benefactorId,
    coverage_type: CoverageType.PERCENTAGE,
    coverage_percentage: new Decimal(50),
    fixed_amount: null,
    max_amount: null,
    category_rules: null,
    priority,
    is_active: true,
    valid_from: new Date("2024-01-01"),
    valid_until: null,
    deleted_at: null,
    created_at: new Date(),
    updated_at: new Date(),
    Student: mockStudent,
    Benefactor: benefactor,
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("isPriorityTaken", () => {
    it("should return true when priority is already taken", async () => {
      mockPrisma.student_benefactor_configs.findFirst.mockResolvedValue(
        createMockConfig("config-1", "benefactor-1", 1, mockBenefactor1)
      );

      const result = await isPriorityTaken("student-1", 1);

      expect(result).toBe(true);
      expect(mockPrisma.student_benefactor_configs.findFirst).toHaveBeenCalledWith({
        where: {
          student_id: "student-1",
          deleted_at: null,
          priority: 1,
        },
      });
    });

    it("should return false when priority is not taken", async () => {
      mockPrisma.student_benefactor_configs.findFirst.mockResolvedValue(null);

      const result = await isPriorityTaken("student-1", 5);

      expect(result).toBe(false);
    });

    it("should exclude specified config ID when checking", async () => {
      mockPrisma.student_benefactor_configs.findFirst.mockResolvedValue(null);

      await isPriorityTaken("student-1", 1, "exclude-config-id");

      expect(mockPrisma.student_benefactor_configs.findFirst).toHaveBeenCalledWith({
        where: {
          student_id: "student-1",
          deleted_at: null,
          priority: 1,
          id: { not: "exclude-config-id" },
        },
      });
    });
  });

  describe("shiftPrioritiesForStudent", () => {
    it("should shift all configs with priority >= target by 1", async () => {
      const existingConfigs = [
        createMockConfig("config-3", "benefactor-3", 3, mockBenefactor3),
        createMockConfig("config-2", "benefactor-2", 2, mockBenefactor2),
        createMockConfig("config-1", "benefactor-1", 1, mockBenefactor1),
      ];

      mockPrisma.student_benefactor_configs.findMany.mockResolvedValue(existingConfigs);
      mockPrisma.student_benefactor_configs.update.mockImplementation(({ where, data }) => {
        return Promise.resolve({ ...existingConfigs.find((c) => c.id === where.id), ...data });
      });

      await shiftPrioritiesForStudent("student-1", 1);

      // Should update from highest to lowest priority
      expect(mockPrisma.student_benefactor_configs.update).toHaveBeenCalledTimes(3);

      // Config with priority 3 should become 4
      expect(mockPrisma.student_benefactor_configs.update).toHaveBeenCalledWith({
        where: { id: "config-3" },
        data: { priority: 4 },
      });

      // Config with priority 2 should become 3
      expect(mockPrisma.student_benefactor_configs.update).toHaveBeenCalledWith({
        where: { id: "config-2" },
        data: { priority: 3 },
      });

      // Config with priority 1 should become 2
      expect(mockPrisma.student_benefactor_configs.update).toHaveBeenCalledWith({
        where: { id: "config-1" },
        data: { priority: 2 },
      });
    });

    it("should only shift configs with priority >= target", async () => {
      const existingConfigs = [
        createMockConfig("config-3", "benefactor-3", 3, mockBenefactor3),
        createMockConfig("config-2", "benefactor-2", 2, mockBenefactor2),
      ];

      mockPrisma.student_benefactor_configs.findMany.mockResolvedValue(existingConfigs);
      mockPrisma.student_benefactor_configs.update.mockResolvedValue({});

      await shiftPrioritiesForStudent("student-1", 2);

      // Should only update configs with priority >= 2
      expect(mockPrisma.student_benefactor_configs.findMany).toHaveBeenCalledWith({
        where: {
          student_id: "student-1",
          deleted_at: null,
          priority: { gte: 2 },
        },
        orderBy: { priority: "desc" },
      });
    });

    it("should exclude specified config ID when shifting", async () => {
      mockPrisma.student_benefactor_configs.findMany.mockResolvedValue([]);

      await shiftPrioritiesForStudent("student-1", 1, "exclude-id");

      expect(mockPrisma.student_benefactor_configs.findMany).toHaveBeenCalledWith({
        where: {
          student_id: "student-1",
          deleted_at: null,
          priority: { gte: 1 },
          id: { not: "exclude-id" },
        },
        orderBy: { priority: "desc" },
      });
    });

    it("should do nothing when no configs need shifting", async () => {
      mockPrisma.student_benefactor_configs.findMany.mockResolvedValue([]);

      await shiftPrioritiesForStudent("student-1", 5);

      expect(mockPrisma.student_benefactor_configs.update).not.toHaveBeenCalled();
    });
  });

  describe("createStudentBenefactorConfigService - Priority Auto-Shift", () => {
    beforeEach(() => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.benefactor.findUnique.mockResolvedValue(mockBenefactor1);
    });

    it("should create config without shifting when priority is not taken", async () => {
      // No existing config with same benefactor
      mockPrisma.student_benefactor_configs.findFirst
        .mockResolvedValueOnce(null) // Check for existing config
        .mockResolvedValueOnce(null); // isPriorityTaken check

      const createdConfig = createMockConfig("new-config", "benefactor-1", 1, mockBenefactor1);
      mockPrisma.student_benefactor_configs.create.mockResolvedValue(createdConfig);
      mockPrisma.student_benefactor_configs.findMany.mockResolvedValue([]);

      const result = await createStudentBenefactorConfigService({
        student_id: "student-1",
        benefactor_id: "benefactor-1",
        coverage_type: CoverageType.PERCENTAGE,
        coverage_percentage: 50,
        priority: 1,
      });

      expect(result.priority).toBe(1);
      // shiftPrioritiesForStudent should not be called (no findMany for shifting)
    });

    it("should shift existing priorities when creating config with taken priority", async () => {
      // No existing config with same benefactor
      mockPrisma.student_benefactor_configs.findFirst
        .mockResolvedValueOnce(null) // Check for existing config
        .mockResolvedValueOnce(createMockConfig("existing", "benefactor-2", 1, mockBenefactor2)); // isPriorityTaken - returns existing config

      // Existing config that needs to be shifted
      mockPrisma.student_benefactor_configs.findMany.mockResolvedValue([
        createMockConfig("config-2", "benefactor-3", 2, mockBenefactor3),
        createMockConfig("config-1", "benefactor-2", 1, mockBenefactor2),
      ]);

      mockPrisma.student_benefactor_configs.update.mockResolvedValue({});

      const createdConfig = createMockConfig("new-config", "benefactor-1", 1, mockBenefactor1);
      mockPrisma.student_benefactor_configs.create.mockResolvedValue(createdConfig);

      await createStudentBenefactorConfigService({
        student_id: "student-1",
        benefactor_id: "benefactor-1",
        coverage_type: CoverageType.PERCENTAGE,
        coverage_percentage: 50,
        priority: 1,
      });

      // Should have shifted existing priorities
      expect(mockPrisma.student_benefactor_configs.update).toHaveBeenCalled();
    });
  });

  describe("updateStudentBenefactorConfigService - Priority Auto-Shift", () => {
    it("should shift priorities when changing to a taken priority", async () => {
      const existingConfig = createMockConfig("config-1", "benefactor-1", 3, mockBenefactor1);
      const configAtPriority1 = createMockConfig("config-2", "benefactor-2", 1, mockBenefactor2);

      mockPrisma.student_benefactor_configs.findUnique.mockResolvedValue(existingConfig);
      mockPrisma.student_benefactor_configs.findFirst.mockResolvedValue(configAtPriority1);
      mockPrisma.student_benefactor_configs.findMany.mockResolvedValue([
        createMockConfig("config-3", "benefactor-3", 2, mockBenefactor3),
        configAtPriority1,
      ]);
      mockPrisma.student_benefactor_configs.update.mockImplementation(({ where, data }) => {
        if (where.id === "config-1") {
          return Promise.resolve({ ...existingConfig, ...data });
        }
        return Promise.resolve({});
      });

      await updateStudentBenefactorConfigService("config-1", { priority: 1 });

      // Should have called update for shifting + the actual update
      expect(mockPrisma.student_benefactor_configs.update).toHaveBeenCalled();
    });

    it("should not shift when changing to same priority", async () => {
      const existingConfig = createMockConfig("config-1", "benefactor-1", 1, mockBenefactor1);

      mockPrisma.student_benefactor_configs.findUnique.mockResolvedValue(existingConfig);
      mockPrisma.student_benefactor_configs.update.mockResolvedValue(existingConfig);

      await updateStudentBenefactorConfigService("config-1", { priority: 1 });

      // Only the main update should be called, no shifting
      expect(mockPrisma.student_benefactor_configs.update).toHaveBeenCalledTimes(1);
      expect(mockPrisma.student_benefactor_configs.findFirst).not.toHaveBeenCalled();
    });

    it("should not shift when changing to an available priority", async () => {
      const existingConfig = createMockConfig("config-1", "benefactor-1", 1, mockBenefactor1);

      mockPrisma.student_benefactor_configs.findUnique.mockResolvedValue(existingConfig);
      mockPrisma.student_benefactor_configs.findFirst.mockResolvedValue(null); // Priority 5 is not taken
      mockPrisma.student_benefactor_configs.update.mockResolvedValue({
        ...existingConfig,
        priority: 5,
      });

      await updateStudentBenefactorConfigService("config-1", { priority: 5 });

      // Only the main update should be called
      expect(mockPrisma.student_benefactor_configs.update).toHaveBeenCalledTimes(1);
    });
  });

  describe("Integration: Priority Ordering", () => {
    it("should maintain correct order after inserting at priority 1", async () => {
      // Scenario: Existing configs at priority 1, 2
      // Insert new config at priority 1
      // Expected: New config at 1, old priority 1 becomes 2, old priority 2 becomes 3

      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.benefactor.findUnique.mockResolvedValue(mockBenefactor3);

      // No existing config with same benefactor
      mockPrisma.student_benefactor_configs.findFirst
        .mockResolvedValueOnce(null) // Check for existing config
        .mockResolvedValueOnce(createMockConfig("config-1", "benefactor-1", 1, mockBenefactor1)); // isPriorityTaken

      // Existing configs to shift
      mockPrisma.student_benefactor_configs.findMany.mockResolvedValue([
        createMockConfig("config-2", "benefactor-2", 2, mockBenefactor2),
        createMockConfig("config-1", "benefactor-1", 1, mockBenefactor1),
      ]);

      const updateCalls: Array<{ id: string; priority: number }> = [];
      mockPrisma.student_benefactor_configs.update.mockImplementation(({ where, data }) => {
        updateCalls.push({ id: where.id, priority: data.priority });
        return Promise.resolve({});
      });

      const newConfig = createMockConfig("new-config", "benefactor-3", 1, mockBenefactor3);
      mockPrisma.student_benefactor_configs.create.mockResolvedValue(newConfig);

      await createStudentBenefactorConfigService({
        student_id: "student-1",
        benefactor_id: "benefactor-3",
        coverage_type: CoverageType.PERCENTAGE,
        coverage_percentage: 30,
        priority: 1,
      });

      // Verify shifts happened in correct order (highest to lowest)
      expect(updateCalls).toEqual([
        { id: "config-2", priority: 3 },
        { id: "config-1", priority: 2 },
      ]);
    });
  });
});
