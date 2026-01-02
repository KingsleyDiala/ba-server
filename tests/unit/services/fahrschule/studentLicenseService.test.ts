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
    student: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
    },
    studentExistingLicense: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    studentComplianceDocument: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    studentExam: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
      groupBy: jest.fn(),
    },
    testPlanner: {
      update: jest.fn(),
    },
    licenseApplication: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    licensePrerequisite: {
      findMany: jest.fn(),
    },
    accountRole: {
      findMany: jest.fn(),
    },
    $transaction: jest.fn((fn: any) =>
      fn({
        studentExam: {
          create: jest.fn(),
          update: jest.fn(),
        },
        testPlanner: {
          update: jest.fn(),
        },
      })
    ),
  },
}));

// Mock the license validation service
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/licenseValidationService.js",
  () => ({
    __esModule: true,
    performFullValidation: jest.fn(),
  })
);

// ============================================================================
// Student Existing Licenses Tests
// ============================================================================

describe("Student Existing Licenses", () => {
  let prisma: any;
  let getStudentExistingLicenses: any;
  let createStudentExistingLicense: any;
  let updateStudentExistingLicense: any;
  let deleteStudentExistingLicense: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import("../../../../src/services/db/fahrschule/studentLicenseService.js");
    getStudentExistingLicenses = service.getStudentExistingLicenses;
    createStudentExistingLicense = service.createStudentExistingLicense;
    updateStudentExistingLicense = service.updateStudentExistingLicense;
    deleteStudentExistingLicense = service.deleteStudentExistingLicense;
  });

  describe("getStudentExistingLicenses", () => {
    it("should return all licenses for a student", async () => {
      const mockLicenses = [
        {
          id: "license-1",
          student_id: "student-1",
          class_id: "class-B",
          status: "VERIFIED",
          class: { id: "class-B", name: "B" },
        },
        {
          id: "license-2",
          student_id: "student-1",
          class_id: "class-A1",
          status: "PENDING",
          class: { id: "class-A1", name: "A1" },
        },
      ];

      prisma.studentExistingLicense.findMany.mockResolvedValue(mockLicenses);

      const result = await getStudentExistingLicenses("student-1");

      expect(result).toEqual(mockLicenses);
      expect(prisma.studentExistingLicense.findMany).toHaveBeenCalledWith({
        where: {
          student_id: "student-1",
          deleted_at: null,
        },
        include: {
          class: true,
          file: true,
          verifier: {
            select: {
              id: true,
              email: true,
            },
          },
        },
        orderBy: { created_at: "desc" },
      });
    });

    it("should return empty array when student has no licenses", async () => {
      prisma.studentExistingLicense.findMany.mockResolvedValue([]);

      const result = await getStudentExistingLicenses("student-no-licenses");

      expect(result).toEqual([]);
    });
  });

  describe("createStudentExistingLicense", () => {
    it("should create a new license for a student", async () => {
      prisma.studentExistingLicense.findFirst.mockResolvedValue(null);
      prisma.studentExistingLicense.create.mockResolvedValue({
        id: "new-license-1",
        student_id: "student-1",
        class_id: "class-B",
        issue_date: new Date("2023-01-15"),
        status: "PENDING",
        class: { id: "class-B", name: "B" },
      });

      const result = await createStudentExistingLicense({
        student_id: "student-1",
        class_id: "class-B",
        issue_date: new Date("2023-01-15"),
      });

      expect(result.id).toBe("new-license-1");
      expect(prisma.studentExistingLicense.create).toHaveBeenCalled();
    });

    it("should throw error when license already exists for class", async () => {
      prisma.studentExistingLicense.findFirst.mockResolvedValue({
        id: "existing-license",
        student_id: "student-1",
        class_id: "class-B",
      });

      await expect(
        createStudentExistingLicense({
          student_id: "student-1",
          class_id: "class-B",
          issue_date: new Date("2023-01-15"),
        })
      ).rejects.toThrow("License for this class already exists");
    });

    it("should create license with verifier when provided", async () => {
      prisma.studentExistingLicense.findFirst.mockResolvedValue(null);
      prisma.studentExistingLicense.create.mockResolvedValue({
        id: "new-license-1",
        student_id: "student-1",
        class_id: "class-B",
        status: "PENDING",
        verified_by: "verifier-1",
        verified_at: expect.any(Date),
      });

      await createStudentExistingLicense(
        {
          student_id: "student-1",
          class_id: "class-B",
          issue_date: new Date("2023-01-15"),
        },
        "verifier-1"
      );

      expect(prisma.studentExistingLicense.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            verified_by: "verifier-1",
            verified_at: expect.any(Date),
          }),
        })
      );
    });

    it("should create license with BF17 flag", async () => {
      prisma.studentExistingLicense.findFirst.mockResolvedValue(null);
      prisma.studentExistingLicense.create.mockResolvedValue({
        id: "new-license-1",
        is_bf17: true,
      });

      await createStudentExistingLicense({
        student_id: "student-1",
        class_id: "class-B",
        issue_date: new Date("2023-01-15"),
        is_bf17: true,
      });

      expect(prisma.studentExistingLicense.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            is_bf17: true,
          }),
        })
      );
    });
  });

  describe("updateStudentExistingLicense", () => {
    it("should update an existing license", async () => {
      prisma.studentExistingLicense.findFirst.mockResolvedValue({
        id: "license-1",
        status: "PENDING",
        file_id: null,
      });
      prisma.studentExistingLicense.update.mockResolvedValue({
        id: "license-1",
        status: "VERIFIED",
        class: { id: "class-B", name: "B" },
      });

      const result = await updateStudentExistingLicense("license-1", {
        status: "VERIFIED",
      });

      expect(result.status).toBe("VERIFIED");
      expect(prisma.studentExistingLicense.update).toHaveBeenCalledWith({
        where: { id: "license-1" },
        data: expect.any(Object),
        include: { class: true, file: true },
      });
    });

    it("should throw error when license not found", async () => {
      prisma.studentExistingLicense.findFirst.mockResolvedValue(null);

      await expect(
        updateStudentExistingLicense("non-existent", { status: "VERIFIED" })
      ).rejects.toThrow("License not found");
    });

    it("should connect verifier when status is changed", async () => {
      prisma.studentExistingLicense.findFirst.mockResolvedValue({
        id: "license-1",
        status: "PENDING",
        file_id: null,
      });
      prisma.studentExistingLicense.update.mockResolvedValue({
        id: "license-1",
        status: "VERIFIED",
      });
      // Mock accountRole to return admin role for trusted role check
      prisma.accountRole.findMany.mockResolvedValue([{ role: { name: "admin" } }]);

      await updateStudentExistingLicense(
        "license-1",
        { status: "VERIFIED" },
        "verifier-1",
        "verifier-1"
      );

      expect(prisma.studentExistingLicense.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            verifier: { connect: { id: "verifier-1" } },
            verified_at: expect.any(Date),
          }),
        })
      );
    });
  });

  describe("deleteStudentExistingLicense", () => {
    it("should soft delete a license when no dependent classes", async () => {
      prisma.studentExistingLicense.findFirst.mockResolvedValue({
        id: "license-1",
        class_id: "class-B",
        class: { id: "class-B", name: "B" },
        student: {
          classes: [], // No enrolled classes
        },
      });
      prisma.studentExistingLicense.update.mockResolvedValue({
        id: "license-1",
        deleted_at: expect.any(Date),
      });

      const result = await deleteStudentExistingLicense("license-1");

      expect(result.deleted_at).toBeDefined();
      expect(prisma.studentExistingLicense.update).toHaveBeenCalledWith({
        where: { id: "license-1" },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should soft delete a license when enrolled classes dont depend on it", async () => {
      prisma.studentExistingLicense.findFirst.mockResolvedValue({
        id: "license-1",
        class_id: "class-A1",
        class: { id: "class-A1", name: "A1" },
        student: {
          classes: [{ id: "class-A2", name: "A2" }], // Enrolled in A2
        },
      });
      // A2 does not require A1 as prerequisite
      prisma.licensePrerequisite.findMany.mockResolvedValue([]);
      prisma.studentExistingLicense.update.mockResolvedValue({
        id: "license-1",
        deleted_at: expect.any(Date),
      });

      const result = await deleteStudentExistingLicense("license-1");

      expect(result.deleted_at).toBeDefined();
    });

    it("should throw error when license not found", async () => {
      prisma.studentExistingLicense.findFirst.mockResolvedValue(null);

      await expect(deleteStudentExistingLicense("non-existent")).rejects.toThrow(
        "License not found"
      );
    });

    it("should throw error when student is enrolled in class that requires this license", async () => {
      prisma.studentExistingLicense.findFirst.mockResolvedValue({
        id: "license-B",
        class_id: "class-B",
        class: { id: "class-B", name: "B" },
        student: {
          classes: [
            { id: "class-BE", name: "BE" }, // Student is enrolled in BE which requires B
          ],
        },
      });
      // BE requires B as prerequisite
      prisma.licensePrerequisite.findMany.mockResolvedValue([
        {
          id: "prereq-1",
          target_class_id: "class-BE",
          required_class_id: "class-B",
          target_class: { name: "BE" },
        },
      ]);

      await expect(deleteStudentExistingLicense("license-B")).rejects.toThrow(
        "Cannot delete this license. The student is enrolled in class(es) that require it: BE"
      );
    });

    it("should throw error with multiple dependent classes", async () => {
      prisma.studentExistingLicense.findFirst.mockResolvedValue({
        id: "license-B",
        class_id: "class-B",
        class: { id: "class-B", name: "B" },
        student: {
          classes: [
            { id: "class-BE", name: "BE" },
            { id: "class-B96", name: "B96" },
          ],
        },
      });
      // Both BE and B96 require B as prerequisite
      prisma.licensePrerequisite.findMany.mockResolvedValue([
        {
          id: "prereq-1",
          target_class_id: "class-BE",
          required_class_id: "class-B",
          target_class: { name: "BE" },
        },
        {
          id: "prereq-2",
          target_class_id: "class-B96",
          required_class_id: "class-B",
          target_class: { name: "B96" },
        },
      ]);

      await expect(deleteStudentExistingLicense("license-B")).rejects.toThrow(
        "Cannot delete this license. The student is enrolled in class(es) that require it: BE, B96"
      );
    });
  });
});

// ============================================================================
// Student Compliance Documents Tests
// ============================================================================

describe("Student Compliance Documents", () => {
  let prisma: any;
  let getStudentComplianceDocuments: any;
  let createStudentComplianceDocument: any;
  let updateStudentComplianceDocument: any;
  let deleteStudentComplianceDocument: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import("../../../../src/services/db/fahrschule/studentLicenseService.js");
    getStudentComplianceDocuments = service.getStudentComplianceDocuments;
    createStudentComplianceDocument = service.createStudentComplianceDocument;
    updateStudentComplianceDocument = service.updateStudentComplianceDocument;
    deleteStudentComplianceDocument = service.deleteStudentComplianceDocument;
  });

  describe("getStudentComplianceDocuments", () => {
    it("should return all compliance documents for a student", async () => {
      const mockDocs = [
        {
          id: "doc-1",
          student_id: "student-1",
          document_type: "FIRST_AID",
          status: "VERIFIED",
        },
        {
          id: "doc-2",
          student_id: "student-1",
          document_type: "EYE_TEST",
          status: "PENDING_SUBMISSION",
        },
      ];

      prisma.studentComplianceDocument.findMany.mockResolvedValue(mockDocs);

      const result = await getStudentComplianceDocuments("student-1");

      expect(result).toEqual(mockDocs);
      expect(prisma.studentComplianceDocument.findMany).toHaveBeenCalledWith({
        where: {
          student_id: "student-1",
          deleted_at: null,
        },
        include: {
          file: true,
          verifier: {
            select: {
              id: true,
              email: true,
            },
          },
        },
        orderBy: { created_at: "desc" },
      });
    });
  });

  describe("createStudentComplianceDocument", () => {
    it("should create a new compliance document", async () => {
      prisma.studentComplianceDocument.create.mockResolvedValue({
        id: "new-doc-1",
        student_id: "student-1",
        document_type: "FIRST_AID",
        status: "PENDING_SUBMISSION",
        issue_date: new Date("2024-01-15"),
      });

      const result = await createStudentComplianceDocument({
        student_id: "student-1",
        document_type: "FIRST_AID",
        issue_date: new Date("2024-01-15"),
      });

      expect(result.id).toBe("new-doc-1");
      expect(result.status).toBe("PENDING_SUBMISSION");
      expect(prisma.studentComplianceDocument.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            student_id: "student-1",
            document_type: "FIRST_AID",
            status: "PENDING_SUBMISSION",
          }),
        })
      );
    });

    it("should create document with all optional fields", async () => {
      prisma.studentComplianceDocument.create.mockResolvedValue({
        id: "new-doc-1",
        issuer_name: "Red Cross",
        certificate_number: "FA-12345",
        file_id: "file-1",
        notes: "Completed in Munich",
      });

      await createStudentComplianceDocument({
        student_id: "student-1",
        document_type: "FIRST_AID",
        issue_date: new Date("2024-01-15"),
        expiry_date: new Date("2026-01-15"),
        issuer_name: "Red Cross",
        certificate_number: "FA-12345",
        file_id: "file-1",
        notes: "Completed in Munich",
      });

      expect(prisma.studentComplianceDocument.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            issuer_name: "Red Cross",
            certificate_number: "FA-12345",
            file_id: "file-1",
            notes: "Completed in Munich",
          }),
        })
      );
    });
  });

  describe("updateStudentComplianceDocument", () => {
    it("should update a compliance document", async () => {
      prisma.studentComplianceDocument.findFirst.mockResolvedValue({
        id: "doc-1",
        status: "PENDING_SUBMISSION",
      });
      prisma.studentComplianceDocument.update.mockResolvedValue({
        id: "doc-1",
        status: "VERIFIED",
      });

      const result = await updateStudentComplianceDocument("doc-1", {
        status: "VERIFIED",
      });

      expect(result.status).toBe("VERIFIED");
    });

    it("should throw error when document not found", async () => {
      prisma.studentComplianceDocument.findFirst.mockResolvedValue(null);

      await expect(
        updateStudentComplianceDocument("non-existent", { status: "VERIFIED" })
      ).rejects.toThrow("Document not found");
    });

    it("should connect file when file_id is provided", async () => {
      prisma.studentComplianceDocument.findFirst.mockResolvedValue({
        id: "doc-1",
      });
      prisma.studentComplianceDocument.update.mockResolvedValue({
        id: "doc-1",
        file_id: "file-1",
      });

      await updateStudentComplianceDocument("doc-1", { file_id: "file-1" });

      expect(prisma.studentComplianceDocument.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            file: { connect: { id: "file-1" } },
          }),
        })
      );
    });

    it("should disconnect file when file_id is null", async () => {
      prisma.studentComplianceDocument.findFirst.mockResolvedValue({
        id: "doc-1",
        file_id: "file-1",
      });
      prisma.studentComplianceDocument.update.mockResolvedValue({
        id: "doc-1",
        file_id: null,
      });

      await updateStudentComplianceDocument("doc-1", { file_id: null });

      expect(prisma.studentComplianceDocument.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            file: { disconnect: true },
          }),
        })
      );
    });
  });

  describe("deleteStudentComplianceDocument", () => {
    it("should soft delete a compliance document", async () => {
      prisma.studentComplianceDocument.findFirst.mockResolvedValue({
        id: "doc-1",
      });
      prisma.studentComplianceDocument.update.mockResolvedValue({
        id: "doc-1",
        deleted_at: expect.any(Date),
      });

      const result = await deleteStudentComplianceDocument("doc-1");

      expect(result.deleted_at).toBeDefined();
    });

    it("should throw error when document not found", async () => {
      prisma.studentComplianceDocument.findFirst.mockResolvedValue(null);

      await expect(deleteStudentComplianceDocument("non-existent")).rejects.toThrow(
        "Document not found"
      );
    });
  });
});

// ============================================================================
// Student Exams Tests
// ============================================================================

describe("Student Exams", () => {
  let prisma: any;
  let getStudentExams: any;
  let getStudentExamById: any;
  let getStudentExamStats: any;
  let createStudentExam: any;
  let updateStudentExam: any;
  let deleteStudentExam: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import("../../../../src/services/db/fahrschule/studentLicenseService.js");
    getStudentExams = service.getStudentExams;
    getStudentExamById = service.getStudentExamById;
    getStudentExamStats = service.getStudentExamStats;
    createStudentExam = service.createStudentExam;
    updateStudentExam = service.updateStudentExam;
    deleteStudentExam = service.deleteStudentExam;
  });

  describe("getStudentExams", () => {
    it("should return all exams for a student", async () => {
      const mockExams = [
        {
          id: "exam-1",
          student_id: "student-1",
          exam_type: "THEORY",
          result: "PASSED",
          class: { id: "class-B", name: "B" },
          test_planner: null,
        },
        {
          id: "exam-2",
          student_id: "student-1",
          exam_type: "PRACTICAL",
          result: null,
          class: { id: "class-B", name: "B" },
          test_planner: { id: "plan-1", date: "2024-03-15", test_center: { name: "TÜV" } },
        },
      ];

      prisma.studentExam.findMany.mockResolvedValue(mockExams);

      const result = await getStudentExams("student-1");

      expect(result).toEqual(mockExams);
      expect(prisma.studentExam.findMany).toHaveBeenCalledWith({
        where: {
          student_id: "student-1",
          deleted_at: null,
        },
        include: {
          class: true,
          test_planner: {
            include: {
              test_center: true,
            },
          },
        },
        orderBy: { scheduled_date: "desc" },
      });
    });
  });

  describe("getStudentExamById", () => {
    it("should return a single exam by id", async () => {
      const mockExam = {
        id: "exam-1",
        student_id: "student-1",
        exam_type: "THEORY",
        result: "PASSED",
        class: { id: "class-B", name: "B" },
        test_planner: { id: "plan-1", test_center: { name: "TÜV" } },
      };

      prisma.studentExam.findFirst.mockResolvedValue(mockExam);

      const result = await getStudentExamById("exam-1");

      expect(result).toEqual(mockExam);
      expect(prisma.studentExam.findFirst).toHaveBeenCalledWith({
        where: {
          id: "exam-1",
          deleted_at: null,
        },
        include: {
          class: true,
          test_planner: {
            include: {
              test_center: true,
            },
          },
        },
      });
    });

    it("should return null when exam not found", async () => {
      prisma.studentExam.findFirst.mockResolvedValue(null);

      const result = await getStudentExamById("non-existent");

      expect(result).toBeNull();
    });
  });

  describe("getStudentExamStats", () => {
    it("should return comprehensive exam statistics", async () => {
      prisma.studentExam.count.mockResolvedValue(5);
      prisma.studentExam.groupBy.mockImplementation((args: any) => {
        if (args.by[0] === "exam_type") {
          return Promise.resolve([
            { exam_type: "THEORY", _count: 3 },
            { exam_type: "PRACTICAL", _count: 2 },
          ]);
        }
        if (args.by[0] === "result") {
          return Promise.resolve([
            { result: "PASSED", _count: 3 },
            { result: "FAILED", _count: 1 },
          ]);
        }
        if (args.by[0] === "class_id") {
          return Promise.resolve([
            { class_id: "class-B", _count: 3, _max: { attempt_number: 2 } },
            { class_id: "class-A", _count: 2, _max: { attempt_number: 1 } },
          ]);
        }
        return Promise.resolve([]);
      });

      const result = await getStudentExamStats("student-1");

      expect(result.total).toBe(5);
      expect(result.passed).toBe(3);
      expect(result.failed).toBe(1);
      expect(result.passRate).toBe(75); // 3/(3+1) = 75%
      expect(result.byType).toEqual({ THEORY: 3, PRACTICAL: 2 });
      expect(result.byClass).toHaveLength(2);
    });

    it("should return null passRate when no completed exams", async () => {
      prisma.studentExam.count.mockResolvedValue(2);
      prisma.studentExam.groupBy.mockImplementation((args: any) => {
        if (args.by[0] === "exam_type") {
          return Promise.resolve([{ exam_type: "THEORY", _count: 2 }]);
        }
        if (args.by[0] === "result") {
          return Promise.resolve([]); // No results yet
        }
        return Promise.resolve([]);
      });

      const result = await getStudentExamStats("student-1");

      expect(result.passRate).toBeNull();
      expect(result.pending).toBe(2);
    });
  });

  describe("createStudentExam", () => {
    it("should create a new exam with attempt number 1", async () => {
      prisma.studentExam.count.mockResolvedValue(0);
      prisma.studentExam.create.mockResolvedValue({
        id: "new-exam-1",
        student_id: "student-1",
        class_id: "class-B",
        exam_type: "THEORY",
        attempt_number: 1,
        class: { id: "class-B", name: "B" },
      });

      const result = await createStudentExam({
        student_id: "student-1",
        class_id: "class-B",
        exam_type: "THEORY",
        scheduled_date: new Date("2024-03-15"),
      });

      expect(result.attempt_number).toBe(1);
      expect(prisma.studentExam.count).toHaveBeenCalled();
    });

    it("should increment attempt number for retakes", async () => {
      prisma.studentExam.count.mockResolvedValue(2);
      prisma.studentExam.create.mockResolvedValue({
        id: "new-exam-3",
        attempt_number: 3,
      });

      const result = await createStudentExam({
        student_id: "student-1",
        class_id: "class-B",
        exam_type: "THEORY",
        scheduled_date: new Date("2024-03-15"),
      });

      expect(result.attempt_number).toBe(3);
      expect(prisma.studentExam.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            attempt_number: 3,
          }),
        })
      );
    });

    it("should create exam with all optional fields", async () => {
      prisma.studentExam.count.mockResolvedValue(0);
      prisma.studentExam.create.mockResolvedValue({
        id: "new-exam-1",
        examiner_name: "Herr Schmidt",
        exam_location: "TÜV Munich",
        notes: "Morning session",
        fee_amount: 91.75,
      });

      await createStudentExam({
        student_id: "student-1",
        class_id: "class-B",
        exam_type: "PRACTICAL",
        scheduled_date: new Date("2024-03-15"),
        examiner_name: "Herr Schmidt",
        exam_location: "TÜV Munich",
        notes: "Morning session",
        fee_amount: 91.75,
      });

      expect(prisma.studentExam.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            examiner_name: "Herr Schmidt",
            exam_location: "TÜV Munich",
            notes: "Morning session",
            fee_amount: 91.75,
          }),
        })
      );
    });
  });

  describe("updateStudentExam", () => {
    it("should update an exam", async () => {
      prisma.studentExam.findFirst.mockResolvedValue({
        id: "exam-1",
        result: null,
      });
      prisma.studentExam.update.mockResolvedValue({
        id: "exam-1",
        result: "PASSED",
        class: { id: "class-B", name: "B" },
      });

      const result = await updateStudentExam("exam-1", {
        result: "PASSED",
        actual_date: new Date("2024-03-15"),
      });

      expect(result.result).toBe("PASSED");
    });

    it("should throw error when exam not found", async () => {
      prisma.studentExam.findFirst.mockResolvedValue(null);

      await expect(updateStudentExam("non-existent", { result: "PASSED" })).rejects.toThrow(
        "Exam not found"
      );
    });

    it("should update fee_paid status", async () => {
      prisma.studentExam.findFirst.mockResolvedValue({
        id: "exam-1",
        fee_paid: false,
      });
      prisma.studentExam.update.mockResolvedValue({
        id: "exam-1",
        fee_paid: true,
      });

      await updateStudentExam("exam-1", { fee_paid: true });

      expect(prisma.studentExam.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            fee_paid: true,
          }),
        })
      );
    });
  });

  describe("deleteStudentExam", () => {
    it("should soft delete an exam", async () => {
      prisma.studentExam.findFirst.mockResolvedValue({
        id: "exam-1",
      });
      prisma.studentExam.update.mockResolvedValue({
        id: "exam-1",
        deleted_at: expect.any(Date),
      });

      const result = await deleteStudentExam("exam-1");

      expect(result.deleted_at).toBeDefined();
    });

    it("should throw error when exam not found", async () => {
      prisma.studentExam.findFirst.mockResolvedValue(null);

      await expect(deleteStudentExam("non-existent")).rejects.toThrow("Exam not found");
    });
  });
});

// ============================================================================
// License Applications Tests
// ============================================================================

describe("License Applications", () => {
  let prisma: any;
  let getStudentLicenseApplications: any;
  let createLicenseApplication: any;
  let updateLicenseApplication: any;
  let deleteLicenseApplication: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import("../../../../src/services/db/fahrschule/studentLicenseService.js");
    getStudentLicenseApplications = service.getStudentLicenseApplications;
    createLicenseApplication = service.createLicenseApplication;
    updateLicenseApplication = service.updateLicenseApplication;
    deleteLicenseApplication = service.deleteLicenseApplication;
  });

  describe("getStudentLicenseApplications", () => {
    it("should return all applications for a student", async () => {
      const mockApps = [
        {
          id: "app-1",
          student_id: "student-1",
          class_id: "class-B",
          status: "SUBMITTED",
          class: { id: "class-B", name: "B" },
        },
      ];

      prisma.licenseApplication.findMany.mockResolvedValue(mockApps);

      const result = await getStudentLicenseApplications("student-1");

      expect(result).toEqual(mockApps);
      expect(prisma.licenseApplication.findMany).toHaveBeenCalledWith({
        where: {
          student_id: "student-1",
          deleted_at: null,
        },
        include: {
          class: true,
        },
        orderBy: { created_at: "desc" },
      });
    });
  });

  describe("createLicenseApplication", () => {
    it("should create a new application", async () => {
      prisma.student.findFirst.mockResolvedValue({ id: "student-1" }); // Student is enrolled
      prisma.licenseApplication.findFirst.mockResolvedValue(null);
      prisma.licenseApplication.create.mockResolvedValue({
        id: "new-app-1",
        student_id: "student-1",
        class_id: "class-B",
        status: "NOT_STARTED",
        class: { id: "class-B", name: "B" },
      });

      const result = await createLicenseApplication({
        student_id: "student-1",
        class_id: "class-B",
      });

      expect(result.id).toBe("new-app-1");
      expect(result.status).toBe("NOT_STARTED");
    });

    it("should throw error when student is not enrolled in class", async () => {
      prisma.student.findFirst.mockResolvedValue(null); // Student not enrolled

      await expect(
        createLicenseApplication({
          student_id: "student-1",
          class_id: "class-B",
        })
      ).rejects.toThrow("Student is not enrolled in this class");
    });

    it("should throw error when application already exists", async () => {
      prisma.student.findFirst.mockResolvedValue({ id: "student-1" }); // Student is enrolled
      prisma.licenseApplication.findFirst.mockResolvedValue({
        id: "existing-app",
        student_id: "student-1",
        class_id: "class-B",
      });

      await expect(
        createLicenseApplication({
          student_id: "student-1",
          class_id: "class-B",
        })
      ).rejects.toThrow("Application for this class already exists");
    });

    it("should create application with notes", async () => {
      prisma.student.findFirst.mockResolvedValue({ id: "student-1" }); // Student is enrolled
      prisma.licenseApplication.findFirst.mockResolvedValue(null);
      prisma.licenseApplication.create.mockResolvedValue({
        id: "new-app-1",
        notes: "Priority processing requested",
      });

      await createLicenseApplication({
        student_id: "student-1",
        class_id: "class-B",
        notes: "Priority processing requested",
      });

      expect(prisma.licenseApplication.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            notes: "Priority processing requested",
          }),
        })
      );
    });
  });

  describe("updateLicenseApplication", () => {
    it("should update an application", async () => {
      prisma.licenseApplication.findFirst.mockResolvedValue({
        id: "app-1",
        status: "NOT_STARTED",
      });
      prisma.licenseApplication.update.mockResolvedValue({
        id: "app-1",
        status: "SUBMITTED",
        submission_date: new Date("2024-03-01"),
        class: { id: "class-B", name: "B" },
      });

      const result = await updateLicenseApplication("app-1", {
        status: "SUBMITTED",
        submission_date: new Date("2024-03-01"),
      });

      expect(result.status).toBe("SUBMITTED");
    });

    it("should throw error when application not found", async () => {
      prisma.licenseApplication.findFirst.mockResolvedValue(null);

      await expect(
        updateLicenseApplication("non-existent", { status: "SUBMITTED" })
      ).rejects.toThrow("Application not found");
    });

    it("should update with approval details", async () => {
      prisma.licenseApplication.findFirst.mockResolvedValue({
        id: "app-1",
        status: "SUBMITTED",
      });
      prisma.licenseApplication.update.mockResolvedValue({
        id: "app-1",
        status: "APPROVED",
        approval_date: new Date("2024-03-15"),
        authority_reference: "KBA-2024-12345",
      });

      await updateLicenseApplication("app-1", {
        status: "APPROVED",
        approval_date: new Date("2024-03-15"),
        authority_reference: "KBA-2024-12345",
      });

      expect(prisma.licenseApplication.update).toHaveBeenCalled();
    });

    it("should update with rejection details", async () => {
      prisma.licenseApplication.findFirst.mockResolvedValue({
        id: "app-1",
        status: "SUBMITTED",
      });
      prisma.licenseApplication.update.mockResolvedValue({
        id: "app-1",
        status: "REJECTED",
        rejection_reason: "Missing documentation",
      });

      await updateLicenseApplication("app-1", {
        status: "REJECTED",
        rejection_reason: "Missing documentation",
      });

      expect(prisma.licenseApplication.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            rejection_reason: "Missing documentation",
          }),
        })
      );
    });
  });

  describe("deleteLicenseApplication", () => {
    it("should soft delete an application", async () => {
      prisma.licenseApplication.findFirst.mockResolvedValue({
        id: "app-1",
      });
      prisma.licenseApplication.update.mockResolvedValue({
        id: "app-1",
        deleted_at: expect.any(Date),
      });

      const result = await deleteLicenseApplication("app-1");

      expect(result.deleted_at).toBeDefined();
    });

    it("should throw error when application not found", async () => {
      prisma.licenseApplication.findFirst.mockResolvedValue(null);

      await expect(deleteLicenseApplication("non-existent")).rejects.toThrow(
        "Application not found"
      );
    });
  });
});

// ============================================================================
// Validation Helper Tests
// ============================================================================

describe("validateStudentForClass", () => {
  let validateStudentForClass: any;
  let performFullValidation: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    const validationService = await import(
      "../../../../src/services/db/fahrschule/licenseValidationService.js"
    );
    performFullValidation = validationService.performFullValidation;
    const service = await import("../../../../src/services/db/fahrschule/studentLicenseService.js");
    validateStudentForClass = service.validateStudentForClass;
  });

  it("should delegate to performFullValidation", async () => {
    (performFullValidation as jest.Mock<any>).mockResolvedValue({
      isValid: true,
      errors: [],
      warnings: [],
    });

    const result = await validateStudentForClass("student-1", "class-B");

    expect(performFullValidation).toHaveBeenCalledWith("student-1", "class-B");
    expect(result.isValid).toBe(true);
  });
});

// ============================================================================
// Auto-Create License Applications Tests
// ============================================================================

describe("autoCreateLicenseApplicationsForClasses", () => {
  let autoCreateLicenseApplicationsForClasses: any;
  let prisma: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import("../../../../src/services/db/fahrschule/studentLicenseService.js");
    autoCreateLicenseApplicationsForClasses = service.autoCreateLicenseApplicationsForClasses;
  });

  it("should create new applications for classes without existing applications", async () => {
    prisma.licenseApplication.findMany.mockResolvedValue([]); // No existing applications
    prisma.licenseApplication.create.mockResolvedValue({ id: "new-app" });

    const result = await autoCreateLicenseApplicationsForClasses("student-1", [
      "class-B",
      "class-A1",
    ]);

    expect(result.created).toEqual(["class-B", "class-A1"]);
    expect(result.restored).toEqual([]);
    expect(result.existing).toEqual([]);
    expect(result.errors).toEqual([]);
    expect(prisma.licenseApplication.create).toHaveBeenCalledTimes(2);
  });

  it("should skip classes that already have active applications", async () => {
    prisma.licenseApplication.findMany.mockResolvedValue([
      { id: "app-1", class_id: "class-B", deleted_at: null }, // Active application
    ]);

    const result = await autoCreateLicenseApplicationsForClasses("student-1", ["class-B"]);

    expect(result.created).toEqual([]);
    expect(result.restored).toEqual([]);
    expect(result.existing).toEqual(["class-B"]);
    expect(result.errors).toEqual([]);
    expect(prisma.licenseApplication.create).not.toHaveBeenCalled();
  });

  it("should restore archived applications instead of creating new ones", async () => {
    const pastDate = new Date("2024-01-01");
    prisma.licenseApplication.findMany.mockResolvedValue([
      { id: "archived-app", class_id: "class-B", deleted_at: pastDate }, // Archived
    ]);
    prisma.licenseApplication.update.mockResolvedValue({ id: "archived-app", deleted_at: null });

    const result = await autoCreateLicenseApplicationsForClasses("student-1", ["class-B"]);

    expect(result.created).toEqual([]);
    expect(result.restored).toEqual(["class-B"]);
    expect(result.existing).toEqual([]);
    expect(result.errors).toEqual([]);
    expect(prisma.licenseApplication.update).toHaveBeenCalledWith({
      where: { id: "archived-app" },
      data: { deleted_at: null },
    });
  });

  it("should return empty result for empty class list", async () => {
    const result = await autoCreateLicenseApplicationsForClasses("student-1", []);

    expect(result.created).toEqual([]);
    expect(result.restored).toEqual([]);
    expect(result.existing).toEqual([]);
    expect(result.errors).toEqual([]);
    expect(prisma.licenseApplication.findMany).not.toHaveBeenCalled();
  });

  it("should handle mixed scenarios (create, restore, skip)", async () => {
    const pastDate = new Date("2024-01-01");
    prisma.licenseApplication.findMany.mockResolvedValue([
      { id: "active-app", class_id: "class-A", deleted_at: null }, // Active - skip
      { id: "archived-app", class_id: "class-B", deleted_at: pastDate }, // Archived - restore
    ]);
    prisma.licenseApplication.update.mockResolvedValue({ id: "archived-app" });
    prisma.licenseApplication.create.mockResolvedValue({ id: "new-app" });

    const result = await autoCreateLicenseApplicationsForClasses("student-1", [
      "class-A", // Skip (active)
      "class-B", // Restore (archived)
      "class-C", // Create (new)
    ]);

    expect(result.existing).toEqual(["class-A"]);
    expect(result.restored).toEqual(["class-B"]);
    expect(result.created).toEqual(["class-C"]);
    expect(result.errors).toEqual([]);
  });
});
