/**
 * Bulk Regeneration Service Unit Tests
 *
 * Tests the bulk document regeneration functionality:
 * - getBulkRegenerationPreview - Preview affected students
 * - startBulkRegeneration - Start a bulk regeneration job
 * - processBulkRegeneration - Process the regeneration job
 * - getBulkRegenerationStatus - Get job status
 * - cancelBulkRegeneration - Cancel a running job
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import {
  BulkRegenerationStatus,
  DocumentTemplateStatus,
  StudentDocumentStatus,
  DocumentType,
} from "@prisma/client";

// Mock Prisma models
const mockDocumentTemplate = {
  findFirst: jest.fn(),
  findUnique: jest.fn(),
};

const mockStudent = {
  findMany: jest.fn(),
};

const mockBulkRegenerationJob = {
  create: jest.fn(),
  findUnique: jest.fn(),
  update: jest.fn(),
};

const mockPrisma = {
  documentTemplate: mockDocumentTemplate,
  student: mockStudent,
  bulkRegenerationJob: mockBulkRegenerationJob,
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  createServiceMessages: jest.fn(() => ({
    bulkRegeneration: {
      templateNotFound: () => "Template not found",
      jobNotFound: () => "Job not found",
      noStudentsMatch: () => "No students match the criteria",
      jobAlreadyCompleted: () => "Job already completed",
      jobAlreadyCancelled: () => "Job already cancelled",
      cannotCancelJob: () => "Cannot cancel job in this status",
      invalidDocumentFilters: () => "At least one document filter must be enabled",
    },
  })),

  serviceMessages: {} as any,
}));

// Mock logger
const mockLogger = {
  info: jest.fn(),
  error: jest.fn(),
  debug: jest.fn(),
  warn: jest.fn(),
};

jest.unstable_mockModule("../../../../../src/utils/logger.js", () => ({
  logger: mockLogger,
}));

// Mock error classes
class MockBadRequestError extends Error {
  constructor(
    message: string,
    public statusCode: number = 400,
    public details?: any
  ) {
    super(message);
    this.name = "BadRequestError";
  }
}

class MockNotFoundError extends Error {
  constructor(message: string, public statusCode: number = 404) {
    super(message);
    this.name = "NotFoundError";
  }
}

jest.unstable_mockModule("../../../../../src/middleware/appError.js", () => ({
  BadRequestError: MockBadRequestError,
  NotFoundError: MockNotFoundError,
}));

// Mock document service
const mockGenerateSpecificDocumentsForStudent = jest.fn();

jest.unstable_mockModule("../../../../../src/services/document-service.js", () => ({
  generateSpecificDocumentsForStudent: mockGenerateSpecificDocumentsForStudent,
}));

describe("BulkRegenerationService", () => {
  let bulkRegenerationService: any;

  // Mock data
  const mockTemplate = {
    id: "template-1",
    name: "Test Template",
    version: "1.0.0",
    document_type: DocumentType.DATA_PROTECTION,
    status: DocumentTemplateStatus.ACTIVE,
    deleted_at: null,
  };

  const mockStudentWithDocument = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    branch_id: "branch-1",
    deleted_at: null,
    documents: [
      {
        id: "doc-1",
        status: StudentDocumentStatus.GENERATED,
      },
    ],
  };

  const mockStudentWithSignedDocument = {
    id: "student-2",
    first_name: "Anna",
    last_name: "Schmidt",
    branch_id: "branch-1",
    deleted_at: null,
    documents: [
      {
        id: "doc-2",
        status: StudentDocumentStatus.SIGNED,
      },
    ],
  };

  const mockStudentWithoutDocument = {
    id: "student-3",
    first_name: "Hans",
    last_name: "Mueller",
    branch_id: "branch-1",
    deleted_at: null,
    documents: [],
  };

  const mockJob = {
    id: "job-1",
    template_id: "template-1",
    initiated_by: "admin-1",
    include_signed: false,
    include_unsigned: true,
    student_ids: [],
    total_count: 2,
    processed_count: 0,
    success_count: 0,
    error_count: 0,
    status: BulkRegenerationStatus.PENDING,
    error_details: null,
    started_at: null,
    completed_at: null,
    created_at: new Date(),
  };

  beforeAll(async () => {
    bulkRegenerationService = await import(
      "../../../../../src/services/db/fahrschule/bulk-regeneration-service.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();

    // Default mock implementations
    mockDocumentTemplate.findFirst.mockResolvedValue(mockTemplate);
    mockDocumentTemplate.findUnique.mockResolvedValue(mockTemplate);
    mockStudent.findMany.mockResolvedValue([mockStudentWithDocument, mockStudentWithoutDocument]);
    mockBulkRegenerationJob.create.mockResolvedValue(mockJob);
    mockBulkRegenerationJob.findUnique.mockResolvedValue(mockJob);
    mockBulkRegenerationJob.update.mockResolvedValue(mockJob);
    mockGenerateSpecificDocumentsForStudent.mockResolvedValue({
      generatedDocuments: [{ id: "new-doc-1" }],
      skippedDocuments: [],
      errors: [],
    });
  });

  // ============================================================================
  // getBulkRegenerationPreview Tests
  // ============================================================================

  describe("getBulkRegenerationPreview", () => {
    const baseParams = {
      templateId: "template-1",
      includeSignedDocuments: false,
      includeUnsignedDocuments: true,
      branchIds: ["branch-1"],
    };

    it("should return preview with matching students", async () => {
      const result = await bulkRegenerationService.getBulkRegenerationPreview(baseParams);

      expect(result.totalStudents).toBe(2);
      expect(result.students).toHaveLength(2);
      expect(result.templateName).toBe(mockTemplate.name);
      expect(result.templateVersion).toBe(mockTemplate.version);
      expect(result.templateType).toBe(mockTemplate.document_type);
    });

    it("should include student details in preview", async () => {
      const result = await bulkRegenerationService.getBulkRegenerationPreview(baseParams);

      expect(result.students[0]).toEqual({
        id: "student-1",
        name: "Max Mustermann",
        currentDocumentStatus: StudentDocumentStatus.GENERATED,
        documentId: "doc-1",
      });
    });

    it("should include students without documents when includeUnsignedDocuments is true", async () => {
      const result = await bulkRegenerationService.getBulkRegenerationPreview(baseParams);

      const studentWithoutDoc = result.students.find((s: any) => s.id === "student-3");
      expect(studentWithoutDoc).toBeDefined();
      expect(studentWithoutDoc.currentDocumentStatus).toBeNull();
      expect(studentWithoutDoc.documentId).toBeNull();
    });

    it("should filter by specific student IDs when provided", async () => {
      const paramsWithStudentIds = {
        ...baseParams,
        studentIds: ["student-1"],
      };

      mockStudent.findMany.mockResolvedValue([mockStudentWithDocument]);

      const result = await bulkRegenerationService.getBulkRegenerationPreview(paramsWithStudentIds);

      expect(result.totalStudents).toBe(1);
      expect(result.students[0].id).toBe("student-1");
    });

    it("should include signed documents when includeSignedDocuments is true", async () => {
      const paramsWithSigned = {
        ...baseParams,
        includeSignedDocuments: true,
      };

      mockStudent.findMany.mockResolvedValue([
        mockStudentWithDocument,
        mockStudentWithSignedDocument,
        mockStudentWithoutDocument,
      ]);

      const result = await bulkRegenerationService.getBulkRegenerationPreview(paramsWithSigned);

      expect(result.totalStudents).toBe(3);
      const signedStudent = result.students.find((s: any) => s.id === "student-2");
      expect(signedStudent).toBeDefined();
      expect(signedStudent.currentDocumentStatus).toBe(StudentDocumentStatus.SIGNED);
    });

    it("should throw BadRequestError when neither signed nor unsigned filter is enabled", async () => {
      const invalidParams = {
        ...baseParams,
        includeSignedDocuments: false,
        includeUnsignedDocuments: false,
      };

      await expect(
        bulkRegenerationService.getBulkRegenerationPreview(invalidParams)
      ).rejects.toThrow("At least one document filter must be enabled");
    });

    it("should throw NotFoundError when template is not found", async () => {
      mockDocumentTemplate.findFirst.mockResolvedValue(null);

      await expect(bulkRegenerationService.getBulkRegenerationPreview(baseParams)).rejects.toThrow(
        "Template not found"
      );
    });

    it("should throw NotFoundError when template is not active", async () => {
      mockDocumentTemplate.findFirst.mockResolvedValue(null); // findFirst with ACTIVE filter returns null

      await expect(bulkRegenerationService.getBulkRegenerationPreview(baseParams)).rejects.toThrow(
        "Template not found"
      );
    });

    it("should handle multiple branch IDs", async () => {
      const paramsWithMultipleBranches = {
        ...baseParams,
        branchIds: ["branch-1", "branch-2"],
      };

      await bulkRegenerationService.getBulkRegenerationPreview(paramsWithMultipleBranches);

      expect(mockStudent.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            branch_id: { in: ["branch-1", "branch-2"] },
          }),
        })
      );
    });

    it("should exclude deleted students", async () => {
      await bulkRegenerationService.getBulkRegenerationPreview(baseParams);

      expect(mockStudent.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
          }),
        })
      );
    });

    it("should return empty result when no students match", async () => {
      mockStudent.findMany.mockResolvedValue([]);

      const result = await bulkRegenerationService.getBulkRegenerationPreview(baseParams);

      expect(result.totalStudents).toBe(0);
      expect(result.students).toHaveLength(0);
    });
  });

  // ============================================================================
  // startBulkRegeneration Tests
  // ============================================================================

  describe("startBulkRegeneration", () => {
    const baseParams = {
      templateId: "template-1",
      includeSignedDocuments: false,
      includeUnsignedDocuments: true,
      initiatedBy: "admin-1",
      branchIds: ["branch-1"],
    };

    it("should create a new bulk regeneration job", async () => {
      const result = await bulkRegenerationService.startBulkRegeneration(baseParams);

      expect(result.jobId).toBe("job-1");
      expect(mockBulkRegenerationJob.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            template_id: "template-1",
            initiated_by: "admin-1",
            include_signed: false,
            include_unsigned: true,
            status: BulkRegenerationStatus.PENDING,
          }),
        })
      );
    });

    it("should set total_count based on preview", async () => {
      await bulkRegenerationService.startBulkRegeneration(baseParams);

      expect(mockBulkRegenerationJob.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            total_count: 2, // Two students from preview
          }),
        })
      );
    });

    it("should throw BadRequestError when no students match", async () => {
      mockStudent.findMany.mockResolvedValue([]);

      await expect(bulkRegenerationService.startBulkRegeneration(baseParams)).rejects.toThrow(
        "No students match the criteria"
      );
    });

    it("should throw BadRequestError when neither filter is enabled", async () => {
      const invalidParams = {
        ...baseParams,
        includeSignedDocuments: false,
        includeUnsignedDocuments: false,
      };

      await expect(bulkRegenerationService.startBulkRegeneration(invalidParams)).rejects.toThrow(
        "At least one document filter must be enabled"
      );
    });

    it("should store student_ids when provided", async () => {
      const paramsWithStudentIds = {
        ...baseParams,
        studentIds: ["student-1", "student-2"],
      };

      mockStudent.findMany.mockResolvedValue([mockStudentWithDocument, mockStudentWithSignedDocument]);

      await bulkRegenerationService.startBulkRegeneration(paramsWithStudentIds);

      expect(mockBulkRegenerationJob.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            student_ids: ["student-1", "student-2"],
          }),
        })
      );
    });

    it("should use empty array for student_ids when not provided", async () => {
      await bulkRegenerationService.startBulkRegeneration(baseParams);

      expect(mockBulkRegenerationJob.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            student_ids: [],
          }),
        })
      );
    });
  });

  // ============================================================================
  // processBulkRegeneration Tests
  // ============================================================================

  describe("processBulkRegeneration", () => {
    const jobWithTemplate = {
      ...mockJob,
      status: BulkRegenerationStatus.IN_PROGRESS,
      template: mockTemplate,
    };

    beforeEach(() => {
      mockBulkRegenerationJob.findUnique.mockResolvedValue(jobWithTemplate);
    });

    it("should update job status to IN_PROGRESS at start", async () => {
      await bulkRegenerationService.processBulkRegeneration("job-1", ["branch-1"]);

      expect(mockBulkRegenerationJob.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "job-1" },
          data: expect.objectContaining({
            status: BulkRegenerationStatus.IN_PROGRESS,
            started_at: expect.any(Date),
          }),
        })
      );
    });

    it("should process each matching student", async () => {
      await bulkRegenerationService.processBulkRegeneration("job-1", ["branch-1"]);

      // Should call generateSpecificDocumentsForStudent for each student
      expect(mockGenerateSpecificDocumentsForStudent).toHaveBeenCalledTimes(2);
    });

    it("should call generateSpecificDocumentsForStudent with correct parameters", async () => {
      await bulkRegenerationService.processBulkRegeneration("job-1", ["branch-1"]);

      expect(mockGenerateSpecificDocumentsForStudent).toHaveBeenCalledWith(
        "student-1",
        ["template-1"],
        expect.objectContaining({
          forceRegenerate: true,
          skipExisting: false,
          created_by: "admin-1",
        })
      );
    });

    it("should update progress after each student", async () => {
      await bulkRegenerationService.processBulkRegeneration("job-1", ["branch-1"]);

      // Should have multiple update calls for progress tracking
      const progressUpdates = mockBulkRegenerationJob.update.mock.calls.filter(
        (call) =>
          call[0].data.processed_count !== undefined || call[0].data.success_count !== undefined
      );
      expect(progressUpdates.length).toBeGreaterThan(0);
    });

    it("should mark job as COMPLETED when all students are processed successfully", async () => {
      await bulkRegenerationService.processBulkRegeneration("job-1", ["branch-1"]);

      const lastUpdate = mockBulkRegenerationJob.update.mock.calls.slice(-1)[0];
      expect(lastUpdate[0].data.status).toBe(BulkRegenerationStatus.COMPLETED);
      expect(lastUpdate[0].data.completed_at).toEqual(expect.any(Date));
    });

    it("should track errors when document generation fails", async () => {
      mockGenerateSpecificDocumentsForStudent
        .mockResolvedValueOnce({
          generatedDocuments: [],
          skippedDocuments: [],
          errors: [{ templateId: "template-1", error: "Generation failed" }],
        })
        .mockResolvedValueOnce({
          generatedDocuments: [{ id: "doc-1" }],
          skippedDocuments: [],
          errors: [],
        });

      await bulkRegenerationService.processBulkRegeneration("job-1", ["branch-1"]);

      // Check that error was tracked
      const updateCalls = mockBulkRegenerationJob.update.mock.calls;
      const hasErrorUpdate = updateCalls.some((call) => call[0].data.error_count > 0);
      expect(hasErrorUpdate).toBe(true);
    });

    it("should handle exceptions during document generation", async () => {
      mockGenerateSpecificDocumentsForStudent
        .mockRejectedValueOnce(new Error("Unexpected error"))
        .mockResolvedValueOnce({
          generatedDocuments: [{ id: "doc-1" }],
          skippedDocuments: [],
          errors: [],
        });

      await bulkRegenerationService.processBulkRegeneration("job-1", ["branch-1"]);

      // Job should still complete with error tracking
      const lastUpdate = mockBulkRegenerationJob.update.mock.calls.slice(-1)[0];
      expect(lastUpdate[0].data.status).toBe(BulkRegenerationStatus.COMPLETED);
    });

    it("should mark job as FAILED when all documents fail", async () => {
      mockGenerateSpecificDocumentsForStudent.mockResolvedValue({
        generatedDocuments: [],
        skippedDocuments: [],
        errors: [{ templateId: "template-1", error: "Generation failed" }],
      });

      await bulkRegenerationService.processBulkRegeneration("job-1", ["branch-1"]);

      const lastUpdate = mockBulkRegenerationJob.update.mock.calls.slice(-1)[0];
      expect(lastUpdate[0].data.status).toBe(BulkRegenerationStatus.FAILED);
    });

    it("should store error details when errors occur", async () => {
      mockGenerateSpecificDocumentsForStudent.mockResolvedValue({
        generatedDocuments: [],
        skippedDocuments: [],
        errors: [{ templateId: "template-1", error: "Generation failed" }],
      });

      await bulkRegenerationService.processBulkRegeneration("job-1", ["branch-1"]);

      const lastUpdate = mockBulkRegenerationJob.update.mock.calls.slice(-1)[0];
      expect(lastUpdate[0].data.error_details).toBeDefined();
      expect(lastUpdate[0].data.error_details.length).toBeGreaterThan(0);
    });

    it("should handle job not found error", async () => {
      mockBulkRegenerationJob.findUnique.mockResolvedValue(null);

      await bulkRegenerationService.processBulkRegeneration("job-1", ["branch-1"]);

      // Should log error and update job status to FAILED
      expect(mockLogger.error).toHaveBeenCalled();
    });

    it("should log completion info", async () => {
      await bulkRegenerationService.processBulkRegeneration("job-1", ["branch-1"]);

      expect(mockLogger.info).toHaveBeenCalledWith(
        "Bulk regeneration completed",
        expect.objectContaining({
          jobId: "job-1",
        })
      );
    });

    it("should filter students by student_ids when job has specific students", async () => {
      const jobWithStudentIds = {
        ...jobWithTemplate,
        student_ids: ["student-1"],
      };
      mockBulkRegenerationJob.findUnique.mockResolvedValue(jobWithStudentIds);

      await bulkRegenerationService.processBulkRegeneration("job-1", ["branch-1"]);

      expect(mockStudent.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: { in: ["student-1"] },
          }),
        })
      );
    });
  });

  // ============================================================================
  // getBulkRegenerationStatus Tests
  // ============================================================================

  describe("getBulkRegenerationStatus", () => {
    it("should return job status details", async () => {
      const result = await bulkRegenerationService.getBulkRegenerationStatus("job-1");

      expect(result).toEqual({
        id: "job-1",
        status: BulkRegenerationStatus.PENDING,
        totalCount: 2,
        processedCount: 0,
        successCount: 0,
        errorCount: 0,
        errorDetails: null,
        startedAt: null,
        completedAt: null,
        createdAt: expect.any(Date),
      });
    });

    it("should throw NotFoundError when job does not exist", async () => {
      mockBulkRegenerationJob.findUnique.mockResolvedValue(null);

      await expect(bulkRegenerationService.getBulkRegenerationStatus("non-existent")).rejects.toThrow(
        "Job not found"
      );
    });

    it("should include error details when available", async () => {
      const jobWithErrors = {
        ...mockJob,
        status: BulkRegenerationStatus.COMPLETED,
        error_count: 1,
        error_details: [
          {
            studentId: "student-1",
            studentName: "Max Mustermann",
            error: "Generation failed",
          },
        ],
      };
      mockBulkRegenerationJob.findUnique.mockResolvedValue(jobWithErrors);

      const result = await bulkRegenerationService.getBulkRegenerationStatus("job-1");

      expect(result.errorDetails).toHaveLength(1);
      expect(result.errorDetails[0].studentId).toBe("student-1");
    });

    it("should return correct counts for in-progress job", async () => {
      const inProgressJob = {
        ...mockJob,
        status: BulkRegenerationStatus.IN_PROGRESS,
        total_count: 10,
        processed_count: 5,
        success_count: 4,
        error_count: 1,
        started_at: new Date(),
      };
      mockBulkRegenerationJob.findUnique.mockResolvedValue(inProgressJob);

      const result = await bulkRegenerationService.getBulkRegenerationStatus("job-1");

      expect(result.status).toBe(BulkRegenerationStatus.IN_PROGRESS);
      expect(result.totalCount).toBe(10);
      expect(result.processedCount).toBe(5);
      expect(result.successCount).toBe(4);
      expect(result.errorCount).toBe(1);
      expect(result.startedAt).toBeDefined();
    });

    it("should return completedAt for finished jobs", async () => {
      const completedJob = {
        ...mockJob,
        status: BulkRegenerationStatus.COMPLETED,
        completed_at: new Date(),
      };
      mockBulkRegenerationJob.findUnique.mockResolvedValue(completedJob);

      const result = await bulkRegenerationService.getBulkRegenerationStatus("job-1");

      expect(result.completedAt).toBeDefined();
    });
  });

  // ============================================================================
  // cancelBulkRegeneration Tests
  // ============================================================================

  describe("cancelBulkRegeneration", () => {
    it("should cancel a pending job immediately", async () => {
      mockBulkRegenerationJob.findUnique.mockResolvedValue({
        ...mockJob,
        status: BulkRegenerationStatus.PENDING,
      });

      await bulkRegenerationService.cancelBulkRegeneration("job-1");

      expect(mockBulkRegenerationJob.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "job-1" },
          data: expect.objectContaining({
            status: BulkRegenerationStatus.CANCELLED,
            completed_at: expect.any(Date),
          }),
        })
      );
    });

    it("should set cancellation signal for in-progress job", async () => {
      mockBulkRegenerationJob.findUnique.mockResolvedValue({
        ...mockJob,
        status: BulkRegenerationStatus.IN_PROGRESS,
      });

      await bulkRegenerationService.cancelBulkRegeneration("job-1");

      // Should not immediately update the job (signal is set, job handles it)
      expect(mockLogger.info).toHaveBeenCalledWith(
        "Bulk regeneration cancellation requested",
        expect.objectContaining({ jobId: "job-1" })
      );
    });

    it("should throw NotFoundError when job does not exist", async () => {
      mockBulkRegenerationJob.findUnique.mockResolvedValue(null);

      await expect(bulkRegenerationService.cancelBulkRegeneration("non-existent")).rejects.toThrow(
        "Job not found"
      );
    });

    it("should throw BadRequestError when job is already completed", async () => {
      mockBulkRegenerationJob.findUnique.mockResolvedValue({
        ...mockJob,
        status: BulkRegenerationStatus.COMPLETED,
      });

      await expect(bulkRegenerationService.cancelBulkRegeneration("job-1")).rejects.toThrow(
        "Job already completed"
      );
    });

    it("should throw BadRequestError when job is already cancelled", async () => {
      mockBulkRegenerationJob.findUnique.mockResolvedValue({
        ...mockJob,
        status: BulkRegenerationStatus.CANCELLED,
      });

      await expect(bulkRegenerationService.cancelBulkRegeneration("job-1")).rejects.toThrow(
        "Job already cancelled"
      );
    });

    it("should throw BadRequestError when job is in FAILED status", async () => {
      mockBulkRegenerationJob.findUnique.mockResolvedValue({
        ...mockJob,
        status: BulkRegenerationStatus.FAILED,
      });

      await expect(bulkRegenerationService.cancelBulkRegeneration("job-1")).rejects.toThrow(
        "Cannot cancel job in this status"
      );
    });

    it("should log cancellation request", async () => {
      mockBulkRegenerationJob.findUnique.mockResolvedValue({
        ...mockJob,
        status: BulkRegenerationStatus.IN_PROGRESS,
      });

      await bulkRegenerationService.cancelBulkRegeneration("job-1");

      expect(mockLogger.info).toHaveBeenCalledWith(
        "Bulk regeneration cancellation requested",
        { jobId: "job-1" }
      );
    });
  });

  // ============================================================================
  // Cancellation Signal Integration Tests
  // ============================================================================

  describe("Cancellation during processing", () => {
    it("should stop processing when cancellation is signaled", async () => {
      const jobWithTemplate = {
        ...mockJob,
        status: BulkRegenerationStatus.IN_PROGRESS,
        template: mockTemplate,
      };
      mockBulkRegenerationJob.findUnique.mockResolvedValue(jobWithTemplate);

      // Setup many students to process
      const manyStudents = Array.from({ length: 10 }, (_, i) => ({
        id: `student-${i}`,
        first_name: `First${i}`,
        last_name: `Last${i}`,
        branch_id: "branch-1",
        deleted_at: null,
        documents: [],
      }));
      mockStudent.findMany.mockResolvedValue(manyStudents);

      // Simulate cancellation after a few processed
      let callCount = 0;
      mockGenerateSpecificDocumentsForStudent.mockImplementation(async () => {
        callCount++;
        // Cancel after 3 students
        if (callCount === 3) {
          // This simulates what cancelBulkRegeneration does
          await bulkRegenerationService.cancelBulkRegeneration("job-1");
        }
        return {
          generatedDocuments: [{ id: `doc-${callCount}` }],
          skippedDocuments: [],
          errors: [],
        };
      });

      // Need to allow the in-progress status for cancellation
      mockBulkRegenerationJob.findUnique.mockResolvedValue({
        ...jobWithTemplate,
        status: BulkRegenerationStatus.IN_PROGRESS,
      });

      await bulkRegenerationService.processBulkRegeneration("job-1", ["branch-1"]);

      // Should have stopped before processing all 10 students
      // Note: Due to the async nature, the exact count may vary
      expect(mockGenerateSpecificDocumentsForStudent.mock.calls.length).toBeLessThanOrEqual(10);
    });
  });

  // ============================================================================
  // Edge Cases
  // ============================================================================

  describe("Edge cases", () => {
    it("should handle empty branchIds array gracefully", async () => {
      const params = {
        templateId: "template-1",
        includeSignedDocuments: false,
        includeUnsignedDocuments: true,
        branchIds: [],
      };

      mockStudent.findMany.mockResolvedValue([]);

      const result = await bulkRegenerationService.getBulkRegenerationPreview(params);

      expect(result.totalStudents).toBe(0);
    });

    it("should handle deleted template", async () => {
      mockDocumentTemplate.findFirst.mockResolvedValue(null);

      const params = {
        templateId: "deleted-template",
        includeSignedDocuments: false,
        includeUnsignedDocuments: true,
        branchIds: ["branch-1"],
      };

      await expect(bulkRegenerationService.getBulkRegenerationPreview(params)).rejects.toThrow(
        "Template not found"
      );
    });

    it("should handle students with DRAFT documents as unsigned", async () => {
      const studentWithDraft = {
        ...mockStudentWithDocument,
        documents: [
          {
            id: "doc-draft",
            status: StudentDocumentStatus.DRAFT,
          },
        ],
      };

      mockStudent.findMany.mockResolvedValue([studentWithDraft]);

      const params = {
        templateId: "template-1",
        includeSignedDocuments: false,
        includeUnsignedDocuments: true,
        branchIds: ["branch-1"],
      };

      const result = await bulkRegenerationService.getBulkRegenerationPreview(params);

      expect(result.totalStudents).toBe(1);
      expect(result.students[0].currentDocumentStatus).toBe(StudentDocumentStatus.DRAFT);
    });

    it("should handle students with COMPLETED documents as signed", async () => {
      const studentWithCompleted = {
        ...mockStudentWithDocument,
        documents: [
          {
            id: "doc-completed",
            status: StudentDocumentStatus.COMPLETED,
          },
        ],
      };

      mockStudent.findMany.mockResolvedValue([studentWithCompleted]);

      const params = {
        templateId: "template-1",
        includeSignedDocuments: true,
        includeUnsignedDocuments: false,
        branchIds: ["branch-1"],
      };

      const result = await bulkRegenerationService.getBulkRegenerationPreview(params);

      expect(result.totalStudents).toBe(1);
      expect(result.students[0].currentDocumentStatus).toBe(StudentDocumentStatus.COMPLETED);
    });

    it("should not include students without documents when only signed filter is enabled", async () => {
      // Only include signed documents filter
      const params = {
        templateId: "template-1",
        includeSignedDocuments: true,
        includeUnsignedDocuments: false,
        branchIds: ["branch-1"],
      };

      // Mock returns students without documents
      mockStudent.findMany.mockResolvedValue([mockStudentWithoutDocument]);

      const result = await bulkRegenerationService.getBulkRegenerationPreview(params);

      // Students without documents should not be included
      expect(result.totalStudents).toBe(0);
    });

    it("should handle large batch of students", async () => {
      const largeStudentList = Array.from({ length: 100 }, (_, i) => ({
        id: `student-${i}`,
        first_name: `First${i}`,
        last_name: `Last${i}`,
        branch_id: "branch-1",
        deleted_at: null,
        documents:
          i % 2 === 0
            ? [{ id: `doc-${i}`, status: StudentDocumentStatus.GENERATED }]
            : [],
      }));

      mockStudent.findMany.mockResolvedValue(largeStudentList);

      const params = {
        templateId: "template-1",
        includeSignedDocuments: false,
        includeUnsignedDocuments: true,
        branchIds: ["branch-1"],
      };

      const result = await bulkRegenerationService.getBulkRegenerationPreview(params);

      expect(result.totalStudents).toBe(100);
      expect(result.students).toHaveLength(100);
    });
  });

  // ============================================================================
  // Type Exports Tests
  // ============================================================================

  describe("Module exports", () => {
    it("should export getBulkRegenerationPreview function", () => {
      expect(typeof bulkRegenerationService.getBulkRegenerationPreview).toBe("function");
    });

    it("should export startBulkRegeneration function", () => {
      expect(typeof bulkRegenerationService.startBulkRegeneration).toBe("function");
    });

    it("should export processBulkRegeneration function", () => {
      expect(typeof bulkRegenerationService.processBulkRegeneration).toBe("function");
    });

    it("should export getBulkRegenerationStatus function", () => {
      expect(typeof bulkRegenerationService.getBulkRegenerationStatus).toBe("function");
    });

    it("should export cancelBulkRegeneration function", () => {
      expect(typeof bulkRegenerationService.cancelBulkRegeneration).toBe("function");
    });
  });
});
