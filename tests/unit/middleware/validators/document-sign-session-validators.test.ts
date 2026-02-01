import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock validation translation helper
jest.unstable_mockModule("../../../../src/utils/validation-translation-helper.js", () => ({
  __esModule: true,
  createValidationMessages: jest.fn(() => ({
    general: {
      requiredField: () => "This field is required",
      invalidFormat: () => "Invalid format",
    },
  })),
}));

// Mock environment config
jest.unstable_mockModule("../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    JWT_SECRET: "test-secret-key-for-testing",
  },
}));

// Mock jsonwebtoken
jest.unstable_mockModule("jsonwebtoken", () => ({
  __esModule: true,
  default: {
    verify: jest.fn(),
    sign: jest.fn(),
  },
}));

// Import jwt for mocking
const jwt = (await import("jsonwebtoken")).default;

// Import validators
const { validateCreateSignSession, validateSignDocument, validateToken } =
  await import(
    "../../../../src/middleware/validators/document-sign-session-validators.js"
  );

describe("Document Sign Session Validators Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      getLanguage: jest.fn().mockReturnValue("en"),
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("validateCreateSignSession", () => {
    it("should pass validation with valid student_id", async () => {
      mockReq.body = {
        student_id: "STU-123456",
      };

      await validateCreateSignSession(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it("should pass validation with all optional fields", async () => {
      mockReq.body = {
        student_id: "STU-123456",
        branch_id: "550e8400-e29b-41d4-a716-446655440000",
        document_ids: [
          "550e8400-e29b-41d4-a716-446655440001",
          "550e8400-e29b-41d4-a716-446655440002",
        ],
      };

      await validateCreateSignSession(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should fail validation when student_id is missing", async () => {
      mockReq.body = {};

      await validateCreateSignSession(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        errors: expect.any(Array),
      });
    });

    it("should fail validation when student_id is empty", async () => {
      mockReq.body = { student_id: "" };

      await validateCreateSignSession(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation with invalid branch_id format", async () => {
      mockReq.body = {
        student_id: "STU-123456",
        branch_id: "not-a-uuid",
      };

      await validateCreateSignSession(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation with invalid document_ids format", async () => {
      mockReq.body = {
        student_id: "STU-123456",
        document_ids: ["not-a-uuid", "also-not-uuid"],
      };

      await validateCreateSignSession(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe("validateSignDocument", () => {
    const validSignData = {
      student_id: "STU-123456",
      document_id: "550e8400-e29b-41d4-a716-446655440000",
      signature: "data:image/png;base64,iVBORw0KGgo...",
      signature_type: "STUDENT",
      signer_name: "John Doe",
    };

    it("should pass validation with valid student signature data", async () => {
      mockReq.body = validSignData;

      await validateSignDocument(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass validation with guardian signature data", async () => {
      mockReq.body = {
        ...validSignData,
        signature_type: "GUARDIAN",
        guardian_id: "550e8400-e29b-41d4-a716-446655440001",
      };

      await validateSignDocument(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should fail validation when document_id is not UUID", async () => {
      mockReq.body = {
        ...validSignData,
        document_id: "not-a-uuid",
      };

      await validateSignDocument(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation with invalid signature_type", async () => {
      mockReq.body = {
        ...validSignData,
        signature_type: "INVALID_TYPE",
      };

      await validateSignDocument(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation when signature is missing", async () => {
      const { signature, ...bodyWithoutSignature } = validSignData;
      mockReq.body = bodyWithoutSignature;

      await validateSignDocument(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation when signer_name is empty", async () => {
      mockReq.body = {
        ...validSignData,
        signer_name: "",
      };

      await validateSignDocument(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation with invalid guardian_id format", async () => {
      mockReq.body = {
        ...validSignData,
        signature_type: "GUARDIAN",
        guardian_id: "not-a-uuid",
      };

      await validateSignDocument(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe("validateToken", () => {
    it("should pass validation with valid JWT token", async () => {
      mockReq.params = { token: "valid.jwt.token" };
      (jwt.verify as jest.Mock).mockReturnValue({ sub: "user-123" });

      await validateToken(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(jwt.verify).toHaveBeenCalled();
    });

    it("should fail validation when token is missing", async () => {
      mockReq.params = {};

      await validateToken(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation when token is empty", async () => {
      mockReq.params = { token: "" };

      await validateToken(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should return 401 for expired token", async () => {
      mockReq.params = { token: "expired.jwt.token" };
      const expiredError = new Error("jwt expired");
      (expiredError as any).name = "TokenExpiredError";
      (jwt.verify as jest.Mock).mockImplementation(() => {
        throw expiredError;
      });

      await validateToken(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: expect.stringContaining("expired"),
      });
    });

    it("should return 401 for invalid token signature", async () => {
      mockReq.params = { token: "invalid.jwt.token" };
      const invalidError = new Error("invalid signature");
      (invalidError as any).name = "JsonWebTokenError";
      (jwt.verify as jest.Mock).mockImplementation(() => {
        throw invalidError;
      });

      await validateToken(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: expect.stringContaining("Invalid signing session"),
      });
    });
  });
});
