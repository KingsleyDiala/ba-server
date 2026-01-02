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

// Mock the student license service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/studentLicenseService.js", () => ({
  __esModule: true,
  getStudentExistingLicenses: jest.fn() as jest.Mock<any>,
  createStudentExistingLicense: jest.fn() as jest.Mock<any>,
  updateStudentExistingLicense: jest.fn() as jest.Mock<any>,
  deleteStudentExistingLicense: jest.fn() as jest.Mock<any>,
  getStudentComplianceDocuments: jest.fn() as jest.Mock<any>,
  createStudentComplianceDocument: jest.fn() as jest.Mock<any>,
  updateStudentComplianceDocument: jest.fn() as jest.Mock<any>,
  deleteStudentComplianceDocument: jest.fn() as jest.Mock<any>,
  getStudentExams: jest.fn() as jest.Mock<any>,
  getStudentExamById: jest.fn() as jest.Mock<any>,
  getStudentExamStats: jest.fn() as jest.Mock<any>,
  createStudentExam: jest.fn() as jest.Mock<any>,
  updateStudentExam: jest.fn() as jest.Mock<any>,
  deleteStudentExam: jest.fn() as jest.Mock<any>,
  getStudentLicenseApplications: jest.fn() as jest.Mock<any>,
  getStudentLicenseApplicationById: jest.fn() as jest.Mock<any>,
  createLicenseApplication: jest.fn() as jest.Mock<any>,
  updateLicenseApplication: jest.fn() as jest.Mock<any>,
  deleteLicenseApplication: jest.fn() as jest.Mock<any>,
  validateStudentForClass: jest.fn() as jest.Mock<any>,
  checkReapplyEligibility: jest.fn() as jest.Mock<any>,
  reapplyForClass: jest.fn() as jest.Mock<any>,
  checkAndUpdateExpiredApplications: jest.fn() as jest.Mock<any>,
  getExpiredApplications: jest.fn() as jest.Mock<any>,
}));

// Mock the license validation service
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/licenseValidationService.js",
  () => ({
    __esModule: true,
    checkExamEligibility: jest.fn() as jest.Mock<any>,
  })
);

// Mock the translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn().mockReturnValue("de"),
  createResponseMessages: jest.fn().mockReturnValue({
    license: {
      existingLicensesRetrieved: () => "Existing licenses retrieved",
      existingLicenseCreated: () => "Existing license created",
      existingLicenseUpdated: () => "Existing license updated",
      existingLicenseDeleted: () => "Existing license deleted",
      complianceDocumentsRetrieved: () => "Compliance documents retrieved",
      complianceDocumentCreated: () => "Compliance document created",
      complianceDocumentUpdated: () => "Compliance document updated",
      complianceDocumentDeleted: () => "Compliance document deleted",
      examsRetrieved: () => "Exams retrieved",
      examRetrieved: () => "Exam retrieved",
      examStatsRetrieved: () => "Exam statistics retrieved",
      examCreated: () => "Exam created",
      examUpdated: () => "Exam updated",
      examDeleted: () => "Exam deleted",
      applicationsRetrieved: () => "Applications retrieved",
      applicationRetrieved: () => "Application retrieved",
      applicationCreated: () => "Application created",
      applicationUpdated: () => "Application updated",
      applicationDeleted: () => "Application deleted",
      eligibilityValidated: () => "Eligibility validated",
    },
    error: {
      license: {
        classIdsRequired: () => "Class IDs required",
        duplicatePrerequisite: () => "Duplicate prerequisite",
        existingLicenseNotFound: () => "Existing license not found",
        cannotDeleteLicenseHasDependents: (deps: string) => `Cannot delete license: ${deps}`,
        documentTypeRequired: () => "Document type required",
        complianceDocumentNotFound: () => "Compliance document not found",
        examTypeRequired: () => "Exam type required",
        examNotFound: () => "Exam not found",
        applicationNotFound: () => "Application not found",
        examBookingNotEligible: () =>
          "Cannot book exam. Student does not meet all eligibility requirements.",
      },
    },
  }),
}));

// Helper to create mock request/response
function createMockReqRes() {
  const req = {
    params: {},
    body: {},
    account: { id: "account-1" },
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
// Existing Licenses Controller Tests
// ============================================================================

describe("Existing Licenses Controller", () => {
  let service: any;
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    service = await import("../../../../src/services/db/fahrschule/studentLicenseService.js");
    controller = await import("../../../../src/controllers/fahrschule/studentLicenseController.js");
  });

  describe("getExistingLicenses", () => {
    it("should return 200 with licenses", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };

      const mockLicenses = [
        { id: "license-1", class: { name: "B" } },
        { id: "license-2", class: { name: "A1" } },
      ];
      (service.getStudentExistingLicenses as jest.Mock<any>).mockResolvedValue(mockLicenses);

      await controller.getExistingLicenses(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockLicenses })
      );
    });

    it("should call next on error", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };

      const error = new Error("Database error");
      (service.getStudentExistingLicenses as jest.Mock<any>).mockRejectedValue(error);

      await controller.getExistingLicenses(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("createExistingLicense", () => {
    it("should return 201 on success", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };
      req.body = {
        class_id: "class-B",
        issue_date: "2023-01-15",
        license_number: "B12345",
      };

      const mockLicense = { id: "new-license", class: { name: "B" } };
      (service.createStudentExistingLicense as jest.Mock<any>).mockResolvedValue(mockLicense);

      await controller.createExistingLicense(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockLicense })
      );
    });

    it("should return 400 when class_id is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };
      req.body = { issue_date: "2023-01-15" };

      await controller.createExistingLicense(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: false }));
    });

    it("should return 400 when issue_date is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };
      req.body = { class_id: "class-B" };

      await controller.createExistingLicense(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 409 when license already exists", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };
      req.body = { class_id: "class-B", issue_date: "2023-01-15" };

      (service.createStudentExistingLicense as jest.Mock<any>).mockRejectedValue(
        new Error("License for this class already exists")
      );

      await controller.createExistingLicense(req, res, next);

      expect(res.status).toHaveBeenCalledWith(409);
    });
  });

  describe("updateExistingLicense", () => {
    it("should return 200 on success", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "license-1" };
      req.body = { status: "VERIFIED" };

      const mockLicense = { id: "license-1", status: "VERIFIED" };
      (service.updateStudentExistingLicense as jest.Mock<any>).mockResolvedValue(mockLicense);

      await controller.updateExistingLicense(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockLicense })
      );
    });

    it("should return 404 when license not found", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "non-existent" };
      req.body = { status: "VERIFIED" };

      (service.updateStudentExistingLicense as jest.Mock<any>).mockRejectedValue(
        new Error("License not found")
      );

      await controller.updateExistingLicense(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
    });
  });

  describe("removeExistingLicense", () => {
    it("should return 200 on success", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "license-1" };

      (service.deleteStudentExistingLicense as jest.Mock<any>).mockResolvedValue({});

      await controller.removeExistingLicense(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
    });

    it("should return 404 when license not found", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "non-existent" };

      (service.deleteStudentExistingLicense as jest.Mock<any>).mockRejectedValue(
        new Error("License not found")
      );

      await controller.removeExistingLicense(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
    });

    it("should return 409 when license has dependent classes", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "license-1" };

      (service.deleteStudentExistingLicense as jest.Mock<any>).mockRejectedValue(
        new Error(
          "Cannot delete this license. The student is enrolled in class(es) that require it: BE, CE"
        )
      );

      await controller.removeExistingLicense(req, res, next);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: false }));
    });
  });
});

// ============================================================================
// Compliance Documents Controller Tests
// ============================================================================

describe("Compliance Documents Controller", () => {
  let service: any;
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    service = await import("../../../../src/services/db/fahrschule/studentLicenseService.js");
    controller = await import("../../../../src/controllers/fahrschule/studentLicenseController.js");
  });

  describe("getComplianceDocuments", () => {
    it("should return 200 with documents", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };

      const mockDocs = [
        { id: "doc-1", document_type: "FIRST_AID" },
        { id: "doc-2", document_type: "EYE_TEST" },
      ];
      (service.getStudentComplianceDocuments as jest.Mock<any>).mockResolvedValue(mockDocs);

      await controller.getComplianceDocuments(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockDocs })
      );
    });
  });

  describe("createComplianceDocument", () => {
    it("should return 201 on success", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };
      req.body = {
        document_type: "FIRST_AID",
        issue_date: "2024-01-15",
      };

      const mockDoc = { id: "new-doc", document_type: "FIRST_AID" };
      (service.createStudentComplianceDocument as jest.Mock<any>).mockResolvedValue(mockDoc);

      await controller.createComplianceDocument(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockDoc })
      );
    });

    it("should return 400 when document_type is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };
      req.body = { issue_date: "2024-01-15" };

      await controller.createComplianceDocument(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });
  });
});

// ============================================================================
// Exams Controller Tests
// ============================================================================

describe("Exams Controller", () => {
  let service: any;
  let validationService: any;
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    service = await import("../../../../src/services/db/fahrschule/studentLicenseService.js");
    validationService = await import(
      "../../../../src/services/db/fahrschule/licenseValidationService.js"
    );
    controller = await import("../../../../src/controllers/fahrschule/studentLicenseController.js");

    // Default mock for eligibility check - passes by default
    (validationService.checkExamEligibility as jest.Mock<any>).mockResolvedValue({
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
  });

  describe("getExams", () => {
    it("should return 200 with exams", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };

      const mockExams = [
        { id: "exam-1", exam_type: "THEORY", result: "PASSED" },
        { id: "exam-2", exam_type: "PRACTICAL", result: null },
      ];
      (service.getStudentExams as jest.Mock<any>).mockResolvedValue(mockExams);

      await controller.getExams(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockExams })
      );
    });
  });

  describe("getExam", () => {
    it("should return 200 with single exam", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1", id: "exam-1" };

      const mockExam = {
        id: "exam-1",
        student_id: "student-1",
        exam_type: "THEORY",
        result: "PASSED",
        test_planner: { id: "plan-1", date: "2024-03-15" },
      };
      (service.getStudentExamById as jest.Mock<any>).mockResolvedValue(mockExam);

      await controller.getExam(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockExam })
      );
    });

    it("should return 404 when exam not found", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1", id: "non-existent" };

      (service.getStudentExamById as jest.Mock<any>).mockResolvedValue(null);

      await controller.getExam(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: false }));
    });

    it("should return 404 when exam belongs to different student", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1", id: "exam-1" };

      const mockExam = {
        id: "exam-1",
        student_id: "student-2", // Different student
        exam_type: "THEORY",
      };
      (service.getStudentExamById as jest.Mock<any>).mockResolvedValue(mockExam);

      await controller.getExam(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
    });
  });

  describe("getExamStats", () => {
    it("should return 200 with exam statistics", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };

      const mockStats = {
        total: 5,
        passed: 3,
        failed: 1,
        cancelled: 0,
        noShow: 0,
        pending: 1,
        passRate: 75,
        byType: { THEORY: 3, PRACTICAL: 2 },
        byClass: [
          { classId: "class-B", count: 3, maxAttempts: 2 },
          { classId: "class-A", count: 2, maxAttempts: 1 },
        ],
      };
      (service.getStudentExamStats as jest.Mock<any>).mockResolvedValue(mockStats);

      await controller.getExamStats(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockStats })
      );
    });

    it("should return stats with null passRate when no completed exams", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };

      const mockStats = {
        total: 2,
        passed: 0,
        failed: 0,
        cancelled: 0,
        noShow: 0,
        pending: 2,
        passRate: null,
        byType: { THEORY: 1, PRACTICAL: 1 },
        byClass: [],
      };
      (service.getStudentExamStats as jest.Mock<any>).mockResolvedValue(mockStats);

      await controller.getExamStats(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: expect.objectContaining({ passRate: null }),
        })
      );
    });
  });

  describe("createExam", () => {
    it("should return 201 on success", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };
      req.body = {
        class_id: "class-B",
        exam_type: "THEORY",
        scheduled_date: "2024-03-15",
      };

      const mockExam = { id: "new-exam", exam_type: "THEORY", attempt_number: 1 };
      (service.createStudentExam as jest.Mock<any>).mockResolvedValue(mockExam);

      await controller.createExam(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockExam })
      );
    });

    it("should return 201 with test_planner_id", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };
      req.body = {
        class_id: "class-B",
        exam_type: "THEORY",
        scheduled_date: "2024-03-15",
        test_planner_id: "plan-123",
      };

      const mockExam = {
        id: "new-exam",
        exam_type: "THEORY",
        attempt_number: 1,
        test_planner_id: "plan-123",
        test_planner: { id: "plan-123", date: "2024-03-15", test_center: { name: "TÜV" } },
      };
      (service.createStudentExam as jest.Mock<any>).mockResolvedValue(mockExam);

      await controller.createExam(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(service.createStudentExam).toHaveBeenCalledWith(
        expect.objectContaining({ test_planner_id: "plan-123" })
      );
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: expect.objectContaining({ test_planner_id: "plan-123" }),
        })
      );
    });

    it("should return 400 when required fields are missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };
      req.body = { class_id: "class-B" };

      await controller.createExam(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 when student is not eligible to book exam", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };
      req.body = {
        class_id: "class-B",
        exam_type: "THEORY",
        scheduled_date: "2024-03-15",
      };

      // Mock eligibility check failure
      (validationService.checkExamEligibility as jest.Mock<any>).mockResolvedValue({
        canBook: false,
        reasons: [
          "Ausbildung nicht abgeschlossen: Theorieunterricht: 0/14h",
          "Erforderliche Dokumente nicht unterschrieben: Ausbildungsvertrag",
        ],
        checks: {
          ageCheck: { passed: true },
          complianceCheck: { passed: true },
          prerequisiteCheck: { passed: true },
          duplicateCheck: { passed: true },
          applicationCheck: { passed: true },
          trainingProgressCheck: {
            passed: false,
            message: "Ausbildung nicht abgeschlossen: Theorieunterricht: 0/14h",
          },
          documentSignatureCheck: {
            passed: false,
            message: "Erforderliche Dokumente nicht unterschrieben: Ausbildungsvertrag",
          },
        },
      });

      await controller.createExam(req, res, next);

      expect(validationService.checkExamEligibility).toHaveBeenCalledWith(
        "student-1",
        "class-B",
        "THEORY",
        "de"
      );
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          message: "Cannot book exam. Student does not meet all eligibility requirements.",
          reasons: expect.arrayContaining([
            expect.stringContaining("Ausbildung nicht abgeschlossen"),
          ]),
        })
      );
      // Should NOT call createStudentExam when eligibility fails
      expect(service.createStudentExam).not.toHaveBeenCalled();
    });

    it("should return 400 when student has pending exam for same class/type", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };
      req.body = {
        class_id: "class-B",
        exam_type: "PRACTICAL",
        scheduled_date: "2024-03-15",
      };

      // Mock duplicate booking failure
      (validationService.checkExamEligibility as jest.Mock<any>).mockResolvedValue({
        canBook: false,
        reasons: ["Practical-Prüfung bereits für B am 15.03.2024 geplant"],
        checks: {
          ageCheck: { passed: true },
          complianceCheck: { passed: true },
          prerequisiteCheck: { passed: true },
          duplicateCheck: {
            passed: false,
            message: "Practical-Prüfung bereits für B am 15.03.2024 geplant",
          },
          applicationCheck: { passed: true },
          trainingProgressCheck: { passed: true },
          documentSignatureCheck: { passed: true },
        },
      });

      await controller.createExam(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          reasons: expect.arrayContaining([
            expect.stringContaining("bereits für B am 15.03.2024 geplant"),
          ]),
        })
      );
      expect(service.createStudentExam).not.toHaveBeenCalled();
    });

    it("should return 400 when student fails age check for exam", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };
      req.body = {
        class_id: "class-B",
        exam_type: "THEORY",
        scheduled_date: "2024-03-15",
      };

      // Mock age check failure
      (validationService.checkExamEligibility as jest.Mock<any>).mockResolvedValue({
        canBook: false,
        reasons: [
          "Der Schüler muss mindestens 17 Jahre alt sein, um die Prüfung abzulegen. Aktuelles Alter: 16",
        ],
        checks: {
          ageCheck: {
            passed: false,
            message:
              "Der Schüler muss mindestens 17 Jahre alt sein, um die Prüfung abzulegen. Aktuelles Alter: 16",
          },
          complianceCheck: { passed: true },
          prerequisiteCheck: { passed: true },
          duplicateCheck: { passed: true },
          applicationCheck: { passed: true },
          trainingProgressCheck: { passed: true },
          documentSignatureCheck: { passed: true },
        },
      });

      await controller.createExam(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(service.createStudentExam).not.toHaveBeenCalled();
    });

    it("should call checkExamEligibility with correct parameters", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-123" };
      req.body = {
        class_id: "class-A",
        exam_type: "PRACTICAL",
        scheduled_date: "2024-06-20",
      };

      const mockExam = { id: "new-exam", exam_type: "PRACTICAL", attempt_number: 1 };
      (service.createStudentExam as jest.Mock<any>).mockResolvedValue(mockExam);

      await controller.createExam(req, res, next);

      expect(validationService.checkExamEligibility).toHaveBeenCalledWith(
        "student-123",
        "class-A",
        "PRACTICAL",
        "de"
      );
    });

    it("should return 400 when student has already passed exam for same class/type", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };
      req.body = {
        class_id: "class-B",
        exam_type: "THEORY",
        scheduled_date: "2024-03-15",
      };

      // Mock exam already passed failure
      (validationService.checkExamEligibility as jest.Mock<any>).mockResolvedValue({
        canBook: false,
        reasons: [
          "Theory-Prüfung für B wurde bereits am 01.02.2024 bestanden. Kann nicht erneut gebucht werden.",
        ],
        checks: {
          ageCheck: { passed: true },
          complianceCheck: { passed: true },
          prerequisiteCheck: { passed: true },
          duplicateCheck: {
            passed: false,
            message:
              "Theory-Prüfung für B wurde bereits am 01.02.2024 bestanden. Kann nicht erneut gebucht werden.",
          },
          applicationCheck: { passed: true },
          trainingProgressCheck: { passed: true },
          documentSignatureCheck: { passed: true },
        },
      });

      await controller.createExam(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          reasons: expect.arrayContaining([
            expect.stringContaining("bereits am 01.02.2024 bestanden"),
          ]),
        })
      );
      expect(service.createStudentExam).not.toHaveBeenCalled();
    });
  });

  describe("updateExam", () => {
    it("should return 200 on success", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "exam-1" };
      req.body = { result: "PASSED" };

      const mockExam = { id: "exam-1", result: "PASSED" };
      (service.updateStudentExam as jest.Mock<any>).mockResolvedValue(mockExam);

      await controller.updateExam(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockExam })
      );
    });

    it("should return 404 when exam not found", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "non-existent" };
      req.body = { result: "PASSED" };

      (service.updateStudentExam as jest.Mock<any>).mockRejectedValue(new Error("Exam not found"));

      await controller.updateExam(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
    });
  });

  describe("removeExam", () => {
    it("should return 200 on success", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "exam-1" };

      (service.deleteStudentExam as jest.Mock<any>).mockResolvedValue({});

      await controller.removeExam(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
    });
  });
});

// ============================================================================
// License Applications Controller Tests
// ============================================================================

describe("License Applications Controller", () => {
  let service: any;
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    service = await import("../../../../src/services/db/fahrschule/studentLicenseService.js");
    controller = await import("../../../../src/controllers/fahrschule/studentLicenseController.js");
  });

  describe("getLicenseApplications", () => {
    it("should return 200 with applications", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };

      const mockApps = [{ id: "app-1", status: "SUBMITTED" }];
      (service.getStudentLicenseApplications as jest.Mock<any>).mockResolvedValue(mockApps);

      await controller.getLicenseApplications(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockApps })
      );
    });
  });

  describe("createApplication", () => {
    it("should return 201 on success", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };
      req.body = { class_id: "class-B" };

      const mockApp = { id: "new-app", status: "NOT_STARTED" };
      (service.createLicenseApplication as jest.Mock<any>).mockResolvedValue(mockApp);

      await controller.createApplication(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockApp })
      );
    });

    it("should return 400 when class_id is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };
      req.body = {};

      await controller.createApplication(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 409 when application already exists", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };
      req.body = { class_id: "class-B" };

      (service.createLicenseApplication as jest.Mock<any>).mockRejectedValue(
        new Error("Application for this class already exists")
      );

      await controller.createApplication(req, res, next);

      expect(res.status).toHaveBeenCalledWith(409);
    });
  });

  describe("updateApplication", () => {
    it("should return 200 on success", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "app-1" };
      req.body = { status: "APPROVED" };

      const mockApp = { id: "app-1", status: "APPROVED" };
      (service.updateLicenseApplication as jest.Mock<any>).mockResolvedValue(mockApp);

      await controller.updateApplication(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockApp })
      );
    });

    it("should return 404 when application not found", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "non-existent" };
      req.body = { status: "APPROVED" };

      (service.updateLicenseApplication as jest.Mock<any>).mockRejectedValue(
        new Error("Application not found")
      );

      await controller.updateApplication(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
    });
  });

  describe("removeApplication", () => {
    it("should return 200 on success", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "app-1" };

      (service.deleteLicenseApplication as jest.Mock<any>).mockResolvedValue({});

      await controller.removeApplication(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
    });
  });
});

// ============================================================================
// Validation Controller Tests
// ============================================================================

describe("Validation Controller", () => {
  let service: any;
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    service = await import("../../../../src/services/db/fahrschule/studentLicenseService.js");
    controller = await import("../../../../src/controllers/fahrschule/studentLicenseController.js");
  });

  describe("validateForClass", () => {
    it("should return 200 with validation result", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1", classId: "class-B" };

      const mockValidation = {
        isValid: true,
        errors: [],
        warnings: [],
      };
      (service.validateStudentForClass as jest.Mock<any>).mockResolvedValue(mockValidation);

      await controller.validateForClass(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockValidation })
      );
    });

    it("should return validation errors when student is not eligible", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1", classId: "class-C" };

      const mockValidation = {
        isValid: false,
        errors: ["Student does not have required prerequisite: B"],
        warnings: [],
      };
      (service.validateStudentForClass as jest.Mock<any>).mockResolvedValue(mockValidation);

      await controller.validateForClass(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockValidation })
      );
    });

    it("should handle student not found error", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "non-existent", classId: "class-B" };

      (service.validateStudentForClass as jest.Mock<any>).mockRejectedValue(
        new Error("Student not found")
      );

      await controller.validateForClass(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });
  });
});
