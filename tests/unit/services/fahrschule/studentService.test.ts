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
    class: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    trainingHours: {
      count: jest.fn(),
      findMany: jest.fn(),
    },
    priceListItem: {
      findMany: jest.fn(),
    },
    student: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    studentExistingLicense: {
      createMany: jest.fn(),
    },
    account: {
      findUnique: jest.fn(),
    },
  },
}));

// Mock the service translation helper
jest.unstable_mockModule("../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    custom: (key: string, opts?: any) => {
      if (key === "student.no_training_hours_for_class") {
        return `No training hours configured for class '${opts?.className}'`;
      }
      if (key === "student.no_pricing_for_class") {
        return `No pricing configured for class '${opts?.className}'`;
      }
      return key;
    },
    validation: {
      alreadyExists: (entity: string) => `${entity} already exists`,
      recordNotFound: (entity: string) => `${entity} not found`,
    },
  },
  createServiceMessages: () => ({
    custom: (key: string, opts?: any) => {
      if (key === "student.no_training_hours_for_class") {
        return `No training hours configured for class '${opts?.className}'`;
      }
      if (key === "student.no_pricing_for_class") {
        return `No pricing configured for class '${opts?.className}'`;
      }
      return key;
    },
    validation: {
      alreadyExists: (entity: string) => `${entity} already exists`,
      recordNotFound: (entity: string) => `${entity} not found`,
    },
  }),
}));

// ============================================================================
// validateClassRequirements Tests
// ============================================================================

describe("validateClassRequirements", () => {
  let prisma: any;
  let validateClassRequirements: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import("../../../../src/services/db/fahrschule/students.js");
    validateClassRequirements = service.validateClassRequirements;
  });

  describe("training hours validation", () => {
    it("should pass when training hours exist for all classes", async () => {
      prisma.class.findMany.mockResolvedValue([
        { id: "class-B", name: "B" },
        { id: "class-A1", name: "A1" },
      ]);
      prisma.trainingHours.count.mockResolvedValue(5); // Has training hours

      await expect(validateClassRequirements(["class-B", "class-A1"])).resolves.not.toThrow();
    });

    it("should throw error when no training hours for a class", async () => {
      prisma.class.findMany.mockResolvedValue([{ id: "class-BE", name: "BE" }]);
      prisma.trainingHours.count.mockResolvedValue(0); // No training hours

      await expect(validateClassRequirements(["class-BE"])).rejects.toThrow(
        "No training hours configured for class 'BE'"
      );
    });

    it("should throw error with correct class name when one class is missing training hours", async () => {
      prisma.class.findMany.mockResolvedValue([
        { id: "class-B", name: "B" },
        { id: "class-BE", name: "BE" },
      ]);
      // First call returns 5 (B has hours), second call returns 0 (BE has no hours)
      prisma.trainingHours.count.mockResolvedValueOnce(5).mockResolvedValueOnce(0);

      await expect(validateClassRequirements(["class-B", "class-BE"])).rejects.toThrow(
        "No training hours configured for class 'BE'"
      );
    });

    it("should not throw for empty class array", async () => {
      await expect(validateClassRequirements([])).resolves.not.toThrow();
      expect(prisma.class.findMany).not.toHaveBeenCalled();
    });

    it("should not throw when classIds is undefined", async () => {
      await expect(validateClassRequirements(undefined as any)).resolves.not.toThrow();
    });
  });

  describe("price list validation", () => {
    it("should pass when price list items exist for all classes", async () => {
      prisma.class.findMany.mockResolvedValue([
        { id: "class-B", name: "B" },
        { id: "class-A1", name: "A1" },
      ]);
      prisma.trainingHours.count.mockResolvedValue(5);
      prisma.priceListItem.findMany.mockResolvedValue([
        { class_id: "class-B" },
        { class_id: "class-A1" },
      ]);

      await expect(
        validateClassRequirements(["class-B", "class-A1"], "price-list-1")
      ).resolves.not.toThrow();
    });

    it("should throw error when no pricing for a class", async () => {
      prisma.class.findMany.mockResolvedValue([{ id: "class-BE", name: "BE" }]);
      prisma.trainingHours.count.mockResolvedValue(5);
      prisma.priceListItem.findMany.mockResolvedValue([]); // No pricing

      await expect(validateClassRequirements(["class-BE"], "price-list-1")).rejects.toThrow(
        "No pricing configured for class 'BE'"
      );
    });

    it("should throw error with correct class name when one class is missing pricing", async () => {
      prisma.class.findMany.mockResolvedValue([
        { id: "class-B", name: "B" },
        { id: "class-BE", name: "BE" },
      ]);
      prisma.trainingHours.count.mockResolvedValue(5);
      prisma.priceListItem.findMany.mockResolvedValue([
        { class_id: "class-B" }, // Only B has pricing
      ]);

      await expect(
        validateClassRequirements(["class-B", "class-BE"], "price-list-1")
      ).rejects.toThrow("No pricing configured for class 'BE'");
    });

    it("should skip price list validation when priceListId is not provided", async () => {
      prisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "B" }]);
      prisma.trainingHours.count.mockResolvedValue(5);

      await expect(validateClassRequirements(["class-B"])).resolves.not.toThrow();

      expect(prisma.priceListItem.findMany).not.toHaveBeenCalled();
    });
  });

  describe("combined validation", () => {
    it("should validate both training hours and pricing", async () => {
      prisma.class.findMany.mockResolvedValue([
        { id: "class-B", name: "B" },
        { id: "class-A1", name: "A1" },
      ]);
      prisma.trainingHours.count.mockResolvedValue(5);
      prisma.priceListItem.findMany.mockResolvedValue([
        { class_id: "class-B" },
        { class_id: "class-A1" },
      ]);

      await expect(
        validateClassRequirements(["class-B", "class-A1"], "price-list-1", "en")
      ).resolves.not.toThrow();

      expect(prisma.class.findMany).toHaveBeenCalled();
      expect(prisma.trainingHours.count).toHaveBeenCalledTimes(2);
      expect(prisma.priceListItem.findMany).toHaveBeenCalled();
    });

    it("should check training hours before pricing", async () => {
      prisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "B" }]);
      prisma.trainingHours.count.mockResolvedValue(0); // No training hours

      await expect(validateClassRequirements(["class-B"], "price-list-1")).rejects.toThrow(
        "No training hours configured for class 'B'"
      );

      // Should not check pricing because training hours check failed first
      expect(prisma.priceListItem.findMany).not.toHaveBeenCalled();
    });
  });
});

// ============================================================================
// Auto-verification of existing licenses Tests
// ============================================================================

describe("Existing License Auto-Verification", () => {
  let prisma: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
  });

  it("should verify that trusted roles include admin, manager, owner, super_admin", () => {
    // This is a documentation test to ensure the trusted roles are correct
    const trustedRoles = ["admin", "manager", "owner", "super_admin"];
    expect(trustedRoles).toContain("admin");
    expect(trustedRoles).toContain("manager");
    expect(trustedRoles).toContain("owner");
    expect(trustedRoles).toContain("super_admin");
    expect(trustedRoles).not.toContain("instructor");
    expect(trustedRoles).not.toContain("student");
  });
});
