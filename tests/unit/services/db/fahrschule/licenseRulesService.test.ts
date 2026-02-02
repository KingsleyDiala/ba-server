import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { CreditRuleType, TrainingHoursType } from "@prisma/client";

// Mock prisma
const mockPrisma = {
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
};

jest.unstable_mockModule("@/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

describe("License Rules Service", () => {
  let getLicensePrerequisites: typeof import("../../../../../src/services/db/fahrschule/licenseRulesService.js").getLicensePrerequisites;
  let getLicensePrerequisiteById: typeof import("../../../../../src/services/db/fahrschule/licenseRulesService.js").getLicensePrerequisiteById;
  let getPrerequisitesForClass: typeof import("../../../../../src/services/db/fahrschule/licenseRulesService.js").getPrerequisitesForClass;
  let createLicensePrerequisite: typeof import("../../../../../src/services/db/fahrschule/licenseRulesService.js").createLicensePrerequisite;
  let updateLicensePrerequisite: typeof import("../../../../../src/services/db/fahrschule/licenseRulesService.js").updateLicensePrerequisite;
  let deleteLicensePrerequisite: typeof import("../../../../../src/services/db/fahrschule/licenseRulesService.js").deleteLicensePrerequisite;
  let getLicenseCreditRules: typeof import("../../../../../src/services/db/fahrschule/licenseRulesService.js").getLicenseCreditRules;
  let getLicenseCreditRuleById: typeof import("../../../../../src/services/db/fahrschule/licenseRulesService.js").getLicenseCreditRuleById;
  let getCreditRulesForTransition: typeof import("../../../../../src/services/db/fahrschule/licenseRulesService.js").getCreditRulesForTransition;
  let createLicenseCreditRule: typeof import("../../../../../src/services/db/fahrschule/licenseRulesService.js").createLicenseCreditRule;
  let updateLicenseCreditRule: typeof import("../../../../../src/services/db/fahrschule/licenseRulesService.js").updateLicenseCreditRule;
  let deleteLicenseCreditRule: typeof import("../../../../../src/services/db/fahrschule/licenseRulesService.js").deleteLicenseCreditRule;
  let importDefaultGermanRules: typeof import("../../../../../src/services/db/fahrschule/licenseRulesService.js").importDefaultGermanRules;

  const mockPrerequisite = {
    id: "prereq-123",
    target_class_id: "class-B",
    required_class_id: null,
    min_age: 17,
    exam_min_age: 18,
    min_months_held: null,
    allows_bf17: true,
    notes: null,
    is_active: true,
    deleted_at: null,
    created_at: new Date(),
    updated_at: new Date(),
    target_class: { id: "class-B", name: "Klasse B" },
    required_class: null,
  };

  const mockCreditRule = {
    id: "rule-123",
    source_class_id: "class-A1",
    target_class_id: "class-A2",
    training_type: TrainingHoursType.PRACTICAL,
    credit_type: CreditRuleType.WAIVE,
    credit_value: 0,
    min_months_held: 24,
    description: "Upgrade from A1 to A2",
    is_active: true,
    deleted_at: null,
    created_at: new Date(),
    updated_at: new Date(),
    source_class: { id: "class-A1", name: "Klasse A1" },
    target_class: { id: "class-A2", name: "Klasse A2" },
  };

  beforeAll(async () => {
    const module = await import("../../../../../src/services/db/fahrschule/licenseRulesService.js");
    getLicensePrerequisites = module.getLicensePrerequisites;
    getLicensePrerequisiteById = module.getLicensePrerequisiteById;
    getPrerequisitesForClass = module.getPrerequisitesForClass;
    createLicensePrerequisite = module.createLicensePrerequisite;
    updateLicensePrerequisite = module.updateLicensePrerequisite;
    deleteLicensePrerequisite = module.deleteLicensePrerequisite;
    getLicenseCreditRules = module.getLicenseCreditRules;
    getLicenseCreditRuleById = module.getLicenseCreditRuleById;
    getCreditRulesForTransition = module.getCreditRulesForTransition;
    createLicenseCreditRule = module.createLicenseCreditRule;
    updateLicenseCreditRule = module.updateLicenseCreditRule;
    deleteLicenseCreditRule = module.deleteLicenseCreditRule;
    importDefaultGermanRules = module.importDefaultGermanRules;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("License Prerequisites", () => {
    describe("getLicensePrerequisites", () => {
      it("should return all active prerequisites", async () => {
        mockPrisma.licensePrerequisite.findMany.mockResolvedValue([mockPrerequisite]);

        const result = await getLicensePrerequisites();

        expect(result).toHaveLength(1);
        expect(mockPrisma.licensePrerequisite.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { is_active: true, deleted_at: null },
          })
        );
      });

      it("should include target and required class relations", async () => {
        mockPrisma.licensePrerequisite.findMany.mockResolvedValue([mockPrerequisite]);

        await getLicensePrerequisites();

        expect(mockPrisma.licensePrerequisite.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            include: { target_class: true, required_class: true },
          })
        );
      });
    });

    describe("getLicensePrerequisiteById", () => {
      it("should return a single prerequisite by ID", async () => {
        mockPrisma.licensePrerequisite.findFirst.mockResolvedValue(mockPrerequisite);

        const result = await getLicensePrerequisiteById("prereq-123");

        expect(result).toEqual(mockPrerequisite);
        expect(mockPrisma.licensePrerequisite.findFirst).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id: "prereq-123", is_active: true, deleted_at: null },
          })
        );
      });

      it("should return null when prerequisite not found", async () => {
        mockPrisma.licensePrerequisite.findFirst.mockResolvedValue(null);

        const result = await getLicensePrerequisiteById("non-existent");

        expect(result).toBeNull();
      });
    });

    describe("getPrerequisitesForClass", () => {
      it("should return prerequisites for a specific class", async () => {
        mockPrisma.licensePrerequisite.findMany.mockResolvedValue([mockPrerequisite]);

        const result = await getPrerequisitesForClass("class-B");

        expect(result).toHaveLength(1);
        expect(mockPrisma.licensePrerequisite.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { target_class_id: "class-B", is_active: true, deleted_at: null },
          })
        );
      });
    });

    describe("createLicensePrerequisite", () => {
      it("should create a new prerequisite", async () => {
        mockPrisma.licensePrerequisite.findFirst.mockResolvedValue(null);
        mockPrisma.licensePrerequisite.create.mockResolvedValue(mockPrerequisite);

        const result = await createLicensePrerequisite({
          target_class_id: "class-B",
          min_age: 17,
          exam_min_age: 18,
          allows_bf17: true,
        });

        expect(result).toEqual(mockPrerequisite);
        expect(mockPrisma.licensePrerequisite.create).toHaveBeenCalled();
      });

      it("should throw error when prerequisite already exists", async () => {
        mockPrisma.licensePrerequisite.findFirst.mockResolvedValue(mockPrerequisite);

        await expect(
          createLicensePrerequisite({
            target_class_id: "class-B",
            min_age: 17,
            exam_min_age: 18,
          })
        ).rejects.toThrow("Prerequisite already exists");
      });

      it("should restore soft-deleted prerequisite instead of creating new", async () => {
        const deletedPrereq = { ...mockPrerequisite, deleted_at: new Date() };
        mockPrisma.licensePrerequisite.findFirst.mockResolvedValue(deletedPrereq);
        mockPrisma.licensePrerequisite.update.mockResolvedValue({
          ...mockPrerequisite,
          is_active: true,
          deleted_at: null,
        });

        const result = await createLicensePrerequisite({
          target_class_id: "class-B",
          min_age: 17,
          exam_min_age: 18,
        });

        expect(result.deleted_at).toBeNull();
        expect(result.is_active).toBe(true);
        expect(mockPrisma.licensePrerequisite.update).toHaveBeenCalled();
      });
    });

    describe("updateLicensePrerequisite", () => {
      it("should update an existing prerequisite", async () => {
        mockPrisma.licensePrerequisite.findFirst.mockResolvedValue(mockPrerequisite);
        mockPrisma.licensePrerequisite.update.mockResolvedValue({
          ...mockPrerequisite,
          min_age: 16,
        });

        const result = await updateLicensePrerequisite("prereq-123", { min_age: 16 });

        expect(result.min_age).toBe(16);
      });

      it("should throw error when prerequisite not found", async () => {
        mockPrisma.licensePrerequisite.findFirst.mockResolvedValue(null);

        await expect(
          updateLicensePrerequisite("non-existent", { min_age: 16 })
        ).rejects.toThrow("Prerequisite not found");
      });
    });

    describe("deleteLicensePrerequisite", () => {
      it("should soft delete a prerequisite", async () => {
        mockPrisma.licensePrerequisite.findFirst.mockResolvedValue(mockPrerequisite);
        mockPrisma.licensePrerequisite.update.mockResolvedValue({
          ...mockPrerequisite,
          deleted_at: new Date(),
          is_active: false,
        });

        const result = await deleteLicensePrerequisite("prereq-123");

        expect(result.deleted_at).not.toBeNull();
        expect(result.is_active).toBe(false);
      });

      it("should throw error when prerequisite not found", async () => {
        mockPrisma.licensePrerequisite.findFirst.mockResolvedValue(null);

        await expect(deleteLicensePrerequisite("non-existent")).rejects.toThrow(
          "Prerequisite not found"
        );
      });
    });
  });

  describe("License Credit Rules", () => {
    describe("getLicenseCreditRules", () => {
      it("should return all active credit rules", async () => {
        mockPrisma.licenseCreditRule.findMany.mockResolvedValue([mockCreditRule]);

        const result = await getLicenseCreditRules();

        expect(result).toHaveLength(1);
        expect(mockPrisma.licenseCreditRule.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { deleted_at: null },
          })
        );
      });

      it("should include source and target class relations", async () => {
        mockPrisma.licenseCreditRule.findMany.mockResolvedValue([mockCreditRule]);

        await getLicenseCreditRules();

        expect(mockPrisma.licenseCreditRule.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            include: { source_class: true, target_class: true },
          })
        );
      });
    });

    describe("getLicenseCreditRuleById", () => {
      it("should return a single credit rule by ID", async () => {
        mockPrisma.licenseCreditRule.findFirst.mockResolvedValue(mockCreditRule);

        const result = await getLicenseCreditRuleById("rule-123");

        expect(result).toEqual(mockCreditRule);
      });

      it("should return null when credit rule not found", async () => {
        mockPrisma.licenseCreditRule.findFirst.mockResolvedValue(null);

        const result = await getLicenseCreditRuleById("non-existent");

        expect(result).toBeNull();
      });
    });

    describe("getCreditRulesForTransition", () => {
      it("should return credit rules for a specific class transition", async () => {
        mockPrisma.licenseCreditRule.findMany.mockResolvedValue([mockCreditRule]);

        const result = await getCreditRulesForTransition("class-A1", "class-A2");

        expect(result).toHaveLength(1);
        expect(mockPrisma.licenseCreditRule.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: {
              source_class_id: "class-A1",
              target_class_id: "class-A2",
              is_active: true,
              deleted_at: null,
            },
          })
        );
      });
    });

    describe("createLicenseCreditRule", () => {
      it("should create a new credit rule", async () => {
        mockPrisma.licenseCreditRule.findFirst.mockResolvedValue(null);
        mockPrisma.licenseCreditRule.create.mockResolvedValue(mockCreditRule);

        const result = await createLicenseCreditRule({
          source_class_id: "class-A1",
          target_class_id: "class-A2",
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
        });

        expect(result).toEqual(mockCreditRule);
      });

      it("should throw error when credit rule already exists", async () => {
        mockPrisma.licenseCreditRule.findFirst.mockResolvedValue(mockCreditRule);

        await expect(
          createLicenseCreditRule({
            source_class_id: "class-A1",
            target_class_id: "class-A2",
            training_type: TrainingHoursType.PRACTICAL,
            credit_type: CreditRuleType.WAIVE,
            credit_value: 0,
          })
        ).rejects.toThrow("Credit rule already exists");
      });

      it("should restore soft-deleted credit rule instead of creating new", async () => {
        const deletedRule = { ...mockCreditRule, deleted_at: new Date() };
        mockPrisma.licenseCreditRule.findFirst.mockResolvedValue(deletedRule);
        mockPrisma.licenseCreditRule.update.mockResolvedValue({
          ...mockCreditRule,
          is_active: true,
          deleted_at: null,
        });

        const result = await createLicenseCreditRule({
          source_class_id: "class-A1",
          target_class_id: "class-A2",
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
        });

        expect(result.deleted_at).toBeNull();
        expect(result.is_active).toBe(true);
      });
    });

    describe("updateLicenseCreditRule", () => {
      it("should update an existing credit rule", async () => {
        mockPrisma.licenseCreditRule.findFirst.mockResolvedValue(mockCreditRule);
        mockPrisma.licenseCreditRule.update.mockResolvedValue({
          ...mockCreditRule,
          credit_value: 5,
        });

        const result = await updateLicenseCreditRule("rule-123", { credit_value: 5 });

        expect(result.credit_value).toBe(5);
      });

      it("should throw error when credit rule not found", async () => {
        mockPrisma.licenseCreditRule.findFirst.mockResolvedValue(null);

        await expect(
          updateLicenseCreditRule("non-existent", { credit_value: 5 })
        ).rejects.toThrow("Credit rule not found");
      });
    });

    describe("deleteLicenseCreditRule", () => {
      it("should soft delete a credit rule", async () => {
        mockPrisma.licenseCreditRule.findFirst.mockResolvedValue(mockCreditRule);
        mockPrisma.licenseCreditRule.update.mockResolvedValue({
          ...mockCreditRule,
          deleted_at: new Date(),
          is_active: false,
        });

        const result = await deleteLicenseCreditRule("rule-123");

        expect(result.deleted_at).not.toBeNull();
        expect(result.is_active).toBe(false);
      });

      it("should throw error when credit rule not found", async () => {
        mockPrisma.licenseCreditRule.findFirst.mockResolvedValue(null);

        await expect(deleteLicenseCreditRule("non-existent")).rejects.toThrow(
          "Credit rule not found"
        );
      });
    });
  });

  describe("Bulk Operations", () => {
    describe("importDefaultGermanRules", () => {
      it("should import default German driving license rules", async () => {
        // Mock classes
        mockPrisma.class.findMany.mockResolvedValue([
          { id: "class-B", name: "B" },
          { id: "class-BE", name: "BE" },
          { id: "class-A1", name: "A1" },
          { id: "class-A2", name: "A2" },
          { id: "class-A", name: "A" },
          { id: "class-C", name: "C" },
          { id: "class-CE", name: "CE" },
          { id: "class-D", name: "D" },
          { id: "class-D1", name: "D1" },
        ]);

        // Mock creating prerequisites - simulate no existing rules
        mockPrisma.licensePrerequisite.findFirst.mockResolvedValue(null);
        mockPrisma.licensePrerequisite.create.mockResolvedValue(mockPrerequisite);

        // Mock creating credit rules - simulate no existing rules
        mockPrisma.licenseCreditRule.findFirst.mockResolvedValue(null);
        mockPrisma.licenseCreditRule.create.mockResolvedValue(mockCreditRule);

        const result = await importDefaultGermanRules();

        expect(result.prerequisitesCreated).toBeGreaterThan(0);
        expect(result.creditRulesCreated).toBeGreaterThan(0);
        expect(result.errors).toHaveLength(0);
      });

      it("should handle missing classes gracefully", async () => {
        // Mock only partial classes
        mockPrisma.class.findMany.mockResolvedValue([
          { id: "class-B", name: "B" },
          // Missing A1, A2, A etc.
        ]);

        const result = await importDefaultGermanRules();

        expect(result.errors.length).toBeGreaterThan(0);
      });

      it("should skip existing rules without error", async () => {
        mockPrisma.class.findMany.mockResolvedValue([
          { id: "class-B", name: "B" },
          { id: "class-A1", name: "A1" },
          { id: "class-A2", name: "A2" },
        ]);

        // Simulate existing rules (not deleted)
        mockPrisma.licensePrerequisite.findFirst.mockResolvedValue({
          ...mockPrerequisite,
          deleted_at: null,
        });
        mockPrisma.licenseCreditRule.findFirst.mockResolvedValue({
          ...mockCreditRule,
          deleted_at: null,
        });

        const result = await importDefaultGermanRules();

        // Should not throw, just skip
        expect(result.prerequisitesCreated).toBe(0);
        expect(result.creditRulesCreated).toBe(0);
      });
    });
  });

  describe("German Driving School Regulations (FeV)", () => {
    describe("BF17 Support", () => {
      it("should support BF17 flag in prerequisites", async () => {
        mockPrisma.licensePrerequisite.findFirst.mockResolvedValue(null);
        mockPrisma.licensePrerequisite.create.mockResolvedValue({
          ...mockPrerequisite,
          allows_bf17: true,
        });

        const result = await createLicensePrerequisite({
          target_class_id: "class-B",
          min_age: 17,
          exam_min_age: 17,
          allows_bf17: true,
        });

        expect(result.allows_bf17).toBe(true);
      });
    });

    describe("Minimum Holding Period", () => {
      it("should support min_months_held in credit rules", async () => {
        mockPrisma.licenseCreditRule.findFirst.mockResolvedValue(null);
        mockPrisma.licenseCreditRule.create.mockResolvedValue({
          ...mockCreditRule,
          min_months_held: 24, // 2 years
        });

        const result = await createLicenseCreditRule({
          source_class_id: "class-A1",
          target_class_id: "class-A2",
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
          min_months_held: 24,
        });

        expect(result.min_months_held).toBe(24);
      });
    });

    describe("Credit Rule Types", () => {
      it("should support WAIVE credit type (complete waiver)", async () => {
        mockPrisma.licenseCreditRule.findFirst.mockResolvedValue(null);
        mockPrisma.licenseCreditRule.create.mockResolvedValue({
          ...mockCreditRule,
          credit_type: CreditRuleType.WAIVE,
        });

        const result = await createLicenseCreditRule({
          source_class_id: "class-A1",
          target_class_id: "class-A2",
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
        });

        expect(result.credit_type).toBe(CreditRuleType.WAIVE);
      });

      it("should support REDUCE_HOURS credit type", async () => {
        mockPrisma.licenseCreditRule.findFirst.mockResolvedValue(null);
        mockPrisma.licenseCreditRule.create.mockResolvedValue({
          ...mockCreditRule,
          credit_type: CreditRuleType.REDUCE_HOURS,
          credit_value: 5,
        });

        const result = await createLicenseCreditRule({
          source_class_id: "class-B",
          target_class_id: "class-C",
          training_type: TrainingHoursType.SPECIAL_HIGHWAY,
          credit_type: CreditRuleType.REDUCE_HOURS,
          credit_value: 5,
        });

        expect(result.credit_type).toBe(CreditRuleType.REDUCE_HOURS);
        expect(result.credit_value).toBe(5);
      });

      it("should support REDUCE_PERCENT credit type", async () => {
        mockPrisma.licenseCreditRule.findFirst.mockResolvedValue(null);
        mockPrisma.licenseCreditRule.create.mockResolvedValue({
          ...mockCreditRule,
          credit_type: CreditRuleType.REDUCE_PERCENT,
          credit_value: 50,
        });

        const result = await createLicenseCreditRule({
          source_class_id: "class-B",
          target_class_id: "class-BE",
          training_type: TrainingHoursType.THEORY,
          credit_type: CreditRuleType.REDUCE_PERCENT,
          credit_value: 50,
        });

        expect(result.credit_type).toBe(CreditRuleType.REDUCE_PERCENT);
        expect(result.credit_value).toBe(50);
      });
    });
  });
});
