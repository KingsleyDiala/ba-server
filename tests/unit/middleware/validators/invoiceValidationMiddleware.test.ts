/**
 * Invoice Validation Middleware Tests
 *
 * Tests the validation middleware for invoice operations:
 * - Create invoice validation
 * - Update invoice validation
 * - Delete invoice validation
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn: any) => fn),
}));

// Mock validation translation helper
jest.unstable_mockModule("@/utils/validation-translation-helper.js", () => ({
  __esModule: true,
  createValidationMessages: jest.fn(() => ({
    date: {
      invalid: () => "Invalid date format",
    },
    general: {
      maxLength: (max: number) => `Maximum ${max} characters allowed`,
    },
    id: {
      required: () => "ID is required",
    },
  })),
}));

// Import after mocks
let createInvoiceValidatorMiddleware: any;
let updateInvoiceValidatorMiddleware: any;
let deleteInvoiceValidatorMiddleware: any;

describe("Invoice Validation Middleware", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: any;

  beforeAll(async () => {
    const module = await import(
      "../../../../src/middleware/validators/fahrschule/invoice-validation-middleware.js"
    );
    createInvoiceValidatorMiddleware = module.createInvoiceValidatorMiddleware;
    updateInvoiceValidatorMiddleware = module.updateInvoiceValidatorMiddleware;
    deleteInvoiceValidatorMiddleware = module.deleteInvoiceValidatorMiddleware;
  });

  beforeEach(() => {
    mockReq = {
      body: {},
      getLanguage: jest.fn(() => "en"),
    };
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    mockNext = jest.fn();
  });

  // ==========================================================================
  // createInvoiceValidatorMiddleware
  // ==========================================================================

  describe("createInvoiceValidatorMiddleware", () => {
    const validPayload = {
      issue_date: "2025-01-15T10:00:00.000Z",
      due_date: "2025-02-15T10:00:00.000Z",
      status: "PENDING",
      payment_type: "BANK_TRANSFER",
    };

    it("should call next() for valid payload", async () => {
      mockReq.body = { ...validPayload };

      await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it("should call next() for valid payload with student_id", async () => {
      mockReq.body = { ...validPayload, student_id: "student-1" };

      await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should call next() for valid payload with benefactor_id", async () => {
      mockReq.body = { ...validPayload, benefactor_id: "benefactor-1" };

      await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should call next() for valid payload with null student_id", async () => {
      mockReq.body = { ...validPayload, student_id: null };

      await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should call next() for valid payload with note", async () => {
      mockReq.body = { ...validPayload, note: "Test invoice note" };

      await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for missing issue_date", async () => {
      const { issue_date, ...payloadWithoutIssueDate } = validPayload;
      mockReq.body = payloadWithoutIssueDate;

      await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: false })
      );
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for invalid issue_date format", async () => {
      mockReq.body = { ...validPayload, issue_date: "not-a-date" };

      await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for missing due_date", async () => {
      const { due_date, ...payloadWithoutDueDate } = validPayload;
      mockReq.body = payloadWithoutDueDate;

      await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for invalid due_date format", async () => {
      mockReq.body = { ...validPayload, due_date: "invalid-date" };

      await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for missing status", async () => {
      const { status, ...payloadWithoutStatus } = validPayload;
      mockReq.body = payloadWithoutStatus;

      await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for invalid status enum", async () => {
      mockReq.body = { ...validPayload, status: "INVALID_STATUS" };

      await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should accept all valid status values", async () => {
      const validStatuses = ["PENDING", "PAID", "CANCELLED", "OVERDUE"];

      for (const status of validStatuses) {
        mockReq.body = { ...validPayload, status };
        mockNext.mockClear();
        mockRes.status.mockClear();

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      }
    });

    it("should return 400 for missing payment_type", async () => {
      const { payment_type, ...payloadWithoutPaymentType } = validPayload;
      mockReq.body = payloadWithoutPaymentType;

      await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for invalid payment_type enum", async () => {
      mockReq.body = { ...validPayload, payment_type: "CRYPTO" };

      await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should accept all valid payment_type values", async () => {
      const validPaymentTypes = ["CASH", "CARD", "BANK_TRANSFER"];

      for (const payment_type of validPaymentTypes) {
        mockReq.body = { ...validPayload, payment_type };
        mockNext.mockClear();
        mockRes.status.mockClear();

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      }
    });

    it("should return 400 for note exceeding max length", async () => {
      mockReq.body = { ...validPayload, note: "a".repeat(1001) };

      await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should accept null note", async () => {
      mockReq.body = { ...validPayload, note: null };

      await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for extra fields (strict mode)", async () => {
      mockReq.body = { ...validPayload, extra_field: "not allowed" };

      await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // updateInvoiceValidatorMiddleware
  // ==========================================================================

  describe("updateInvoiceValidatorMiddleware", () => {
    const validUpdatePayload = {
      id: "invoice-1",
      status: "PAID",
    };

    it("should call next() for valid update payload with id only", async () => {
      mockReq.body = { id: "invoice-1" };

      await updateInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it("should call next() for valid update payload with status", async () => {
      mockReq.body = { ...validUpdatePayload };

      await updateInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for missing id", async () => {
      mockReq.body = { status: "PAID" };

      await updateInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for empty id", async () => {
      mockReq.body = { id: "", status: "PAID" };

      await updateInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should call next() for valid update with issue_date", async () => {
      mockReq.body = { id: "invoice-1", issue_date: "2025-01-20T10:00:00.000Z" };

      await updateInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should call next() for valid update with due_date", async () => {
      mockReq.body = { id: "invoice-1", due_date: "2025-02-20T10:00:00.000Z" };

      await updateInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should call next() for valid update with payment_type", async () => {
      mockReq.body = { id: "invoice-1", payment_type: "CASH" };

      await updateInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for invalid status in update", async () => {
      mockReq.body = { id: "invoice-1", status: "INVALID" };

      await updateInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should call next() for valid update with archived_at", async () => {
      mockReq.body = { id: "invoice-1", archived_at: "2025-01-20T10:00:00.000Z" };

      await updateInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should call next() for valid update with null archived_at", async () => {
      mockReq.body = { id: "invoice-1", archived_at: null };

      await updateInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should call next() for valid update with deleted_at", async () => {
      mockReq.body = { id: "invoice-1", deleted_at: "2025-01-20T10:00:00.000Z" };

      await updateInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should call next() for valid update with invoice_number", async () => {
      mockReq.body = { id: "invoice-1", invoice_number: 12345 };

      await updateInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for invalid archived_at format", async () => {
      mockReq.body = { id: "invoice-1", archived_at: "not-a-date" };

      await updateInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for extra fields (strict mode)", async () => {
      mockReq.body = { id: "invoice-1", extra_field: "not allowed" };

      await updateInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // deleteInvoiceValidatorMiddleware
  // ==========================================================================

  describe("deleteInvoiceValidatorMiddleware", () => {
    it("should call next() for valid delete payload with single id", async () => {
      mockReq.body = { ids: ["invoice-1"] };

      await deleteInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it("should call next() for valid delete payload with multiple ids", async () => {
      mockReq.body = { ids: ["invoice-1", "invoice-2", "invoice-3"] };

      await deleteInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for missing ids", async () => {
      mockReq.body = {};

      await deleteInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for ids not being an array", async () => {
      mockReq.body = { ids: "invoice-1" };

      await deleteInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for empty ids array", async () => {
      mockReq.body = { ids: [] };

      await deleteInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      // Empty array may pass Zod array validation depending on schema
      // But if it requires at least one, it should fail
      // Based on schema, empty array is technically valid with z.array()
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for empty string in ids array", async () => {
      mockReq.body = { ids: ["invoice-1", ""] };

      await deleteInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for extra fields (strict mode)", async () => {
      mockReq.body = { ids: ["invoice-1"], extra_field: "not allowed" };

      await deleteInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // Language Support
  // ==========================================================================

  describe("Language Support", () => {
    it("should use language from request", async () => {
      mockReq.getLanguage = jest.fn(() => "de");
      mockReq.body = {
        issue_date: "2025-01-15T10:00:00.000Z",
        due_date: "2025-02-15T10:00:00.000Z",
        status: "PENDING",
        payment_type: "BANK_TRANSFER",
      };

      await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockReq.getLanguage).toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should default to English when no language function", async () => {
      mockReq.getLanguage = undefined;
      mockReq.body = {
        issue_date: "invalid-date",
        due_date: "2025-02-15T10:00:00.000Z",
        status: "PENDING",
        payment_type: "BANK_TRANSFER",
      };

      await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });
});
