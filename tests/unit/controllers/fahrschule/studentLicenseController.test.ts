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
  createStudentExam: jest.fn() as jest.Mock<any>,
  updateStudentExam: jest.fn() as jest.Mock<any>,
  deleteStudentExam: jest.fn() as jest.Mock<any>,
  getStudentLicenseApplications: jest.fn() as jest.Mock<any>,
  createLicenseApplication: jest.fn() as jest.Mock<any>,
  updateLicenseApplication: jest.fn() as jest.Mock<any>,
  deleteLicenseApplication: jest.fn() as jest.Mock<any>,
  validateStudentForClass: jest.fn() as jest.Mock<any>,
}));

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
      examCreated: () => "Exam created",
      examUpdated: () => "Exam updated",
      examDeleted: () => "Exam deleted",
      applicationsRetrieved: () => "Applications retrieved",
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
        documentTypeRequired: () => "Document type required",
        complianceDocumentNotFound: () => "Compliance document not found",
        examTypeRequired: () => "Exam type required",
        examNotFound: () => "Exam not found",
        applicationNotFound: () => "Application not found",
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
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    service = await import("../../../../src/services/db/fahrschule/studentLicenseService.js");
    controller = await import("../../../../src/controllers/fahrschule/studentLicenseController.js");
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

    it("should return 400 when required fields are missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { studentId: "student-1" };
      req.body = { class_id: "class-B" };

      await controller.createExam(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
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
