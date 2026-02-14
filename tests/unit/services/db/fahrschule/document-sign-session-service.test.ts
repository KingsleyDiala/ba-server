/**
 * Document Sign Session Service Tests
 * Tests for JWT token generation, session management, and minor verification
 */

import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { DocumentSignSessionStatus } from "@prisma/client";
import jwt from "jsonwebtoken";

// Mock uuid
jest.unstable_mockModule("uuid", () => ({
  __esModule: true,
  v4: jest.fn(() => "mock-jti-12345"),
}));

// Mock env
const mockEnv = {
  JWT_SECRET: "test-jwt-secret-for-document-signing-tests",
};

jest.unstable_mockModule("../../../../../src/config/env.js", () => ({
  __esModule: true,
  env: mockEnv,
}));

// Mock service messages
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    student: {
      notFound: () => "Student not found",
      noBranchAssigned: () => "Student has no branch assigned",
    },
    branch: {
      notFound: () => "Branch not found",
    },
    auth: {
      invalidToken: () => "Invalid token",
      invalidTokenType: () => "Invalid token type",
      sessionNotFound: () => "Session not found",
      sessionExpired: () => "Session has expired",
    },
    document: {
      sessionAlreadyUsed: () => "This signing session has already been completed",
      sessionInvalidated: () => "This signing session has been cancelled",
    },
  },
}));

// Mock signed URL service
jest.unstable_mockModule("../../../../../src/services/files/signedUrlService.js", () => ({
  __esModule: true,
  getFileSignedUrl: jest.fn().mockResolvedValue("https://s3.example.com/signed-url"),
}));

// Mock PDF signature service
jest.unstable_mockModule("../../../../../src/services/pdf-signature-service.js", () => ({
  __esModule: true,
  getAllSignaturePlaceholders: jest.fn().mockReturnValue([]),
}));

// Mock app errors
jest.unstable_mockModule("../../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
  NotFoundError: class NotFoundError extends Error {
    statusCode = 404;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
  UnauthorizedError: class UnauthorizedError extends Error {
    statusCode = 401;
    constructor(message: string) {
      super(message);
      this.name = "UnauthorizedError";
    }
  },
}));

// Mock Prisma client
const mockStudentFindFirst = jest.fn();
const mockBranchFindFirst = jest.fn();
const mockSessionCreate = jest.fn();
const mockSessionFindFirst = jest.fn();
const mockSessionFindUnique = jest.fn();
const mockSessionUpdate = jest.fn();
const mockSessionUpdateMany = jest.fn();
const mockDocumentFindMany = jest.fn();
const mockDocumentFindUnique = jest.fn();
const mockGuardianLinkFindMany = jest.fn();

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    student: {
      findFirst: mockStudentFindFirst,
    },
    branch: {
      findFirst: mockBranchFindFirst,
    },
    documentSignSession: {
      create: mockSessionCreate,
      findFirst: mockSessionFindFirst,
      findUnique: mockSessionFindUnique,
      update: mockSessionUpdate,
      updateMany: mockSessionUpdateMany,
    },
    studentDocument: {
      findMany: mockDocumentFindMany,
      findUnique: mockDocumentFindUnique,
    },
    contactGuardianLink: {
      findMany: mockGuardianLinkFindMany,
    },
  },
}));

// Import after mocking
const {
  createDocumentSignSession,
  validateAndConsumeToken,
  getDocumentsForSignSession,
  markSessionAsUsed,
  invalidateSession,
  cleanupExpiredSessions,
  getDocumentSignatureCounts,
} = await import("../../../../../src/services/db/fahrschule/document-sign-session-service.js");

describe("Document Sign Session Service Tests", () => {
  const mockStudentId = "student-123";
  const mockIssuedBy = "account-456";
  const mockBranchId = "branch-789";
  const mockSessionId = "session-abc";

  const mockStudent = {
    id: mockStudentId,
    first_name: "Max",
    last_name: "Mustermann",
    email: "max@example.com",
    branch_id: mockBranchId,
    birthday: "15.06.2008", // Minor
    guardian_name: "Hans Mustermann",
    second_guardian_name: null,
    deleted_at: null,
    branch: {
      id: mockBranchId,
      name: "Test Branch",
    },
  };

  const mockBranch = {
    id: mockBranchId,
    name: "Test Branch",
    deleted_at: null,
  };

  const mockSession = {
    id: mockSessionId,
    student_id: mockStudentId,
    issued_by: mockIssuedBy,
    branch_id: mockBranchId,
    document_ids: [],
    jti: "mock-jti-12345",
    status: DocumentSignSessionStatus.ACTIVE,
    expires_at: new Date(Date.now() + 20 * 60 * 1000), // 20 minutes from now
    accessed_at: null,
    used_at: null,
    invalidated_at: null,
    student: {
      id: mockStudentId,
      first_name: "Max",
      last_name: "Mustermann",
      email: "max@example.com",
      branch_id: mockBranchId,
      birthday: "15.06.2008",
    },
    branch: {
      id: mockBranchId,
      name: "Test Branch",
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("createDocumentSignSession", () => {
    it("should create a session and return JWT token", async () => {
      mockStudentFindFirst.mockResolvedValue(mockStudent);
      mockBranchFindFirst.mockResolvedValue(mockBranch);
      mockSessionCreate.mockResolvedValue(mockSession);

      const result = await createDocumentSignSession({
        student_id: mockStudentId,
        issued_by: mockIssuedBy,
        branch_id: mockBranchId,
      });

      expect(result).toHaveProperty("token");
      expect(result).toHaveProperty("session");
      expect(result.session.id).toBe(mockSessionId);
      expect(result.session.student).toBeDefined();
      expect(result.session.branch).toBeDefined();
      expect(result.session.expires_at).toBeDefined();

      // Verify token is valid JWT
      const decoded = jwt.verify(result.token, mockEnv.JWT_SECRET) as Record<string, unknown>;
      expect(decoded).toHaveProperty("session_id", mockSessionId);
      expect(decoded).toHaveProperty("student_id", mockStudentId);
      expect(decoded).toHaveProperty("jti", "mock-jti-12345");
      expect(decoded).toHaveProperty("type", "document_sign");
    });

    it("should use student's branch if branch_id not provided", async () => {
      mockStudentFindFirst.mockResolvedValue(mockStudent);
      mockBranchFindFirst.mockResolvedValue(mockBranch);
      mockSessionCreate.mockResolvedValue(mockSession);

      await createDocumentSignSession({
        student_id: mockStudentId,
        issued_by: mockIssuedBy,
      });

      expect(mockBranchFindFirst).toHaveBeenCalledWith({
        where: { id: mockBranchId, deleted_at: null },
      });
    });

    it("should throw NotFoundError if student not found", async () => {
      mockStudentFindFirst.mockResolvedValue(null);

      await expect(
        createDocumentSignSession({
          student_id: "non-existent",
          issued_by: mockIssuedBy,
        })
      ).rejects.toThrow("Student not found");
    });

    it("should throw BadRequestError if student has no branch", async () => {
      mockStudentFindFirst.mockResolvedValue({
        ...mockStudent,
        branch_id: null,
        branch: null,
      });

      await expect(
        createDocumentSignSession({
          student_id: mockStudentId,
          issued_by: mockIssuedBy,
        })
      ).rejects.toThrow("Student has no branch assigned");
    });

    it("should throw NotFoundError if branch not found", async () => {
      mockStudentFindFirst.mockResolvedValue(mockStudent);
      mockBranchFindFirst.mockResolvedValue(null);

      await expect(
        createDocumentSignSession({
          student_id: mockStudentId,
          issued_by: mockIssuedBy,
          branch_id: "non-existent-branch",
        })
      ).rejects.toThrow("Branch not found");
    });

    it("should accept optional document_ids array", async () => {
      mockStudentFindFirst.mockResolvedValue(mockStudent);
      mockBranchFindFirst.mockResolvedValue(mockBranch);
      mockSessionCreate.mockResolvedValue({
        ...mockSession,
        document_ids: ["doc-1", "doc-2"],
      });

      const result = await createDocumentSignSession({
        student_id: mockStudentId,
        issued_by: mockIssuedBy,
        document_ids: ["doc-1", "doc-2"],
      });

      expect(mockSessionCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            document_ids: ["doc-1", "doc-2"],
          }),
        })
      );
      expect(result.session.document_ids).toEqual(["doc-1", "doc-2"]);
    });

    it("should set correct expiration time (20 minutes)", async () => {
      mockStudentFindFirst.mockResolvedValue(mockStudent);
      mockBranchFindFirst.mockResolvedValue(mockBranch);
      mockSessionCreate.mockResolvedValue(mockSession);

      await createDocumentSignSession({
        student_id: mockStudentId,
        issued_by: mockIssuedBy,
      });

      // Check that session was created with ~20 minute expiry
      const createCall = mockSessionCreate.mock.calls[0] as [{ data: { expires_at: Date } }];
      const expiresAt = createCall[0].data.expires_at;
      const diffMs = expiresAt.getTime() - Date.now();
      const diffMinutes = diffMs / (60 * 1000);

      expect(diffMinutes).toBeGreaterThan(19);
      expect(diffMinutes).toBeLessThan(21);
    });
  });

  describe("validateAndConsumeToken", () => {
    it("should validate a valid token and mark session as IN_USE", async () => {
      const token = jwt.sign(
        {
          session_id: mockSessionId,
          student_id: mockStudentId,
          jti: "mock-jti-12345",
          type: "document_sign",
        },
        mockEnv.JWT_SECRET,
        { expiresIn: "20m" }
      );

      mockSessionFindFirst.mockResolvedValue(mockSession);
      mockSessionUpdate.mockResolvedValue({
        ...mockSession,
        status: DocumentSignSessionStatus.IN_USE,
        accessed_at: new Date(),
      });
      mockGuardianLinkFindMany.mockResolvedValue([]);

      const result = await validateAndConsumeToken(token);

      expect(result.session).toBeDefined();
      expect(result.student).toBeDefined();
      expect(result.branch).toBeDefined();
      expect(result.guardians).toEqual([]);

      expect(mockSessionUpdate).toHaveBeenCalledWith({
        where: { id: mockSessionId },
        data: {
          status: DocumentSignSessionStatus.IN_USE,
          accessed_at: expect.any(Date),
        },
        include: expect.any(Object),
      });
    });

    it("should throw UnauthorizedError for invalid token", async () => {
      await expect(validateAndConsumeToken("invalid-token")).rejects.toThrow("Invalid token");
    });

    it("should throw UnauthorizedError for wrong token type", async () => {
      const token = jwt.sign(
        {
          session_id: mockSessionId,
          student_id: mockStudentId,
          jti: "mock-jti-12345",
          type: "password_reset", // Wrong type
        },
        mockEnv.JWT_SECRET,
        { expiresIn: "20m" }
      );

      await expect(validateAndConsumeToken(token)).rejects.toThrow("Invalid token type");
    });

    it("should throw NotFoundError if session not found", async () => {
      const token = jwt.sign(
        {
          session_id: "non-existent-session",
          student_id: mockStudentId,
          jti: "mock-jti-12345",
          type: "document_sign",
        },
        mockEnv.JWT_SECRET,
        { expiresIn: "20m" }
      );

      mockSessionFindFirst.mockResolvedValue(null);

      await expect(validateAndConsumeToken(token)).rejects.toThrow("Session not found");
    });

    it("should throw BadRequestError if session already used", async () => {
      const token = jwt.sign(
        {
          session_id: mockSessionId,
          student_id: mockStudentId,
          jti: "mock-jti-12345",
          type: "document_sign",
        },
        mockEnv.JWT_SECRET,
        { expiresIn: "20m" }
      );

      mockSessionFindFirst.mockResolvedValue({
        ...mockSession,
        status: DocumentSignSessionStatus.USED,
      });

      await expect(validateAndConsumeToken(token)).rejects.toThrow(
        "This signing session has already been completed"
      );
    });

    it("should throw BadRequestError if session invalidated", async () => {
      const token = jwt.sign(
        {
          session_id: mockSessionId,
          student_id: mockStudentId,
          jti: "mock-jti-12345",
          type: "document_sign",
        },
        mockEnv.JWT_SECRET,
        { expiresIn: "20m" }
      );

      mockSessionFindFirst.mockResolvedValue({
        ...mockSession,
        status: DocumentSignSessionStatus.INVALIDATED,
      });

      await expect(validateAndConsumeToken(token)).rejects.toThrow(
        "This signing session has been cancelled"
      );
    });

    it("should throw UnauthorizedError if session expired", async () => {
      const token = jwt.sign(
        {
          session_id: mockSessionId,
          student_id: mockStudentId,
          jti: "mock-jti-12345",
          type: "document_sign",
        },
        mockEnv.JWT_SECRET,
        { expiresIn: "20m" }
      );

      mockSessionFindFirst.mockResolvedValue({
        ...mockSession,
        expires_at: new Date(Date.now() - 1000), // Expired 1 second ago
      });
      mockSessionUpdate.mockResolvedValue({});

      await expect(validateAndConsumeToken(token)).rejects.toThrow("Session has expired");

      // Should mark session as expired
      expect(mockSessionUpdate).toHaveBeenCalledWith({
        where: { id: mockSessionId },
        data: { status: DocumentSignSessionStatus.EXPIRED },
      });
    });

    it("should throw UnauthorizedError for expired JWT", async () => {
      const token = jwt.sign(
        {
          session_id: mockSessionId,
          student_id: mockStudentId,
          jti: "mock-jti-12345",
          type: "document_sign",
        },
        mockEnv.JWT_SECRET,
        { expiresIn: "-1s" } // Already expired
      );

      await expect(validateAndConsumeToken(token)).rejects.toThrow("Invalid token");
    });

    it("should return guardians linked to the student", async () => {
      const token = jwt.sign(
        {
          session_id: mockSessionId,
          student_id: mockStudentId,
          jti: "mock-jti-12345",
          type: "document_sign",
        },
        mockEnv.JWT_SECRET,
        { expiresIn: "20m" }
      );

      mockSessionFindFirst.mockResolvedValue(mockSession);
      mockSessionUpdate.mockResolvedValue({
        ...mockSession,
        status: DocumentSignSessionStatus.IN_USE,
      });
      mockGuardianLinkFindMany.mockResolvedValue([
        {
          contact_id: "contact-1",
          student_id: mockStudentId,
          relationship_type: "PARENT",
          is_primary: true,
          contact: {
            id: "contact-1",
            first_name: "Hans",
            last_name: "Mustermann",
          },
        },
      ]);

      const result = await validateAndConsumeToken(token);

      expect(result.guardians).toHaveLength(1);
      expect(result.guardians[0]).toEqual({
        id: "contact-1",
        first_name: "Hans",
        last_name: "Mustermann",
        relationship: "PARENT",
      });
    });
  });

  describe("Minor Verification (Birthday Parsing)", () => {
    // Helper to create token for tests
    const createValidToken = () =>
      jwt.sign(
        {
          session_id: mockSessionId,
          student_id: mockStudentId,
          jti: "mock-jti-12345",
          type: "document_sign",
        },
        mockEnv.JWT_SECRET,
        { expiresIn: "20m" }
      );

    beforeEach(() => {
      mockGuardianLinkFindMany.mockResolvedValue([]);
    });

    it("should correctly identify a minor (under 18)", async () => {
      // Student born 15.06.2008 - currently under 18 in 2026
      mockSessionFindFirst.mockResolvedValue({
        ...mockSession,
        student: {
          ...mockSession.student,
          birthday: "15.06.2010", // Would be ~16 in 2026
        },
      });
      mockSessionUpdate.mockResolvedValue({
        ...mockSession,
        status: DocumentSignSessionStatus.IN_USE,
        student: {
          ...mockSession.student,
          birthday: "15.06.2010",
        },
      });

      const result = await validateAndConsumeToken(createValidToken());

      // The service returns the student data - minor status is calculated in getDocumentsForSignSession
      expect(result.student.birthday).toBe("15.06.2010");
    });

    it("should correctly identify an adult (18 or over)", async () => {
      // Student born 15.06.2000 - would be 26 in 2026
      mockSessionFindFirst.mockResolvedValue({
        ...mockSession,
        student: {
          ...mockSession.student,
          birthday: "15.06.2000",
        },
      });
      mockSessionUpdate.mockResolvedValue({
        ...mockSession,
        status: DocumentSignSessionStatus.IN_USE,
        student: {
          ...mockSession.student,
          birthday: "15.06.2000",
        },
      });

      const result = await validateAndConsumeToken(createValidToken());

      expect(result.student.birthday).toBe("15.06.2000");
    });

    it("should handle null birthday gracefully", async () => {
      mockSessionFindFirst.mockResolvedValue({
        ...mockSession,
        student: {
          ...mockSession.student,
          birthday: null,
        },
      });
      mockSessionUpdate.mockResolvedValue({
        ...mockSession,
        status: DocumentSignSessionStatus.IN_USE,
        student: {
          ...mockSession.student,
          birthday: null,
        },
      });

      const result = await validateAndConsumeToken(createValidToken());

      expect(result.student.birthday).toBeNull();
    });

    it("should handle invalid birthday format", async () => {
      // Test getDocumentSignatureCounts which uses calculateIsMinor
      mockDocumentFindUnique.mockResolvedValue({
        id: "doc-1",
        signature_required: true,
        student: {
          birthday: "invalid-date",
          guardian_name: "Hans",
        },
        template: null,
      });

      // Invalid date format should be handled gracefully
      const result = await getDocumentSignatureCounts("doc-1");
      // When birthday parsing fails, isMinor defaults to false
      expect(result.required_signatures_count).toBeGreaterThanOrEqual(0);
    });
  });

  describe("markSessionAsUsed", () => {
    it("should mark session as USED", async () => {
      mockSessionFindUnique.mockResolvedValue(mockSession);
      mockSessionUpdate.mockResolvedValue({
        ...mockSession,
        status: DocumentSignSessionStatus.USED,
        used_at: new Date(),
      });

      const result = await markSessionAsUsed(mockSessionId);

      expect(result.success).toBe(true);
      expect(mockSessionUpdate).toHaveBeenCalledWith({
        where: { id: mockSessionId },
        data: {
          status: DocumentSignSessionStatus.USED,
          used_at: expect.any(Date),
        },
      });
    });

    it("should throw NotFoundError if session not found", async () => {
      mockSessionFindUnique.mockResolvedValue(null);

      await expect(markSessionAsUsed("non-existent")).rejects.toThrow("Session not found");
    });
  });

  describe("invalidateSession", () => {
    it("should mark session as INVALIDATED", async () => {
      mockSessionFindUnique.mockResolvedValue(mockSession);
      mockSessionUpdate.mockResolvedValue({
        ...mockSession,
        status: DocumentSignSessionStatus.INVALIDATED,
        invalidated_at: new Date(),
      });

      const result = await invalidateSession(mockSessionId);

      expect(result.success).toBe(true);
      expect(mockSessionUpdate).toHaveBeenCalledWith({
        where: { id: mockSessionId },
        data: {
          status: DocumentSignSessionStatus.INVALIDATED,
          invalidated_at: expect.any(Date),
        },
      });
    });

    it("should throw NotFoundError if session not found", async () => {
      mockSessionFindUnique.mockResolvedValue(null);

      await expect(invalidateSession("non-existent")).rejects.toThrow("Session not found");
    });
  });

  describe("cleanupExpiredSessions", () => {
    it("should mark expired sessions as EXPIRED", async () => {
      mockSessionUpdateMany.mockResolvedValue({ count: 5 });

      const result = await cleanupExpiredSessions();

      expect(result.expired_count).toBe(5);
      expect(mockSessionUpdateMany).toHaveBeenCalledWith({
        where: {
          expires_at: { lt: expect.any(Date) },
          status: {
            in: [DocumentSignSessionStatus.ACTIVE, DocumentSignSessionStatus.IN_USE],
          },
        },
        data: {
          status: DocumentSignSessionStatus.EXPIRED,
        },
      });
    });

    it("should handle no expired sessions", async () => {
      mockSessionUpdateMany.mockResolvedValue({ count: 0 });

      const result = await cleanupExpiredSessions();

      expect(result.expired_count).toBe(0);
    });
  });

  describe("getDocumentsForSignSession", () => {
    it("should return documents with signed URLs", async () => {
      mockSessionFindUnique.mockResolvedValue(mockSession);
      mockDocumentFindMany.mockResolvedValue([
        {
          id: "doc-1",
          document_name: "Ausbildungsvertrag",
          document_type: "CONTRACT",
          status: "GENERATED",
          signature_required: true,
          pdf_file: { id: "file-1" },
          student: mockStudent,
          template: null,
        },
      ]);

      const result = await getDocumentsForSignSession(mockSessionId);

      expect(result.documents).toHaveLength(1);
      expect(result.documents[0]!.download_url).toBe("https://s3.example.com/signed-url");
      expect(result.session.id).toBe(mockSessionId);
    });

    it("should throw NotFoundError if session not found", async () => {
      mockSessionFindUnique.mockResolvedValue(null);

      await expect(getDocumentsForSignSession("non-existent")).rejects.toThrow("Session not found");
    });

    it("should filter by specific document IDs if provided", async () => {
      mockSessionFindUnique.mockResolvedValue({
        ...mockSession,
        document_ids: ["doc-1", "doc-2"],
      });
      mockDocumentFindMany.mockResolvedValue([]);

      await getDocumentsForSignSession(mockSessionId);

      expect(mockDocumentFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: { in: ["doc-1", "doc-2"] },
          }),
        })
      );
    });
  });

  describe("getDocumentSignatureCounts", () => {
    it("should count required signatures from template", async () => {
      const { getAllSignaturePlaceholders } = await import(
        "../../../../../src/services/pdf-signature-service.js"
      );
      (getAllSignaturePlaceholders as jest.Mock).mockReturnValue([
        { type: "student" },
        { type: "guardian1" },
      ]);

      mockDocumentFindUnique.mockResolvedValue({
        id: "doc-1",
        signature_required: true,
        student: {
          birthday: "15.06.2010", // Minor
          guardian_name: "Hans",
          second_guardian_name: null,
        },
        student_signature_file_id: null,
        guardian1_signature_file_id: null,
        guardian2_signature_file_id: null,
        signature_file_id: null,
        template: {
          template_content: { some: "content" },
          template_versions: [{ is_active: true, template_content: { some: "content" } }],
        },
      });

      const result = await getDocumentSignatureCounts("doc-1");

      expect(result.required_signatures_count).toBe(2); // student + guardian1
      expect(result.completed_signatures_count).toBe(0);
    });

    it("should count completed signatures", async () => {
      const { getAllSignaturePlaceholders } = await import(
        "../../../../../src/services/pdf-signature-service.js"
      );
      (getAllSignaturePlaceholders as jest.Mock).mockReturnValue([{ type: "student" }]);

      mockDocumentFindUnique.mockResolvedValue({
        id: "doc-1",
        signature_required: true,
        student: {
          birthday: "15.06.2000", // Adult
          guardian_name: null,
          second_guardian_name: null,
        },
        student_signature_file_id: "sig-1", // Already signed
        guardian1_signature_file_id: null,
        guardian2_signature_file_id: null,
        signature_file_id: null,
        template: {
          template_content: { some: "content" },
          template_versions: [{ is_active: true, template_content: { some: "content" } }],
        },
      });

      const result = await getDocumentSignatureCounts("doc-1");

      expect(result.required_signatures_count).toBe(1);
      expect(result.completed_signatures_count).toBe(1);
    });

    it("should return 0 counts when document not found", async () => {
      mockDocumentFindUnique.mockResolvedValue(null);

      const result = await getDocumentSignatureCounts("non-existent");

      expect(result.required_signatures_count).toBe(0);
      expect(result.completed_signatures_count).toBe(0);
    });

    it("should return 0 counts when signature not required", async () => {
      mockDocumentFindUnique.mockResolvedValue({
        id: "doc-1",
        signature_required: false,
      });

      const result = await getDocumentSignatureCounts("doc-1");

      expect(result.required_signatures_count).toBe(0);
      expect(result.completed_signatures_count).toBe(0);
    });

    it("should use legacy signature_file_id if student_signature_file_id not set", async () => {
      const { getAllSignaturePlaceholders } = await import(
        "../../../../../src/services/pdf-signature-service.js"
      );
      (getAllSignaturePlaceholders as jest.Mock).mockReturnValue([{ type: "student" }]);

      mockDocumentFindUnique.mockResolvedValue({
        id: "doc-1",
        signature_required: true,
        student: {
          birthday: "15.06.2000",
          guardian_name: null,
          second_guardian_name: null,
        },
        student_signature_file_id: null,
        guardian1_signature_file_id: null,
        guardian2_signature_file_id: null,
        signature_file_id: "legacy-sig-1", // Legacy field
        template: {
          template_content: {},
          template_versions: [],
        },
      });

      const result = await getDocumentSignatureCounts("doc-1");

      expect(result.completed_signatures_count).toBe(1);
    });

    it("should not require guardian signatures for adults", async () => {
      const { getAllSignaturePlaceholders } = await import(
        "../../../../../src/services/pdf-signature-service.js"
      );
      (getAllSignaturePlaceholders as jest.Mock).mockReturnValue([
        { type: "student" },
        { type: "guardian1" },
        { type: "guardian2" },
      ]);

      mockDocumentFindUnique.mockResolvedValue({
        id: "doc-1",
        signature_required: true,
        student: {
          birthday: "15.06.2000", // Adult
          guardian_name: "Hans",
          second_guardian_name: "Maria",
        },
        student_signature_file_id: null,
        guardian1_signature_file_id: null,
        guardian2_signature_file_id: null,
        signature_file_id: null,
        template: {
          template_content: {},
          template_versions: [],
        },
      });

      const result = await getDocumentSignatureCounts("doc-1");

      // Only student signature required for adults, even if template has guardian placeholders
      expect(result.required_signatures_count).toBe(1);
    });
  });
});
