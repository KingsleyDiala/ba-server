import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock payment service
jest.unstable_mockModule("../../../src/services/db/fahrschule/paymentService.js", () => ({
  __esModule: true,
  getStudentBalanceService: jest.fn(),
  canStudentBookService: jest.fn(),
  getStudentTransactionsService: jest.fn(),
  createTopUpService: jest.fn(),
  createDeductionService: jest.fn(),
  createRefundService: jest.fn(),
  recordInvoicePaymentService: jest.fn(),
}));

// Mock cash payment service
jest.unstable_mockModule("../../../src/services/db/fahrschule/cashPaymentService.js", () => ({
  __esModule: true,
  recordCashPaymentService: jest.fn(),
  getStudentCashPaymentsService: jest.fn(),
  CashPaymentMethod: {},
}));

// Mock translation helpers
jest.unstable_mockModule("../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({
    payment: {
      success: () => "Payment processed successfully",
    },
  })),
}));

jest.unstable_mockModule("../../../src/utils/translate.js", () => ({
  __esModule: true,
  DEFAULT_LANGUAGE: "en",
  translateSuccess: jest.fn(
    (key: string, _lang: string, params?: Record<string, any>) =>
      `Success: ${key} ${params ? JSON.stringify(params) : ""}`
  ),
  translateError: jest.fn((key: string) => `Error: ${key}`),
  createTranslationHelpers: jest.fn(() => ({
    tError: jest.fn((key: string) => `Error: ${key}`),
    tSuccess: jest.fn((key: string) => `Success: ${key}`),
    language: "en",
  })),
}));

// Import mocked services
const paymentService = (await import(
  "../../../src/services/db/fahrschule/paymentService.js"
)) as any;

// Import controller functions dynamically after all mocks
const {
  getStudentBalanceController,
  canStudentBookController,
  getStudentTransactionsController,
  createTopUpController,
  createDeductionController,
  createRefundController,
  recordInvoicePaymentController,
} = await import("../../../src/controllers/fahrschule/payment-controller.js");

describe("Payment Controller Tests", () => {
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

  describe("getStudentBalanceController", () => {
    it("should return student balance successfully", async () => {
      const mockBalance = new Decimal(150.5);
      mockReq.params = { studentId: "student-1" };
      paymentService.getStudentBalanceService.mockResolvedValue(mockBalance);

      await getStudentBalanceController(mockReq, mockRes, mockNext);

      expect(paymentService.getStudentBalanceService).toHaveBeenCalledWith("student-1");
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: { balance: 150.5 },
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { studentId: "student-1" };
      const error = new Error("Student not found");
      paymentService.getStudentBalanceService.mockRejectedValue(error);

      await getStudentBalanceController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("canStudentBookController", () => {
    it("should return booking eligibility when student can book", async () => {
      mockReq.params = { studentId: "student-1" };
      const mockResult = {
        canBook: true,
        balance: new Decimal(100),
      };
      paymentService.canStudentBookService.mockResolvedValue(mockResult);

      await canStudentBookController(mockReq, mockRes, mockNext);

      expect(paymentService.canStudentBookService).toHaveBeenCalledWith("student-1", "en");
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockResult,
      });
    });

    it("should return booking restriction when student cannot book", async () => {
      mockReq.params = { studentId: "student-1" };
      const mockResult = {
        canBook: false,
        reason: "Credit limit exceeded",
        balance: new Decimal(-600),
      };
      paymentService.canStudentBookService.mockResolvedValue(mockResult);

      await canStudentBookController(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockResult,
      });
    });
  });

  describe("getStudentTransactionsController", () => {
    it("should return transactions with default pagination", async () => {
      mockReq.params = { studentId: "student-1" };
      mockReq.query = {};

      // Include Prisma relation fields that get transformed
      const mockResult = {
        transactions: [
          { id: "tx-1", amount: new Decimal(100), type: "TOP_UP", other_CreditTransaction: [], CreditTransaction: null },
          { id: "tx-2", amount: new Decimal(-50), type: "DEDUCTION", other_CreditTransaction: [], CreditTransaction: null },
        ],
        total: 2,
      };
      paymentService.getStudentTransactionsService.mockResolvedValue(mockResult);

      await getStudentTransactionsController(mockReq, mockRes, mockNext);

      expect(paymentService.getStudentTransactionsService).toHaveBeenCalledWith("student-1", {
        limit: 20,
        offset: 0,
        type: undefined,
        startDate: undefined,
        endDate: undefined,
      });
      // Controller transforms transactions (renames Prisma relation fields)
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: {
          transactions: [
            { id: "tx-1", amount: new Decimal(100), type: "TOP_UP", refund_transactions: [], original_transaction: null },
            { id: "tx-2", amount: new Decimal(-50), type: "DEDUCTION", refund_transactions: [], original_transaction: null },
          ],
          total: 2,
        },
      });
    });

    it("should respect pagination and filter parameters", async () => {
      mockReq.params = { studentId: "student-1" };
      mockReq.query = {
        page: "2",
        limit: "10",
        type: "TOP_UP",
        startDate: "2024-01-01",
        endDate: "2024-12-31",
      };

      const mockResult = { transactions: [], total: 0 };
      paymentService.getStudentTransactionsService.mockResolvedValue(mockResult);

      await getStudentTransactionsController(mockReq, mockRes, mockNext);

      expect(paymentService.getStudentTransactionsService).toHaveBeenCalledWith("student-1", {
        limit: 10,
        offset: 10, // (page 2 - 1) * limit 10
        type: "TOP_UP",
        startDate: new Date("2024-01-01"),
        endDate: new Date("2024-12-31"),
      });
    });
  });

  describe("createTopUpController", () => {
    it("should create top-up successfully", async () => {
      mockReq.params = { studentId: "student-1" };
      mockReq.body = {
        amount: 100,
        description: "Cash payment",
        gateway_provider: "stripe",
        gateway_reference: "pi_123456",
      };

      // Mock includes Prisma relation fields
      const mockTransaction = {
        id: "tx-1",
        amount: new Decimal(100),
        type: "TOP_UP",
        student_id: "student-1",
        other_CreditTransaction: [],
        CreditTransaction: null,
      };
      paymentService.createTopUpService.mockResolvedValue(mockTransaction);

      await createTopUpController(mockReq, mockRes, mockNext);

      expect(paymentService.createTopUpService).toHaveBeenCalledWith({
        student_id: "student-1",
        amount: 100,
        description: "Cash payment",
        gateway_provider: "stripe",
        gateway_reference: "pi_123456",
      });
      expect(mockRes.status).toHaveBeenCalledWith(201);
      // Controller transforms Prisma fields (Decimal serializes to string via JSON)
      expect(mockRes.json).toHaveBeenCalled();
      const jsonCall = mockRes.json.mock.calls[0][0];
      expect(jsonCall.success).toBe(true);
      expect(jsonCall.message).toContain("payment.top_up_success");
      expect(jsonCall.data.id).toBe("tx-1");
      expect(jsonCall.data.amount.toString()).toBe("100");
      expect(jsonCall.data.type).toBe("TOP_UP");
      expect(jsonCall.data.student_id).toBe("student-1");
    });
  });

  describe("createDeductionController", () => {
    it("should create deduction successfully", async () => {
      mockReq.params = { studentId: "student-1" };
      mockReq.body = {
        amount: 50,
        description: "Driving lesson fee",
        invoice_id: "invoice-1",
      };

      const mockTransaction = {
        id: "tx-1",
        amount: new Decimal(-50),
        type: "DEDUCTION",
        student_id: "student-1",
      };
      paymentService.createDeductionService.mockResolvedValue(mockTransaction);

      await createDeductionController(mockReq, mockRes, mockNext);

      expect(paymentService.createDeductionService).toHaveBeenCalledWith({
        student_id: "student-1",
        amount: 50,
        description: "Driving lesson fee",
        invoice_id: "invoice-1",
      });
      expect(mockRes.status).toHaveBeenCalledWith(201);
    });
  });

  describe("createRefundController", () => {
    it("should create refund successfully", async () => {
      mockReq.params = { transactionId: "tx-original" };
      mockReq.body = {
        amount: 25,
        reason: "Customer request",
      };

      // Mock includes Prisma relation fields
      const mockRefund = {
        id: "tx-refund",
        amount: new Decimal(25),
        type: "REFUND",
        original_transaction_id: "tx-original",
        other_CreditTransaction: [],
        CreditTransaction: null,
      };
      paymentService.createRefundService.mockResolvedValue(mockRefund);

      await createRefundController(mockReq, mockRes, mockNext);

      expect(paymentService.createRefundService).toHaveBeenCalledWith({
        original_transaction_id: "tx-original",
        amount: 25,
        reason: "Customer request",
      });
      expect(mockRes.status).toHaveBeenCalledWith(201);
      // Controller transforms Prisma fields (Decimal serializes to string via JSON)
      expect(mockRes.json).toHaveBeenCalled();
      const jsonCall = mockRes.json.mock.calls[0][0];
      expect(jsonCall.success).toBe(true);
      expect(jsonCall.message).toContain("payment.refund_processed");
      expect(jsonCall.data.id).toBe("tx-refund");
      expect(jsonCall.data.amount.toString()).toBe("25");
      expect(jsonCall.data.type).toBe("REFUND");
      expect(jsonCall.data.original_transaction_id).toBe("tx-original");
    });
  });

  describe("recordInvoicePaymentController", () => {
    it("should record invoice payment successfully", async () => {
      mockReq.params = { invoiceId: "invoice-1" };
      mockReq.body = {
        amount: 200,
        gateway_provider: "paypal",
        gateway_reference: "PAY-123",
      };

      const mockTransaction = {
        id: "tx-1",
        amount: new Decimal(200),
        type: "TOP_UP",
        invoice_id: "invoice-1",
      };
      paymentService.recordInvoicePaymentService.mockResolvedValue(mockTransaction);

      await recordInvoicePaymentController(mockReq, mockRes, mockNext);

      expect(paymentService.recordInvoicePaymentService).toHaveBeenCalledWith({
        invoice_id: "invoice-1",
        amount: 200,
        gateway_provider: "paypal",
        gateway_reference: "PAY-123",
      });
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("payment.processed"),
        data: mockTransaction,
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { invoiceId: "invoice-1" };
      mockReq.body = { amount: 200 };
      const error = new Error("Invoice not found");
      paymentService.recordInvoicePaymentService.mockRejectedValue(error);

      await recordInvoicePaymentController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });
});
