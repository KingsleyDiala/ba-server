import { jest } from "@jest/globals";
import { Request, Response, NextFunction } from "express";

// Mock appError
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    details?: any;
    constructor(message: string, details?: any) {
      super(message);
      this.name = "BadRequestError";
      this.details = details;
    }
  },
}));

// Import validators
const { validateEntityAuditLogsRequest, validateAccountAuditLogsRequest } =
  await import("../../../../src/middleware/validators/audit-validators.js");
const { BadRequestError } = await import("../../../../src/middleware/appError.js");

describe("Audit Validators Tests", () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockNext: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      params: {},
      query: {},
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("validateEntityAuditLogsRequest", () => {
    it("should pass validation with valid entity and entity_id", () => {
      mockReq.params = { entity: "Student", entity_id: "student-123" };
      mockReq.query = {};

      validateEntityAuditLogsRequest(
        mockReq as Request,
        mockRes as Response,
        mockNext
      );

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockNext).not.toHaveBeenCalledWith(expect.any(Error));
    });

    it("should pass validation with valid limit query parameter", () => {
      mockReq.params = { entity: "Invoice", entity_id: "invoice-456" };
      mockReq.query = { limit: "100" };

      validateEntityAuditLogsRequest(
        mockReq as Request,
        mockRes as Response,
        mockNext
      );

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockNext).not.toHaveBeenCalledWith(expect.any(Error));
    });

    it("should fail validation when entity is missing", () => {
      mockReq.params = { entity_id: "student-123" };
      mockReq.query = {};

      validateEntityAuditLogsRequest(
        mockReq as Request,
        mockRes as Response,
        mockNext
      );

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
      const error = mockNext.mock.calls[0][0];
      expect(error.message).toContain("Invalid parameters");
    });

    it("should fail validation when entity_id is missing", () => {
      mockReq.params = { entity: "Student" };
      mockReq.query = {};

      validateEntityAuditLogsRequest(
        mockReq as Request,
        mockRes as Response,
        mockNext
      );

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
    });

    it("should fail validation when entity name is invalid format", () => {
      mockReq.params = { entity: "123Invalid", entity_id: "test-id" };
      mockReq.query = {};

      validateEntityAuditLogsRequest(
        mockReq as Request,
        mockRes as Response,
        mockNext
      );

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
      const error = mockNext.mock.calls[0][0];
      expect(error.message).toContain("Entity must be a valid model name");
    });

    it("should fail validation when entity name is too long", () => {
      mockReq.params = {
        entity: "A".repeat(51),
        entity_id: "test-id",
      };
      mockReq.query = {};

      validateEntityAuditLogsRequest(
        mockReq as Request,
        mockRes as Response,
        mockNext
      );

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
    });

    it("should fail validation when limit is below 1", () => {
      mockReq.params = { entity: "Student", entity_id: "student-123" };
      mockReq.query = { limit: "0" };

      validateEntityAuditLogsRequest(
        mockReq as Request,
        mockRes as Response,
        mockNext
      );

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
      const error = mockNext.mock.calls[0][0];
      expect(error.message).toContain("Limit must be a number between 1 and 1000");
    });

    it("should fail validation when limit exceeds 1000", () => {
      mockReq.params = { entity: "Student", entity_id: "student-123" };
      mockReq.query = { limit: "1001" };

      validateEntityAuditLogsRequest(
        mockReq as Request,
        mockRes as Response,
        mockNext
      );

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
    });

    it("should fail validation when limit is not a number", () => {
      mockReq.params = { entity: "Student", entity_id: "student-123" };
      mockReq.query = { limit: "invalid" };

      validateEntityAuditLogsRequest(
        mockReq as Request,
        mockRes as Response,
        mockNext
      );

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
    });

    it("should allow camelCase entity names", () => {
      mockReq.params = { entity: "TrainingInvoice", entity_id: "invoice-123" };
      mockReq.query = {};

      validateEntityAuditLogsRequest(
        mockReq as Request,
        mockRes as Response,
        mockNext
      );

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockNext).not.toHaveBeenCalledWith(expect.any(Error));
    });
  });

  describe("validateAccountAuditLogsRequest", () => {
    it("should pass validation with valid account_id", () => {
      mockReq.params = { account_id: "account-123" };
      mockReq.query = {};

      validateAccountAuditLogsRequest(
        mockReq as Request,
        mockRes as Response,
        mockNext
      );

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockNext).not.toHaveBeenCalledWith(expect.any(Error));
    });

    it("should pass validation with valid limit query parameter", () => {
      mockReq.params = { account_id: "account-456" };
      mockReq.query = { limit: "50" };

      validateAccountAuditLogsRequest(
        mockReq as Request,
        mockRes as Response,
        mockNext
      );

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should fail validation when account_id is missing", () => {
      mockReq.params = {};
      mockReq.query = {};

      validateAccountAuditLogsRequest(
        mockReq as Request,
        mockRes as Response,
        mockNext
      );

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
      const error = mockNext.mock.calls[0][0];
      expect(error.message).toContain("Invalid parameters");
    });

    it("should fail validation when account_id is empty", () => {
      mockReq.params = { account_id: "" };
      mockReq.query = {};

      validateAccountAuditLogsRequest(
        mockReq as Request,
        mockRes as Response,
        mockNext
      );

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
    });

    it("should fail validation when account_id is too long", () => {
      mockReq.params = { account_id: "a".repeat(101) };
      mockReq.query = {};

      validateAccountAuditLogsRequest(
        mockReq as Request,
        mockRes as Response,
        mockNext
      );

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
    });

    it("should fail validation with invalid limit", () => {
      mockReq.params = { account_id: "account-123" };
      mockReq.query = { limit: "2000" };

      validateAccountAuditLogsRequest(
        mockReq as Request,
        mockRes as Response,
        mockNext
      );

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
    });

    it("should pass validation without limit (optional)", () => {
      mockReq.params = { account_id: "account-123" };
      mockReq.query = {};

      validateAccountAuditLogsRequest(
        mockReq as Request,
        mockRes as Response,
        mockNext
      );

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockNext).not.toHaveBeenCalledWith(expect.any(Error));
    });
  });
});
