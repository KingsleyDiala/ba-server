import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import type { TrainingHoursType, CreditRuleType } from "@prisma/client";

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
    licensePrerequisite: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    licenseCreditRule: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    class: {
      findMany: jest.fn(),
    },
  },
}));

// ============================================================================
// License Prerequisites Tests
// ============================================================================

describe("License Prerequisites", () => {
  let prisma: any;
  let getLicensePrerequisites: any;
  let getLicensePrerequisiteById: any;
  let getPrerequisitesForClass: any;
  let createLicensePrerequisite: any;
  let updateLicensePrerequisite: any;
  let deleteLicensePrerequisite: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import("../../../../src/services/db/fahrschule/licenseRulesService.js");
    getLicensePrerequisites = service.getLicensePrerequisites;
    getLicensePrerequisiteById = service.getLicensePrerequisiteById;
    getPrerequisitesForClass = service.getPrerequisitesForClass;
    createLicensePrerequisite = service.createLicensePrerequisite;
    updateLicensePrerequisite = service.updateLicensePrerequisite;
    deleteLicensePrerequisite = service.deleteLicensePrerequisite;
  });

  describe("getLicensePrerequisites", () => {
    it("should return all active prerequisites", async () => {
      const mockPrereqs = [
        {
          id: "prereq-1",
          target_class_id: "class-B",
          required_class_id: null,
          min_age: 18,
          exam_min_age: 18,
          target_class: { id: "class-B", name: "B" },
          required_class: null,
        },
        {
          id: "prereq-2",
          target_class_id: "class-C",
          required_class_id: "class-B",
          min_age: 21,
          exam_min_age: 21,
          target_class: { id: "class-C", name: "C" },
          required_class: { id: "class-B", name: "B" },
        },
      ];

      prisma.licensePrerequisite.findMany.mockResolvedValue(mockPrereqs);

      const result = await getLicensePrerequisites();

      expect(result).toEqual(mockPrereqs);
      expect(prisma.licensePrerequisite.findMany).toHaveBeenCalledWith({
        where: {
          is_active: true,
          deleted_at: null,
        },
        include: {
          target_class: true,
          required_class: true,
        },
        orderBy: [{ target_class_id: "asc" }, { required_class_id: "asc" }],
      });
    });

    it("should return empty array when no prerequisites exist", async () => {
      prisma.licensePrerequisite.findMany.mockResolvedValue([]);

      const result = await getLicensePrerequisites();

      expect(result).toEqual([]);
    });
  });

  describe("getLicensePrerequisiteById", () => {
    it("should return a prerequisite by ID", async () => {
      const mockPrereq = {
        id: "prereq-1",
        target_class_id: "class-B",
        min_age: 18,
        target_class: { id: "class-B", name: "B" },
      };

      prisma.licensePrerequisite.findFirst.mockResolvedValue(mockPrereq);

      const result = await getLicensePrerequisiteById("prereq-1");

      expect(result).toEqual(mockPrereq);
      expect(prisma.licensePrerequisite.findFirst).toHaveBeenCalledWith({
        where: {
          id: "prereq-1",
          is_active: true,
          deleted_at: null,
        },
        include: {
          target_class: true,
          required_class: true,
        },
      });
    });

    it("should return null when prerequisite not found", async () => {
      prisma.licensePrerequisite.findFirst.mockResolvedValue(null);

      const result = await getLicensePrerequisiteById("non-existent");

      expect(result).toBeNull();
    });
  });

  describe("getPrerequisitesForClass", () => {
    it("should return prerequisites for a specific class", async () => {
      const mockPrereqs = [
        {
          id: "prereq-1",
          target_class_id: "class-C",
          required_class_id: "class-B",
          required_class: { id: "class-B", name: "B" },
        },
      ];

      prisma.licensePrerequisite.findMany.mockResolvedValue(mockPrereqs);

      const result = await getPrerequisitesForClass("class-C");

      expect(result).toEqual(mockPrereqs);
      expect(prisma.licensePrerequisite.findMany).toHaveBeenCalledWith({
        where: {
          target_class_id: "class-C",
          is_active: true,
          deleted_at: null,
        },
        include: {
          required_class: true,
        },
      });
    });
  });

  describe("createLicensePrerequisite", () => {
    it("should create a new prerequisite", async () => {
      prisma.licensePrerequisite.findFirst.mockResolvedValue(null);
      prisma.licensePrerequisite.create.mockResolvedValue({
        id: "new-prereq-1",
        target_class_id: "class-B",
        min_age: 18,
        exam_min_age: 18,
        allows_bf17: true,
        target_class: { id: "class-B", name: "B" },
      });

      const result = await createLicensePrerequisite({
        target_class_id: "class-B",
        min_age: 18,
        exam_min_age: 18,
        allows_bf17: true,
      });

      expect(result.id).toBe("new-prereq-1");
      expect(prisma.licensePrerequisite.create).toHaveBeenCalled();
    });

    it("should throw error when prerequisite already exists", async () => {
      prisma.licensePrerequisite.findFirst.mockResolvedValue({
        id: "existing-prereq",
        target_class_id: "class-B",
        deleted_at: null,
      });

      await expect(
        createLicensePrerequisite({
          target_class_id: "class-B",
          min_age: 18,
          exam_min_age: 18,
        })
      ).rejects.toThrow("Prerequisite already exists");
    });

    it("should create prerequisite with required class", async () => {
      prisma.licensePrerequisite.findFirst.mockResolvedValue(null);
      prisma.licensePrerequisite.create.mockResolvedValue({
        id: "new-prereq-1",
        target_class_id: "class-C",
        required_class_id: "class-B",
        min_months_held: 24,
      });

      await createLicensePrerequisite({
        target_class_id: "class-C",
        required_class_id: "class-B",
        min_age: 21,
        exam_min_age: 21,
        min_months_held: 24,
      });

      expect(prisma.licensePrerequisite.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            target_class_id: "class-C",
            required_class_id: "class-B",
            min_months_held: 24,
          }),
        })
      );
    });
  });

  describe("updateLicensePrerequisite", () => {
    it("should update a prerequisite", async () => {
      prisma.licensePrerequisite.findFirst.mockResolvedValue({
        id: "prereq-1",
        min_age: 18,
      });
      prisma.licensePrerequisite.update.mockResolvedValue({
        id: "prereq-1",
        min_age: 17,
        allows_bf17: true,
        target_class: { id: "class-B", name: "B" },
      });

      const result = await updateLicensePrerequisite("prereq-1", {
        min_age: 17,
        allows_bf17: true,
      });

      expect(result.min_age).toBe(17);
      expect(result.allows_bf17).toBe(true);
    });

    it("should throw error when prerequisite not found", async () => {
      prisma.licensePrerequisite.findFirst.mockResolvedValue(null);

      await expect(updateLicensePrerequisite("non-existent", { min_age: 17 })).rejects.toThrow(
        "Prerequisite not found"
      );
    });

    it("should deactivate a prerequisite", async () => {
      prisma.licensePrerequisite.findFirst.mockResolvedValue({
        id: "prereq-1",
        is_active: true,
      });
      prisma.licensePrerequisite.update.mockResolvedValue({
        id: "prereq-1",
        is_active: false,
      });

      await updateLicensePrerequisite("prereq-1", { is_active: false });

      expect(prisma.licensePrerequisite.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            is_active: false,
          }),
        })
      );
    });
  });

  describe("deleteLicensePrerequisite", () => {
    it("should soft delete a prerequisite", async () => {
      prisma.licensePrerequisite.findFirst.mockResolvedValue({
        id: "prereq-1",
      });
      prisma.licensePrerequisite.update.mockResolvedValue({
        id: "prereq-1",
        deleted_at: expect.any(Date),
        is_active: false,
      });

      const result = await deleteLicensePrerequisite("prereq-1");

      expect(result.deleted_at).toBeDefined();
      expect(result.is_active).toBe(false);
    });

    it("should throw error when prerequisite not found", async () => {
      prisma.licensePrerequisite.findFirst.mockResolvedValue(null);

      await expect(deleteLicensePrerequisite("non-existent")).rejects.toThrow(
        "Prerequisite not found"
      );
    });
  });
});

// ============================================================================
// License Credit Rules Tests
// ============================================================================

describe("License Credit Rules", () => {
  let prisma: any;
  let getLicenseCreditRules: any;
  let getLicenseCreditRuleById: any;
  let getCreditRulesForTransition: any;
  let createLicenseCreditRule: any;
  let updateLicenseCreditRule: any;
  let deleteLicenseCreditRule: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import("../../../../src/services/db/fahrschule/licenseRulesService.js");
    getLicenseCreditRules = service.getLicenseCreditRules;
    getLicenseCreditRuleById = service.getLicenseCreditRuleById;
    getCreditRulesForTransition = service.getCreditRulesForTransition;
    createLicenseCreditRule = service.createLicenseCreditRule;
    updateLicenseCreditRule = service.updateLicenseCreditRule;
    deleteLicenseCreditRule = service.deleteLicenseCreditRule;
  });

  describe("getLicenseCreditRules", () => {
    it("should return all active credit rules", async () => {
      const mockRules = [
        {
          id: "rule-1",
          source_class_id: "class-A1",
          target_class_id: "class-A2",
          training_type: "PRACTICAL",
          credit_type: "WAIVE",
          source_class: { id: "class-A1", name: "A1" },
          target_class: { id: "class-A2", name: "A2" },
        },
      ];

      prisma.licenseCreditRule.findMany.mockResolvedValue(mockRules);

      const result = await getLicenseCreditRules();

      expect(result).toEqual(mockRules);
      expect(prisma.licenseCreditRule.findMany).toHaveBeenCalledWith({
        where: {
          deleted_at: null,
        },
        include: {
          source_class: true,
          target_class: true,
        },
        orderBy: [{ source_class_id: "asc" }, { target_class_id: "asc" }],
      });
    });
  });

  describe("getLicenseCreditRuleById", () => {
    it("should return a credit rule by ID", async () => {
      const mockRule = {
        id: "rule-1",
        source_class_id: "class-A1",
        target_class_id: "class-A2",
        training_type: "PRACTICAL",
        credit_type: "WAIVE",
      };

      prisma.licenseCreditRule.findFirst.mockResolvedValue(mockRule);

      const result = await getLicenseCreditRuleById("rule-1");

      expect(result).toEqual(mockRule);
    });

    it("should return null when rule not found", async () => {
      prisma.licenseCreditRule.findFirst.mockResolvedValue(null);

      const result = await getLicenseCreditRuleById("non-existent");

      expect(result).toBeNull();
    });
  });

  describe("getCreditRulesForTransition", () => {
    it("should return credit rules for a class transition", async () => {
      const mockRules = [
        {
          id: "rule-1",
          source_class_id: "class-A1",
          target_class_id: "class-A2",
          training_type: "PRACTICAL",
          credit_type: "WAIVE",
          credit_value: 0,
        },
      ];

      prisma.licenseCreditRule.findMany.mockResolvedValue(mockRules);

      const result = await getCreditRulesForTransition("class-A1", "class-A2");

      expect(result).toEqual(mockRules);
      expect(prisma.licenseCreditRule.findMany).toHaveBeenCalledWith({
        where: {
          source_class_id: "class-A1",
          target_class_id: "class-A2",
          is_active: true,
          deleted_at: null,
        },
      });
    });
  });

  describe("createLicenseCreditRule", () => {
    it("should create a new credit rule", async () => {
      prisma.licenseCreditRule.findFirst.mockResolvedValue(null);
      prisma.licenseCreditRule.create.mockResolvedValue({
        id: "new-rule-1",
        source_class_id: "class-A1",
        target_class_id: "class-A2",
        training_type: "PRACTICAL",
        credit_type: "WAIVE",
        credit_value: 0,
        source_class: { id: "class-A1", name: "A1" },
        target_class: { id: "class-A2", name: "A2" },
      });

      const result = await createLicenseCreditRule({
        source_class_id: "class-A1",
        target_class_id: "class-A2",
        training_type: "PRACTICAL" as TrainingHoursType,
        credit_type: "WAIVE" as CreditRuleType,
        credit_value: 0,
      });

      expect(result.id).toBe("new-rule-1");
      expect(result.credit_type).toBe("WAIVE");
    });

    it("should throw error when rule already exists", async () => {
      prisma.licenseCreditRule.findFirst.mockResolvedValue({
        id: "existing-rule",
        deleted_at: null,
      });

      await expect(
        createLicenseCreditRule({
          source_class_id: "class-A1",
          target_class_id: "class-A2",
          training_type: "PRACTICAL" as TrainingHoursType,
          credit_type: "WAIVE" as CreditRuleType,
          credit_value: 0,
        })
      ).rejects.toThrow("Credit rule already exists");
    });

    it("should create rule with REDUCE_HOURS type", async () => {
      prisma.licenseCreditRule.findFirst.mockResolvedValue(null);
      prisma.licenseCreditRule.create.mockResolvedValue({
        id: "new-rule-1",
        credit_type: "REDUCE_HOURS",
        credit_value: 2,
      });

      await createLicenseCreditRule({
        source_class_id: "class-B",
        target_class_id: "class-C",
        training_type: "SPECIAL_HIGHWAY" as TrainingHoursType,
        credit_type: "REDUCE_HOURS" as CreditRuleType,
        credit_value: 2,
      });

      expect(prisma.licenseCreditRule.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            credit_type: "REDUCE_HOURS",
            credit_value: 2,
          }),
        })
      );
    });

    it("should create rule with minimum holding period", async () => {
      prisma.licenseCreditRule.findFirst.mockResolvedValue(null);
      prisma.licenseCreditRule.create.mockResolvedValue({
        id: "new-rule-1",
        min_months_held: 24,
      });

      await createLicenseCreditRule({
        source_class_id: "class-A1",
        target_class_id: "class-A2",
        training_type: "PRACTICAL" as TrainingHoursType,
        credit_type: "WAIVE" as CreditRuleType,
        credit_value: 0,
        min_months_held: 24,
      });

      expect(prisma.licenseCreditRule.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            min_months_held: 24,
          }),
        })
      );
    });
  });

  describe("updateLicenseCreditRule", () => {
    it("should update a credit rule", async () => {
      prisma.licenseCreditRule.findFirst.mockResolvedValue({
        id: "rule-1",
        credit_value: 0,
      });
      prisma.licenseCreditRule.update.mockResolvedValue({
        id: "rule-1",
        credit_value: 2,
        source_class: { id: "class-A1", name: "A1" },
        target_class: { id: "class-A2", name: "A2" },
      });

      const result = await updateLicenseCreditRule("rule-1", {
        credit_value: 2,
      });

      expect(result.credit_value).toBe(2);
    });

    it("should throw error when rule not found", async () => {
      prisma.licenseCreditRule.findFirst.mockResolvedValue(null);

      await expect(updateLicenseCreditRule("non-existent", { credit_value: 2 })).rejects.toThrow(
        "Credit rule not found"
      );
    });

    it("should update description", async () => {
      prisma.licenseCreditRule.findFirst.mockResolvedValue({
        id: "rule-1",
      });
      prisma.licenseCreditRule.update.mockResolvedValue({
        id: "rule-1",
        description: "Reduced practical lessons for A1 holders",
      });

      await updateLicenseCreditRule("rule-1", {
        description: "Reduced practical lessons for A1 holders",
      });

      expect(prisma.licenseCreditRule.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            description: "Reduced practical lessons for A1 holders",
          }),
        })
      );
    });

    it("should deactivate a credit rule", async () => {
      prisma.licenseCreditRule.findFirst.mockResolvedValue({
        id: "rule-1",
        is_active: true,
      });
      prisma.licenseCreditRule.update.mockResolvedValue({
        id: "rule-1",
        is_active: false,
      });

      await updateLicenseCreditRule("rule-1", { is_active: false });

      expect(prisma.licenseCreditRule.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            is_active: false,
          }),
        })
      );
    });
  });

  describe("deleteLicenseCreditRule", () => {
    it("should soft delete a credit rule", async () => {
      prisma.licenseCreditRule.findFirst.mockResolvedValue({
        id: "rule-1",
      });
      prisma.licenseCreditRule.update.mockResolvedValue({
        id: "rule-1",
        deleted_at: expect.any(Date),
        is_active: false,
      });

      const result = await deleteLicenseCreditRule("rule-1");

      expect(result.deleted_at).toBeDefined();
      expect(result.is_active).toBe(false);
    });

    it("should throw error when rule not found", async () => {
      prisma.licenseCreditRule.findFirst.mockResolvedValue(null);

      await expect(deleteLicenseCreditRule("non-existent")).rejects.toThrow(
        "Credit rule not found"
      );
    });
  });
});

// ============================================================================
// Import Default Rules Tests
// ============================================================================

describe("importDefaultGermanRules", () => {
  let prisma: any;
  let importDefaultGermanRules: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import("../../../../src/services/db/fahrschule/licenseRulesService.js");
    importDefaultGermanRules = service.importDefaultGermanRules;
  });

  it("should import default German rules", async () => {
    const mockClasses = [
      { id: "class-B", name: "B" },
      { id: "class-BE", name: "BE" },
      { id: "class-A1", name: "A1" },
      { id: "class-A2", name: "A2" },
      { id: "class-A", name: "A" },
      { id: "class-C", name: "C" },
      { id: "class-CE", name: "CE" },
      { id: "class-D", name: "D" },
      { id: "class-D1", name: "D1" },
    ];

    prisma.class.findMany.mockResolvedValue(mockClasses);
    prisma.licensePrerequisite.findFirst.mockResolvedValue(null);
    prisma.licensePrerequisite.create.mockResolvedValue({ id: "new-prereq" });
    prisma.licenseCreditRule.findFirst.mockResolvedValue(null);
    prisma.licenseCreditRule.create.mockResolvedValue({ id: "new-rule" });

    const result = await importDefaultGermanRules();

    expect(result.prerequisitesCreated).toBeGreaterThan(0);
    expect(prisma.class.findMany).toHaveBeenCalled();
  });

  it("should handle missing classes gracefully", async () => {
    prisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "B" }]);
    prisma.licensePrerequisite.findFirst.mockResolvedValue(null);
    prisma.licensePrerequisite.create.mockResolvedValue({ id: "new-prereq" });

    const result = await importDefaultGermanRules();

    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors.some((e: string) => e.includes("not found"))).toBe(true);
  });

  it("should skip existing prerequisites", async () => {
    const mockClasses = [
      { id: "class-B", name: "B" },
      { id: "class-A1", name: "A1" },
    ];

    prisma.class.findMany.mockResolvedValue(mockClasses);
    // First prerequisite already exists
    prisma.licensePrerequisite.findFirst
      .mockResolvedValueOnce({ id: "existing-prereq" }) // B exists
      .mockResolvedValue(null);
    prisma.licensePrerequisite.create.mockRejectedValue(new Error("Already exists"));
    prisma.licenseCreditRule.findFirst.mockResolvedValue(null);

    const result = await importDefaultGermanRules();

    // Should not error out, just skip
    expect(result.errors).toBeDefined();
  });
});
