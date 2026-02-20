/**
 * Student Routes Integration Tests
 *
 * Tests the student API endpoints for:
 * - CRUD operations on students
 * - Document management (generation, signing)
 * - Class assignments
 * - Email validation
 * - Eligibility validation
 * - Permission-based access control
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import request from "supertest";
import express from "express";

// Mock express-rate-limit
jest.unstable_mockModule("express-rate-limit", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn: any) => fn),
}));

// Mock audit log middleware
jest.unstable_mockModule("../../../../src/middleware/auditLogMiddleware.js", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock express-fileupload
jest.unstable_mockModule("express-fileupload", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock student controllers
const mockRegisterStudent = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockUpdateStudent = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDeleteStudent = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetStudents = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetStudent = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetStudentsInstructors = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetStudentDocuments = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGenerateStudentDocuments = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockGenerateSpecificDocument = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockCheckDocumentStatus = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockSignDocument = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetDocumentSignatureStatus = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockGetFormDependencies = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockValidateEmail = jest.fn((req: any, res: any) => res.json({ success: true, available: true }));
const mockValidateEligibility = jest.fn((req: any, res: any) => res.json({ success: true, eligible: true }));
const mockAssignClasses = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockRemoveClass = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetStudentClasses = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetStudentInvoices = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetStudentInvoicePdf = jest.fn((req: any, res: any) => {
  res.set({ "Content-Type": "application/pdf" });
  res.send(Buffer.from("mock pdf"));
});
const mockGetStudentProgress = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));

jest.unstable_mockModule("../../../../src/controllers/fahrschule/studentController.js", () => ({
  __esModule: true,
  registerStudent: mockRegisterStudent,
  updateStudent: mockUpdateStudent,
  deleteStudent: mockDeleteStudent,
  getStudents: mockGetStudents,
  getStudent: mockGetStudent,
  getStudentsInstructorsController: mockGetStudentsInstructors,
  getStudentDocumentsController: mockGetStudentDocuments,
  generateStudentDocumentsController: mockGenerateStudentDocuments,
  generateSpecificStudentDocumentController: mockGenerateSpecificDocument,
  checkStudentDocumentStatusController: mockCheckDocumentStatus,
  signStudentDocumentController: mockSignDocument,
  getDocumentSignatureStatusController: mockGetDocumentSignatureStatus,
  getStudentFormDependenciesController: mockGetFormDependencies,
  validateStudentEmailController: mockValidateEmail,
  validateEligibilityController: mockValidateEligibility,
  assignClassesToStudentController: mockAssignClasses,
  removeClassFromStudentController: mockRemoveClass,
  getStudentClassesController: mockGetStudentClasses,
  getStudentInvoicesController: mockGetStudentInvoices,
  getStudentInvoicePdfController: mockGetStudentInvoicePdf,
  getStudentProgressController: mockGetStudentProgress,
  getTransferImportsController: jest.fn((req: any, res: any) => res.json({ success: true, data: [] })),
  verifyTransferImportController: jest.fn((req: any, res: any) => res.json({ success: true })),
}));

// Mock excuse letter controller
jest.unstable_mockModule("../../../../src/controllers/fahrschule/excuse-letter-controller.js", () => ({
  __esModule: true,
  generateExcuseLetterController: jest.fn((req: any, res: any) => res.json({ success: true })),
  getStudentAppointmentsController: jest.fn((req: any, res: any) => res.json({ success: true, data: [] })),
  previewExcuseLetterController: jest.fn((req: any, res: any) => res.json({ success: true })),
  sendExcuseLetterController: jest.fn((req: any, res: any) => res.json({ success: true })),
}));

// Mock ausbildungsnachweis controller
jest.unstable_mockModule("../../../../src/controllers/fahrschule/ausbildungsnachweis-controller.js", () => ({
  __esModule: true,
  generateAusbildungsnachweisController: jest.fn((req: any, res: any) => res.json({ success: true })),
  getStudentTrainingDataController: jest.fn((req: any, res: any) => res.json({ success: true, data: {} })),
  previewAusbildungsnachweisController: jest.fn((req: any, res: any) => res.json({ success: true })),
  sendAusbildungsnachweisController: jest.fn((req: any, res: any) => res.json({ success: true })),
  getStudentLicenseClassesController: jest.fn((req: any, res: any) => res.json({ success: true, data: [] })),
}));

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/studentValidationMiddleware.js",
  () => ({
    __esModule: true,
    createStudentValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    editStudentValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  })
);

jest.unstable_mockModule(
  "../../../../src/middleware/validators/document-validators.js",
  () => ({
    __esModule: true,
    validateSignatureUpload: jest.fn((req: any, res: any, next: any) => next()),
    validateStudentDocumentParams: jest.fn((req: any, res: any, next: any) => next()),
    validateGetStudentDocuments: jest.fn((req: any, res: any, next: any) => next()),
  })
);

jest.unstable_mockModule(
  "../../../../src/middleware/validators/student-validators.js",
  () => ({
    __esModule: true,
    validateStudentEmail: jest.fn((req: any, res: any, next: any) => next()),
  })
);

// Control flags for middleware behavior
let shouldAuthenticate = true;
let shouldAllowPermissions = true;

// Mock account auth middleware
const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "account-123",
    entity_type: "INSTRUCTOR",
    entity_id: "instructor-123",
    permissions: [
      "READ_STUDENTS",
      "CREATE_STUDENTS",
      "UPDATE_STUDENTS",
      "DELETE_STUDENTS",
      "READ_USERS",
      "READ_DOCUMENTS",
      "CREATE_DOCUMENTS",
      "SIGN_DOCUMENTS",
      "READ_INVOICES",
    ],
  };
  next();
});

const mockAuthorizePermissions = jest.fn(
  () => (req: any, res: any, next: any) => {
    if (!shouldAllowPermissions) {
      return res.status(403).json({ success: false, message: "Forbidden" });
    }
    next();
  }
);

const mockRequireEntityOwnerOrPermission = jest.fn(
  () => (req: any, res: any, next: any) => {
    if (!shouldAllowPermissions) {
      return res.status(403).json({ success: false, message: "Forbidden" });
    }
    next();
  }
);

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
  authorizeAccountPermissions: mockAuthorizePermissions,
  requireEntityOwnerOrPermission: mockRequireEntityOwnerOrPermission,
}));

describe("Student Routes Integration Tests", () => {
  let app: express.Express;
  let studentRoutes: any;

  beforeAll(async () => {
    const routeModule = await import("../../../../src/routes/fahrschule/studentRoutes.js");
    studentRoutes = routeModule.default;

    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/students", studentRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
    shouldAllowPermissions = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/v1/fahrschule/students").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetStudents.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });
      const response = await request(app).get("/api/v1/fahrschule/students").expect(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /students", () => {
    it("should get all students", async () => {
      const mockData = [
        { id: "student-1", first_name: "Max", last_name: "Mustermann" },
        { id: "student-2", first_name: "Anna", last_name: "Schmidt" },
      ];
      mockGetStudents.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app).get("/api/v1/fahrschule/students").expect(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
    });

    it("should return 403 without READ_STUDENTS permission", async () => {
      shouldAllowPermissions = false;
      await request(app).get("/api/v1/fahrschule/students").expect(403);
    });
  });

  describe("GET /students/:id", () => {
    it("should get a single student", async () => {
      const mockStudent = { id: "student-123", first_name: "Max", last_name: "Mustermann" };
      mockGetStudent.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockStudent });
      });

      const response = await request(app).get("/api/v1/fahrschule/students/student-123").expect(200);
      expect(response.body.data.id).toBe("student-123");
    });
  });

  describe("POST /students", () => {
    it("should create a new student", async () => {
      const studentData = { first_name: "Max", last_name: "Mustermann", email: "max@example.com" };
      mockRegisterStudent.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { id: "student-new", ...studentData } });
      });

      const response = await request(app).post("/api/v1/fahrschule/students").send(studentData).expect(201);
      expect(response.body.data.first_name).toBe("Max");
    });

    it("should return 403 without CREATE_STUDENTS permission", async () => {
      shouldAllowPermissions = false;
      await request(app).post("/api/v1/fahrschule/students").send({ first_name: "Test" }).expect(403);
    });
  });

  describe("PATCH /students/:id", () => {
    it("should update a student", async () => {
      const updateData = { first_name: "Updated Name" };
      mockUpdateStudent.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "student-123", ...updateData } });
      });

      const response = await request(app).patch("/api/v1/fahrschule/students/student-123").send(updateData).expect(200);
      expect(response.body.data.first_name).toBe("Updated Name");
    });
  });

  describe("DELETE /students", () => {
    it("should delete students by IDs", async () => {
      mockDeleteStudent.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "Students deleted" });
      });

      const response = await request(app).delete("/api/v1/fahrschule/students").send({ ids: ["student-1"] }).expect(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /students/form-dependencies", () => {
    it("should get form dependencies", async () => {
      mockGetFormDependencies.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { branches: [], classes: [] } });
      });

      const response = await request(app).get("/api/v1/fahrschule/students/form-dependencies").expect(200);
      expect(response.body.data.branches).toBeDefined();
    });
  });

  describe("GET /students/validate-email", () => {
    it("should validate email availability", async () => {
      mockValidateEmail.mockImplementation((req: any, res: any) => {
        res.json({ success: true, available: true });
      });

      const response = await request(app).get("/api/v1/fahrschule/students/validate-email?email=test@example.com").expect(200);
      expect(response.body.available).toBe(true);
    });
  });

  describe("POST /students/validate-eligibility", () => {
    it("should validate student eligibility", async () => {
      mockValidateEligibility.mockImplementation((req: any, res: any) => {
        res.json({ success: true, eligible: true });
      });

      const response = await request(app).post("/api/v1/fahrschule/students/validate-eligibility").send({ birthday: "1995-01-15" }).expect(200);
      expect(response.body.eligible).toBe(true);
    });
  });

  describe("GET /students/:id/instructors", () => {
    it("should get student instructors", async () => {
      mockGetStudentsInstructors.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [{ id: "instructor-1" }] });
      });

      const response = await request(app).get("/api/v1/fahrschule/students/student-123/instructors").expect(200);
      expect(response.body.data).toHaveLength(1);
    });
  });

  describe("Student Documents", () => {
    it("should get student documents", async () => {
      mockGetStudentDocuments.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [{ id: "doc-1" }] });
      });

      const response = await request(app).get("/api/v1/fahrschule/students/student-123/documents").expect(200);
      expect(response.body.data).toHaveLength(1);
    });

    it("should get document status", async () => {
      mockCheckDocumentStatus.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { completed: 3, missing: [] } });
      });

      const response = await request(app).get("/api/v1/fahrschule/students/student-123/documents/status").expect(200);
      expect(response.body.data.completed).toBe(3);
    });

    it("should generate documents", async () => {
      mockGenerateStudentDocuments.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { count: 2 } });
      });

      const response = await request(app).post("/api/v1/fahrschule/students/student-123/documents/generate").expect(201);
      expect(response.body.data.count).toBe(2);
    });

    it("should sign a document", async () => {
      mockSignDocument.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { status: "SIGNED" } });
      });

      const response = await request(app).post("/api/v1/fahrschule/students/student-123/documents/doc-123/sign").send({}).expect(200);
      expect(response.body.data.status).toBe("SIGNED");
    });
  });

  describe("Student Classes", () => {
    it("should get student classes", async () => {
      mockGetStudentClasses.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [{ id: "class-b" }] });
      });

      const response = await request(app).get("/api/v1/fahrschule/students/student-123/classes").expect(200);
      expect(response.body.data).toHaveLength(1);
    });

    it("should assign classes to student", async () => {
      mockAssignClasses.mockImplementation((req: any, res: any) => {
        res.json({ success: true });
      });

      const response = await request(app).post("/api/v1/fahrschule/students/student-123/classes").send({ class_ids: ["class-b"] }).expect(200);
      expect(response.body.success).toBe(true);
    });

    it("should remove class from student", async () => {
      mockRemoveClass.mockImplementation((req: any, res: any) => {
        res.json({ success: true });
      });

      const response = await request(app).delete("/api/v1/fahrschule/students/student-123/classes/class-b").expect(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /students/:id/invoices", () => {
    it("should get student invoices", async () => {
      mockGetStudentInvoices.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [{ id: "inv-1" }] });
      });

      const response = await request(app).get("/api/v1/fahrschule/students/student-123/invoices").expect(200);
      expect(response.body.data).toHaveLength(1);
    });
  });

  describe("Response Format", () => {
    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;
      const response = await request(app).get("/api/v1/fahrschule/students").expect(401);
      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });
});
