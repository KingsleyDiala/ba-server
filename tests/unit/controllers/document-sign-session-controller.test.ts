import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import type { Request, Response, NextFunction } from "express";

// ============================================================================
// Document Sign Session Controller Tests
// Tests for document signing session management and QR code-based signing
// ============================================================================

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

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock jsonwebtoken
const mockJwtVerify = jest.fn();
jest.unstable_mockModule("jsonwebtoken", () => ({
  __esModule: true,
  default: {
    verify: mockJwtVerify,
  },
}));

// Mock the document sign session service
const mockCreateDocumentSignSession = jest.fn();
const mockValidateAndConsumeToken = jest.fn();
const mockGetDocumentsForSignSession = jest.fn();
const mockInvalidateSession = jest.fn();
const mockGetDocumentSignatureCounts = jest.fn();

jest.unstable_mockModule(
  "../../../src/services/db/fahrschule/document-sign-session-service.js",
  () => ({
    __esModule: true,
    createDocumentSignSession: mockCreateDocumentSignSession,
    validateAndConsumeToken: mockValidateAndConsumeToken,
    getDocumentsForSignSession: mockGetDocumentsForSignSession,
    invalidateSession: mockInvalidateSession,
    getDocumentSignatureCounts: mockGetDocumentSignatureCounts,
  })
);

// Mock document service
const mockSignStudentDocument = jest.fn();
jest.unstable_mockModule("../../../src/services/document-service.js", () => ({
  __esModule: true,
  signStudentDocument: mockSignStudentDocument,
}));

// Mock response translation helper
jest.unstable_mockModule("../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn().mockReturnValue("de"),
  createTranslationHelpers: jest.fn().mockReturnValue({
    tError: jest.fn((key, params) => `${key}${params ? JSON.stringify(params) : ""}`),
    tSuccess: jest.fn(key => key),
  }),
}));

// Mock env config
jest.unstable_mockModule("../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    JWT_SECRET: "test-jwt-secret",
  },
}));

// Mock Prisma client
const mockDocumentSignSessionFindFirst = jest.fn();
const mockDocumentSignSessionUpdate = jest.fn();

jest.unstable_mockModule("../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    documentSignSession: {
      findFirst: mockDocumentSignSessionFindFirst,
      update: mockDocumentSignSessionUpdate,
    },
  },
}));

// Mock app error
jest.unstable_mockModule("../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode: number;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
      this.statusCode = 400;
    }
  },
  UnauthorizedError: class UnauthorizedError extends Error {
    statusCode: number;
    constructor(message: string) {
      super(message);
      this.name = "UnauthorizedError";
      this.statusCode = 401;
    }
  },
}));

// Helper to create mock request/response
function createMockReqRes(
  overrides: {
    params?: Record<string, string>;
    query?: Record<string, string>;
    body?: Record<string, any>;
    user?: { id: string };
  } = {}
) {
  const req = {
    params: overrides.params || {},
    query: overrides.query || {},
    body: overrides.body || {},
    user: overrides.user,
    headers: { "accept-language": "de" },
  } as unknown as Request;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

describe("Document Sign Session Controller", () => {
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    controller = await import("../../../src/controllers/document-sign-session-controller.js");
  });

  // ==========================================================================
  // createSignSessionController Tests
  // ==========================================================================

  describe("createSignSessionController", () => {
    it("should create sign session and return 201 status", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          student_id: "student-1",
          document_ids: ["doc-1", "doc-2"],
          branch_id: "branch-1",
        },
        user: { id: "user-1" },
      });

      const mockResult = {
        sessionId: "session-1",
        token: "jwt-token",
        qrCodeUrl: "https://example.com/sign/jwt-token",
        expiresAt: new Date(Date.now() + 3600000),
      };

      mockCreateDocumentSignSession.mockResolvedValue(mockResult);

      await controller.createSignSessionController(req, res, next);

      expect(mockCreateDocumentSignSession).toHaveBeenCalledWith({
        student_id: "student-1",
        issued_by: "user-1",
        branch_id: "branch-1",
        document_ids: ["doc-1", "doc-2"],
      });
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.any(String),
        data: mockResult,
      });
    });

    it("should return error when user is not authenticated", async () => {
      const { req, res, next } = createMockReqRes({
        body: { student_id: "student-1" },
      });

      await controller.createSignSessionController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when student_id is missing", async () => {
      const { req, res, next } = createMockReqRes({
        body: { document_ids: ["doc-1"] },
        user: { id: "user-1" },
      });

      await controller.createSignSessionController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: { student_id: "student-1" },
        user: { id: "user-1" },
      });

      const error = new Error("Database error");
      mockCreateDocumentSignSession.mockRejectedValue(error);

      await controller.createSignSessionController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // getDocumentsController Tests
  // ==========================================================================

  describe("getDocumentsController", () => {
    it("should return documents and session info with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { token: "valid-jwt-token" },
      });

      const mockSessionData = {
        session: {
          id: "session-1",
          expires_at: new Date(Date.now() + 3600000),
          status: "IN_USE",
        },
        student: {
          id: "student-1",
          first_name: "Max",
          last_name: "Mustermann",
          email: "max@example.com",
          branch_id: "branch-1",
          birthday: "15.06.2000",
        },
        branch: { id: "branch-1", name: "Berlin" },
        guardians: [],
      };

      const mockDocumentsData = {
        documents: [
          { id: "doc-1", document_name: "Contract" },
          { id: "doc-2", document_name: "Registration" },
        ],
      };

      mockValidateAndConsumeToken.mockResolvedValue(mockSessionData);
      mockGetDocumentsForSignSession.mockResolvedValue(mockDocumentsData);

      await controller.getDocumentsController(req, res, next);

      expect(mockValidateAndConsumeToken).toHaveBeenCalledWith("valid-jwt-token");
      expect(mockGetDocumentsForSignSession).toHaveBeenCalledWith("session-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: {
          session: expect.objectContaining({
            id: "session-1",
            student: expect.objectContaining({
              id: "student-1",
              first_name: "Max",
            }),
          }),
          is_minor: false,
          guardians: [],
          documents: mockDocumentsData.documents,
        },
      });
    });

    it("should identify minor students correctly", async () => {
      const { req, res, next } = createMockReqRes({
        params: { token: "valid-jwt-token" },
      });

      // Student born in 2010 - will be under 18
      const mockSessionData = {
        session: { id: "session-1", expires_at: new Date(), status: "IN_USE" },
        student: {
          id: "student-1",
          first_name: "Young",
          last_name: "Student",
          email: "young@example.com",
          branch_id: "branch-1",
          birthday: "15.06.2010",
        },
        branch: { id: "branch-1" },
        guardians: [{ id: "guardian-1", name: "Parent" }],
      };

      mockValidateAndConsumeToken.mockResolvedValue(mockSessionData);
      mockGetDocumentsForSignSession.mockResolvedValue({ documents: [] });

      await controller.getDocumentsController(req, res, next);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            is_minor: true,
            guardians: [{ id: "guardian-1", name: "Parent" }],
          }),
        })
      );
    });

    it("should return error when token is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
      });

      await controller.getDocumentsController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should call next with error when token validation fails", async () => {
      const { req, res, next } = createMockReqRes({
        params: { token: "invalid-token" },
      });

      const error = new Error("Invalid token");
      mockValidateAndConsumeToken.mockRejectedValue(error);

      await controller.getDocumentsController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // invalidateSessionController Tests
  // ==========================================================================

  describe("invalidateSessionController", () => {
    it("should invalidate session and return 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { token: "valid-jwt-token" },
      });

      const mockSessionData = {
        session: { id: "session-1" },
        student: { id: "student-1" },
      };

      mockValidateAndConsumeToken.mockResolvedValue(mockSessionData);
      mockInvalidateSession.mockResolvedValue(undefined);

      await controller.invalidateSessionController(req, res, next);

      expect(mockValidateAndConsumeToken).toHaveBeenCalledWith("valid-jwt-token");
      expect(mockInvalidateSession).toHaveBeenCalledWith("session-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.any(String),
      });
    });

    it("should return error when token is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
      });

      await controller.invalidateSessionController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should call next with error when invalidation fails", async () => {
      const { req, res, next } = createMockReqRes({
        params: { token: "valid-jwt-token" },
      });

      mockValidateAndConsumeToken.mockResolvedValue({ session: { id: "session-1" } });
      const error = new Error("Invalidation failed");
      mockInvalidateSession.mockRejectedValue(error);

      await controller.invalidateSessionController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // signDocumentController Tests
  // ==========================================================================

  describe("signDocumentController", () => {
    it("should sign document successfully and return 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { token: "valid-jwt-token" },
        body: {
          student_id: "student-1",
          document_id: "doc-1",
          signature: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
          signature_type: "STUDENT",
          signer_name: "Max Mustermann",
        },
      });

      // Mock JWT verification
      mockJwtVerify.mockReturnValue({
        session_id: "session-1",
        student_id: "student-1",
        jti: "jti-1",
      });

      // Mock session lookup
      mockDocumentSignSessionFindFirst.mockResolvedValue({
        id: "session-1",
        student_id: "student-1",
        status: "IN_USE",
        expires_at: new Date(Date.now() + 3600000),
        document_ids: ["doc-1", "doc-2"],
        jti: "jti-1",
      });

      // Mock document signing
      const mockUpdatedDocument = {
        id: "doc-1",
        document_name: "Contract",
        document_type: "CONTRACT",
        status: "SIGNED",
        signed_at: new Date(),
        student_signed_at: new Date(),
        guardian1_signed_at: null,
        guardian2_signed_at: null,
        signature_required: true,
      };

      mockSignStudentDocument.mockResolvedValue(mockUpdatedDocument);
      mockGetDocumentSignatureCounts.mockResolvedValue({
        required_signatures_count: 1,
        completed_signatures_count: 1,
      });

      await controller.signDocumentController(req, res, next);

      expect(mockJwtVerify).toHaveBeenCalledWith("valid-jwt-token", "test-jwt-secret");
      expect(mockDocumentSignSessionFindFirst).toHaveBeenCalledWith({
        where: {
          id: "session-1",
          jti: "jti-1",
          student_id: "student-1",
        },
      });
      expect(mockSignStudentDocument).toHaveBeenCalledWith(
        "doc-1",
        expect.objectContaining({
          name: "signature.png",
          mimetype: "image/png",
        }),
        "student",
        expect.objectContaining({
          signerName: "Max Mustermann",
          confirmedIdentity: true,
        })
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.any(String),
        data: expect.objectContaining({
          document: expect.objectContaining({
            id: "doc-1",
            status: "SIGNED",
          }),
        }),
      });
    });

    it("should return error when token is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
        body: {
          student_id: "student-1",
          document_id: "doc-1",
          signature: "base64",
          signature_type: "STUDENT",
          signer_name: "Max",
        },
      });

      await controller.signDocumentController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when JWT is expired", async () => {
      const { req, res, next } = createMockReqRes({
        params: { token: "expired-token" },
        body: {
          student_id: "student-1",
          document_id: "doc-1",
          signature: "base64",
          signature_type: "STUDENT",
          signer_name: "Max",
        },
      });

      const jwtError = new Error("Token expired");
      (jwtError as any).name = "TokenExpiredError";
      mockJwtVerify.mockImplementation(() => {
        throw jwtError;
      });

      await controller.signDocumentController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("UnauthorizedError");
    });

    it("should return error when JWT is invalid", async () => {
      const { req, res, next } = createMockReqRes({
        params: { token: "invalid-token" },
        body: {
          student_id: "student-1",
          document_id: "doc-1",
          signature: "base64",
          signature_type: "STUDENT",
          signer_name: "Max",
        },
      });

      mockJwtVerify.mockImplementation(() => {
        throw new Error("Invalid token");
      });

      await controller.signDocumentController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("UnauthorizedError");
    });

    it("should return error when session is not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { token: "valid-token" },
        body: {
          student_id: "student-1",
          document_id: "doc-1",
          signature: "base64",
          signature_type: "STUDENT",
          signer_name: "Max",
        },
      });

      mockJwtVerify.mockReturnValue({
        session_id: "session-1",
        student_id: "student-1",
        jti: "jti-1",
      });
      mockDocumentSignSessionFindFirst.mockResolvedValue(null);

      await controller.signDocumentController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when session status is USED", async () => {
      const { req, res, next } = createMockReqRes({
        params: { token: "valid-token" },
        body: {
          student_id: "student-1",
          document_id: "doc-1",
          signature: "base64",
          signature_type: "STUDENT",
          signer_name: "Max",
        },
      });

      mockJwtVerify.mockReturnValue({
        session_id: "session-1",
        student_id: "student-1",
        jti: "jti-1",
      });
      mockDocumentSignSessionFindFirst.mockResolvedValue({
        id: "session-1",
        student_id: "student-1",
        status: "USED",
        expires_at: new Date(Date.now() + 3600000),
        jti: "jti-1",
      });

      await controller.signDocumentController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when session status is INVALIDATED", async () => {
      const { req, res, next } = createMockReqRes({
        params: { token: "valid-token" },
        body: {
          student_id: "student-1",
          document_id: "doc-1",
          signature: "base64",
          signature_type: "STUDENT",
          signer_name: "Max",
        },
      });

      mockJwtVerify.mockReturnValue({
        session_id: "session-1",
        student_id: "student-1",
        jti: "jti-1",
      });
      mockDocumentSignSessionFindFirst.mockResolvedValue({
        id: "session-1",
        student_id: "student-1",
        status: "INVALIDATED",
        expires_at: new Date(Date.now() + 3600000),
        jti: "jti-1",
      });

      await controller.signDocumentController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when session status is EXPIRED", async () => {
      const { req, res, next } = createMockReqRes({
        params: { token: "valid-token" },
        body: {
          student_id: "student-1",
          document_id: "doc-1",
          signature: "base64",
          signature_type: "STUDENT",
          signer_name: "Max",
        },
      });

      mockJwtVerify.mockReturnValue({
        session_id: "session-1",
        student_id: "student-1",
        jti: "jti-1",
      });
      mockDocumentSignSessionFindFirst.mockResolvedValue({
        id: "session-1",
        student_id: "student-1",
        status: "EXPIRED",
        expires_at: new Date(Date.now() + 3600000),
        jti: "jti-1",
      });

      await controller.signDocumentController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("UnauthorizedError");
    });

    it("should return error when session status is ACTIVE (not consumed)", async () => {
      const { req, res, next } = createMockReqRes({
        params: { token: "valid-token" },
        body: {
          student_id: "student-1",
          document_id: "doc-1",
          signature: "base64",
          signature_type: "STUDENT",
          signer_name: "Max",
        },
      });

      mockJwtVerify.mockReturnValue({
        session_id: "session-1",
        student_id: "student-1",
        jti: "jti-1",
      });
      mockDocumentSignSessionFindFirst.mockResolvedValue({
        id: "session-1",
        student_id: "student-1",
        status: "ACTIVE",
        expires_at: new Date(Date.now() + 3600000),
        jti: "jti-1",
      });

      await controller.signDocumentController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when session has expired based on timestamp", async () => {
      const { req, res, next } = createMockReqRes({
        params: { token: "valid-token" },
        body: {
          student_id: "student-1",
          document_id: "doc-1",
          signature: "base64",
          signature_type: "STUDENT",
          signer_name: "Max",
        },
      });

      mockJwtVerify.mockReturnValue({
        session_id: "session-1",
        student_id: "student-1",
        jti: "jti-1",
      });
      mockDocumentSignSessionFindFirst.mockResolvedValue({
        id: "session-1",
        student_id: "student-1",
        status: "IN_USE",
        expires_at: new Date(Date.now() - 3600000), // Expired 1 hour ago
        jti: "jti-1",
      });

      await controller.signDocumentController(req, res, next);

      expect(mockDocumentSignSessionUpdate).toHaveBeenCalledWith({
        where: { id: "session-1" },
        data: { status: "EXPIRED" },
      });
      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("UnauthorizedError");
    });

    it("should return error when student_id does not match session", async () => {
      const { req, res, next } = createMockReqRes({
        params: { token: "valid-token" },
        body: {
          student_id: "different-student",
          document_id: "doc-1",
          signature: "base64",
          signature_type: "STUDENT",
          signer_name: "Max",
        },
      });

      mockJwtVerify.mockReturnValue({
        session_id: "session-1",
        student_id: "student-1",
        jti: "jti-1",
      });
      mockDocumentSignSessionFindFirst.mockResolvedValue({
        id: "session-1",
        student_id: "student-1",
        status: "IN_USE",
        expires_at: new Date(Date.now() + 3600000),
        document_ids: ["doc-1"],
        jti: "jti-1",
      });

      await controller.signDocumentController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should return error when document is not in session document list", async () => {
      const { req, res, next } = createMockReqRes({
        params: { token: "valid-token" },
        body: {
          student_id: "student-1",
          document_id: "doc-3",
          signature: "base64",
          signature_type: "STUDENT",
          signer_name: "Max",
        },
      });

      mockJwtVerify.mockReturnValue({
        session_id: "session-1",
        student_id: "student-1",
        jti: "jti-1",
      });
      mockDocumentSignSessionFindFirst.mockResolvedValue({
        id: "session-1",
        student_id: "student-1",
        status: "IN_USE",
        expires_at: new Date(Date.now() + 3600000),
        document_ids: ["doc-1", "doc-2"],
        jti: "jti-1",
      });

      await controller.signDocumentController(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.name).toBe("BadRequestError");
    });

    it("should handle guardian signature type", async () => {
      const { req, res, next } = createMockReqRes({
        params: { token: "valid-token" },
        body: {
          student_id: "student-1",
          document_id: "doc-1",
          signature: "data:image/png;base64,abc123",
          signature_type: "GUARDIAN",
          signer_name: "Parent Name",
          guardian_id: "guardian-1",
        },
      });

      mockJwtVerify.mockReturnValue({
        session_id: "session-1",
        student_id: "student-1",
        jti: "jti-1",
      });
      mockDocumentSignSessionFindFirst.mockResolvedValue({
        id: "session-1",
        student_id: "student-1",
        status: "IN_USE",
        expires_at: new Date(Date.now() + 3600000),
        document_ids: ["doc-1"],
        jti: "jti-1",
      });

      const mockUpdatedDocument = {
        id: "doc-1",
        document_name: "Contract",
        document_type: "CONTRACT",
        status: "PARTIALLY_SIGNED",
        signed_at: null,
        student_signed_at: null,
        guardian1_signed_at: new Date(),
        guardian2_signed_at: null,
        signature_required: true,
      };

      mockSignStudentDocument.mockResolvedValue(mockUpdatedDocument);
      mockGetDocumentSignatureCounts.mockResolvedValue({
        required_signatures_count: 2,
        completed_signatures_count: 1,
      });

      await controller.signDocumentController(req, res, next);

      expect(mockSignStudentDocument).toHaveBeenCalledWith(
        "doc-1",
        expect.any(Object),
        "guardian1",
        expect.objectContaining({
          signerName: "Parent Name",
        })
      );
      expect(res.status).toHaveBeenCalledWith(200);
    });
  });
});
