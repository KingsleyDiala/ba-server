import { jest } from "@jest/globals";
import { Request, Response, NextFunction } from "express";
import { Decimal } from "@prisma/client/runtime/library";

// Mock the payment collection service
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/paymentCollectionService.js",
  () => ({
    getPayerInfo: jest.fn(),
    getUnpaidInvoices: jest.fn(),
    getAdvancePaymentPreview: jest.fn(),
    processPaymentCollection: jest.fn(),
    voidPayment: jest.fn(),
    getPaymentRecord: jest.fn(),
    listPaymentRecords: jest.fn(),
    getPaymentCollectionSettings: jest.fn(),
    getPaymentReceiptPDFService: jest.fn(),
    regenerateAllPaymentReceiptsPDFs: jest.fn(),
  })
);

// Mock student email service
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/studentEmailService.js",
  () => ({
    sendReceiptEmailService: jest.fn().mockResolvedValue({ status: "sent" }),
  })
);

// Mock company settings
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/companySettings.js",
  () => ({
    getCompanySettings: jest.fn().mockResolvedValue({
      company_name: "Test Fahrschule",
    }),
  })
);

// Mock receipt service exports
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/receiptService.js",
  () => ({
    formatGermanNumber: jest.fn((val) => val?.toString() || "0,00"),
    formatGermanDate: jest.fn(() => "01.01.2025"),
    PAYMENT_METHOD_LABELS: {
      CASH: "Barzahlung",
      CARD: "Kartenzahlung",
      BANK_TRANSFER: "Überweisung",
      ONLINE: "Online-Zahlung",
    },
  })
);

// Mock logger
jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

// Mock translation utilities
jest.unstable_mockModule(
  "../../../../src/utils/response-translation-helper.js",
  () => ({
    getLanguageFromReq: jest.fn().mockReturnValue("de"),
  })
);

jest.unstable_mockModule("../../../../src/utils/translate.js", () => ({
  translateSuccess: jest.fn((key, _lang) => `Translated: ${key}`),
}));

// Import modules after mocking
const {
  getPayerInfo,
  getUnpaidInvoices,
  getAdvancePaymentPreview,
  processPaymentCollection,
  voidPayment,
  getPaymentRecord,
  listPaymentRecords,
  getPaymentCollectionSettings,
} = (await import(
  "../../../../src/services/db/fahrschule/paymentCollectionService.js"
)) as any;

const { sendReceiptEmailService } = (await import(
  "../../../../src/services/db/fahrschule/studentEmailService.js"
)) as any;

const { getCompanySettings } = (await import(
  "../../../../src/services/db/fahrschule/companySettings.js"
)) as any;

const { logger } = (await import("../../../../src/utils/logger.js")) as any;

const {
  getPayerInfoController,
  getUnpaidInvoicesController,
  getAdvancePaymentPreviewController,
  processPaymentController,
  voidPaymentController,
  getPaymentRecordController,
  listPaymentRecordsController,
  getPaymentCollectionSettingsController,
} = await import(
  "../../../../src/controllers/fahrschule/paymentCollectionController.js"
);

// Helper to create mock request/response
function createMockReqRes(overrides: Partial<Request> = {}) {
  const req = {
    params: {},
    query: {},
    body: {},
    user: { id: "user1" },
    account: { id: "account1" },
    ...overrides,
  } as unknown as Request;

  const res = {
    json: jest.fn().mockReturnThis(),
    status: jest.fn().mockReturnThis(),
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

describe("Payment Collection Controller", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // =============================================================================
  // getPayerInfoController Tests
  // =============================================================================
  describe("getPayerInfoController", () => {
    it("should return payer info for a valid student", async () => {
      const mockPayerInfo = {
        id: "student1",
        name: "Max Mustermann",
        email: "max@test.com",
        balance: new Decimal(100),
        availableCredit: new Decimal(100),
        toPayAmount: new Decimal(0),
        creditLimit: new Decimal(500),
        bookingRestricted: false,
        restrictionReason: null,
      };

      (getPayerInfo as jest.Mock).mockResolvedValue(mockPayerInfo);

      const { req, res, next } = createMockReqRes({
        params: { type: "student", id: "student1" },
      });

      await getPayerInfoController(req, res, next);

      expect(getPayerInfo).toHaveBeenCalledWith("student", "student1", "de");
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockPayerInfo,
      });
    });

    it("should return payer info for a valid benefactor", async () => {
      const mockPayerInfo = {
        id: "benefactor1",
        name: "Firma GmbH",
        email: "buchhaltung@firma.de",
        balance: new Decimal(500),
        availableCredit: new Decimal(500),
        toPayAmount: new Decimal(0),
        creditLimit: new Decimal(2000),
        bookingRestricted: false,
        restrictionReason: null,
      };

      (getPayerInfo as jest.Mock).mockResolvedValue(mockPayerInfo);

      const { req, res, next } = createMockReqRes({
        params: { type: "benefactor", id: "benefactor1" },
      });

      await getPayerInfoController(req, res, next);

      expect(getPayerInfo).toHaveBeenCalledWith("benefactor", "benefactor1", "de");
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockPayerInfo,
      });
    });

    it("should call next with error on failure", async () => {
      const error = new Error("Test error");
      (getPayerInfo as jest.Mock).mockRejectedValue(error);

      const { req, res, next } = createMockReqRes({
        params: { type: "student", id: "student1" },
      });

      await getPayerInfoController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // =============================================================================
  // getUnpaidInvoicesController Tests
  // =============================================================================
  describe("getUnpaidInvoicesController", () => {
    it("should return unpaid invoices for a student", async () => {
      const mockInvoices = [
        {
          id: "inv1",
          invoiceNumber: "1001",
          invoiceNumberFormatted: "RE-2025-01001",
          issueDate: new Date("2025-01-01"),
          dueDate: new Date("2025-01-15"),
          totalAmount: new Decimal(200),
          amountPaid: new Decimal(0),
          balanceDue: new Decimal(200),
          status: "SENT",
          isOverdue: false,
          note: null,
        },
      ];

      (getUnpaidInvoices as jest.Mock).mockResolvedValue(mockInvoices);

      const { req, res, next } = createMockReqRes({
        params: { type: "student", id: "student1" },
      });

      await getUnpaidInvoicesController(req, res, next);

      expect(getUnpaidInvoices).toHaveBeenCalledWith("student", "student1", "de");
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockInvoices,
      });
    });
  });

  // =============================================================================
  // getAdvancePaymentPreviewController Tests (Smart Top-Up Preview)
  // =============================================================================
  describe("getAdvancePaymentPreviewController", () => {
    it("should return advance payment preview for a student", async () => {
      const mockPreview = {
        paymentAmount: new Decimal(150),
        hasOpenInvoices: true,
        totalOutstanding: new Decimal(200),
        invoicesToFullyPay: [
          {
            id: "inv1",
            invoiceNumber: "RE-2025-01001",
            dueDate: new Date("2025-01-15"),
            balanceDue: new Decimal(120),
            isOverdue: false,
          },
        ],
        invoiceToPartiallyPay: {
          id: "inv2",
          invoiceNumber: "RE-2025-01002",
          dueDate: new Date("2025-01-25"),
          balanceDue: new Decimal(80),
          amountToPay: new Decimal(30),
          remainingAfterPayment: new Decimal(50),
          isOverdue: false,
        },
        remainingCredit: new Decimal(0),
        remainingDebt: new Decimal(50),
      };

      (getAdvancePaymentPreview as jest.Mock).mockResolvedValue(mockPreview);

      const { req, res, next } = createMockReqRes({
        params: { type: "student", id: "student1" },
        query: { amount: "150" },
      });

      await getAdvancePaymentPreviewController(req, res, next);

      expect(getAdvancePaymentPreview).toHaveBeenCalledWith(
        "student",
        "student1",
        150,
        "de"
      );
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockPreview,
      });
    });

    it("should return preview for benefactor", async () => {
      const mockPreview = {
        paymentAmount: new Decimal(300),
        hasOpenInvoices: true,
        totalOutstanding: new Decimal(500),
        invoicesToFullyPay: [],
        invoiceToPartiallyPay: {
          id: "inv1",
          invoiceNumber: "RE-2025-02001",
          dueDate: new Date("2025-01-15"),
          balanceDue: new Decimal(500),
          amountToPay: new Decimal(300),
          remainingAfterPayment: new Decimal(200),
          isOverdue: false,
        },
        remainingCredit: new Decimal(0),
        remainingDebt: new Decimal(200),
      };

      (getAdvancePaymentPreview as jest.Mock).mockResolvedValue(mockPreview);

      const { req, res, next } = createMockReqRes({
        params: { type: "benefactor", id: "benefactor1" },
        query: { amount: "300" },
      });

      await getAdvancePaymentPreviewController(req, res, next);

      expect(getAdvancePaymentPreview).toHaveBeenCalledWith(
        "benefactor",
        "benefactor1",
        300,
        "de"
      );
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockPreview,
      });
    });

    it("should return error if amount is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { type: "student", id: "student1" },
        query: {}, // No amount
      });

      await getAdvancePaymentPreviewController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: "Amount is required and must be a valid number",
      });
    });

    it("should return error if amount is not a valid number", async () => {
      const { req, res, next } = createMockReqRes({
        params: { type: "student", id: "student1" },
        query: { amount: "invalid" },
      });

      await getAdvancePaymentPreviewController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: "Amount is required and must be a valid number",
      });
    });

    it("should return preview with no open invoices (pure credit)", async () => {
      const mockPreview = {
        paymentAmount: new Decimal(100),
        hasOpenInvoices: false,
        totalOutstanding: new Decimal(0),
        invoicesToFullyPay: [],
        invoiceToPartiallyPay: undefined,
        remainingCredit: new Decimal(100), // All becomes credit
        remainingDebt: new Decimal(0),
      };

      (getAdvancePaymentPreview as jest.Mock).mockResolvedValue(mockPreview);

      const { req, res, next } = createMockReqRes({
        params: { type: "student", id: "student1" },
        query: { amount: "100" },
      });

      await getAdvancePaymentPreviewController(req, res, next);

      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockPreview,
      });
    });

    it("should handle service errors gracefully", async () => {
      const error = new Error("Service error");
      (getAdvancePaymentPreview as jest.Mock).mockRejectedValue(error);

      const { req, res, next } = createMockReqRes({
        params: { type: "student", id: "student1" },
        query: { amount: "100" },
      });

      await getAdvancePaymentPreviewController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // =============================================================================
  // processPaymentController Tests
  // =============================================================================
  describe("processPaymentController", () => {
    const mockProcessResult = {
      paymentRecord: {
        id: "payment1",
        paymentNumber: "P-2025-00001",
        totalAmount: new Decimal(200),
        creditApplied: new Decimal(0),
        overpaymentCredited: new Decimal(0),
      },
      allocations: [
        {
          invoiceId: "inv1",
          invoiceNumber: "RE-2025-00001",
          amountAllocated: new Decimal(200),
          newStatus: "PAID",
        },
      ],
      receipt: {
        id: "receipt1",
        receiptNumber: "QU-2025-00001",
      },
    };

    const mockPayerInfo = {
      id: "student1",
      name: "Max Mustermann",
      email: "max@test.com",
      balance: new Decimal(0),
      availableCredit: new Decimal(0),
    };

    beforeEach(() => {
      (processPaymentCollection as jest.Mock).mockResolvedValue(mockProcessResult);
      (getPayerInfo as jest.Mock).mockResolvedValue(mockPayerInfo);
    });

    it("should process payment and return success", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          payerType: "student",
          payerId: "student1",
          invoiceIds: ["inv1"],
          applyCredit: false,
          paymentMethods: [{ method: "CASH", amount: 200 }],
          isAdvancePayment: false,
          emailReceipt: true,
        },
      });

      await processPaymentController(req, res, next);

      expect(processPaymentCollection).toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.any(String),
        data: mockProcessResult,
      });
    });

    it("should send receipt email automatically when emailReceipt is true", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          payerType: "student",
          payerId: "student1",
          invoiceIds: ["inv1"],
          applyCredit: false,
          paymentMethods: [{ method: "CASH", amount: 200 }],
          isAdvancePayment: false,
          emailReceipt: true,
        },
      });

      await processPaymentController(req, res, next);

      expect(sendReceiptEmailService).toHaveBeenCalledWith(
        expect.objectContaining({
          email: "max@test.com",
          firstName: "Max",
          receiptNumber: "QU-2025-00001",
        })
      );
      expect(logger.info).toHaveBeenCalledWith(
        expect.stringContaining("Receipt email sent")
      );
    });

    it("should send receipt email by default when emailReceipt is not specified", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          payerType: "student",
          payerId: "student1",
          invoiceIds: ["inv1"],
          applyCredit: false,
          paymentMethods: [{ method: "CASH", amount: 200 }],
          isAdvancePayment: false,
          // emailReceipt not specified - should default to true
        },
      });

      await processPaymentController(req, res, next);

      expect(sendReceiptEmailService).toHaveBeenCalled();
    });

    it("should not send receipt email when emailReceipt is false", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          payerType: "student",
          payerId: "student1",
          invoiceIds: ["inv1"],
          applyCredit: false,
          paymentMethods: [{ method: "CASH", amount: 200 }],
          isAdvancePayment: false,
          emailReceipt: false,
        },
      });

      await processPaymentController(req, res, next);

      expect(sendReceiptEmailService).not.toHaveBeenCalled();
    });

    it("should not fail payment if email sending fails", async () => {
      (sendReceiptEmailService as jest.Mock).mockRejectedValue(
        new Error("Email failed")
      );

      const { req, res, next } = createMockReqRes({
        body: {
          payerType: "student",
          payerId: "student1",
          invoiceIds: ["inv1"],
          applyCredit: false,
          paymentMethods: [{ method: "CASH", amount: 200 }],
          isAdvancePayment: false,
          emailReceipt: true,
        },
      });

      await processPaymentController(req, res, next);

      // Payment should still succeed
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.any(String),
        data: mockProcessResult,
      });
      // Error should be logged
      expect(logger.error).toHaveBeenCalledWith(
        "Failed to send receipt email:",
        expect.any(Error)
      );
    });

    it("should use account ID for recordedById", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          payerType: "student",
          payerId: "student1",
          invoiceIds: ["inv1"],
          applyCredit: false,
          paymentMethods: [{ method: "CASH", amount: 200 }],
          isAdvancePayment: false,
        },
      });

      await processPaymentController(req, res, next);

      expect(processPaymentCollection).toHaveBeenCalledWith(
        expect.objectContaining({
          recordedById: "account1",
        }),
        "de"
      );
    });

    it("should handle multiple payment methods in email", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          payerType: "student",
          payerId: "student1",
          invoiceIds: ["inv1"],
          applyCredit: false,
          paymentMethods: [
            { method: "CASH", amount: 100 },
            { method: "CARD", amount: 100 },
          ],
          isAdvancePayment: false,
          emailReceipt: true,
        },
      });

      await processPaymentController(req, res, next);

      expect(sendReceiptEmailService).toHaveBeenCalledWith(
        expect.objectContaining({
          paymentMethod: "Barzahlung, Kartenzahlung",
        })
      );
    });

    // =========================================================================
    // Smart Top-Up Controller Tests
    // =========================================================================
    describe("Smart Top-Up", () => {
      it("should log smart top-up details when invoices are auto-settled", async () => {
        const mockSmartTopUpResult = {
          paymentRecord: {
            id: "payment1",
            paymentNumber: "P-2025-00001",
            totalAmount: new Decimal(200),
            creditApplied: new Decimal(0),
            overpaymentCredited: new Decimal(50),
          },
          allocations: [
            {
              invoiceId: "inv1",
              invoiceNumber: "RE-2025-00001",
              amountAllocated: new Decimal(120),
              newStatus: "PAID",
            },
            {
              invoiceId: "inv2",
              invoiceNumber: "RE-2025-00002",
              amountAllocated: new Decimal(30),
              newStatus: "SENT",
            },
          ],
          receipt: {
            id: "receipt1",
            receiptNumber: "QU-2025-00001",
          },
          isSmartTopUp: true, // Smart top-up flag
        };

        const mockPayerInfo = {
          id: "student1",
          name: "Max Mustermann",
          email: "max@test.com",
          balance: new Decimal(50),
          availableCredit: new Decimal(50),
        };

        (processPaymentCollection as jest.Mock).mockResolvedValue(mockSmartTopUpResult);
        (getPayerInfo as jest.Mock).mockResolvedValue(mockPayerInfo);

        const { req, res, next } = createMockReqRes({
          body: {
            payerType: "student",
            payerId: "student1",
            invoiceIds: [],
            applyCredit: false,
            paymentMethods: [{ method: "CASH", amount: 200 }],
            isAdvancePayment: true,
            advancePaymentAmount: 200,
            emailReceipt: true,
          },
        });

        await processPaymentController(req, res, next);

        // Should log smart top-up details
        expect(logger.info).toHaveBeenCalledWith(
          expect.stringContaining("Smart Top-Up"),
          expect.objectContaining({
            payerId: "student1",
            payerType: "student",
            settledInvoices: expect.any(Array),
          })
        );
      });

      it("should not log smart top-up details for regular payments", async () => {
        const mockRegularResult = {
          paymentRecord: {
            id: "payment1",
            paymentNumber: "P-2025-00001",
            totalAmount: new Decimal(200),
            creditApplied: new Decimal(0),
            overpaymentCredited: new Decimal(0),
          },
          allocations: [
            {
              invoiceId: "inv1",
              invoiceNumber: "RE-2025-00001",
              amountAllocated: new Decimal(200),
              newStatus: "PAID",
            },
          ],
          receipt: {
            id: "receipt1",
            receiptNumber: "QU-2025-00001",
          },
          isSmartTopUp: false, // NOT a smart top-up
        };

        const mockPayerInfo = {
          id: "student1",
          name: "Max Mustermann",
          email: "max@test.com",
          balance: new Decimal(0),
        };

        (processPaymentCollection as jest.Mock).mockResolvedValue(mockRegularResult);
        (getPayerInfo as jest.Mock).mockResolvedValue(mockPayerInfo);

        const { req, res, next } = createMockReqRes({
          body: {
            payerType: "student",
            payerId: "student1",
            invoiceIds: ["inv1"],
            applyCredit: false,
            paymentMethods: [{ method: "CASH", amount: 200 }],
            isAdvancePayment: false,
            emailReceipt: true,
          },
        });

        // Clear previous calls
        (logger.info as jest.Mock).mockClear();

        await processPaymentController(req, res, next);

        // Should NOT log smart top-up details
        expect(logger.info).not.toHaveBeenCalledWith(
          expect.stringContaining("Smart Top-Up"),
          expect.any(Object)
        );
      });

      it("should include isSmartTopUp flag in response data", async () => {
        const mockSmartTopUpResult = {
          paymentRecord: {
            id: "payment1",
            paymentNumber: "P-2025-00001",
            totalAmount: new Decimal(150),
            creditApplied: new Decimal(0),
            overpaymentCredited: new Decimal(0),
          },
          allocations: [
            {
              invoiceId: "inv1",
              invoiceNumber: "RE-2025-00001",
              amountAllocated: new Decimal(150),
              newStatus: "PAID",
            },
          ],
          receipt: {
            id: "receipt1",
            receiptNumber: "QU-2025-00001",
          },
          isSmartTopUp: true,
        };

        const mockPayerInfo = {
          id: "student1",
          name: "Max Mustermann",
          email: "max@test.com",
          balance: new Decimal(0),
        };

        (processPaymentCollection as jest.Mock).mockResolvedValue(mockSmartTopUpResult);
        (getPayerInfo as jest.Mock).mockResolvedValue(mockPayerInfo);

        const { req, res, next } = createMockReqRes({
          body: {
            payerType: "student",
            payerId: "student1",
            invoiceIds: [],
            applyCredit: false,
            paymentMethods: [{ method: "CASH", amount: 150 }],
            isAdvancePayment: true,
            advancePaymentAmount: 150,
          },
        });

        await processPaymentController(req, res, next);

        expect(res.json).toHaveBeenCalledWith(
          expect.objectContaining({
            success: true,
            data: expect.objectContaining({
              isSmartTopUp: true,
            }),
          })
        );
      });
    });
  });

  // =============================================================================
  // voidPaymentController Tests
  // =============================================================================
  describe("voidPaymentController", () => {
    it("should void a payment successfully", async () => {
      (voidPayment as jest.Mock).mockResolvedValue(undefined);

      const { req, res, next } = createMockReqRes({
        params: { paymentId: "payment1" },
        body: { reason: "Customer request" },
      });

      await voidPaymentController(req, res, next);

      expect(voidPayment).toHaveBeenCalledWith(
        "payment1",
        "Customer request",
        "account1",
        "de"
      );
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.any(String),
      });
    });
  });

  // =============================================================================
  // getPaymentRecordController Tests
  // =============================================================================
  describe("getPaymentRecordController", () => {
    it("should return a payment record", async () => {
      const mockPayment = {
        id: "payment1",
        payment_number: "P-2025-00001",
        total_amount: new Decimal(200),
        status: "COMPLETED",
      };

      (getPaymentRecord as jest.Mock).mockResolvedValue(mockPayment);

      const { req, res, next } = createMockReqRes({
        params: { paymentId: "payment1" },
      });

      await getPaymentRecordController(req, res, next);

      expect(getPaymentRecord).toHaveBeenCalledWith("payment1", "de");
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockPayment,
      });
    });
  });

  // =============================================================================
  // listPaymentRecordsController Tests
  // =============================================================================
  describe("listPaymentRecordsController", () => {
    it("should return paginated list of payment records", async () => {
      const mockResult = {
        data: [
          { id: "payment1", payment_number: "P-2025-00001" },
          { id: "payment2", payment_number: "P-2025-00002" },
        ],
        pagination: {
          page: 1,
          pageSize: 20,
          total: 2,
          totalPages: 1,
        },
      };

      (listPaymentRecords as jest.Mock).mockResolvedValue(mockResult);

      const { req, res, next } = createMockReqRes({
        query: { page: "1", pageSize: "20" },
      });

      await listPaymentRecordsController(req, res, next);

      expect(listPaymentRecords).toHaveBeenCalledWith({
        page: 1,
        pageSize: 20,
        payerType: undefined,
        payerId: undefined,
        status: undefined,
        startDate: undefined,
        endDate: undefined,
      });
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockResult.data,
        pagination: mockResult.pagination,
      });
    });

    it("should filter by studentId", async () => {
      const mockResult = {
        data: [],
        pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
      };

      (listPaymentRecords as jest.Mock).mockResolvedValue(mockResult);

      const { req, res, next } = createMockReqRes({
        query: { studentId: "student1" },
      });

      await listPaymentRecordsController(req, res, next);

      expect(listPaymentRecords).toHaveBeenCalledWith(
        expect.objectContaining({
          payerType: "student",
          payerId: "student1",
        })
      );
    });

    it("should filter by benefactorId", async () => {
      const mockResult = {
        data: [],
        pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
      };

      (listPaymentRecords as jest.Mock).mockResolvedValue(mockResult);

      const { req, res, next } = createMockReqRes({
        query: { benefactorId: "benefactor1" },
      });

      await listPaymentRecordsController(req, res, next);

      expect(listPaymentRecords).toHaveBeenCalledWith(
        expect.objectContaining({
          payerType: "benefactor",
          payerId: "benefactor1",
        })
      );
    });

    it("should filter by date range", async () => {
      const mockResult = {
        data: [],
        pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
      };

      (listPaymentRecords as jest.Mock).mockResolvedValue(mockResult);

      const { req, res, next } = createMockReqRes({
        query: {
          startDate: "2025-01-01",
          endDate: "2025-01-31",
        },
      });

      await listPaymentRecordsController(req, res, next);

      expect(listPaymentRecords).toHaveBeenCalledWith(
        expect.objectContaining({
          startDate: expect.any(Date),
          endDate: expect.any(Date),
        })
      );
    });
  });

  // =============================================================================
  // getPaymentCollectionSettingsController Tests
  // =============================================================================
  describe("getPaymentCollectionSettingsController", () => {
    it("should return payment collection settings", async () => {
      const mockSettings = {
        minimumPaymentAmount: new Decimal(1),
        minimumOverduePaymentPercent: 0,
        allowAdvancePayments: true,
        autoApplyCreditToInvoices: true,
      };

      (getPaymentCollectionSettings as jest.Mock).mockResolvedValue(mockSettings);

      const { req, res, next } = createMockReqRes();

      await getPaymentCollectionSettingsController(req, res, next);

      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockSettings,
      });
    });
  });

  // =============================================================================
  // Security Tests
  // =============================================================================
  describe("Security Tests", () => {
    it("should always include recordedById from authenticated user", async () => {
      const mockProcessResult = {
        paymentRecord: {
          id: "payment1",
          paymentNumber: "P-2025-00001",
          totalAmount: new Decimal(200),
          creditApplied: new Decimal(0),
          overpaymentCredited: new Decimal(0),
        },
        allocations: [],
        receipt: { id: "r1", receiptNumber: "QU-2025-00001" },
      };

      (processPaymentCollection as jest.Mock).mockResolvedValue(mockProcessResult);

      const { req, res, next } = createMockReqRes({
        body: {
          payerType: "student",
          payerId: "student1",
          invoiceIds: [],
          applyCredit: false,
          paymentMethods: [{ method: "CASH", amount: 100 }],
          isAdvancePayment: true,
          advancePaymentAmount: 100,
        },
      });

      await processPaymentController(req, res, next);

      // Verify recordedById was included
      expect(processPaymentCollection).toHaveBeenCalledWith(
        expect.objectContaining({
          recordedById: "account1", // From req.account.id
        }),
        expect.any(String)
      );
    });

    it("should handle errors gracefully without exposing internals", async () => {
      const error = new Error("Database connection failed");
      (getPayerInfo as jest.Mock).mockRejectedValue(error);

      const { req, res, next } = createMockReqRes({
        params: { type: "student", id: "student1" },
      });

      await getPayerInfoController(req, res, next);

      // Error should be passed to next for error middleware to handle
      expect(next).toHaveBeenCalledWith(error);
      // Response should not have been sent directly
      expect(res.json).not.toHaveBeenCalled();
    });
  });
});
