import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock prisma
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    student: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    creditTransaction: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      count: jest.fn(),
    },
    trainingInvoice: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    invoice_line_items: {
      create: jest.fn(),
    },
    invoiceAuditLog: {
      create: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

// Mock dependent services
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/studentBenefactorConfigService.js",
  () => ({
    calculateBenefactorCoverage: jest.fn<() => Promise<any[]>>().mockResolvedValue([]),
  })
);

jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/paymentReminderService.js",
  () => ({
    clearBookingRestrictionService: jest.fn<() => Promise<boolean>>().mockResolvedValue(true),
  })
);

// Mock reconciliation services to avoid aggregate calls
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/reconciliation/index.js",
  () => ({
    syncStudentFinancials: jest.fn().mockResolvedValue(undefined),
    syncBenefactorFinancials: jest.fn().mockResolvedValue(undefined),
    calculateStudentBalance: jest.fn(),
    calculateBenefactorBalance: jest.fn(),
    createLedgerEntry: jest.fn(),
    LedgerEntryType: {
      CREDIT: "CREDIT",
      DEBIT: "DEBIT",
    },
    LedgerReferenceType: {
      INVOICE: "INVOICE",
      PAYMENT: "PAYMENT",
      CREDIT_NOTE: "CREDIT_NOTE",
      APPOINTMENT: "APPOINTMENT",
    },
  })
);

// Mock translate module to return predictable translated strings
jest.unstable_mockModule("../../../../src/utils/translate.js", () => ({
  __esModule: true,
  DEFAULT_LANGUAGE: "en",
  PRIMARY_LANGUAGE: "de",
  translateError: jest.fn((key: string, _lang: string, params?: Record<string, string>) => {
    if (key === "booking.credit_limit_exceeded") {
      return `Credit limit exceeded. Limit: €${params?.limit}, Balance: €${params?.balance}`;
    }
    if (key === "booking.restricted") {
      return "Booking is restricted";
    }
    return key;
  }),
  translateSuccess: jest.fn((key: string) => key),
  translateValidation: jest.fn((key: string) => key),
  translateCommon: jest.fn((key: string) => key),
  getTranslationFunction: jest.fn(() => ((key: string) => key)),
  getLanguageFromRequest: jest.fn(() => "en"),
  createTranslationHelpers: jest.fn(() => ({
    tError: (key: string) => key,
    tSuccess: (key: string) => key,
    tValidation: (key: string) => key,
    tCommon: (key: string) => key,
  })),
}));

// Import modules after mocking
const prisma = (await import("../../../../src/prismaClient.js")).default as any;
const reconciliationMock = await import(
  "../../../../src/services/db/fahrschule/reconciliation/index.js"
) as any;

const {
  getStudentBalanceService,
  canStudentBookService,
  createTopUpService,
  createDeductionService,
  createRefundService,
  createInvoiceService,
  recordInvoicePaymentService,
  getStudentTransactionsService,
  DEFAULT_CREDIT_LIMIT,
  TAX_RATE,
} = await import("../../../../src/services/db/fahrschule/paymentService.js");

describe("PaymentService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("Constants", () => {
    it("should have correct default credit limit", () => {
      expect(DEFAULT_CREDIT_LIMIT.toNumber()).toBe(500);
    });

    it("should have correct tax rate", () => {
      expect(TAX_RATE.toNumber()).toBe(0.19);
    });
  });

  describe("getStudentBalanceService", () => {
    it("should return student balance", async () => {
      const mockStudent = { id: "s1", balance: new Decimal(150.5) };
      prisma.student.findUnique.mockResolvedValue(mockStudent);

      const result = await getStudentBalanceService("s1");

      expect(result.toNumber()).toBe(150.5);
    });

    it("should return 0 for null balance", async () => {
      const mockStudent = { id: "s1", balance: null };
      prisma.student.findUnique.mockResolvedValue(mockStudent);

      const result = await getStudentBalanceService("s1");

      expect(result.toNumber()).toBe(0);
    });

    it("should throw error for non-existent student", async () => {
      prisma.student.findUnique.mockResolvedValue(null);

      await expect(getStudentBalanceService("INVALID")).rejects.toThrow();
    });
  });

  describe("canStudentBookService", () => {
    it("should return canBook true for positive balance", async () => {
      const mockStudent = {
        id: "s1",
        balance: new Decimal(100),
        booking_restricted: false,
        restriction_reason: null,
        credit_limit: null, // Uses default
      };
      prisma.student.findUnique.mockResolvedValue(mockStudent);

      const result = await canStudentBookService("s1");

      expect(result.canBook).toBe(true);
      expect(result.balance.toNumber()).toBe(100);
    });

    it("should return canBook true for balance within default credit limit", async () => {
      const mockStudent = {
        id: "s1",
        balance: new Decimal(-400), // Within 500 default limit
        booking_restricted: false,
        restriction_reason: null,
        credit_limit: null, // Uses default
      };
      prisma.student.findUnique.mockResolvedValue(mockStudent);

      const result = await canStudentBookService("s1");

      expect(result.canBook).toBe(true);
    });

    it("should return canBook false when over default credit limit", async () => {
      const mockStudent = {
        id: "s1",
        balance: new Decimal(-600), // Exceeds 500 default limit
        booking_restricted: false,
        restriction_reason: null,
        credit_limit: null, // Uses default
      };
      prisma.student.findUnique.mockResolvedValue(mockStudent);

      const result = await canStudentBookService("s1");

      expect(result.canBook).toBe(false);
      expect(result.reason).toContain("Credit limit exceeded");
    });

    it("should use individual credit limit when set", async () => {
      const mockStudent = {
        id: "s1",
        balance: new Decimal(-600), // Would exceed default 500, but within 1000
        booking_restricted: false,
        restriction_reason: null,
        credit_limit: new Decimal(1000), // Individual limit
      };
      prisma.student.findUnique.mockResolvedValue(mockStudent);

      const result = await canStudentBookService("s1");

      expect(result.canBook).toBe(true);
    });

    it("should return canBook false when over individual credit limit", async () => {
      const mockStudent = {
        id: "s1",
        balance: new Decimal(-350), // Would be within default 500, but exceeds 300
        booking_restricted: false,
        restriction_reason: null,
        credit_limit: new Decimal(300), // Lower individual limit
      };
      prisma.student.findUnique.mockResolvedValue(mockStudent);

      const result = await canStudentBookService("s1");

      expect(result.canBook).toBe(false);
      expect(result.reason).toContain("Credit limit exceeded");
      expect(result.reason).toContain("300.00"); // Should include the limit in error
    });

    it("should allow booking with custom higher credit limit", async () => {
      const mockStudent = {
        id: "s1",
        balance: new Decimal(-900), // Far below default, but within 1500
        booking_restricted: false,
        restriction_reason: null,
        credit_limit: new Decimal(1500), // Higher custom limit
      };
      prisma.student.findUnique.mockResolvedValue(mockStudent);

      const result = await canStudentBookService("s1");

      expect(result.canBook).toBe(true);
    });

    it("should block booking at exact custom limit boundary", async () => {
      const mockStudent = {
        id: "s1",
        balance: new Decimal(-200.01), // Just over 200 limit
        booking_restricted: false,
        restriction_reason: null,
        credit_limit: new Decimal(200),
      };
      prisma.student.findUnique.mockResolvedValue(mockStudent);

      const result = await canStudentBookService("s1");

      expect(result.canBook).toBe(false);
    });

    it("should allow booking at exact custom limit", async () => {
      const mockStudent = {
        id: "s1",
        balance: new Decimal(-200), // Exactly at limit
        booking_restricted: false,
        restriction_reason: null,
        credit_limit: new Decimal(200),
      };
      prisma.student.findUnique.mockResolvedValue(mockStudent);

      const result = await canStudentBookService("s1");

      expect(result.canBook).toBe(true);
    });

    it("should return canBook false when booking is restricted", async () => {
      const mockStudent = {
        id: "s1",
        balance: new Decimal(100),
        booking_restricted: true,
        restriction_reason: "Overdue payment",
        credit_limit: null,
      };
      prisma.student.findUnique.mockResolvedValue(mockStudent);

      const result = await canStudentBookService("s1");

      expect(result.canBook).toBe(false);
      expect(result.reason).toBe("Overdue payment");
    });
  });

  describe("createTopUpService", () => {
    it("should create top-up transaction and update balance", async () => {
      const mockStudent = { id: "s1", balance: new Decimal(50) };
      const mockTransaction = {
        id: "t1",
        type: "TOP_UP",
        amount: new Decimal(100),
        student_id: "s1",
      };

      prisma.student.findUnique.mockResolvedValue(mockStudent);
      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue(mockTransaction),
          },
          student: {
            update: jest.fn<any>().mockResolvedValue({ ...mockStudent, balance: new Decimal(150) }),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            findMany: jest.fn<any>().mockResolvedValue([]),
          },
        };
        return fn(tx);
      });

      const result = await createTopUpService({
        student_id: "s1",
        amount: 100,
        description: "Test top-up",
      });

      expect(result.type).toBe("TOP_UP");
      expect(result.amount.toNumber()).toBe(100);
    });

    it("should reject zero or negative amounts", async () => {
      const mockStudent = { id: "s1", balance: new Decimal(50) };
      prisma.student.findUnique.mockResolvedValue(mockStudent);

      await expect(
        createTopUpService({
          student_id: "s1",
          amount: 0,
        })
      ).rejects.toThrow("Top-up amount must be positive");

      await expect(
        createTopUpService({
          student_id: "s1",
          amount: -10,
        })
      ).rejects.toThrow("Top-up amount must be positive");
    });

    it("should auto-apply to unpaid invoices (FIFO)", async () => {
      const mockStudent = { id: "s1", balance: new Decimal(0) };
      const mockTransaction = {
        id: "t1",
        type: "TOP_UP",
        amount: new Decimal(150),
      };
      const mockInvoices = [
        {
          id: "i1",
          issue_date: new Date("2024-01-01"),
          balance_due: new Decimal(100),
          amount_paid: new Decimal(0),
        },
        {
          id: "i2",
          issue_date: new Date("2024-02-01"),
          balance_due: new Decimal(80),
          amount_paid: new Decimal(0),
        },
      ];

      let invoiceUpdates: Array<{ id: string; data: unknown }> = [];

      prisma.student.findUnique.mockResolvedValue(mockStudent);
      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue(mockTransaction),
          },
          student: {
            update: jest.fn(),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            findMany: jest.fn<any>().mockResolvedValue(mockInvoices),
            update: jest.fn().mockImplementation((args: any) => {
              invoiceUpdates.push(args);
              return args;
            }),
          },
        };
        return fn(tx);
      });

      await createTopUpService({
        student_id: "s1",
        amount: 150,
      });

      // First invoice (100) should be fully paid
      // Second invoice should be partially paid (50 of 80)
      expect(invoiceUpdates).toHaveLength(2);
    });
  });

  describe("createDeductionService", () => {
    it("should create deduction transaction with negative amount", async () => {
      const mockStudent = { id: "s1", balance: new Decimal(200) };
      const mockTransaction = {
        id: "t1",
        type: "DEDUCTION",
        amount: new Decimal(-50),
      };

      prisma.student.findUnique.mockResolvedValue(mockStudent);
      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue(mockTransaction),
          },
          student: {
            update: jest.fn(),
          },
        };
        return fn(tx);
      });

      const result = await createDeductionService({
        student_id: "s1",
        amount: 50,
        description: "Driving lesson",
      });

      expect(result.amount.toNumber()).toBe(-50);
    });

    it("should reject zero or negative deduction amounts", async () => {
      const mockStudent = { id: "s1", balance: new Decimal(100) };
      prisma.student.findUnique.mockResolvedValue(mockStudent);

      await expect(
        createDeductionService({
          student_id: "s1",
          amount: 0,
        })
      ).rejects.toThrow("Deduction amount must be positive");
    });
  });

  describe("createRefundService", () => {
    it("should create refund and update student balance", async () => {
      const mockOriginalTransaction = {
        id: "t1",
        student_id: "s1",
        amount: new Decimal(-50),
        invoice_id: null,
        student: { id: "s1" },
        other_CreditTransaction: [],
      };
      const mockRefundTransaction = {
        id: "t2",
        type: "REFUND",
        amount: new Decimal(50),
        original_transaction_id: "t1",
      };

      prisma.creditTransaction.findUnique.mockResolvedValue(mockOriginalTransaction);
      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue(mockRefundTransaction),
          },
          student: {
            findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: new Decimal(50) }),
            update: jest.fn(),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            findUnique: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "gs-1", invoice_number_formatted: "GS-2026-00001" }),
          },
        };
        return fn(tx);
      });

      const result = await createRefundService({
        original_transaction_id: "t1",
        reason: "Customer request",
      });

      expect(result.type).toBe("REFUND");
      expect(result.amount.toNumber()).toBe(50);
    });

    it("should reject refund for already fully refunded transaction", async () => {
      const mockOriginalTransaction = {
        id: "t1",
        student_id: "s1",
        amount: new Decimal(-50),
        student: { id: "s1" },
        other_CreditTransaction: [
          { id: "r1", amount: new Decimal(50) }, // Already refunded
        ],
      };

      prisma.creditTransaction.findUnique.mockResolvedValue(mockOriginalTransaction);

      await expect(
        createRefundService({
          original_transaction_id: "t1",
        })
      ).rejects.toThrow("Transaction has already been fully refunded");
    });

    it("should reject refund exceeding remaining amount", async () => {
      const mockOriginalTransaction = {
        id: "t1",
        student_id: "s1",
        amount: new Decimal(-100),
        student: { id: "s1" },
        other_CreditTransaction: [
          { id: "r1", amount: new Decimal(70) }, // Partially refunded
        ],
      };

      prisma.creditTransaction.findUnique.mockResolvedValue(mockOriginalTransaction);

      await expect(
        createRefundService({
          original_transaction_id: "t1",
          amount: 50, // Only 30 remaining
        })
      ).rejects.toThrow("Refund amount exceeds remaining refundable amount");
    });

    it("should DECREASE balance when refunding a TOP_UP (positive transaction)", async () => {
      // A TOP_UP is a positive amount (money added to account)
      // Refunding it should DECREASE the balance via reconciliation
      const mockOriginalTransaction = {
        id: "t1",
        student_id: "s1",
        amount: new Decimal(100), // Positive = TOP_UP
        type: "TOP_UP",
        invoice_id: null,
        student: { id: "s1" },
        other_CreditTransaction: [],
      };
      const mockRefundTransaction = {
        id: "t2",
        type: "REFUND",
        amount: new Decimal(-100), // Negative refund (taking money back)
        original_transaction_id: "t1",
      };

      prisma.creditTransaction.findUnique.mockResolvedValue(mockOriginalTransaction);
      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue(mockRefundTransaction),
          },
          student: {
            findUnique: jest.fn<any>().mockResolvedValue({ balance: new Decimal(100) }),
            update: jest.fn<any>().mockResolvedValue({}),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            findUnique: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "gs-1", invoice_number_formatted: "GS-2026-00001" }),
          },
        };
        return fn(tx);
      });

      const result = await createRefundService({
        original_transaction_id: "t1",
        reason: "Refund top-up",
      });

      expect(result.type).toBe("REFUND");
      expect(result.amount.toNumber()).toBe(-100); // Negative = money taken back
      // Reconciliation service should be called to sync financials
      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith("s1", expect.any(Object));
    });

    it("should INCREASE balance when refunding a DEDUCTION (negative transaction)", async () => {
      // A DEDUCTION is a negative amount (money charged from account)
      // Refunding it should INCREASE the balance via reconciliation
      const mockOriginalTransaction = {
        id: "t1",
        student_id: "s1",
        amount: new Decimal(-75), // Negative = DEDUCTION
        type: "DEDUCTION",
        invoice_id: null,
        student: { id: "s1" },
        other_CreditTransaction: [],
      };
      const mockRefundTransaction = {
        id: "t2",
        type: "REFUND",
        amount: new Decimal(75), // Positive refund (returning money)
        original_transaction_id: "t1",
      };

      prisma.creditTransaction.findUnique.mockResolvedValue(mockOriginalTransaction);
      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue(mockRefundTransaction),
          },
          student: {
            findUnique: jest.fn<any>().mockResolvedValue({ balance: new Decimal(-50) }),
            update: jest.fn<any>().mockResolvedValue({}),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            findUnique: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "gs-1", invoice_number_formatted: "GS-2026-00001" }),
          },
        };
        return fn(tx);
      });

      const result = await createRefundService({
        original_transaction_id: "t1",
        reason: "Refund deduction",
      });

      expect(result.type).toBe("REFUND");
      expect(result.amount.toNumber()).toBe(75); // Positive = money returned
      // Reconciliation service should be called to sync financials
      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith("s1", expect.any(Object));
    });

    it("should handle partial refund of TOP_UP correctly", async () => {
      const mockOriginalTransaction = {
        id: "t1",
        student_id: "s1",
        amount: new Decimal(200), // Positive = TOP_UP of 200
        type: "TOP_UP",
        invoice_id: null,
        student: { id: "s1" },
        other_CreditTransaction: [],
      };
      const mockRefundTransaction = {
        id: "t2",
        type: "REFUND",
        amount: new Decimal(-50), // Partial refund of 50
        original_transaction_id: "t1",
      };

      prisma.creditTransaction.findUnique.mockResolvedValue(mockOriginalTransaction);
      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue(mockRefundTransaction),
          },
          student: {
            findUnique: jest.fn<any>().mockResolvedValue({ balance: new Decimal(100) }),
            update: jest.fn<any>().mockResolvedValue({}),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            findUnique: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "gs-1", invoice_number_formatted: "GS-2026-00001" }),
          },
        };
        return fn(tx);
      });

      const result = await createRefundService({
        original_transaction_id: "t1",
        amount: 50, // Partial refund
        reason: "Partial refund of top-up",
      });

      expect(result.type).toBe("REFUND");
      expect(result.amount.toNumber()).toBe(-50); // Negative = taking back 50
      // Reconciliation service should be called to sync financials
      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith("s1", expect.any(Object));
    });
  });

  describe("createInvoiceService", () => {
    it("should create invoice with line items and calculate totals", async () => {
      const mockStudent = { id: "s1" };
      const mockInvoice = {
        id: "inv1",
        invoice_number: 1001,
        invoice_prefix: "RE",
        invoice_year: 2025,
        invoice_sequence: 1,
        invoice_number_formatted: "RE-2025-00001",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        status: "DRAFT",
      };

      prisma.student.findUnique.mockResolvedValue(mockStudent);
      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            create: jest.fn<any>().mockResolvedValue(mockInvoice),
            findUnique: jest.fn<any>().mockResolvedValue(mockInvoice),
            findFirst: jest.fn<any>().mockResolvedValue(null), // No previous invoices
          },
          invoice_line_items: {
            create: jest.fn(),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      const result = await createInvoiceService({
        student_id: "s1",
        line_items: [{ description: "Driving lesson", quantity: 2, unit_price: 50 }],
      });

      expect(result?.total_amount?.toNumber()).toBe(119);
      expect(result?.status).toBe("DRAFT");
    });

    it("should throw error for non-existent student", async () => {
      prisma.student.findUnique.mockResolvedValue(null);

      await expect(
        createInvoiceService({
          student_id: "INVALID",
          line_items: [{ description: "Test", quantity: 1, unit_price: 50 }],
        })
      ).rejects.toThrow();
    });
  });

  describe("recordInvoicePaymentService", () => {
    it("should record payment and update invoice", async () => {
      const mockInvoice = {
        id: "inv1",
        invoice_number: 1001,
        student_id: "s1",
        benefactor_id: null,
        amount_paid: new Decimal(0),
        balance_due: new Decimal(100),
        student: { id: "s1" },
        benefactor: null,
      };
      const mockTransaction = {
        id: "t1",
        type: "TOP_UP",
        amount: new Decimal(100),
      };

      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue(mockTransaction),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            update: jest.fn<any>().mockResolvedValue({
              ...mockInvoice,
              amount_paid: new Decimal(100),
              balance_due: new Decimal(0),
              status: "PAID",
            }),
          },
          student: {
            update: jest.fn(),
          },
        };
        return fn(tx);
      });

      const result = await recordInvoicePaymentService({
        invoice_id: "inv1",
        amount: 100,
      });

      expect(result.amount.toNumber()).toBe(100);
    });

    it("should reject payment exceeding balance due", async () => {
      const mockInvoice = {
        id: "inv1",
        student_id: "s1",
        benefactor_id: null,
        balance_due: new Decimal(50),
        student: { id: "s1" },
        benefactor: null,
      };

      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);

      await expect(
        recordInvoicePaymentService({
          invoice_id: "inv1",
          amount: 100,
        })
      ).rejects.toThrow("Payment amount exceeds balance due");
    });
  });

  describe("getStudentTransactionsService", () => {
    it("should return paginated transactions", async () => {
      const mockTransactions = [
        { id: "t1", type: "TOP_UP", amount: new Decimal(100) },
        { id: "t2", type: "DEDUCTION", amount: new Decimal(-50) },
      ];

      prisma.creditTransaction.findMany.mockResolvedValue(mockTransactions);
      prisma.creditTransaction.count.mockResolvedValue(2);

      const result = await getStudentTransactionsService("s1", { limit: 10, offset: 0 });

      expect(result.transactions).toHaveLength(2);
      expect(result.total).toBe(2);
    });

    it("should filter by transaction type", async () => {
      prisma.creditTransaction.findMany.mockResolvedValue([]);
      prisma.creditTransaction.count.mockResolvedValue(0);

      await getStudentTransactionsService("s1", { type: "TOP_UP" });

      expect(prisma.creditTransaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            type: "TOP_UP",
          }),
        })
      );
    });

    it("should filter by date range", async () => {
      const endDate = new Date("2024-12-31");

      prisma.creditTransaction.findMany.mockResolvedValue([]);
      prisma.creditTransaction.count.mockResolvedValue(0);

      await getStudentTransactionsService("s1", { endDate });

      expect(prisma.creditTransaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            created_at: { lte: endDate },
          }),
        })
      );
    });
  });
});
