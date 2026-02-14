/**
 * Payment Routes Integration Tests
 *
 * Tests the payment API endpoints for:
 * - Getting student balance
 * - Checking if student can book
 * - Getting student transactions
 * - Creating top-ups (credits)
 * - Creating deductions
 * - Creating refunds
 * - Recording invoice payments
 * - Permission-based access control
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import request from "supertest";
import express from "express";

// Mock express-rate-limit to prevent test issues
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

// Mock payment controller
const mockGetStudentBalance = jest.fn();
const mockCanStudentBook = jest.fn();
const mockGetStudentTransactions = jest.fn();
const mockCreateTopUp = jest.fn();
const mockCreateDeduction = jest.fn();
const mockCreateRefund = jest.fn();
const mockRecordInvoicePayment = jest.fn();
const mockRecordCashPayment = jest.fn();
const mockGetStudentCashPayments = jest.fn();

jest.unstable_mockModule("../../../../src/controllers/fahrschule/payment-controller.js", () => ({
  __esModule: true,
  getStudentBalanceController: mockGetStudentBalance,
  canStudentBookController: mockCanStudentBook,
  getStudentTransactionsController: mockGetStudentTransactions,
  createTopUpController: mockCreateTopUp,
  createDeductionController: mockCreateDeduction,
  createRefundController: mockCreateRefund,
  recordInvoicePaymentController: mockRecordInvoicePayment,
  recordCashPaymentController: mockRecordCashPayment,
  getStudentCashPaymentsController: mockGetStudentCashPayments,
}));

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/payment-validation-middleware.js",
  () => ({
    __esModule: true,
    topUpValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    deductionValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    refundValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    invoicePaymentValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    cashPaymentValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  })
);

// Track middleware calls
let authenticatedAccount: any = null;
let hasRequiredPermission = true;

// Mock authentication middleware
jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: jest.fn((req: any, res: any, next: any) => {
    if (!authenticatedAccount) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }
    req.account = authenticatedAccount;
    next();
  }),
  requirePermissions: jest.fn(
    (...requiredPermissions: string[]) =>
      (req: any, res: any, next: any) => {
        if (!hasRequiredPermission) {
          return res.status(403).json({
            success: false,
            message: "Insufficient permissions",
            required: requiredPermissions,
          });
        }
        next();
      }
  ),
}));

// Import after mocks
let paymentRouter: any;

describe("Payment Routes Integration Tests", () => {
  let app: express.Application;

  beforeAll(async () => {
    // Dynamic import after mocks are set up
    paymentRouter = await import("../../../../src/routes/fahrschule/payment-routes.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();

    // Reset authentication state - default to admin with payment permissions
    authenticatedAccount = {
      id: "admin-account-id",
      entity_type: "ADMIN",
      entity_id: "test-admin-id",
      fahrschule_id: "test-fahrschule-id",
      permissions: ["MANAGE_PAYMENTS", "READ_INVOICES"],
    };
    hasRequiredPermission = true;

    // Set up express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/payments", paymentRouter.default);

    // Set up default mock implementations
    setupDefaultMocks();
  });

  /**
   * Helper to set up default mock implementations
   */
  function setupDefaultMocks() {
    mockGetStudentBalance.mockImplementation((req: any, res: any) => {
      res.status(200).json({
        success: true,
        data: { balance: 500 },
      });
    });

    mockCanStudentBook.mockImplementation((req: any, res: any) => {
      res.status(200).json({
        success: true,
        data: {
          can_book: true,
          balance: 500,
          credit_limit: 0,
          available_credit: 500,
          restrictions: [],
        },
      });
    });

    mockGetStudentTransactions.mockImplementation((req: any, res: any) => {
      res.status(200).json({
        success: true,
        data: {
          transactions: [],
          pagination: { total: 0, page: 1, limit: 20, pages: 0 },
        },
      });
    });

    mockCreateTopUp.mockImplementation((req: any, res: any) => {
      res.status(201).json({
        success: true,
        message: "Top-up successful",
        data: {
          id: `transaction-${Date.now()}`,
          student_id: req.params.studentId,
          amount: req.body.amount,
          type: "TOP_UP",
          created_at: new Date().toISOString(),
        },
      });
    });

    mockCreateDeduction.mockImplementation((req: any, res: any) => {
      res.status(201).json({
        success: true,
        message: "Deduction processed",
        data: {
          id: `transaction-${Date.now()}`,
          student_id: req.params.studentId,
          amount: req.body.amount,
          type: "DEDUCTION",
          created_at: new Date().toISOString(),
        },
      });
    });

    mockCreateRefund.mockImplementation((req: any, res: any) => {
      res.status(201).json({
        success: true,
        message: "Refund processed",
        data: {
          id: `refund-${Date.now()}`,
          original_transaction_id: req.params.transactionId,
          amount: req.body.amount,
          type: "REFUND",
          created_at: new Date().toISOString(),
        },
      });
    });

    mockRecordInvoicePayment.mockImplementation((req: any, res: any) => {
      res.status(201).json({
        success: true,
        message: "Payment recorded",
        data: {
          invoice_id: req.params.invoiceId,
          amount_paid: req.body.amount,
          status: "PAID",
        },
      });
    });
  }

  // ==========================================================================
  // Authentication Tests
  // ==========================================================================

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      authenticatedAccount = null;

      const response = await request(app).get(
        "/api/v1/fahrschule/payments/students/student-1/balance"
      );

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });

    it("should allow authenticated requests", async () => {
      const response = await request(app).get(
        "/api/v1/fahrschule/payments/students/student-1/balance"
      );

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });

  // ==========================================================================
  // Student Balance Tests
  // ==========================================================================

  describe("GET /students/:studentId/balance", () => {
    it("should get student balance", async () => {
      const response = await request(app).get(
        "/api/v1/fahrschule/payments/students/student-1/balance"
      );

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.balance).toBe(500);
      expect(mockGetStudentBalance).toHaveBeenCalledTimes(1);
    });

    it("should pass studentId parameter correctly", async () => {
      await request(app).get("/api/v1/fahrschule/payments/students/student-123/balance");

      expect(mockGetStudentBalance).toHaveBeenCalledTimes(1);
      const handlerCall = mockGetStudentBalance.mock.calls[0];
      expect(handlerCall[0].params.studentId).toBe("student-123");
    });

    it("should return 403 without MANAGE_PAYMENTS permission", async () => {
      hasRequiredPermission = false;

      const response = await request(app).get(
        "/api/v1/fahrschule/payments/students/student-1/balance"
      );

      expect(response.status).toBe(403);
      expect(response.body.success).toBe(false);
    });

    it("should handle 404 for non-existent student", async () => {
      mockGetStudentBalance.mockImplementation((req: any, res: any) => {
        res.status(404).json({
          success: false,
          message: "Student not found",
        });
      });

      const response = await request(app).get(
        "/api/v1/fahrschule/payments/students/non-existent/balance"
      );

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  // ==========================================================================
  // Can Student Book Tests
  // ==========================================================================

  describe("GET /students/:studentId/can-book", () => {
    it("should check if student can book", async () => {
      const response = await request(app).get(
        "/api/v1/fahrschule/payments/students/student-1/can-book"
      );

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.can_book).toBe(true);
      expect(mockCanStudentBook).toHaveBeenCalledTimes(1);
    });

    it("should return can_book: false for insufficient balance", async () => {
      mockCanStudentBook.mockImplementation((req: any, res: any) => {
        res.status(200).json({
          success: true,
          data: {
            can_book: false,
            balance: -100,
            credit_limit: 50,
            available_credit: 0,
            restrictions: ["INSUFFICIENT_BALANCE"],
          },
        });
      });

      const response = await request(app).get(
        "/api/v1/fahrschule/payments/students/student-1/can-book"
      );

      expect(response.status).toBe(200);
      expect(response.body.data.can_book).toBe(false);
      expect(response.body.data.restrictions).toContain("INSUFFICIENT_BALANCE");
    });

    it("should return 403 without READ_INVOICES permission", async () => {
      hasRequiredPermission = false;

      const response = await request(app).get(
        "/api/v1/fahrschule/payments/students/student-1/can-book"
      );

      expect(response.status).toBe(403);
    });
  });

  // ==========================================================================
  // Student Transactions Tests
  // ==========================================================================

  describe("GET /students/:studentId/transactions", () => {
    it("should get student transactions", async () => {
      const response = await request(app).get(
        "/api/v1/fahrschule/payments/students/student-1/transactions"
      );

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(mockGetStudentTransactions).toHaveBeenCalledTimes(1);
    });

    it("should pass pagination and filter query parameters", async () => {
      await request(app).get(
        "/api/v1/fahrschule/payments/students/student-1/transactions?page=2&limit=10&type=TOP_UP"
      );

      expect(mockGetStudentTransactions).toHaveBeenCalledTimes(1);
      const handlerCall = mockGetStudentTransactions.mock.calls[0];
      expect(handlerCall[0].query.page).toBe("2");
      expect(handlerCall[0].query.limit).toBe("10");
      expect(handlerCall[0].query.type).toBe("TOP_UP");
    });

    it("should pass date filter parameters", async () => {
      const startDate = "2024-01-01";
      const endDate = "2024-12-31";

      await request(app).get(
        `/api/v1/fahrschule/payments/students/student-1/transactions?startDate=${startDate}&endDate=${endDate}`
      );

      const handlerCall = mockGetStudentTransactions.mock.calls[0];
      expect(handlerCall[0].query.startDate).toBe(startDate);
      expect(handlerCall[0].query.endDate).toBe(endDate);
    });

    it("should return 403 without MANAGE_PAYMENTS permission", async () => {
      hasRequiredPermission = false;

      const response = await request(app).get(
        "/api/v1/fahrschule/payments/students/student-1/transactions"
      );

      expect(response.status).toBe(403);
    });
  });

  // ==========================================================================
  // Top-Up Tests
  // ==========================================================================

  describe("POST /students/:studentId/top-up", () => {
    const validTopUpData = {
      amount: 100,
      description: "Cash payment",
      gateway_provider: "CASH",
    };

    it("should create a top-up", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/payments/students/student-1/top-up")
        .send(validTopUpData);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.type).toBe("TOP_UP");
      expect(mockCreateTopUp).toHaveBeenCalledTimes(1);
    });

    it("should pass studentId and body correctly", async () => {
      await request(app)
        .post("/api/v1/fahrschule/payments/students/student-456/top-up")
        .send(validTopUpData);

      const handlerCall = mockCreateTopUp.mock.calls[0];
      expect(handlerCall[0].params.studentId).toBe("student-456");
      expect(handlerCall[0].body.amount).toBe(100);
    });

    it("should return 403 without MANAGE_PAYMENTS permission", async () => {
      hasRequiredPermission = false;

      const response = await request(app)
        .post("/api/v1/fahrschule/payments/students/student-1/top-up")
        .send(validTopUpData);

      expect(response.status).toBe(403);
    });

    it("should handle validation errors", async () => {
      mockCreateTopUp.mockImplementation((req: any, res: any) => {
        res.status(400).json({
          success: false,
          message: "Amount must be greater than 0",
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/payments/students/student-1/top-up")
        .send({ amount: -50 });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });

  // ==========================================================================
  // Deduction Tests
  // ==========================================================================

  describe("POST /students/:studentId/deduct", () => {
    const validDeductionData = {
      amount: 50,
      description: "Lesson payment",
      invoice_id: "invoice-1",
    };

    it("should create a deduction", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/payments/students/student-1/deduct")
        .send(validDeductionData);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.type).toBe("DEDUCTION");
      expect(mockCreateDeduction).toHaveBeenCalledTimes(1);
    });

    it("should pass studentId and body correctly", async () => {
      await request(app)
        .post("/api/v1/fahrschule/payments/students/student-789/deduct")
        .send(validDeductionData);

      const handlerCall = mockCreateDeduction.mock.calls[0];
      expect(handlerCall[0].params.studentId).toBe("student-789");
      expect(handlerCall[0].body.amount).toBe(50);
      expect(handlerCall[0].body.invoice_id).toBe("invoice-1");
    });

    it("should return 403 without MANAGE_PAYMENTS permission", async () => {
      hasRequiredPermission = false;

      const response = await request(app)
        .post("/api/v1/fahrschule/payments/students/student-1/deduct")
        .send(validDeductionData);

      expect(response.status).toBe(403);
    });

    it("should handle insufficient balance error", async () => {
      mockCreateDeduction.mockImplementation((req: any, res: any) => {
        res.status(400).json({
          success: false,
          message: "Insufficient balance for deduction",
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/payments/students/student-1/deduct")
        .send({ amount: 10000 });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });

  // ==========================================================================
  // Refund Tests
  // ==========================================================================

  describe("POST /transactions/:transactionId/refund", () => {
    const validRefundData = {
      amount: 25,
      reason: "Cancelled lesson",
    };

    it("should create a refund", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/payments/transactions/transaction-1/refund")
        .send(validRefundData);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.type).toBe("REFUND");
      expect(mockCreateRefund).toHaveBeenCalledTimes(1);
    });

    it("should pass transactionId and body correctly", async () => {
      await request(app)
        .post("/api/v1/fahrschule/payments/transactions/txn-abc123/refund")
        .send(validRefundData);

      const handlerCall = mockCreateRefund.mock.calls[0];
      expect(handlerCall[0].params.transactionId).toBe("txn-abc123");
      expect(handlerCall[0].body.amount).toBe(25);
      expect(handlerCall[0].body.reason).toBe("Cancelled lesson");
    });

    it("should return 403 without MANAGE_PAYMENTS permission", async () => {
      hasRequiredPermission = false;

      const response = await request(app)
        .post("/api/v1/fahrschule/payments/transactions/transaction-1/refund")
        .send(validRefundData);

      expect(response.status).toBe(403);
    });

    it("should handle 404 for non-existent transaction", async () => {
      mockCreateRefund.mockImplementation((req: any, res: any) => {
        res.status(404).json({
          success: false,
          message: "Original transaction not found",
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/payments/transactions/non-existent/refund")
        .send(validRefundData);

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });

    it("should handle refund exceeds original amount error", async () => {
      mockCreateRefund.mockImplementation((req: any, res: any) => {
        res.status(400).json({
          success: false,
          message: "Refund amount exceeds original transaction amount",
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/payments/transactions/transaction-1/refund")
        .send({ amount: 10000, reason: "Test" });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });

  // ==========================================================================
  // Invoice Payment Tests
  // ==========================================================================

  describe("POST /invoices/:invoiceId/pay", () => {
    const validPaymentData = {
      amount: 150,
      gateway_provider: "STRIPE",
      gateway_reference: "stripe_pi_123",
    };

    it("should record invoice payment", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/payments/invoices/invoice-1/pay")
        .send(validPaymentData);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("PAID");
      expect(mockRecordInvoicePayment).toHaveBeenCalledTimes(1);
    });

    it("should pass invoiceId and body correctly", async () => {
      await request(app)
        .post("/api/v1/fahrschule/payments/invoices/inv-xyz789/pay")
        .send(validPaymentData);

      const handlerCall = mockRecordInvoicePayment.mock.calls[0];
      expect(handlerCall[0].params.invoiceId).toBe("inv-xyz789");
      expect(handlerCall[0].body.amount).toBe(150);
      expect(handlerCall[0].body.gateway_provider).toBe("STRIPE");
    });

    it("should return 403 without MANAGE_PAYMENTS permission", async () => {
      hasRequiredPermission = false;

      const response = await request(app)
        .post("/api/v1/fahrschule/payments/invoices/invoice-1/pay")
        .send(validPaymentData);

      expect(response.status).toBe(403);
    });

    it("should handle 404 for non-existent invoice", async () => {
      mockRecordInvoicePayment.mockImplementation((req: any, res: any) => {
        res.status(404).json({
          success: false,
          message: "Invoice not found",
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/payments/invoices/non-existent/pay")
        .send(validPaymentData);

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });

    it("should handle already paid invoice error", async () => {
      mockRecordInvoicePayment.mockImplementation((req: any, res: any) => {
        res.status(409).json({
          success: false,
          message: "Invoice has already been paid",
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/payments/invoices/invoice-1/pay")
        .send(validPaymentData);

      expect(response.status).toBe(409);
      expect(response.body.success).toBe(false);
    });

    it("should handle partial payment", async () => {
      mockRecordInvoicePayment.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          message: "Partial payment recorded",
          data: {
            invoice_id: req.params.invoiceId,
            amount_paid: req.body.amount,
            remaining_amount: 50,
            status: "PARTIALLY_PAID",
          },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/payments/invoices/invoice-1/pay")
        .send({ amount: 100 });

      expect(response.status).toBe(201);
      expect(response.body.data.status).toBe("PARTIALLY_PAID");
      expect(response.body.data.remaining_amount).toBe(50);
    });
  });

  // ==========================================================================
  // Error Handling Tests
  // ==========================================================================

  describe("Error Handling", () => {
    it("should handle server errors gracefully", async () => {
      mockGetStudentBalance.mockImplementation((req: any, res: any) => {
        res.status(500).json({
          success: false,
          message: "Internal server error",
        });
      });

      const response = await request(app).get(
        "/api/v1/fahrschule/payments/students/student-1/balance"
      );

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
    });

    it("should handle database connection errors", async () => {
      mockCreateTopUp.mockImplementation((req: any, res: any) => {
        res.status(503).json({
          success: false,
          message: "Database unavailable",
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/payments/students/student-1/top-up")
        .send({ amount: 100 });

      expect(response.status).toBe(503);
      expect(response.body.success).toBe(false);
    });
  });

  // ==========================================================================
  // Route Parameter Validation Tests
  // ==========================================================================

  describe("Route Parameter Validation", () => {
    it("should handle routes with studentId correctly", async () => {
      await request(app).get("/api/v1/fahrschule/payments/students/test-student-id/balance");

      const handlerCall = mockGetStudentBalance.mock.calls[0];
      expect(handlerCall[0].params.studentId).toBe("test-student-id");
    });

    it("should handle routes with transactionId correctly", async () => {
      await request(app)
        .post("/api/v1/fahrschule/payments/transactions/test-txn-id/refund")
        .send({ amount: 10, reason: "Test" });

      const handlerCall = mockCreateRefund.mock.calls[0];
      expect(handlerCall[0].params.transactionId).toBe("test-txn-id");
    });

    it("should handle routes with invoiceId correctly", async () => {
      await request(app)
        .post("/api/v1/fahrschule/payments/invoices/test-invoice-id/pay")
        .send({ amount: 100 });

      const handlerCall = mockRecordInvoicePayment.mock.calls[0];
      expect(handlerCall[0].params.invoiceId).toBe("test-invoice-id");
    });
  });

  // ==========================================================================
  // Permission Matrix Tests
  // ==========================================================================

  describe("Permission Matrix", () => {
    it("should allow admin with MANAGE_PAYMENTS to access all payment endpoints", async () => {
      authenticatedAccount = {
        id: "admin-account-id",
        entity_type: "ADMIN",
        entity_id: "test-admin-id",
        fahrschule_id: "test-fahrschule-id",
        permissions: ["MANAGE_PAYMENTS"],
      };

      // Balance
      let response = await request(app).get(
        "/api/v1/fahrschule/payments/students/student-1/balance"
      );
      expect(response.status).toBe(200);

      // Transactions
      response = await request(app).get(
        "/api/v1/fahrschule/payments/students/student-1/transactions"
      );
      expect(response.status).toBe(200);

      // Top-up
      response = await request(app)
        .post("/api/v1/fahrschule/payments/students/student-1/top-up")
        .send({ amount: 100 });
      expect(response.status).toBe(201);

      // Deduction
      response = await request(app)
        .post("/api/v1/fahrschule/payments/students/student-1/deduct")
        .send({ amount: 50 });
      expect(response.status).toBe(201);

      // Refund
      response = await request(app)
        .post("/api/v1/fahrschule/payments/transactions/txn-1/refund")
        .send({ amount: 25, reason: "Test" });
      expect(response.status).toBe(201);

      // Invoice payment
      response = await request(app)
        .post("/api/v1/fahrschule/payments/invoices/inv-1/pay")
        .send({ amount: 100 });
      expect(response.status).toBe(201);
    });
  });
});
