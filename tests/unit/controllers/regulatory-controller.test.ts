/**
 * Unit tests for regulatoryController.ts
 * Tests controller handlers with mocked services.
 */

import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";

// Silence console output during tests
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

// Mock the regulatory validation service
const mockGetGrundstoffCompletionStatus = jest.fn();
const mockCheckTheoryExamEligibility = jest.fn();
const mockCheckPracticalExamEligibility = jest.fn();
const mockCheckB197SchaltkompetenzStatus = jest.fn();
const mockGetDClassRequirements = jest.fn();
const mockCheckTrainingCompletion = jest.fn();

jest.unstable_mockModule(
  "../../../src/services/db/fahrschule/regulatoryValidationService.js",
  () => ({
    __esModule: true,
    getGrundstoffCompletionStatus: mockGetGrundstoffCompletionStatus,
    checkTheoryExamEligibility: mockCheckTheoryExamEligibility,
    checkPracticalExamEligibility: mockCheckPracticalExamEligibility,
    checkB197SchaltkompetenzStatus: mockCheckB197SchaltkompetenzStatus,
    getDClassRequirements: mockGetDClassRequirements,
    checkTrainingCompletion: mockCheckTrainingCompletion,
  })
);

// Mock regulatory helpers
jest.unstable_mockModule("../../../src/utils/regulatory-helpers.js", () => ({
  __esModule: true,
  getAllIncludedClasses: jest.fn((className: string) => {
    const map: Record<string, string[]> = {
      B: ["AM", "L"],
      A: ["A2", "A1", "AM"],
    };
    return map[className] ?? [];
  }),
  getClassesIncluding: jest.fn((className: string) => {
    const map: Record<string, string[]> = {
      AM: ["B", "A", "A2", "A1"],
      L: ["B"],
    };
    return map[className] ?? [];
  }),
}));

// Mock response translation helper
jest.unstable_mockModule("../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({
    regulatory: {
      grundstoffStatusRetrieved: () => "Grundstoff status retrieved",
      theoryEligibilityRetrieved: () => "Theory eligibility retrieved",
      practicalEligibilityRetrieved: () => "Practical eligibility retrieved",
      regulatoryStatusRetrieved: () => "Regulatory status retrieved",
      classInclusionsRetrieved: () => "Class inclusions retrieved",
      b197StatusRetrieved: () => "B197 status retrieved",
      dClassRequirementsRetrieved: () => "D-class requirements retrieved",
      trainingCompletionRetrieved: () => "Training completion retrieved",
    },
  })),
}));

// Helper to create mock request/response
function createMockReqRes(params: Record<string, string> = {}) {
  const req = {
    params,
    headers: { "accept-language": "en" },
  } as any;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  } as any;

  const next = jest.fn();

  return { req, res, next };
}

describe("Regulatory Controller", () => {
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    controller = await import(
      "../../../src/controllers/fahrschule/regulatoryController.js"
    );
  });

  // ===========================================================================
  // getGrundstoffStatus
  // ===========================================================================

  describe("getGrundstoffStatus", () => {
    it("returns Grundstoff completion status", async () => {
      const mockData = {
        completedTopics: [1, 2, 3, 4, 5],
        completedCount: 5,
        requiredCount: 12,
        isComplete: false,
        missingTopics: [
          { topicNumber: 6, name: "Geschwindigkeit und Abstand" },
        ],
      };
      mockGetGrundstoffCompletionStatus.mockResolvedValue(mockData);

      const { req, res, next } = createMockReqRes({
        studentId: "student-1",
        classId: "class-1",
      });

      await controller.getGrundstoffStatus(req, res, next);

      expect(mockGetGrundstoffCompletionStatus).toHaveBeenCalledWith(
        "student-1",
        "class-1"
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockData,
        })
      );
    });

    it("passes errors to next", async () => {
      const error = new Error("DB error");
      mockGetGrundstoffCompletionStatus.mockRejectedValue(error);

      const { req, res, next } = createMockReqRes({
        studentId: "student-1",
        classId: "class-1",
      });

      await controller.getGrundstoffStatus(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ===========================================================================
  // getTheoryEligibility
  // ===========================================================================

  describe("getTheoryEligibility", () => {
    it("returns theory eligibility data", async () => {
      const mockData = {
        eligible: true,
        reasons: [],
        grundstoffComplete: true,
        zusatzstoffComplete: true,
        grundstoffProgress: { completed: 12, required: 12 },
        zusatzstoffProgress: { completed: 2, required: 2 },
      };
      mockCheckTheoryExamEligibility.mockResolvedValue(mockData);

      const { req, res, next } = createMockReqRes({
        studentId: "student-1",
        classId: "class-1",
      });

      await controller.getTheoryEligibility(req, res, next);

      expect(mockCheckTheoryExamEligibility).toHaveBeenCalledWith(
        "student-1",
        "class-1",
        "en"
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockData,
        })
      );
    });

    it("returns ineligible with reasons", async () => {
      const mockData = {
        eligible: false,
        reasons: ["Grundstoff incomplete: 8/12"],
        grundstoffComplete: false,
        zusatzstoffComplete: true,
        grundstoffProgress: { completed: 8, required: 12 },
        zusatzstoffProgress: { completed: 2, required: 2 },
      };
      mockCheckTheoryExamEligibility.mockResolvedValue(mockData);

      const { req, res, next } = createMockReqRes({
        studentId: "student-1",
        classId: "class-1",
      });

      await controller.getTheoryEligibility(req, res, next);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            eligible: false,
            reasons: expect.arrayContaining(["Grundstoff incomplete: 8/12"]),
          }),
        })
      );
    });
  });

  // ===========================================================================
  // getPracticalEligibility
  // ===========================================================================

  describe("getPracticalEligibility", () => {
    it("returns practical eligibility data", async () => {
      const mockData = {
        eligible: false,
        reasons: ["Practical hours incomplete"],
        theoryComplete: true,
        practicalComplete: false,
        specialDrivesComplete: false,
        progress: {
          PRACTICAL: { completed: 5, required: 12 },
          SPECIAL_HIGHWAY: { completed: 2, required: 4 },
        },
      };
      mockCheckPracticalExamEligibility.mockResolvedValue(mockData);

      const { req, res, next } = createMockReqRes({
        studentId: "student-1",
        classId: "class-1",
      });

      await controller.getPracticalEligibility(req, res, next);

      expect(mockCheckPracticalExamEligibility).toHaveBeenCalledWith(
        "student-1",
        "class-1",
        "en"
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: expect.objectContaining({
            eligible: false,
            progress: expect.any(Object),
          }),
        })
      );
    });
  });

  // ===========================================================================
  // getRegulatoryStatus
  // ===========================================================================

  describe("getRegulatoryStatus", () => {
    it("returns consolidated regulatory status", async () => {
      const grundstoffData = {
        completedTopics: [1, 2, 3],
        completedCount: 3,
        requiredCount: 12,
        isComplete: false,
        missingTopics: [],
      };
      const theoryData = {
        eligible: false,
        reasons: ["Grundstoff incomplete"],
        grundstoffComplete: false,
        zusatzstoffComplete: false,
        grundstoffProgress: { completed: 3, required: 12 },
        zusatzstoffProgress: { completed: 0, required: 2 },
      };
      const practicalData = {
        eligible: false,
        reasons: ["Theory incomplete"],
        theoryComplete: false,
        practicalComplete: false,
        specialDrivesComplete: false,
        progress: {},
      };

      mockGetGrundstoffCompletionStatus.mockResolvedValue(grundstoffData);
      mockCheckTheoryExamEligibility.mockResolvedValue(theoryData);
      mockCheckPracticalExamEligibility.mockResolvedValue(practicalData);

      const { req, res, next } = createMockReqRes({
        studentId: "student-1",
        classId: "class-1",
      });

      await controller.getRegulatoryStatus(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: {
            grundstoff: grundstoffData,
            theoryEligibility: theoryData,
            practicalEligibility: practicalData,
          },
        })
      );
    });

    it("calls all three service functions in parallel", async () => {
      mockGetGrundstoffCompletionStatus.mockResolvedValue({ isComplete: false });
      mockCheckTheoryExamEligibility.mockResolvedValue({ eligible: false });
      mockCheckPracticalExamEligibility.mockResolvedValue({ eligible: false });

      const { req, res, next } = createMockReqRes({
        studentId: "student-1",
        classId: "class-1",
      });

      await controller.getRegulatoryStatus(req, res, next);

      expect(mockGetGrundstoffCompletionStatus).toHaveBeenCalledTimes(1);
      expect(mockCheckTheoryExamEligibility).toHaveBeenCalledTimes(1);
      expect(mockCheckPracticalExamEligibility).toHaveBeenCalledTimes(1);
    });
  });

  // ===========================================================================
  // getClassInclusions
  // ===========================================================================

  describe("getClassInclusions", () => {
    it("returns inclusions for class B", async () => {
      const { req, res, next } = createMockReqRes({ className: "B" });

      await controller.getClassInclusions(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: {
            className: "B",
            includes: ["AM", "L"],
            includedBy: expect.any(Array),
          },
        })
      );
    });

    it("returns empty arrays for unknown class", async () => {
      const { req, res, next } = createMockReqRes({ className: "Z" });

      await controller.getClassInclusions(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            className: "Z",
            includes: [],
            includedBy: [],
          }),
        })
      );
    });
  });

  // ===========================================================================
  // getB197Status
  // ===========================================================================

  describe("getB197Status", () => {
    it("returns B197 Schaltkompetenz status", async () => {
      const mockData = {
        manualTransmissionComplete: false,
        competencyTestComplete: false,
        schaltkompetenzComplete: false,
        manualTransmissionProgress: { completed: 6, required: 10 },
        competencyTestProgress: { completed: 0, required: 1 },
        canTakeCompetencyTest: false,
        reasons: ["6 of 10 Schaltstunden completed"],
      };
      mockCheckB197SchaltkompetenzStatus.mockResolvedValue(mockData);

      const { req, res, next } = createMockReqRes({
        studentId: "student-1",
        classId: "class-b197",
      });

      await controller.getB197Status(req, res, next);

      expect(mockCheckB197SchaltkompetenzStatus).toHaveBeenCalledWith(
        "student-1",
        "class-b197",
        "en"
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockData,
        })
      );
    });

    it("passes errors to next", async () => {
      const error = new Error("DB error");
      mockCheckB197SchaltkompetenzStatus.mockRejectedValue(error);

      const { req, res, next } = createMockReqRes({
        studentId: "student-1",
        classId: "class-b197",
      });

      await controller.getB197Status(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ===========================================================================
  // getDClassDynamicRequirements
  // ===========================================================================

  describe("getDClassDynamicRequirements", () => {
    it("returns D-class requirements based on prerequisite", async () => {
      const mockData = {
        prerequisiteClass: "C",
        theory: { grundstoff: 6, zusatzstoff: 12 },
        specialDrives: { rural: 4, highway: 2, night: 2 },
      };
      mockGetDClassRequirements.mockResolvedValue(mockData);

      const { req, res, next } = createMockReqRes({
        studentId: "student-1",
        className: "D",
      });

      await controller.getDClassDynamicRequirements(req, res, next);

      expect(mockGetDClassRequirements).toHaveBeenCalledWith(
        "D",
        "student-1",
        "en"
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockData,
        })
      );
    });

    it("passes errors to next", async () => {
      const error = new Error("No prerequisite found");
      mockGetDClassRequirements.mockRejectedValue(error);

      const { req, res, next } = createMockReqRes({
        studentId: "student-1",
        className: "D",
      });

      await controller.getDClassDynamicRequirements(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ===========================================================================
  // getTrainingCompletion
  // ===========================================================================

  describe("getTrainingCompletion", () => {
    it("returns training completion status", async () => {
      const mockData = {
        allComplete: false,
        theoryComplete: true,
        practicalComplete: false,
        specialDrivesComplete: false,
        b197Complete: null,
        className: "B",
      };
      mockCheckTrainingCompletion.mockResolvedValue(mockData);

      const { req, res, next } = createMockReqRes({
        studentId: "student-1",
        classId: "class-1",
      });

      await controller.getTrainingCompletion(req, res, next);

      expect(mockCheckTrainingCompletion).toHaveBeenCalledWith(
        "student-1",
        "class-1"
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockData,
        })
      );
    });

    it("returns all complete when training is finished", async () => {
      const mockData = {
        allComplete: true,
        theoryComplete: true,
        practicalComplete: true,
        specialDrivesComplete: true,
        b197Complete: null,
        className: "B",
      };
      mockCheckTrainingCompletion.mockResolvedValue(mockData);

      const { req, res, next } = createMockReqRes({
        studentId: "student-1",
        classId: "class-1",
      });

      await controller.getTrainingCompletion(req, res, next);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            allComplete: true,
          }),
        })
      );
    });

    it("passes errors to next", async () => {
      const error = new Error("DB error");
      mockCheckTrainingCompletion.mockRejectedValue(error);

      const { req, res, next } = createMockReqRes({
        studentId: "student-1",
        classId: "class-1",
      });

      await controller.getTrainingCompletion(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
