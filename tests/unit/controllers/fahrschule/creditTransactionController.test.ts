import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import type { Request, Response, NextFunction } from "express";
import { Decimal } from "@prisma/client/runtime/library";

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

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock the credit transaction service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/creditTransaction.js", () => ({
  __esModule: true,
  getAllCreditTransactionsService: jest.fn() as jest.Mock<any>,
  getCreditTransactionService: jest.fn() as jest.Mock<any>,
  createCreditTransactionService: jest.fn() as jest.Mock<any>,
  updateCreditTransactionService: jest.fn() as jest.Mock<any>,
  deleteCreditTransactionsService: jest.fn() as jest.Mock<any>,
}));

// Helper to create mock request/response
function createMockReqRes(
  overrides: {
    params?: Record<string, string>;
    query?: Record<string, string>;
    body?: Record<string, any>;
  } = {}
) {
  const req = {
    params: overrides.params || {},
    query: overrides.query || {},
    body: overrides.body || {},
    ip: "127.0.0.1",
    get: jest.fn().mockReturnValue("test-user-agent"),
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
// Credit Transaction Controller Tests
// ============================================================================

describe("Credit Transaction Controller", () => {
  let creditTransactionService: any;
  let controller: any;

  const mockTransaction = {
    id: "txn-1",
    student_id: "student-1",
    amount: new Decimal(100),
    type: "TOP_UP",
    description: "Account top-up",
    created_at: new Date("2025-01-15T10:00:00Z"),
    updated_at: new Date("2025-01-15T10:00:00Z"),
    student: {
      id: "student-1",
      first_name: "Max",
      last_name: "Mustermann",
      email: "max@example.com",
    },
  };

  const mockTransactionDeduction = {
    id: "txn-2",
    student_id: "student-1",
    amount: new Decimal(-50),
    type: "DEDUCTION",
    description: "Driving lesson payment",
    created_at: new Date("2025-01-15T11:00:00Z"),
    updated_at: new Date("2025-01-15T11:00:00Z"),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    creditTransactionService = await import(
      "../../../../src/services/db/fahrschule/creditTransaction.js"
    );
    controller = await import(
      "../../../../src/controllers/fahrschule/creditTransactionController.js"
    );
  });

  // ==========================================================================
  // GET /credit-transactions
  // ==========================================================================

  describe("getCreditTransactions", () => {
    it("should return all credit transactions with 200 status", async () => {
      const { req, res, next } = createMockReqRes();
      const mockTransactions = [mockTransaction, mockTransactionDeduction];

      (creditTransactionService.getAllCreditTransactionsService as jest.Mock).mockResolvedValue(
        mockTransactions
      );

      await controller.getCreditTransactions(req, res, next);

      expect(creditTransactionService.getAllCreditTransactionsService).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockTransactions);
      expect(next).not.toHaveBeenCalled();
    });

    it("should return empty array when no transactions exist", async () => {
      const { req, res, next } = createMockReqRes();

      (creditTransactionService.getAllCreditTransactionsService as jest.Mock).mockResolvedValue([]);

      await controller.getCreditTransactions(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith([]);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes();
      const error = new Error("Database error");

      (creditTransactionService.getAllCreditTransactionsService as jest.Mock).mockRejectedValue(
        error
      );

      await controller.getCreditTransactions(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /credit-transactions/:id
  // ==========================================================================

  describe("getCreditTransaction", () => {
    it("should return single transaction with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "txn-1" },
      });

      (creditTransactionService.getCreditTransactionService as jest.Mock).mockResolvedValue(
        mockTransaction
      );

      await controller.getCreditTransaction(req, res, next);

      expect(creditTransactionService.getCreditTransactionService).toHaveBeenCalledWith("txn-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockTransaction);
    });

    it("should call next with error when id is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
      });

      await controller.getCreditTransaction(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.message).toBe("Transaction ID is required");
    });

    it("should call next with error when transaction not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
      });
      const error = new Error("Transaction not found");

      (creditTransactionService.getCreditTransactionService as jest.Mock).mockRejectedValue(error);

      await controller.getCreditTransaction(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // POST /credit-transactions
  // ==========================================================================

  describe("createCreditTransaction", () => {
    it("should create TOP_UP transaction and return 201", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          student_id: "student-1",
          amount: 100,
          type: "TOP_UP",
          description: "Account top-up",
        },
      });

      (creditTransactionService.createCreditTransactionService as jest.Mock).mockResolvedValue(
        mockTransaction
      );

      await controller.createCreditTransaction(req, res, next);

      expect(creditTransactionService.createCreditTransactionService).toHaveBeenCalledWith(
        req.body
      );
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(mockTransaction);
    });

    it("should create DEDUCTION transaction and return 201", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          student_id: "student-1",
          amount: -50,
          type: "DEDUCTION",
          description: "Driving lesson",
        },
      });

      (creditTransactionService.createCreditTransactionService as jest.Mock).mockResolvedValue(
        mockTransactionDeduction
      );

      await controller.createCreditTransaction(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(mockTransactionDeduction);
    });

    it("should call next with error when amount is missing", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          type: "TOP_UP",
          description: "Account top-up",
        },
      });

      await controller.createCreditTransaction(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.message).toBe("Amount and type are required");
    });

    it("should call next with error when type is missing", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          amount: 100,
          description: "Account top-up",
        },
      });

      await controller.createCreditTransaction(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.message).toBe("Amount and type are required");
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          student_id: "student-1",
          amount: 100,
          type: "TOP_UP",
        },
      });
      const error = new Error("Database error");

      (creditTransactionService.createCreditTransactionService as jest.Mock).mockRejectedValue(
        error
      );

      await controller.createCreditTransaction(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // PATCH /credit-transactions/:id
  // ==========================================================================

  describe("updateCreditTransaction", () => {
    it("should update transaction and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "txn-1" },
        body: {
          description: "Updated description",
        },
      });
      const updatedTransaction = {
        ...mockTransaction,
        description: "Updated description",
      };

      (creditTransactionService.updateCreditTransactionService as jest.Mock).mockResolvedValue(
        updatedTransaction
      );

      await controller.updateCreditTransaction(req, res, next);

      expect(creditTransactionService.updateCreditTransactionService).toHaveBeenCalledWith(
        "txn-1",
        req.body
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(updatedTransaction);
    });

    it("should call next with error when id is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
        body: { description: "Updated" },
      });

      await controller.updateCreditTransaction(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.message).toBe("Transaction ID is required");
    });

    it("should call next with error when transaction not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
        body: { description: "Updated" },
      });
      const error = new Error("Transaction not found");

      (creditTransactionService.updateCreditTransactionService as jest.Mock).mockRejectedValue(
        error
      );

      await controller.updateCreditTransaction(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // DELETE /credit-transactions
  // ==========================================================================

  describe("deleteCreditTransactions", () => {
    it("should delete single transaction and return success message", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["txn-1"] },
      });

      (creditTransactionService.deleteCreditTransactionsService as jest.Mock).mockResolvedValue(
        undefined
      );

      await controller.deleteCreditTransactions(req, res, next);

      expect(creditTransactionService.deleteCreditTransactionsService).toHaveBeenCalledWith([
        "txn-1",
      ]);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        message: "Transaction deleted successfully",
      });
    });

    it("should delete multiple transactions and return plural message", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["txn-1", "txn-2", "txn-3"] },
      });

      (creditTransactionService.deleteCreditTransactionsService as jest.Mock).mockResolvedValue(
        undefined
      );

      await controller.deleteCreditTransactions(req, res, next);

      expect(creditTransactionService.deleteCreditTransactionsService).toHaveBeenCalledWith([
        "txn-1",
        "txn-2",
        "txn-3",
      ]);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        message: "Transactions deleted successfully",
      });
    });

    it("should call next with error when ids array is empty", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: [] },
      });

      await controller.deleteCreditTransactions(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.message).toBe("At least one transaction ID is required");
    });

    it("should call next with error when ids is undefined", async () => {
      const { req, res, next } = createMockReqRes({
        body: {},
      });

      await controller.deleteCreditTransactions(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.message).toBe("At least one transaction ID is required");
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["txn-1"] },
      });
      const error = new Error("Database error");

      (creditTransactionService.deleteCreditTransactionsService as jest.Mock).mockRejectedValue(
        error
      );

      await controller.deleteCreditTransactions(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
