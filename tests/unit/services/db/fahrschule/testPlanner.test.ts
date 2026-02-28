/**
 * Test Planner Service Unit Tests
 *
 * Tests driving test/exam planning management:
 * - getAllTestPlans - Get all test plans
 * - getTestPlan - Get single test plan by ID
 * - createTestPlan - Create new test plan
 * - updateTestPlan - Update test plan
 * - deleteTestPlans - Soft delete test plans
 * - checkTestPlanExist - Check if test plan exists
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  testPlanner: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
  student: {
    findMany: jest.fn(),
  },
  trainingAppointment: {
    findMany: jest.fn(),
  },
  class: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
  },
  tuv: {
    findUnique: jest.fn(),
  },
  branch: {
    findMany: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  serviceMessages: {
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
      idsRequired: (entity: string) => `${entity} IDs are required`,
    },
    general: {
      prismaError: () => "A database error occurred",
    },
  },
}));

// Mock checkClassExist from classes service
const mockCheckClassExist = jest.fn();
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/classes.js", () => ({
  checkClassExist: mockCheckClassExist,
}));

// Mock checkTuvExist from tuvs service
const mockCheckTuvExist = jest.fn();
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/tuvs.js", () => ({
  checkTuvExist: mockCheckTuvExist,
}));

// Mock generateUniqueAlphanumericID from auxFunctions
const mockGenerateUniqueAlphanumericID = jest.fn();
jest.unstable_mockModule("../../../../../src/services/db/auxFunctions.js", () => ({
  generateUniqueAlphanumericID: mockGenerateUniqueAlphanumericID,
}));

describe("TestPlannerService", () => {
  let testPlannerService: any;

  const mockTuv = {
    id: "tuv-1",
    name: "TÜV NORD",
    address: "Hamburg",
    deleted_at: null,
  };

  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
  };

  const mockClass = {
    id: "class-1",
    name: "Klasse B",
    is_active: true,
    deleted_at: null,
  };

  const mockAppointment = {
    id: "appointment-1",
    date: new Date("2024-03-15"),
  };

  const mockTestPlan = {
    id: "test-plan-1",
    type: "PRACTICAL",
    date: new Date("2024-03-20"),
    status: "Geplant",
    seats_available: 5,
    seats_booked: 2,
    notes: "Test notes",
    deleted_at: null,
    test_center: mockTuv,
    students: [mockStudent],
    appointment_info: [mockAppointment],
    classes: [mockClass],
  };

  beforeAll(async () => {
    testPlannerService = await import(
      "../../../../../src/services/db/fahrschule/testPlanner.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockCheckClassExist.mockResolvedValue(true);
    mockCheckTuvExist.mockResolvedValue(true);
    mockGenerateUniqueAlphanumericID.mockReturnValue("new-test-plan-id");
  });

  // ===========================================================================
  // getAllTestPlans Tests
  // ===========================================================================
  describe("getAllTestPlans", () => {
    it("should return all test plans with relations", async () => {
      const mockTestPlans = [
        mockTestPlan,
        { ...mockTestPlan, id: "test-plan-2", type: "THEORY" },
      ];

      mockPrisma.testPlanner.findMany.mockResolvedValue(mockTestPlans);

      const result = await testPlannerService.getAllTestPlans();

      expect(result).toHaveLength(2);
      expect(mockPrisma.testPlanner.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: {
          test_center: true,
          students: true,
          appointment_info: true,
          classes: { where: { deleted_at: null }, orderBy: { name: "asc" } },
          branches: { where: { deleted_at: null } },
        },
        orderBy: { date: "desc" },
      });
    });

    it("should return empty array when no test plans exist", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([]);

      const result = await testPlannerService.getAllTestPlans();

      expect(result).toEqual([]);
    });

    it("should not include soft-deleted test plans", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);

      await testPlannerService.getAllTestPlans();

      expect(mockPrisma.testPlanner.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { deleted_at: null },
        })
      );
    });

    it("should order test plans by date descending", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);

      await testPlannerService.getAllTestPlans();

      expect(mockPrisma.testPlanner.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { date: "desc" },
        })
      );
    });

    it("should only include non-deleted classes", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);

      await testPlannerService.getAllTestPlans();

      expect(mockPrisma.testPlanner.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            classes: { where: { deleted_at: null }, orderBy: { name: "asc" } },
          }),
        })
      );
    });
  });

  // ===========================================================================
  // getTestPlan Tests
  // ===========================================================================
  describe("getTestPlan", () => {
    it("should return a single test plan by ID", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]); // For checkTestPlanExist
      mockPrisma.testPlanner.findUnique.mockResolvedValue(mockTestPlan);

      const result = await testPlannerService.getTestPlan("test-plan-1");

      expect(result).toEqual(mockTestPlan);
    });

    it("should throw NotFoundError when test plan does not exist", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([]); // For checkTestPlanExist

      await expect(testPlannerService.getTestPlan("non-existent")).rejects.toThrow(/not found/i);
    });

    it("should include all relations", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);
      mockPrisma.testPlanner.findUnique.mockResolvedValue(mockTestPlan);

      await testPlannerService.getTestPlan("test-plan-1");

      expect(mockPrisma.testPlanner.findUnique).toHaveBeenCalledWith({
        where: { id: "test-plan-1", deleted_at: null },
        include: {
          test_center: true,
          students: true,
          appointment_info: true,
          classes: { where: { deleted_at: null }, orderBy: { name: "asc" } },
          branches: { where: { deleted_at: null } },
        },
      });
    });
  });

  // ===========================================================================
  // createTestPlan Tests
  // ===========================================================================
  describe("createTestPlan", () => {
    const validCreateData = {
      type: "PRACTICAL" as any,
      test_center: "tuv-1",
      date: "2024-03-20",
      classes: ["class-1"],
      seats_available: 5,
    };

    it("should create a new test plan successfully", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([]); // For checkTestPlanExist
      mockPrisma.testPlanner.create.mockResolvedValue(mockTestPlan);

      const result = await testPlannerService.createTestPlan(validCreateData);

      expect(result).toEqual(mockTestPlan);
      expect(mockPrisma.testPlanner.create).toHaveBeenCalled();
    });

    it("should validate class IDs exist", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([]);
      mockPrisma.testPlanner.create.mockResolvedValue(mockTestPlan);

      await testPlannerService.createTestPlan(validCreateData);

      // checkClassExist is called via Promise.all(data.classes.map(checkClassExist))
      // which passes additional arguments from map
      expect(mockCheckClassExist).toHaveBeenCalled();
      expect(mockCheckClassExist.mock.calls[0][0]).toBe("class-1");
    });

    it("should throw NotFoundError when test center does not exist", async () => {
      mockCheckTuvExist.mockResolvedValue(false);

      await expect(testPlannerService.createTestPlan(validCreateData)).rejects.toThrow(
        /Test center not found/i
      );
    });

    it("should generate unique ID for new test plan", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([]); // First call returns empty (ID not exists)
      mockPrisma.testPlanner.create.mockResolvedValue(mockTestPlan);

      await testPlannerService.createTestPlan(validCreateData);

      expect(mockGenerateUniqueAlphanumericID).toHaveBeenCalledWith(20);
    });

    it("should regenerate ID if already exists", async () => {
      mockPrisma.testPlanner.findMany
        .mockResolvedValueOnce([mockTestPlan]) // First ID exists
        .mockResolvedValueOnce([]); // Second ID doesn't exist
      mockPrisma.testPlanner.create.mockResolvedValue(mockTestPlan);

      await testPlannerService.createTestPlan(validCreateData);

      expect(mockGenerateUniqueAlphanumericID).toHaveBeenCalledTimes(2);
    });

    it("should connect test center when provided", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([]);
      mockPrisma.testPlanner.create.mockResolvedValue(mockTestPlan);

      await testPlannerService.createTestPlan(validCreateData);

      expect(mockPrisma.testPlanner.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            test_center: { connect: { id: "tuv-1" } },
          }),
        })
      );
    });

    it("should connect classes when provided", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([]);
      mockPrisma.testPlanner.create.mockResolvedValue(mockTestPlan);

      await testPlannerService.createTestPlan(validCreateData);

      expect(mockPrisma.testPlanner.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            classes: { connect: [{ id: "class-1" }] },
          }),
        })
      );
    });

    it("should create test plan without test center", async () => {
      const dataWithoutTestCenter = {
        ...validCreateData,
        test_center: undefined,
      };

      mockPrisma.testPlanner.findMany.mockResolvedValue([]);
      mockPrisma.testPlanner.create.mockResolvedValue({
        ...mockTestPlan,
        test_center: null,
      });

      const result = await testPlannerService.createTestPlan(dataWithoutTestCenter);

      expect(result).toBeDefined();
    });

    it("should create test plan with multiple classes", async () => {
      const dataWithMultipleClasses = {
        ...validCreateData,
        classes: ["class-1", "class-2", "class-3"],
      };

      mockPrisma.testPlanner.findMany.mockResolvedValue([]);
      mockPrisma.testPlanner.create.mockResolvedValue(mockTestPlan);

      await testPlannerService.createTestPlan(dataWithMultipleClasses);

      expect(mockCheckClassExist).toHaveBeenCalledTimes(3);
    });

    it("should include all relations in returned result", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([]);
      mockPrisma.testPlanner.create.mockResolvedValue(mockTestPlan);

      await testPlannerService.createTestPlan(validCreateData);

      expect(mockPrisma.testPlanner.create).toHaveBeenCalledWith(
        expect.objectContaining({
          include: {
            students: true,
            appointment_info: true,
            test_center: true,
            classes: { where: { deleted_at: null }, orderBy: { name: "asc" } },
            branches: { where: { deleted_at: null } },
          },
        })
      );
    });

    it("should create test plan with optional notes", async () => {
      const dataWithNotes = {
        ...validCreateData,
        notes: "Special instructions for this test",
      };

      mockPrisma.testPlanner.findMany.mockResolvedValue([]);
      mockPrisma.testPlanner.create.mockResolvedValue({
        ...mockTestPlan,
        notes: "Special instructions for this test",
      });

      const result = await testPlannerService.createTestPlan(dataWithNotes);

      expect(result.notes).toBe("Special instructions for this test");
    });

    it("should create test plan with optional status", async () => {
      const dataWithStatus = {
        ...validCreateData,
        status: "Geplant" as any,
      };

      mockPrisma.testPlanner.findMany.mockResolvedValue([]);
      mockPrisma.testPlanner.create.mockResolvedValue(mockTestPlan);

      await testPlannerService.createTestPlan(dataWithStatus);

      expect(mockPrisma.testPlanner.create).toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // updateTestPlan Tests
  // ===========================================================================
  describe("updateTestPlan", () => {
    const validUpdateData = {
      type: "THEORY",
      seats_available: 10,
      classes: ["class-1"],
    };

    it("should update test plan successfully", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]); // For checkTestPlanExist
      mockPrisma.testPlanner.update.mockResolvedValue({
        ...mockTestPlan,
        ...validUpdateData,
      });

      const result = await testPlannerService.updateTestPlan("test-plan-1", validUpdateData);

      expect(result.seats_available).toBe(10);
    });

    it("should throw NotFoundError when test plan does not exist", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([]); // For checkTestPlanExist

      await expect(
        testPlannerService.updateTestPlan("non-existent", validUpdateData)
      ).rejects.toThrow(/not found/i);
    });

    it("should validate class IDs when updating classes", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);
      mockPrisma.testPlanner.update.mockResolvedValue(mockTestPlan);

      await testPlannerService.updateTestPlan("test-plan-1", {
        classes: ["class-1", "class-2"],
      });

      expect(mockCheckClassExist).toHaveBeenCalledTimes(2);
    });

    it("should throw NotFoundError when test center does not exist", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);
      mockCheckTuvExist.mockResolvedValue(false);

      await expect(
        testPlannerService.updateTestPlan("test-plan-1", {
          test_center: "invalid-tuv",
          classes: [],
        })
      ).rejects.toThrow(/Test center not found/i);
    });

    it("should validate student IDs when updating students", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);
      mockPrisma.student.findMany.mockResolvedValue([{ id: "student-1" }, { id: "student-2" }]);
      mockPrisma.testPlanner.update.mockResolvedValue(mockTestPlan);

      await testPlannerService.updateTestPlan("test-plan-1", {
        students: ["student-1", "student-2"],
        classes: [],
      });

      expect(mockPrisma.student.findMany).toHaveBeenCalledWith({
        where: { id: { in: ["student-1", "student-2"] } },
        select: { id: true },
      });
    });

    it("should throw NotFoundError when some student IDs are invalid", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);
      mockPrisma.student.findMany.mockResolvedValue([{ id: "student-1" }]); // Only one exists

      await expect(
        testPlannerService.updateTestPlan("test-plan-1", {
          students: ["student-1", "invalid-student"],
          classes: [],
        })
      ).rejects.toThrow(/Invalid student ids/i);
    });

    it("should validate appointment IDs when updating appointment_info", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([{ id: "appointment-1" }]);
      mockPrisma.testPlanner.update.mockResolvedValue(mockTestPlan);

      await testPlannerService.updateTestPlan("test-plan-1", {
        appointment_info: ["appointment-1"],
        classes: [],
      });

      expect(mockPrisma.trainingAppointment.findMany).toHaveBeenCalledWith({
        where: { id: { in: ["appointment-1"] } },
        select: { id: true },
      });
    });

    it("should throw NotFoundError when some appointment IDs are invalid", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([{ id: "appointment-1" }]);

      await expect(
        testPlannerService.updateTestPlan("test-plan-1", {
          appointment_info: ["appointment-1", "invalid-appointment"],
          classes: [],
        })
      ).rejects.toThrow(/Invalid appointment ids/i);
    });

    it("should connect test center when updating", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);
      mockPrisma.testPlanner.update.mockResolvedValue(mockTestPlan);

      await testPlannerService.updateTestPlan("test-plan-1", {
        test_center: "tuv-2",
        classes: [],
      });

      expect(mockPrisma.testPlanner.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            test_center: { connect: { id: "tuv-2" } },
          }),
        })
      );
    });

    it("should set classes when updating", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);
      mockPrisma.testPlanner.update.mockResolvedValue(mockTestPlan);

      await testPlannerService.updateTestPlan("test-plan-1", {
        classes: ["class-1", "class-2"],
      });

      expect(mockPrisma.testPlanner.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            classes: { set: [{ id: "class-1" }, { id: "class-2" }] },
          }),
        })
      );
    });

    it("should connect students when updating", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);
      mockPrisma.student.findMany.mockResolvedValue([{ id: "student-1" }]);
      mockPrisma.testPlanner.update.mockResolvedValue(mockTestPlan);

      await testPlannerService.updateTestPlan("test-plan-1", {
        students: ["student-1"],
        classes: [],
      });

      expect(mockPrisma.testPlanner.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            students: { connect: [{ id: "student-1" }] },
          }),
        })
      );
    });

    it("should connect appointments when updating", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);
      mockPrisma.trainingAppointment.findMany.mockResolvedValue([{ id: "appointment-1" }]);
      mockPrisma.testPlanner.update.mockResolvedValue(mockTestPlan);

      await testPlannerService.updateTestPlan("test-plan-1", {
        appointment_info: ["appointment-1"],
        classes: [],
      });

      expect(mockPrisma.testPlanner.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            appointment_info: { connect: [{ id: "appointment-1" }] },
          }),
        })
      );
    });

    it("should parse seats_available from string if needed", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);
      mockPrisma.testPlanner.update.mockResolvedValue(mockTestPlan);

      await testPlannerService.updateTestPlan("test-plan-1", {
        seats_available: "15" as any,
        classes: [],
      });

      expect(mockPrisma.testPlanner.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            seats_available: 15,
          }),
        })
      );
    });

    it("should include all relations in returned result", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);
      mockPrisma.testPlanner.update.mockResolvedValue(mockTestPlan);

      await testPlannerService.updateTestPlan("test-plan-1", validUpdateData);

      expect(mockPrisma.testPlanner.update).toHaveBeenCalledWith(
        expect.objectContaining({
          include: {
            students: true,
            appointment_info: true,
            test_center: true,
            classes: { where: { deleted_at: null }, orderBy: { name: "asc" } },
            branches: { where: { deleted_at: null } },
          },
        })
      );
    });
  });

  // ===========================================================================
  // deleteTestPlans Tests
  // ===========================================================================
  describe("deleteTestPlans", () => {
    it("should soft delete test plans successfully", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([
        { id: "test-plan-1" },
        { id: "test-plan-2" },
      ]);
      mockPrisma.testPlanner.updateMany.mockResolvedValue({ count: 2 });

      const result = await testPlannerService.deleteTestPlans(["test-plan-1", "test-plan-2"]);

      expect(result).toEqual({ count: 2 });
    });

    it("should throw BadRequestError when ids is not provided", async () => {
      await expect(testPlannerService.deleteTestPlans(null)).rejects.toThrow(/required/i);
    });

    it("should throw BadRequestError when ids is undefined", async () => {
      await expect(testPlannerService.deleteTestPlans(undefined)).rejects.toThrow(/required/i);
    });

    it("should throw BadRequestError when ids is empty array", async () => {
      await expect(testPlannerService.deleteTestPlans([])).rejects.toThrow(/required/i);
    });

    it("should throw BadRequestError when ids is not an array", async () => {
      await expect(testPlannerService.deleteTestPlans("test-plan-1" as any)).rejects.toThrow(
        /required/i
      );
    });

    it("should throw NotFoundError when some IDs do not exist", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([{ id: "test-plan-1" }]);

      await expect(
        testPlannerService.deleteTestPlans(["test-plan-1", "non-existent"])
      ).rejects.toThrow(/Invalid test ids/i);
    });

    it("should throw NotFoundError when all IDs do not exist", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([]);

      await expect(
        testPlannerService.deleteTestPlans(["non-existent-1", "non-existent-2"])
      ).rejects.toThrow(/Invalid test ids/i);
    });

    it("should set deleted_at timestamp for soft delete", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([{ id: "test-plan-1" }]);
      mockPrisma.testPlanner.updateMany.mockResolvedValue({ count: 1 });

      await testPlannerService.deleteTestPlans(["test-plan-1"]);

      expect(mockPrisma.testPlanner.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["test-plan-1"] } },
        data: expect.objectContaining({
          deleted_at: expect.any(Date),
        }),
      });
    });

    it("should return batch payload with count", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([
        { id: "test-plan-1" },
        { id: "test-plan-2" },
        { id: "test-plan-3" },
      ]);
      mockPrisma.testPlanner.updateMany.mockResolvedValue({ count: 3 });

      const result = await testPlannerService.deleteTestPlans([
        "test-plan-1",
        "test-plan-2",
        "test-plan-3",
      ]);

      expect(result.count).toBe(3);
    });
  });

  // ===========================================================================
  // checkTestPlanExist Tests
  // ===========================================================================
  describe("checkTestPlanExist", () => {
    it("should return true when test plan exists", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);

      const result = await testPlannerService.checkTestPlanExist("test-plan-1");

      expect(result).toBe(true);
    });

    it("should return false when test plan does not exist", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([]);

      const result = await testPlannerService.checkTestPlanExist("non-existent");

      expect(result).toBe(false);
    });

    it("should search by ID using OR clause", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);

      await testPlannerService.checkTestPlanExist("test-plan-1");

      expect(mockPrisma.testPlanner.findMany).toHaveBeenCalledWith({
        where: {
          OR: [{ id: "test-plan-1" }],
        },
      });
    });

    it("should throw Error on database error", async () => {
      mockPrisma.testPlanner.findMany.mockRejectedValue(new Error("Database connection failed"));

      await expect(testPlannerService.checkTestPlanExist("test-plan-1")).rejects.toThrow(
        /database error/i
      );
    });

    it("should handle multiple records found", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([
        mockTestPlan,
        { ...mockTestPlan, id: "test-plan-duplicate" },
      ]);

      const result = await testPlannerService.checkTestPlanExist("test-plan-1");

      expect(result).toBe(true);
    });
  });

  // ===========================================================================
  // Edge Cases and Integration Scenarios
  // ===========================================================================
  describe("Edge Cases", () => {
    it("should handle empty classes array in create", async () => {
      const dataWithEmptyClasses = {
        type: "PRACTICAL" as any,
        test_center: "tuv-1",
        date: "2024-03-20",
        classes: [],
        seats_available: 5,
      };

      mockPrisma.testPlanner.findMany.mockResolvedValue([]);
      mockPrisma.testPlanner.create.mockResolvedValue({
        ...mockTestPlan,
        classes: [],
      });

      const result = await testPlannerService.createTestPlan(dataWithEmptyClasses);

      expect(result).toBeDefined();
      expect(mockCheckClassExist).not.toHaveBeenCalled();
    });

    it("should handle empty classes array in update", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);
      mockPrisma.testPlanner.update.mockResolvedValue(mockTestPlan);

      await testPlannerService.updateTestPlan("test-plan-1", {
        notes: "Updated notes",
        classes: [],
      });

      expect(mockCheckClassExist).not.toHaveBeenCalled();
    });

    it("should handle undefined optional fields in update", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);
      mockPrisma.testPlanner.update.mockResolvedValue(mockTestPlan);

      await testPlannerService.updateTestPlan("test-plan-1", {
        students: undefined,
        appointment_info: undefined,
        test_center: undefined,
        classes: [],
      });

      // Should not attempt to validate undefined arrays
      expect(mockPrisma.student.findMany).not.toHaveBeenCalled();
      expect(mockPrisma.trainingAppointment.findMany).not.toHaveBeenCalled();
      expect(mockCheckTuvExist).not.toHaveBeenCalled();
    });

    it("should handle numeric seats_available in update", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);
      mockPrisma.testPlanner.update.mockResolvedValue(mockTestPlan);

      await testPlannerService.updateTestPlan("test-plan-1", {
        seats_available: 20,
        classes: [],
      });

      expect(mockPrisma.testPlanner.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            seats_available: 20,
          }),
        })
      );
    });
  });

  // ===========================================================================
  // UpdateTestPlanBody Type Validation Tests
  // ===========================================================================
  describe("UpdateTestPlanBody Type Handling", () => {
    it("should handle type field update", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);
      mockPrisma.testPlanner.update.mockResolvedValue({
        ...mockTestPlan,
        type: "THEORY",
      });

      const result = await testPlannerService.updateTestPlan("test-plan-1", {
        type: "THEORY",
        classes: [],
      });

      expect(result.type).toBe("THEORY");
    });

    it("should handle date field update", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);
      mockPrisma.testPlanner.update.mockResolvedValue({
        ...mockTestPlan,
        date: "2024-04-01",
      });

      await testPlannerService.updateTestPlan("test-plan-1", {
        date: "2024-04-01",
        classes: [],
      });

      expect(mockPrisma.testPlanner.update).toHaveBeenCalled();
    });

    it("should handle status field update", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);
      mockPrisma.testPlanner.update.mockResolvedValue({
        ...mockTestPlan,
        status: "Abgeschlossen",
      });

      const result = await testPlannerService.updateTestPlan("test-plan-1", {
        status: "Abgeschlossen",
        classes: [],
      });

      expect(result.status).toBe("Abgeschlossen");
    });

    it("should handle archived_at field update", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);
      mockPrisma.testPlanner.update.mockResolvedValue(mockTestPlan);

      await testPlannerService.updateTestPlan("test-plan-1", {
        archived_at: "2024-03-15",
        classes: [],
      });

      expect(mockPrisma.testPlanner.update).toHaveBeenCalled();
    });

    it("should handle deleted_at field update (for soft undelete)", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);
      mockPrisma.testPlanner.update.mockResolvedValue(mockTestPlan);

      await testPlannerService.updateTestPlan("test-plan-1", {
        deleted_at: undefined as any,
        classes: [],
      });

      expect(mockPrisma.testPlanner.update).toHaveBeenCalled();
    });

    it("should handle notes field update", async () => {
      mockPrisma.testPlanner.findMany.mockResolvedValue([mockTestPlan]);
      mockPrisma.testPlanner.update.mockResolvedValue({
        ...mockTestPlan,
        notes: "New notes",
      });

      const result = await testPlannerService.updateTestPlan("test-plan-1", {
        notes: "New notes",
        classes: [],
      });

      expect(result.notes).toBe("New notes");
    });
  });
});
