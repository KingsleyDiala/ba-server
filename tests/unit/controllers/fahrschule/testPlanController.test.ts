import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import type { Request, Response, NextFunction } from "express";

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

// Mock prisma client first - before any other imports
const mockFindMany = jest.fn() as jest.Mock<any>;
const mockFindUnique = jest.fn() as jest.Mock<any>;

jest.unstable_mockModule("@prisma/client", () => ({
  __esModule: true,
  PrismaClient: jest.fn().mockImplementation(() => ({
    testPlanner: {
      findMany: mockFindMany,
      fields: { seats_available: "seats_available" },
    },
    student: {
      findUnique: mockFindUnique,
    },
  })),
  Prisma: {},
  // Mock all required enums
  TrainingHoursType: {
    THEORY: "THEORY",
    PRACTICAL: "PRACTICAL",
    SIMULATOR: "SIMULATOR",
    SPECIAL_HIGHWAY: "SPECIAL_HIGHWAY",
    SPECIAL_RURAL: "SPECIAL_RURAL",
    SPECIAL_NIGHT: "SPECIAL_NIGHT",
  },
  CreditRuleType: {
    REDUCTION: "REDUCTION",
    EXEMPTION: "EXEMPTION",
  },
  StudentDocumentType: {
    FIRST_AID_CERTIFICATE: "FIRST_AID_CERTIFICATE",
    EYE_TEST: "EYE_TEST",
    ID_DOCUMENT: "ID_DOCUMENT",
    BIOMETRIC_PHOTO: "BIOMETRIC_PHOTO",
    OTHER: "OTHER",
  },
  DocumentVerificationStatus: {
    PENDING: "PENDING",
    VERIFIED: "VERIFIED",
    REJECTED: "REJECTED",
  },
}));

// Mock the test planner service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/testPlanner.js", () => ({
  __esModule: true,
  getAllTestPlans: jest.fn() as jest.Mock<any>,
  getTestPlan: jest.fn() as jest.Mock<any>,
  createTestPlan: jest.fn() as jest.Mock<any>,
  updateTestPlan: jest.fn() as jest.Mock<any>,
  deleteTestPlans: jest.fn() as jest.Mock<any>,
  checkTestPlanExist: jest.fn() as jest.Mock<any>,
}));

// Mock students service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/students.js", () => ({
  __esModule: true,
  checkStudentExist: jest.fn() as jest.Mock<any>,
}));

// Mock license validation service
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/licenseValidationService.js",
  () => ({
    __esModule: true,
    checkExamEligibility: jest.fn() as jest.Mock<any>,
    licenseValidationService: {
      checkExamEligibility: jest.fn() as jest.Mock<any>,
    },
  })
);
// Mock the translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn().mockReturnValue("de"),
  createResponseMessages: jest.fn().mockReturnValue({
    testPlan: {
      retrieved: () => "Test plan retrieved",
      testPlansRetrieved: () => "Test plans retrieved",
      availablePlansRetrieved: () => "Available plans retrieved",
      created: () => "Test plan created",
      updated: () => "Test plan updated",
      deleted: () => "Test plan deleted",
      testPlansDeleted: () => "Test plans deleted",
    },
    student: {
      notFound: () => "Student not found",
    },
    general: {
      operationCompleted: () => "Operation completed",
      dataSaved: () => "Data saved",
      dataDeleted: () => "Data deleted",
      recordDeleted: () => "Record deleted",
      recordsDeleted: () => "Records deleted",
    },
    error: {
      general: (key: string) => `Error: ${key}`,
    },
  }),
}));

// Helper to create mock request/response
function createMockReqRes() {
  const req = {
    params: {},
    body: {},
    query: {},
    account: { id: "admin-1" },
    headers: {},
  } as unknown as Request;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    send: jest.fn().mockReturnThis(),
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

// ============================================================================
// Test Plan Controller Tests
// ============================================================================

describe("TestPlanController", () => {
  let service: any;
  let studentService: any;
  let licenseValidationService: any;
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    service = await import("../../../../src/services/db/fahrschule/testPlanner.js");
    studentService = await import("../../../../src/services/db/fahrschule/students.js");
    licenseValidationService = await import(
      "../../../../src/services/db/fahrschule/licenseValidationService.js"
    );
    controller = await import("../../../../src/controllers/fahrschule/testPlanController.js");
  });

  // ==========================================================================
  // getTestPlans
  // ==========================================================================

  describe("getTestPlans", () => {
    it("should return 200 with all test plans", async () => {
      const { req, res, next } = createMockReqRes();

      const mockPlans = [
        {
          id: "plan-1",
          type: "Theory",
          date: "2025-06-01",
          status: "Scheduled",
          seats_available: 10,
          seats_booked: 3,
          deleted_at: null,
        },
        {
          id: "plan-2",
          type: "Practice",
          date: "2025-06-05",
          status: "Scheduled",
          seats_available: 5,
          seats_booked: 2,
          deleted_at: null,
        },
      ];
      (service.getAllTestPlans as jest.Mock<any>).mockResolvedValue(mockPlans);

      // Need to ensure the promise resolves before checking
      const promise = controller.getTestPlans(req, res, next);
      await promise;

      expect(service.getAllTestPlans).toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockPlans,
        })
      );
    });

    it("should return empty array when no test plans exist", async () => {
      const { req, res, next } = createMockReqRes();

      (service.getAllTestPlans as jest.Mock<any>).mockResolvedValue([]);

      await controller.getTestPlans(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: [],
        })
      );
    });

    it("should call next with error on service failure", async () => {
      const { req, res, next } = createMockReqRes();

      const error = new Error("Database error");
      (service.getAllTestPlans as jest.Mock<any>).mockRejectedValue(error);

      await controller.getTestPlans(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // getTestPlan
  // ==========================================================================

  describe("getTestPlan", () => {
    it("should return 200 with a single test plan when found", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "plan-1" };

      const mockPlan = {
        id: "plan-1",
        type: "Theory",
        date: "2025-06-01",
        status: "Scheduled",
        seats_available: 10,
        seats_booked: 3,
        test_center: { id: "tuv-1", name: "TÜV Berlin" },
        students: [],
        classes: [],
      };
      (service.getTestPlan as jest.Mock<any>).mockResolvedValue(mockPlan);

      await controller.getTestPlan(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockPlan,
        })
      );
    });

    it("should call next with error when id is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = {};

      await controller.getTestPlan(req, res, next);

      expect(next).toHaveBeenCalled();
    });

    it("should call next with error when test plan not found", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "non-existent" };

      const error = new Error("Not found");
      (service.getTestPlan as jest.Mock<any>).mockRejectedValue(error);

      await controller.getTestPlan(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // registerTestPlan
  // ==========================================================================

  describe("registerTestPlan", () => {
    it("should return 201 when test plan is created successfully", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = {
        type: "Theory",
        test_center: "tuv-1",
        date: "2025-06-01",
        classes: ["class-B"],
        seats_available: 10,
      };

      const mockCreatedPlan = {
        id: "new-plan-1",
        type: "Theory",
        test_center: { id: "tuv-1", name: "TÜV Berlin" },
        date: "2025-06-01",
        classes: [{ id: "class-B", name: "B" }],
        seats_available: 10,
        seats_booked: 0,
        students: [],
        appointment_info: [],
      };
      (service.createTestPlan as jest.Mock<any>).mockResolvedValue(mockCreatedPlan);

      await controller.registerTestPlan(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockCreatedPlan,
        })
      );
    });

    it("should call next with error when test center not found", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = {
        type: "Theory",
        test_center: "invalid-tuv",
        date: "2025-06-01",
        classes: ["class-B"],
        seats_available: 10,
      };

      const error = new Error("Test center not found!");
      (service.createTestPlan as jest.Mock<any>).mockRejectedValue(error);

      await controller.registerTestPlan(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should call next with error when class not found", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = {
        type: "Theory",
        test_center: "tuv-1",
        date: "2025-06-01",
        classes: ["invalid-class"],
        seats_available: 10,
      };

      const error = new Error("Class not found");
      (service.createTestPlan as jest.Mock<any>).mockRejectedValue(error);

      await controller.registerTestPlan(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // updateTestPlan
  // ==========================================================================

  describe("updateTestPlan", () => {
    it("should return 200 when test plan is updated successfully", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "plan-1" };
      req.body = {
        seats_available: 15,
        status: "Postponed",
        classes: ["class-B"],
      };

      const mockUpdatedPlan = {
        id: "plan-1",
        type: "Theory",
        date: "2025-06-01",
        status: "Postponed",
        seats_available: 15,
        seats_booked: 3,
        classes: [{ id: "class-B", name: "B" }],
      };
      (service.updateTestPlan as jest.Mock<any>).mockResolvedValue(mockUpdatedPlan);

      await controller.updateTestPlan(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockUpdatedPlan,
        })
      );
    });

    it("should call next with error when test plan not found", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "non-existent" };
      req.body = { seats_available: 15, classes: ["class-B"] };

      const error = new Error("Test not found");
      (service.updateTestPlan as jest.Mock<any>).mockRejectedValue(error);

      await controller.updateTestPlan(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should allow updating notes", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "plan-1" };
      req.body = { notes: "Updated notes for the test", classes: [] };

      const mockUpdatedPlan = {
        id: "plan-1",
        type: "Theory",
        notes: "Updated notes for the test",
      };
      (service.updateTestPlan as jest.Mock<any>).mockResolvedValue(mockUpdatedPlan);

      await controller.updateTestPlan(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockUpdatedPlan,
        })
      );
    });

    it("should allow archiving a test plan", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "plan-1" };
      const archivedAt = new Date().toISOString();
      req.body = { archived_at: archivedAt, classes: [] };

      const mockUpdatedPlan = {
        id: "plan-1",
        archived_at: archivedAt,
      };
      (service.updateTestPlan as jest.Mock<any>).mockResolvedValue(mockUpdatedPlan);

      await controller.updateTestPlan(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
    });
  });

  // ==========================================================================
  // deleteTestPlan
  // ==========================================================================

  describe("deleteTestPlan", () => {
    it("should return 200 when single test plan is deleted", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = { ids: ["plan-1"] };

      const mockDeleteResult = { count: 1 };
      (service.deleteTestPlans as jest.Mock<any>).mockResolvedValue(mockDeleteResult);

      await controller.deleteTestPlan(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockDeleteResult,
        })
      );
    });

    it("should return 200 when multiple test plans are deleted", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = { ids: ["plan-1", "plan-2", "plan-3"] };

      const mockDeleteResult = { count: 3 };
      (service.deleteTestPlans as jest.Mock<any>).mockResolvedValue(mockDeleteResult);

      await controller.deleteTestPlan(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockDeleteResult,
        })
      );
    });

    it("should call next with error when ids array is empty", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = { ids: [] };

      const error = new Error("IDs required");
      (service.deleteTestPlans as jest.Mock<any>).mockRejectedValue(error);

      await controller.deleteTestPlan(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should call next with error when test plan not found", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = { ids: ["non-existent"] };

      const error = new Error("Invalid test ids: non-existent");
      (service.deleteTestPlans as jest.Mock<any>).mockRejectedValue(error);

      await controller.deleteTestPlan(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // getAvailableTestPlans
  // ==========================================================================

  describe("getAvailableTestPlans", () => {
    it("should return 200 with available test plans", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = {};

      const mockAvailablePlans = [
        {
          id: "plan-1",
          type: "Theory",
          date: "2025-06-01",
          status: "Scheduled",
          seats_available: 10,
          seats_booked: 3,
          classes: [{ id: "class-B", name: "B" }],
        },
      ];
      mockFindMany.mockResolvedValue(mockAvailablePlans);

      await controller.getAvailableTestPlans(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
        })
      );
    });

    it("should filter by student when student_id is provided", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = { student_id: "student-1" };

      (studentService.checkStudentExist as jest.Mock<any>).mockResolvedValue(true);
      mockFindUnique.mockResolvedValue({
        id: "student-1",
        classes: [{ id: "class-B" }],
        tuvs: [{ id: "tuv-1" }],
      });

      const mockAvailablePlans = [
        {
          id: "plan-1",
          type: "Theory",
          seats_available: 10,
          seats_booked: 3,
          classes: [{ id: "class-B" }],
        },
      ];
      mockFindMany.mockResolvedValue(mockAvailablePlans);

      await controller.getAvailableTestPlans(req, res, next);

      expect(studentService.checkStudentExist).toHaveBeenCalledWith({ id: "student-1" });
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should call next with error when student not found", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = { student_id: "non-existent" };

      (studentService.checkStudentExist as jest.Mock<any>).mockResolvedValue(false);

      await controller.getAvailableTestPlans(req, res, next);

      expect(next).toHaveBeenCalled();
    });

    it("should filter by type when type is provided", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = { type: "theory" };

      const mockAvailablePlans = [
        {
          id: "plan-1",
          type: "Theory",
          seats_available: 10,
          seats_booked: 3,
          classes: [],
        },
      ];
      mockFindMany.mockResolvedValue(mockAvailablePlans);

      await controller.getAvailableTestPlans(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should filter by id when id is provided", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = { id: "plan-1" };

      const mockAvailablePlans = [
        {
          id: "plan-1",
          type: "Theory",
          seats_available: 10,
          seats_booked: 3,
          classes: [],
        },
      ];
      mockFindMany.mockResolvedValue(mockAvailablePlans);

      await controller.getAvailableTestPlans(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should return empty array when no plans are available", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = {};

      mockFindMany.mockResolvedValue([]);

      await controller.getAvailableTestPlans(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: [],
        })
      );
    });

    it("should only return plans with available seats", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = {};

      // Return plans where some are fully booked
      const mockPlans = [
        { id: "plan-1", seats_available: 10, seats_booked: 5, classes: [] }, // Available
        { id: "plan-2", seats_available: 5, seats_booked: 5, classes: [] }, // Fully booked
        { id: "plan-3", seats_available: 8, seats_booked: 3, classes: [] }, // Available
      ];
      mockFindMany.mockResolvedValue(mockPlans);

      await controller.getAvailableTestPlans(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      // The controller filters out fully booked plans
      const jsonMock = res.json as jest.Mock<any>;
      const calls = jsonMock.mock.calls as any[][];
      const responseData = calls[0][0].data;
      expect(responseData).toHaveLength(2);
      expect(responseData.every((p: any) => p.seats_available > p.seats_booked)).toBe(true);
    });

    // Eligibility tests
    it("should include eligibility info when include_eligibility=true and student_id provided", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = { student_id: "student-1", include_eligibility: "true" };

      (studentService.checkStudentExist as jest.Mock<any>).mockResolvedValue(true);
      mockFindUnique.mockResolvedValue({
        id: "student-1",
        classes: [{ id: "class-B", name: "B" }],
        tuvs: [{ id: "tuv-1" }],
      });

      const mockAvailablePlans = [
        {
          id: "plan-1",
          type: "Theory",
          date: "2025-06-01",
          seats_available: 10,
          seats_booked: 3,
          classes: [{ id: "class-B", name: "B" }],
        },
      ];
      mockFindMany.mockResolvedValue(mockAvailablePlans);

      // Mock eligibility check - student can book
      (licenseValidationService.checkExamEligibility as jest.Mock<any>).mockResolvedValue({
        canBook: true,
        reasons: [],
        checks: {
          ageCheck: { passed: true },
          complianceCheck: { passed: true },
          prerequisiteCheck: { passed: true },
          duplicateCheck: { passed: true },
          applicationCheck: { passed: true },
          trainingProgressCheck: { passed: true },
          documentSignatureCheck: { passed: true },
        },
      });

      await controller.getAvailableTestPlans(req, res, next);

      expect(licenseValidationService.checkExamEligibility).toHaveBeenCalledWith(
        "student-1",
        "class-B",
        "THEORY",
        "de"
      );
      expect(res.status).toHaveBeenCalledWith(200);
      const jsonMock = res.json as jest.Mock<any>;
      const calls = jsonMock.mock.calls as any[][];
      const responseData = calls[0][0].data;
      expect(responseData[0].eligibility).toBeDefined();
      expect(responseData[0].eligibility["class-B"].canBook).toBe(true);
    });

    it("should not include eligibility info when include_eligibility is not set", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = { student_id: "student-1" };

      (studentService.checkStudentExist as jest.Mock<any>).mockResolvedValue(true);
      mockFindUnique.mockResolvedValue({
        id: "student-1",
        classes: [{ id: "class-B", name: "B" }],
        tuvs: [{ id: "tuv-1" }],
      });

      const mockAvailablePlans = [
        {
          id: "plan-1",
          type: "Theory",
          seats_available: 10,
          seats_booked: 3,
          classes: [{ id: "class-B", name: "B" }],
        },
      ];
      mockFindMany.mockResolvedValue(mockAvailablePlans);

      await controller.getAvailableTestPlans(req, res, next);

      expect(licenseValidationService.checkExamEligibility).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(200);
      const jsonMock = res.json as jest.Mock<any>;
      const calls = jsonMock.mock.calls as any[][];
      const responseData = calls[0][0].data;
      expect(responseData[0].eligibility).toBeUndefined();
    });

    it("should show eligibility issues when student cannot book", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = { student_id: "student-1", include_eligibility: "true" };

      (studentService.checkStudentExist as jest.Mock<any>).mockResolvedValue(true);
      mockFindUnique.mockResolvedValue({
        id: "student-1",
        classes: [{ id: "class-B", name: "B" }],
        tuvs: [{ id: "tuv-1" }],
      });

      const mockAvailablePlans = [
        {
          id: "plan-1",
          type: "Theory",
          seats_available: 10,
          seats_booked: 3,
          classes: [{ id: "class-B", name: "B" }],
        },
      ];
      mockFindMany.mockResolvedValue(mockAvailablePlans);

      // Mock eligibility check - student has issues
      (licenseValidationService.checkExamEligibility as jest.Mock<any>).mockResolvedValue({
        canBook: false,
        reasons: ["Training not completed", "No license application submitted"],
        checks: {
          ageCheck: { passed: true },
          complianceCheck: { passed: true },
          prerequisiteCheck: { passed: true },
          duplicateCheck: { passed: true },
          applicationCheck: { passed: false, message: "No license application submitted" },
          trainingProgressCheck: { passed: false, message: "Training not completed" },
          documentSignatureCheck: { passed: true },
        },
      });

      await controller.getAvailableTestPlans(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      const jsonMock = res.json as jest.Mock<any>;
      const calls = jsonMock.mock.calls as any[][];
      const responseData = calls[0][0].data;
      expect(responseData[0].eligibility["class-B"].canBook).toBe(false);
      expect(responseData[0].eligibility["class-B"].reasons).toHaveLength(2);
    });

    it("should check eligibility for multiple classes in a test plan", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = { student_id: "student-1", include_eligibility: "true" };

      (studentService.checkStudentExist as jest.Mock<any>).mockResolvedValue(true);
      mockFindUnique.mockResolvedValue({
        id: "student-1",
        classes: [
          { id: "class-B", name: "B" },
          { id: "class-BE", name: "BE" },
        ],
        tuvs: [{ id: "tuv-1" }],
      });

      const mockAvailablePlans = [
        {
          id: "plan-1",
          type: "Theory",
          seats_available: 10,
          seats_booked: 3,
          classes: [
            { id: "class-B", name: "B" },
            { id: "class-BE", name: "BE" },
          ],
        },
      ];
      mockFindMany.mockResolvedValue(mockAvailablePlans);

      // Mock eligibility check - different results for each class
      (licenseValidationService.checkExamEligibility as jest.Mock<any>)
        .mockResolvedValueOnce({
          canBook: true,
          reasons: [],
          checks: {
            ageCheck: { passed: true },
            complianceCheck: { passed: true },
            prerequisiteCheck: { passed: true },
            duplicateCheck: { passed: true },
            applicationCheck: { passed: true },
            trainingProgressCheck: { passed: true },
            documentSignatureCheck: { passed: true },
          },
        })
        .mockResolvedValueOnce({
          canBook: false,
          reasons: ["Prerequisites not met"],
          checks: {
            ageCheck: { passed: true },
            complianceCheck: { passed: true },
            prerequisiteCheck: { passed: false, message: "Prerequisites not met" },
            duplicateCheck: { passed: true },
            applicationCheck: { passed: true },
            trainingProgressCheck: { passed: true },
            documentSignatureCheck: { passed: true },
          },
        });

      await controller.getAvailableTestPlans(req, res, next);

      expect(licenseValidationService.checkExamEligibility).toHaveBeenCalledTimes(2);
      const jsonMock = res.json as jest.Mock<any>;
      const calls = jsonMock.mock.calls as any[][];
      const responseData = calls[0][0].data;
      expect(responseData[0].eligibility["class-B"].canBook).toBe(true);
      expect(responseData[0].eligibility["class-BE"].canBook).toBe(false);
    });
  });
});
