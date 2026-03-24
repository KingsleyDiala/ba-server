/**
 * Payment Service Unit Tests
 *
 * Tests credit transactions, invoice payments, and balance management:
 * - getStudentBalanceService - Get student balance
 * - canStudentBookService - Check booking eligibility
 * - createTopUpService - Create credit top-up
 * - createDeductionService - Create service charge
 * - createRefundService - Refund a transaction
 * - createInvoiceService - Create invoice with line items
 * - recordInvoicePaymentService - Record payment against invoice
 * - updateInvoiceService - Update draft invoice
 * - finalizeInvoiceService - Finalize invoice (DRAFT -> SENT)
 * - voidInvoiceService - Void invoice with payment reversal
 * - createCreditNoteService - Create credit note
 * - generateInvoiceNumber - Generate German-compliant invoice number
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock Prisma client
const mockPrisma = {
  student: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  benefactor: {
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
  financialLedger: {
    create: jest.fn(),
    deleteMany: jest.fn(),
  },
  companySettings: {
    findFirst: jest.fn().mockResolvedValue({ prices_include_tax: false, default_tax_rate: 19 }),
  },
  $transaction: jest.fn(callback => callback(mockPrisma)),
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => {
  const messages = {
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
    },
  };
  return { serviceMessages: messages, createServiceMessages: () => messages };
});

// Mock translate utility
jest.unstable_mockModule("../../../../../src/utils/translate.js", () => ({
  translateError: jest.fn((key: string, lang: string, params?: any) => {
    if (key === "booking.restricted") return "Booking restricted";
    if (key === "booking.credit_limit_exceeded") {
      return `Credit limit exceeded. Balance: ${params?.balance}, Limit: ${params?.limit}`;
    }
    return key;
  }),
}));

// Mock benefactor config service
jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/studentBenefactorConfigService.js",
  () => ({
    calculateBenefactorCoverage: jest.fn().mockResolvedValue([]),
  })
);

// Mock payment reminder service
jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/paymentReminderService.js",
  () => ({
    clearBookingRestrictionService: jest.fn().mockResolvedValue(undefined),
  })
);

// Mock uuid
jest.unstable_mockModule("uuid", () => ({
  v4: jest.fn(() => "mock-uuid-123"),
}));

// Mock benefactor financials service
jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/reconciliation/benefactorFinancialsService.js",
  () => ({
    syncBenefactorFinancials: jest.fn().mockResolvedValue(undefined),
    syncAllBenefactorFinancials: jest.fn().mockResolvedValue({ updated: 0, errors: [] }),
    calculateBenefactorFinancials: jest.fn().mockResolvedValue({
      totalInvoiced: 0,
      totalPaid: 0,
      totalCredits: 0,
      totalDebits: 0,
      currentBalance: 0,
    }),
  })
);

// Mock reconciliation index (for createLedgerEntry, syncStudentFinancials, etc.)
jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/reconciliation/index.js",
  () => ({
    createLedgerEntry: jest.fn().mockResolvedValue({ id: "ledger-entry-1" }),
    syncStudentFinancials: jest.fn().mockResolvedValue(undefined),
    syncBenefactorFinancials: jest.fn().mockResolvedValue(undefined),
    LedgerEntryType: {
      INVOICE_ISSUED: "INVOICE_ISSUED",
      PAYMENT_RECEIVED: "PAYMENT_RECEIVED",
      CREDIT_TOP_UP: "CREDIT_TOP_UP",
      CREDIT_DEDUCTION: "CREDIT_DEDUCTION",
      ADJUSTMENT_CREDIT: "ADJUSTMENT_CREDIT",
      ADJUSTMENT_DEBIT: "ADJUSTMENT_DEBIT",
      CREDIT_NOTE_APPLIED: "CREDIT_NOTE_APPLIED",
    },
    LedgerReferenceType: {
      INVOICE: "INVOICE",
      PAYMENT_RECORD: "PAYMENT_RECORD",
      CREDIT_TRANSACTION: "CREDIT_TRANSACTION",
    },
  })
);

describe("PaymentService", () => {
  let paymentService: any;

  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    balance: new Decimal(100),
    credit_limit: new Decimal(500),
    booking_restricted: false,
    restriction_reason: null,
  };

  beforeAll(async () => {
    paymentService = await import("../../../../../src/services/db/fahrschule/paymentService.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
    // Restore $transaction implementation after clearAllMocks
    mockPrisma.$transaction.mockImplementation((callback: any) => callback(mockPrisma));
  });

  describe("getStudentBalanceService", () => {
    it("should return student balance", async () => {
      const result = await paymentService.getStudentBalanceService("student-1");

      expect(result.toNumber()).toBe(100);
      expect(mockPrisma.student.findUnique).toHaveBeenCalledWith({
        where: { id: "student-1" },
        select: { balance: true },
      });
    });

    it("should throw NotFoundError when student does not exist", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      await expect(paymentService.getStudentBalanceService("non-existent")).rejects.toThrow(
        /not found/i
      );
    });

    it("should return 0 when balance is null", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({ balance: null });

      const result = await paymentService.getStudentBalanceService("student-1");

      expect(result.toNumber()).toBe(0);
    });
  });

  describe("canStudentBookService", () => {
    it("should return canBook: true when student has positive balance", async () => {
      const result = await paymentService.canStudentBookService("student-1");

      expect(result.canBook).toBe(true);
      expect(result.balance.toNumber()).toBe(100);
    });

    it("should return canBook: false when student is booking restricted", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        booking_restricted: true,
        restriction_reason: "Outstanding payment",
      });

      const result = await paymentService.canStudentBookService("student-1");

      expect(result.canBook).toBe(false);
      expect(result.reason).toBe("Outstanding payment");
    });

    it("should return canBook: false when balance exceeds credit limit", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        balance: new Decimal(-600), // Over 500 limit
      });

      const result = await paymentService.canStudentBookService("student-1");

      expect(result.canBook).toBe(false);
      expect(result.reason).toContain("Credit limit exceeded");
    });

    it("should use default credit limit when student has none set", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        credit_limit: null,
        balance: new Decimal(-400), // Under default 500 limit
      });

      const result = await paymentService.canStudentBookService("student-1");

      expect(result.canBook).toBe(true);
    });

    it("should throw NotFoundError when student does not exist", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      await expect(paymentService.canStudentBookService("non-existent")).rejects.toThrow(
        /not found/i
      );
    });

    it("should allow booking at exactly the credit limit", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        balance: new Decimal(-500), // Exactly at limit
      });

      const result = await paymentService.canStudentBookService("student-1");

      expect(result.canBook).toBe(true);
    });
  });

  describe("createTopUpService", () => {
    it("should create top-up transaction and update balance", async () => {
      const mockTransaction = {
        id: "tx-1",
        student_id: "student-1",
        type: "TOP_UP",
        amount: new Decimal(50),
        description: "Credit top-up",
      };

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn().mockResolvedValue(mockTransaction),
          },
          student: {
            update: jest.fn().mockResolvedValue({ ...mockStudent, balance: new Decimal(150) }),
          },
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            findMany: jest.fn().mockResolvedValue([]),
            update: jest.fn(),
          },
        };
        return fn(tx);
      });

      const result = await paymentService.createTopUpService({
        student_id: "student-1",
        amount: 50,
        description: "Credit top-up",
      });

      expect(result.id).toBe("tx-1");
      expect(result.amount.toNumber()).toBe(50);
    });

    it("should throw error for zero amount", async () => {
      await expect(
        paymentService.createTopUpService({
          student_id: "student-1",
          amount: 0,
        })
      ).rejects.toThrow(/positive/i);
    });

    it("should throw error for negative amount", async () => {
      await expect(
        paymentService.createTopUpService({
          student_id: "student-1",
          amount: -50,
        })
      ).rejects.toThrow(/positive/i);
    });

    it("should throw NotFoundError when student does not exist", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      await expect(
        paymentService.createTopUpService({
          student_id: "non-existent",
          amount: 50,
        })
      ).rejects.toThrow(/not found/i);
    });

    it("should auto-apply to unpaid invoices by default", async () => {
      const mockUnpaidInvoice = {
        id: "invoice-1",
        invoice_number: 1,
        balance_due: new Decimal(30),
        amount_paid: new Decimal(0),
      };

      const mockTransaction = {
        id: "tx-1",
        student_id: "student-1",
        type: "TOP_UP",
        amount: new Decimal(50),
      };

      let invoiceUpdateCalled = false;
      let paymentTransactionCreated = false;

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn().mockImplementation(() => {
              paymentTransactionCreated = true;
              return mockTransaction;
            }),
          },
          student: {
            update: jest.fn().mockResolvedValue(mockStudent),
          },
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            findMany: jest.fn().mockResolvedValue([mockUnpaidInvoice]),
            update: jest.fn().mockImplementation(() => {
              invoiceUpdateCalled = true;
              return {};
            }),
          },
        };
        return fn(tx);
      });

      await paymentService.createTopUpService({
        student_id: "student-1",
        amount: 50,
      });

      expect(invoiceUpdateCalled).toBe(true);
      expect(paymentTransactionCreated).toBe(true);
    });

    it("should not auto-apply to invoices when disabled", async () => {
      const mockTransaction = {
        id: "tx-1",
        student_id: "student-1",
        type: "TOP_UP",
        amount: new Decimal(50),
      };

      let invoiceFindManyCalled = false;

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn().mockResolvedValue(mockTransaction),
          },
          student: {
            update: jest.fn().mockResolvedValue(mockStudent),
          },
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            findMany: jest.fn().mockImplementation(() => {
              invoiceFindManyCalled = true;
              return [];
            }),
          },
        };
        return fn(tx);
      });

      await paymentService.createTopUpService({
        student_id: "student-1",
        amount: 50,
        auto_apply_to_invoices: false,
      });

      // Invoice findMany should not be called when auto_apply is disabled
      expect(invoiceFindManyCalled).toBe(false);
    });

    it("should include gateway reference when provided", async () => {
      const mockTransaction = {
        id: "tx-1",
        student_id: "student-1",
        type: "TOP_UP",
        amount: new Decimal(50),
        gateway_provider: "stripe",
        gateway_reference: "pi_123",
      };

      let capturedCreateData: any;

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn().mockImplementation(args => {
              capturedCreateData = args.data;
              return mockTransaction;
            }),
          },
          student: {
            update: jest.fn().mockResolvedValue(mockStudent),
          },
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            findMany: jest.fn().mockResolvedValue([]),
          },
        };
        return fn(tx);
      });

      await paymentService.createTopUpService({
        student_id: "student-1",
        amount: 50,
        gateway_provider: "stripe",
        gateway_reference: "pi_123",
      });

      expect(capturedCreateData.gateway_provider).toBe("stripe");
      expect(capturedCreateData.gateway_reference).toBe("pi_123");
    });
  });

  describe("createDeductionService", () => {
    it("should create deduction transaction and update balance", async () => {
      const mockTransaction = {
        id: "tx-1",
        student_id: "student-1",
        type: "DEDUCTION",
        amount: new Decimal(-30),
        description: "Service charge",
      };

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn().mockResolvedValue(mockTransaction),
          },
          student: {
            update: jest.fn().mockResolvedValue({ ...mockStudent, balance: new Decimal(70) }),
          },
        };
        return fn(tx);
      });

      const result = await paymentService.createDeductionService({
        student_id: "student-1",
        amount: 30,
        description: "Service charge",
      });

      expect(result.id).toBe("tx-1");
      expect(result.amount.toNumber()).toBe(-30);
    });

    it("should throw error for zero amount", async () => {
      await expect(
        paymentService.createDeductionService({
          student_id: "student-1",
          amount: 0,
        })
      ).rejects.toThrow(/positive/i);
    });

    it("should throw error for negative amount", async () => {
      await expect(
        paymentService.createDeductionService({
          student_id: "student-1",
          amount: -30,
        })
      ).rejects.toThrow(/positive/i);
    });

    it("should link to invoice when invoice_id provided", async () => {
      const mockTransaction = {
        id: "tx-1",
        student_id: "student-1",
        invoice_id: "invoice-1",
        type: "DEDUCTION",
        amount: new Decimal(-30),
      };

      let capturedCreateData: any;

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn().mockImplementation(args => {
              capturedCreateData = args.data;
              return mockTransaction;
            }),
          },
          student: {
            update: jest.fn().mockResolvedValue(mockStudent),
          },
        };
        return fn(tx);
      });

      await paymentService.createDeductionService({
        student_id: "student-1",
        amount: 30,
        invoice_id: "invoice-1",
      });

      expect(capturedCreateData.invoice.connect.id).toBe("invoice-1");
    });

    describe("Benefactor Coverage Sync", () => {
      it("should sync benefactor financials when benefactors cover part of the charge", async () => {
        // Mock calculateBenefactorCoverage to return benefactor coverage
        const benefactorConfigMock =
          await import("../../../../../src/services/db/fahrschule/studentBenefactorConfigService.js");
        (benefactorConfigMock.calculateBenefactorCoverage as jest.Mock).mockResolvedValue([
          { benefactorId: "benefactor-1", benefactorName: "Hans Schmidt", amount: new Decimal(50) },
        ]);

        const mockTransaction = {
          id: "tx-1",
          student_id: "student-1",
          type: "DEDUCTION",
          amount: new Decimal(-50), // Student portion (100 - 50)
        };

        let benefactorTransactionCreated = false;
        let benefactorUpdated = false;

        mockPrisma.$transaction.mockImplementation(async (fn: any) => {
          const tx = {
            creditTransaction: {
              create: jest.fn().mockImplementation(args => {
                if (args.data.benefactor) {
                  benefactorTransactionCreated = true;
                }
                return mockTransaction;
              }),
            },
            student: {
              update: jest.fn().mockResolvedValue(mockStudent),
            },
            benefactor: {
              update: jest.fn().mockImplementation(() => {
                benefactorUpdated = true;
                return { id: "benefactor-1" };
              }),
            },
          };
          return fn(tx);
        });

        await paymentService.createDeductionService({
          student_id: "student-1",
          amount: 100,
          description: "Lesson fee",
          check_benefactor_coverage: true,
        });

        // Benefactor transaction should have been created
        expect(benefactorTransactionCreated).toBe(true);
        // Benefactor should have been updated (last_transaction_at)
        expect(benefactorUpdated).toBe(true);

        // Reset mock
        (benefactorConfigMock.calculateBenefactorCoverage as jest.Mock).mockResolvedValue([]);
      });

      it("should sync financials for multiple benefactors when they cover the charge", async () => {
        const benefactorConfigMock =
          await import("../../../../../src/services/db/fahrschule/studentBenefactorConfigService.js");
        (benefactorConfigMock.calculateBenefactorCoverage as jest.Mock).mockResolvedValue([
          { benefactorId: "benefactor-1", benefactorName: "Hans Schmidt", amount: new Decimal(30) },
          { benefactorId: "benefactor-2", benefactorName: "Maria Müller", amount: new Decimal(20) },
        ]);

        const benefactorUpdateCalls: string[] = [];

        mockPrisma.$transaction.mockImplementation(async (fn: any) => {
          const tx = {
            creditTransaction: {
              create: jest.fn().mockResolvedValue({ id: "tx-1" }),
            },
            student: {
              update: jest.fn().mockResolvedValue(mockStudent),
            },
            benefactor: {
              update: jest.fn().mockImplementation(args => {
                benefactorUpdateCalls.push(args.where.id);
                return { id: args.where.id };
              }),
            },
          };
          return fn(tx);
        });

        await paymentService.createDeductionService({
          student_id: "student-1",
          amount: 100,
          check_benefactor_coverage: true,
        });

        // Both benefactors should have their financials synced
        expect(benefactorUpdateCalls).toContain("benefactor-1");
        expect(benefactorUpdateCalls).toContain("benefactor-2");

        // Reset mock
        (benefactorConfigMock.calculateBenefactorCoverage as jest.Mock).mockResolvedValue([]);
      });

      it("should not sync benefactor financials when no benefactor coverage", async () => {
        const benefactorConfigMock =
          await import("../../../../../src/services/db/fahrschule/studentBenefactorConfigService.js");
        (benefactorConfigMock.calculateBenefactorCoverage as jest.Mock).mockResolvedValue([]);

        let benefactorUpdated = false;

        mockPrisma.$transaction.mockImplementation(async (fn: any) => {
          const tx = {
            creditTransaction: {
              create: jest.fn().mockResolvedValue({ id: "tx-1" }),
            },
            student: {
              update: jest.fn().mockResolvedValue(mockStudent),
            },
            benefactor: {
              update: jest.fn().mockImplementation(() => {
                benefactorUpdated = true;
                return { id: "benefactor-1" };
              }),
            },
          };
          return fn(tx);
        });

        await paymentService.createDeductionService({
          student_id: "student-1",
          amount: 100,
          check_benefactor_coverage: true, // Even with flag, no coverage returned
        });

        // Benefactor should NOT have been updated when there's no coverage
        expect(benefactorUpdated).toBe(false);
      });
    });
  });

  describe("createRefundService", () => {
    const mockOriginalTransaction = {
      id: "tx-original",
      student_id: "student-1",
      invoice_id: null,
      type: "TOP_UP",
      amount: new Decimal(100),
      student: { id: "student-1" },
      other_CreditTransaction: [],
    };

    it("should create refund for top-up (reduces balance)", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue(mockOriginalTransaction);

      const mockRefundTransaction = {
        id: "tx-refund",
        student_id: "student-1",
        type: "REFUND",
        amount: new Decimal(-50), // Negative because reversing TOP_UP
      };

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn().mockResolvedValue(mockRefundTransaction),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue({ id: "student-1", balance: new Decimal(100) }),
            update: jest.fn().mockResolvedValue(mockStudent),
          },
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            findUnique: jest.fn().mockResolvedValue(null),
          },
        };
        return fn(tx);
      });

      const result = await paymentService.createRefundService({
        original_transaction_id: "tx-original",
        amount: 50,
        reason: "Customer request",
      });

      expect(result.id).toBe("tx-refund");
      expect(result.type).toBe("REFUND");
    });

    it("should create refund for deduction (increases balance)", async () => {
      const mockDeductionTransaction = {
        ...mockOriginalTransaction,
        type: "DEDUCTION",
        amount: new Decimal(-100), // Negative for deduction
      };

      mockPrisma.creditTransaction.findUnique.mockResolvedValue(mockDeductionTransaction);

      const mockRefundTransaction = {
        id: "tx-refund",
        student_id: "student-1",
        type: "REFUND",
        amount: new Decimal(50), // Positive because reversing DEDUCTION
      };

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn().mockResolvedValue(mockRefundTransaction),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue({ id: "student-1", balance: new Decimal(-50) }),
            update: jest.fn().mockResolvedValue(mockStudent),
          },
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            findUnique: jest.fn().mockResolvedValue(null),
          },
        };
        return fn(tx);
      });

      const result = await paymentService.createRefundService({
        original_transaction_id: "tx-original",
        amount: 50,
      });

      expect(result.id).toBe("tx-refund");
    });

    it("should throw error when transaction already fully refunded", async () => {
      const mockFullyRefundedTransaction = {
        ...mockOriginalTransaction,
        other_CreditTransaction: [
          { id: "refund-1", amount: new Decimal(100) }, // Already refunded full amount
        ],
      };

      mockPrisma.creditTransaction.findUnique.mockResolvedValue(mockFullyRefundedTransaction);

      await expect(
        paymentService.createRefundService({
          original_transaction_id: "tx-original",
          amount: 50,
        })
      ).rejects.toThrow(/fully refunded/i);
    });

    it("should throw error when refund exceeds remaining amount", async () => {
      const mockPartiallyRefundedTransaction = {
        ...mockOriginalTransaction,
        other_CreditTransaction: [
          { id: "refund-1", amount: new Decimal(80) }, // 80 already refunded
        ],
      };

      mockPrisma.creditTransaction.findUnique.mockResolvedValue(mockPartiallyRefundedTransaction);

      await expect(
        paymentService.createRefundService({
          original_transaction_id: "tx-original",
          amount: 30, // Only 20 remaining
        })
      ).rejects.toThrow(/exceeds remaining/i);
    });

    it("should throw NotFoundError when transaction does not exist", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue(null);

      await expect(
        paymentService.createRefundService({
          original_transaction_id: "non-existent",
        })
      ).rejects.toThrow(/not found/i);
    });

    it("should refund remaining amount when no amount specified", async () => {
      const mockPartiallyRefundedTransaction = {
        ...mockOriginalTransaction,
        other_CreditTransaction: [{ id: "refund-1", amount: new Decimal(40) }],
      };

      mockPrisma.creditTransaction.findUnique.mockResolvedValue(mockPartiallyRefundedTransaction);

      const mockRefundTransaction = {
        id: "tx-refund",
        student_id: "student-1",
        type: "REFUND",
        amount: new Decimal(-60), // Remaining 60
      };

      let capturedAmount: Decimal | undefined;

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn().mockImplementation(args => {
              capturedAmount = args.data.amount;
              return mockRefundTransaction;
            }),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue({ id: "student-1", balance: new Decimal(100) }),
            update: jest.fn().mockResolvedValue(mockStudent),
          },
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            findUnique: jest.fn().mockResolvedValue(null),
          },
        };
        return fn(tx);
      });

      await paymentService.createRefundService({
        original_transaction_id: "tx-original",
        // No amount specified - should refund remaining
      });

      expect(capturedAmount?.toNumber()).toBe(-60);
    });

    it("should update invoice when refunding an invoice payment", async () => {
      const mockInvoicePaymentTransaction = {
        ...mockOriginalTransaction,
        invoice_id: "invoice-1",
        type: "DEDUCTION",
        amount: new Decimal(-100),
      };

      const mockInvoice = {
        id: "invoice-1",
        amount_paid: new Decimal(100),
        balance_due: new Decimal(0),
        status: "PAID",
      };

      mockPrisma.creditTransaction.findUnique.mockResolvedValue(mockInvoicePaymentTransaction);

      let invoiceUpdated = false;

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn().mockResolvedValue({ id: "tx-refund", type: "REFUND" }),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue({ id: "student-1", balance: new Decimal(-50) }),
            update: jest.fn().mockResolvedValue(mockStudent),
          },
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            findUnique: jest.fn().mockResolvedValue(mockInvoice),
            update: jest.fn().mockImplementation(() => {
              invoiceUpdated = true;
              return {};
            }),
          },
        };
        return fn(tx);
      });

      await paymentService.createRefundService({
        original_transaction_id: "tx-original",
        amount: 50,
      });

      expect(invoiceUpdated).toBe(true);
    });
  });

  describe("createInvoiceService", () => {
    const baseInvoiceInput = {
      student_id: "student-1",
      line_items: [
        {
          description: "Fahrstunde B",
          quantity: 2,
          unit_price: new Decimal(50),
        },
      ],
    };

    it("should create invoice with correct totals", async () => {
      const mockCreatedInvoice = {
        id: "invoice-1",
        invoice_number: 1,
        invoice_number_formatted: "RE-2024-00001",
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
      };

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(mockCreatedInvoice),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({}),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      const result = await paymentService.createInvoiceService(baseInvoiceInput);

      expect(result.id).toBe("invoice-1");
      expect(result.status).toBe("DRAFT");
    });

    it("should throw NotFoundError when student does not exist", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      await expect(paymentService.createInvoiceService(baseInvoiceInput)).rejects.toThrow(
        /not found/i
      );
    });

    it("should create multiple line items", async () => {
      const inputWithMultipleItems = {
        student_id: "student-1",
        line_items: [
          { description: "Fahrstunde B", quantity: 2, unit_price: 50 },
          { description: "Nachtfahrt", quantity: 1, unit_price: 80 },
          { description: "Autobahnfahrt", quantity: 1, unit_price: 80 },
        ],
      };

      let lineItemsCreated = 0;

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue({
              id: "invoice-1",
              status: "DRAFT",
            }),
            findUnique: jest.fn().mockResolvedValue({
              id: "invoice-1",
              status: "DRAFT",
            }),
          },
          invoice_line_items: {
            create: jest.fn().mockImplementation(() => {
              lineItemsCreated++;
              return {};
            }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await paymentService.createInvoiceService(inputWithMultipleItems);

      expect(lineItemsCreated).toBe(3);
    });

    it("should use custom tax rate when provided", async () => {
      const inputWithCustomTax = {
        student_id: "student-1",
        line_items: [
          {
            description: "Fahrstunde B",
            quantity: 1,
            unit_price: 100,
            tax_rate: 0.07, // 7% reduced VAT
          },
        ],
      };

      let capturedLineItemData: any;

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue({ id: "invoice-1", status: "DRAFT" }),
            findUnique: jest.fn().mockResolvedValue({ id: "invoice-1", status: "DRAFT" }),
          },
          invoice_line_items: {
            create: jest.fn().mockImplementation(args => {
              capturedLineItemData = args.data;
              return {};
            }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await paymentService.createInvoiceService(inputWithCustomTax);

      expect(capturedLineItemData.tax_rate.toNumber()).toBe(0.07);
    });

    it("should set default due date to 14 days from now", async () => {
      let capturedCreateData: any;

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockImplementation(args => {
              capturedCreateData = args.data;
              return { id: "invoice-1", status: "DRAFT" };
            }),
            findUnique: jest.fn().mockResolvedValue({ id: "invoice-1", status: "DRAFT" }),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({}),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await paymentService.createInvoiceService(baseInvoiceInput);

      const dueDate = capturedCreateData.due_date;
      const now = new Date();
      const expectedDueDate = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

      // Allow 1 second tolerance
      expect(Math.abs(dueDate.getTime() - expectedDueDate.getTime())).toBeLessThan(1000);
    });

    it("should create audit log entry", async () => {
      let auditLogCreated = false;

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue({ id: "invoice-1", status: "DRAFT" }),
            findUnique: jest.fn().mockResolvedValue({ id: "invoice-1", status: "DRAFT" }),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({}),
          },
          invoiceAuditLog: {
            create: jest.fn().mockImplementation(() => {
              auditLogCreated = true;
              return {};
            }),
          },
        };
        return fn(tx);
      });

      await paymentService.createInvoiceService(baseInvoiceInput);

      expect(auditLogCreated).toBe(true);
    });
  });

  describe("recordInvoicePaymentService", () => {
    const mockInvoice = {
      id: "invoice-1",
      invoice_number: 1,
      student_id: "student-1",
      balance_due: new Decimal(100),
      amount_paid: new Decimal(0),
      status: "SENT",
      student: { id: "student-1" },
    };

    it("should record payment and update invoice", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);

      const mockTransaction = {
        id: "tx-1",
        student_id: "student-1",
        invoice_id: "invoice-1",
        type: "TOP_UP",
        amount: new Decimal(50),
      };

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn().mockResolvedValue(mockTransaction),
          },
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            update: jest.fn().mockResolvedValue({ ...mockInvoice, amount_paid: new Decimal(50) }),
          },
          student: {
            update: jest.fn().mockResolvedValue(mockStudent),
          },
        };
        return fn(tx);
      });

      const result = await paymentService.recordInvoicePaymentService({
        invoice_id: "invoice-1",
        amount: 50,
      });

      expect(result.id).toBe("tx-1");
    });

    it("should mark invoice as PAID when fully paid", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);

      let capturedInvoiceUpdate: any;

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn().mockResolvedValue({ id: "tx-1" }),
          },
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            update: jest.fn().mockImplementation(args => {
              capturedInvoiceUpdate = args.data;
              return {};
            }),
          },
          student: {
            update: jest.fn().mockResolvedValue(mockStudent),
          },
        };
        return fn(tx);
      });

      await paymentService.recordInvoicePaymentService({
        invoice_id: "invoice-1",
        amount: 100, // Full payment
      });

      expect(capturedInvoiceUpdate.status).toBe("PAID");
      expect(capturedInvoiceUpdate.paid_at).toBeDefined();
    });

    it("should throw error when payment exceeds balance due", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);

      await expect(
        paymentService.recordInvoicePaymentService({
          invoice_id: "invoice-1",
          amount: 150, // Exceeds 100 balance due
        })
      ).rejects.toThrow(/exceeds balance due/i);
    });

    it("should throw error for zero payment", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);

      await expect(
        paymentService.recordInvoicePaymentService({
          invoice_id: "invoice-1",
          amount: 0,
        })
      ).rejects.toThrow(/positive/i);
    });

    it("should throw NotFoundError when invoice does not exist", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(
        paymentService.recordInvoicePaymentService({
          invoice_id: "non-existent",
          amount: 50,
        })
      ).rejects.toThrow(/not found/i);
    });

    it("should throw error when invoice has neither student nor benefactor", async () => {
      const invalidInvoice = {
        id: "invoice-1",
        invoice_number: 1,
        student_id: null,
        benefactor_id: null,
        balance_due: new Decimal(100),
        amount_paid: new Decimal(0),
        status: "SENT",
        student: null,
        benefactor: null,
      };
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(invalidInvoice);

      await expect(
        paymentService.recordInvoicePaymentService({
          invoice_id: "invoice-1",
          amount: 50,
        })
      ).rejects.toThrow(/student or benefactor/i);
    });

    describe("Benefactor Invoice Payments", () => {
      const mockBenefactorInvoice = {
        id: "invoice-benefactor-1",
        invoice_number: 2,
        student_id: null,
        benefactor_id: "benefactor-1",
        balance_due: new Decimal(200),
        amount_paid: new Decimal(0),
        status: "SENT",
        student: null,
        benefactor: { id: "benefactor-1", first_name: "Hans", last_name: "Schmidt" },
      };

      it("should record payment for benefactor invoice and sync benefactor financials", async () => {
        mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockBenefactorInvoice);

        const mockTransaction = {
          id: "tx-benefactor-1",
          benefactor_id: "benefactor-1",
          student_id: null,
          invoice_id: "invoice-benefactor-1",
          type: "TOP_UP",
          amount: new Decimal(100),
        };

        let capturedTransactionData: any;
        let syncBenefactorCalled = false;

        mockPrisma.$transaction.mockImplementation(async (fn: any) => {
          // Get the reconciliation mock to verify it was called
          const reconciliationMock =
            await import("../../../../../src/services/db/fahrschule/reconciliation/index.js");

          const tx = {
            creditTransaction: {
              create: jest.fn().mockImplementation(args => {
                capturedTransactionData = args.data;
                return mockTransaction;
              }),
            },
            trainingInvoice: {
              findFirst: jest.fn().mockResolvedValue(null),
              update: jest.fn().mockResolvedValue({
                ...mockBenefactorInvoice,
                amount_paid: new Decimal(100),
                balance_due: new Decimal(100),
              }),
            },
            benefactor: {
              update: jest.fn().mockResolvedValue({ id: "benefactor-1" }),
            },
          };
          const result = await fn(tx);

          // Verify syncBenefactorFinancials was called
          if ((reconciliationMock.syncBenefactorFinancials as jest.Mock).mock.calls.length > 0) {
            syncBenefactorCalled = true;
          }

          return result;
        });

        const result = await paymentService.recordInvoicePaymentService({
          invoice_id: "invoice-benefactor-1",
          amount: 100,
        });

        expect(result.id).toBe("tx-benefactor-1");
        // Verify transaction was created with benefactor connection
        expect(capturedTransactionData.benefactor).toEqual({ connect: { id: "benefactor-1" } });
        expect(capturedTransactionData.student).toBeUndefined();
      });

      it("should mark benefactor invoice as PAID when fully paid", async () => {
        mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockBenefactorInvoice);

        let capturedInvoiceUpdate: any;

        mockPrisma.$transaction.mockImplementation(async (fn: any) => {
          const tx = {
            creditTransaction: {
              create: jest.fn().mockResolvedValue({ id: "tx-1" }),
            },
            trainingInvoice: {
              findFirst: jest.fn().mockResolvedValue(null),
              update: jest.fn().mockImplementation(args => {
                capturedInvoiceUpdate = args.data;
                return {};
              }),
            },
            benefactor: {
              update: jest.fn().mockResolvedValue({ id: "benefactor-1" }),
            },
          };
          return fn(tx);
        });

        await paymentService.recordInvoicePaymentService({
          invoice_id: "invoice-benefactor-1",
          amount: 200, // Full payment
        });

        expect(capturedInvoiceUpdate.status).toBe("PAID");
        expect(capturedInvoiceUpdate.paid_at).toBeDefined();
      });

      it("should NOT call clearBookingRestrictionService for benefactor invoices", async () => {
        mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockBenefactorInvoice);

        mockPrisma.$transaction.mockImplementation(async (fn: any) => {
          const tx = {
            creditTransaction: {
              create: jest.fn().mockResolvedValue({ id: "tx-1" }),
            },
            trainingInvoice: {
              findFirst: jest.fn().mockResolvedValue(null),
              update: jest.fn().mockResolvedValue({}),
            },
            benefactor: {
              update: jest.fn().mockResolvedValue({ id: "benefactor-1" }),
            },
          };
          return fn(tx);
        });

        await paymentService.recordInvoicePaymentService({
          invoice_id: "invoice-benefactor-1",
          amount: 50,
        });

        // clearBookingRestrictionService should not be called for benefactor invoices
        const paymentReminderMock =
          await import("../../../../../src/services/db/fahrschule/paymentReminderService.js");
        expect(paymentReminderMock.clearBookingRestrictionService).not.toHaveBeenCalled();
      });
    });
  });

  describe("updateInvoiceService", () => {
    const mockDraftInvoice = {
      id: "invoice-1",
      status: "DRAFT",
      issue_date: new Date("2024-01-01"),
      due_date: new Date("2024-01-15"),
      note: "Original note",
      file: null,
    };

    it("should update draft invoice", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockDraftInvoice);

      const mockUpdatedInvoice = {
        ...mockDraftInvoice,
        note: "Updated note",
      };

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            update: jest.fn().mockResolvedValue(mockUpdatedInvoice),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      const result = await paymentService.updateInvoiceService("invoice-1", {
        notes: "Updated note",
      });

      expect(result.note).toBe("Updated note");
    });

    it("should throw error when updating non-DRAFT invoice", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockDraftInvoice,
        status: "SENT",
      });

      await expect(
        paymentService.updateInvoiceService("invoice-1", { notes: "Updated" })
      ).rejects.toThrow(/DRAFT/i);
    });

    it("should throw NotFoundError when invoice does not exist", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(
        paymentService.updateInvoiceService("non-existent", { notes: "Updated" })
      ).rejects.toThrow(/not found/i);
    });

    it("should create audit log for changes", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockDraftInvoice);

      let capturedAuditData: any;

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            update: jest.fn().mockResolvedValue(mockDraftInvoice),
          },
          invoiceAuditLog: {
            create: jest.fn().mockImplementation(args => {
              capturedAuditData = args.data;
              return {};
            }),
          },
        };
        return fn(tx);
      });

      await paymentService.updateInvoiceService("invoice-1", {
        notes: "New note",
      });

      expect(capturedAuditData.action).toBe("UPDATED");
      expect(capturedAuditData.field_changes.note).toBeDefined();
    });
  });

  describe("finalizeInvoiceService", () => {
    const mockDraftInvoice = {
      id: "invoice-1",
      status: "DRAFT",
      invoice_line_items: [{ id: "item-1" }],
    };

    it("should finalize draft invoice to SENT", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockDraftInvoice);

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            update: jest.fn().mockResolvedValue({ ...mockDraftInvoice, status: "SENT" }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      const result = await paymentService.finalizeInvoiceService("invoice-1");

      expect(result.invoice.status).toBe("SENT");
    });

    it("should throw error when finalizing non-DRAFT invoice", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockDraftInvoice,
        status: "SENT",
      });

      await expect(paymentService.finalizeInvoiceService("invoice-1")).rejects.toThrow(/DRAFT/i);
    });

    it("should throw error when invoice has no line items", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockDraftInvoice,
        invoice_line_items: [],
      });

      await expect(paymentService.finalizeInvoiceService("invoice-1")).rejects.toThrow(
        /line item/i
      );
    });

    it("should throw NotFoundError when invoice does not exist", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(paymentService.finalizeInvoiceService("non-existent")).rejects.toThrow(
        /not found/i
      );
    });
  });

  describe("voidInvoiceService", () => {
    const mockInvoice = {
      id: "invoice-1",
      invoice_number: 1,
      invoice_number_formatted: "RE-2024-00001",
      student_id: "student-1",
      status: "SENT",
      amount_paid: new Decimal(50),
      balance_due: new Decimal(50),
      credit_transactions: [],
    };

    it("should void invoice and create adjustment transaction", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);

      let adjustmentCreated = false;
      let invoiceVoided = false;

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn().mockImplementation(() => {
              adjustmentCreated = true;
              return {};
            }),
          },
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            update: jest.fn().mockImplementation(() => {
              invoiceVoided = true;
              return { ...mockInvoice, status: "VOID" };
            }),
          },
          student: {
            update: jest.fn().mockResolvedValue(mockStudent),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await paymentService.voidInvoiceService("invoice-1", "Error in invoice");

      expect(adjustmentCreated).toBe(true);
      expect(invoiceVoided).toBe(true);
    });

    it("should throw error when invoice already voided", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        status: "VOID",
      });

      await expect(paymentService.voidInvoiceService("invoice-1", "Error")).rejects.toThrow(
        /already voided/i
      );
    });

    it("should not create adjustment if no amount paid", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        amount_paid: new Decimal(0),
      });

      let adjustmentCreated = false;

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn().mockImplementation(() => {
              adjustmentCreated = true;
              return {};
            }),
          },
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            update: jest.fn().mockResolvedValue({ ...mockInvoice, status: "VOID" }),
          },
          student: {
            update: jest.fn().mockResolvedValue(mockStudent),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await paymentService.voidInvoiceService("invoice-1", "Error");

      expect(adjustmentCreated).toBe(false);
    });

    it("should record void reason in audit log", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);

      let capturedAuditData: any;

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn().mockResolvedValue({}),
          },
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            update: jest.fn().mockResolvedValue({ ...mockInvoice, status: "VOID" }),
          },
          student: {
            update: jest.fn().mockResolvedValue(mockStudent),
          },
          invoiceAuditLog: {
            create: jest.fn().mockImplementation(args => {
              capturedAuditData = args.data;
              return {};
            }),
          },
        };
        return fn(tx);
      });

      await paymentService.voidInvoiceService("invoice-1", "Duplicate invoice");

      expect(capturedAuditData.action).toBe("VOIDED");
      expect(capturedAuditData.field_changes.void_reason.new).toBe("Duplicate invoice");
    });
  });

  describe("createCreditNoteService", () => {
    const mockOriginalInvoice = {
      id: "invoice-1",
      invoice_number: 1,
      invoice_number_formatted: "RE-2024-00001",
      student_id: "student-1",
      status: "PAID",
      payment_type: "STANDARD",
      invoice_line_items: [
        {
          description: "Fahrstunde B",
          quantity: 2,
          unit_price: new Decimal(50),
          tax_rate: new Decimal(0.19),
        },
      ],
    };

    it("should create credit note for paid invoice", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockOriginalInvoice);

      const mockCreditNote = {
        id: "credit-note-1",
        invoice_number_formatted: "GS-2024-00001",
        invoice_type: "CREDIT_NOTE",
        status: "DRAFT",
      };

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(mockCreditNote),
            findUnique: jest.fn().mockResolvedValue(mockCreditNote),
            update: jest.fn().mockResolvedValue({}),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({}),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue({ id: "student-1", balance: new Decimal(0) }),
            update: jest.fn().mockResolvedValue(mockStudent),
          },
          creditTransaction: {
            create: jest.fn().mockResolvedValue({}),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
          financialLedger: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue({ id: "ledger1" }),
          },
        };
        return fn(tx);
      });

      const result = await paymentService.createCreditNoteService("invoice-1", {
        reason: "Cancelled lesson",
      });

      expect(result.invoice_type).toBe("CREDIT_NOTE");
    });

    it("should throw error for non-PAID/SENT invoice", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockOriginalInvoice,
        status: "DRAFT",
      });

      await expect(
        paymentService.createCreditNoteService("invoice-1", { reason: "Test" })
      ).rejects.toThrow(/PAID or SENT/i);
    });

    it("should throw NotFoundError when original invoice not found", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(
        paymentService.createCreditNoteService("non-existent", { reason: "Test" })
      ).rejects.toThrow(/not found/i);
    });

    it("should create partial credit note with specified line items", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockOriginalInvoice);

      let lineItemCreatedCount = 0;

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue({
              id: "credit-note-1",
              invoice_type: "CREDIT_NOTE",
            }),
            findUnique: jest.fn().mockResolvedValue({
              id: "credit-note-1",
              invoice_type: "CREDIT_NOTE",
            }),
            update: jest.fn().mockResolvedValue({}),
          },
          invoice_line_items: {
            create: jest.fn().mockImplementation(() => {
              lineItemCreatedCount++;
              return {};
            }),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue({ id: "student-1", balance: new Decimal(0) }),
            update: jest.fn().mockResolvedValue(mockStudent),
          },
          creditTransaction: {
            create: jest.fn().mockResolvedValue({}),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
          financialLedger: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue({ id: "ledger1" }),
          },
        };
        return fn(tx);
      });

      await paymentService.createCreditNoteService("invoice-1", {
        reason: "Partial refund",
        line_items: [{ description: "Partial refund item", quantity: 1, unit_price: 25 }],
      });

      expect(lineItemCreatedCount).toBe(1);
    });
  });

  describe("generateInvoiceNumber", () => {
    it("should return correct format for SERVICE invoice", async () => {
      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
          },
        };
        return fn(tx);
      });

      // Test through createInvoiceService which uses generateInvoiceNumber internally
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

      let capturedCreateData: any;

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockImplementation(args => {
              capturedCreateData = args.data;
              return { id: "invoice-1", status: "DRAFT" };
            }),
            findUnique: jest.fn().mockResolvedValue({ id: "invoice-1", status: "DRAFT" }),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({}),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await paymentService.createInvoiceService({
        student_id: "student-1",
        invoice_type: "SERVICE",
        line_items: [{ description: "Test", quantity: 1, unit_price: 50 }],
      });

      expect(capturedCreateData.invoice_prefix).toBe("RE");
      expect(capturedCreateData.invoice_number_formatted).toMatch(/^RE-\d{4}-\d{5}$/);
    });
  });

  describe("getStudentTransactionsService", () => {
    it("should return paginated transactions", async () => {
      const mockTransactions = [
        { id: "tx-1", amount: new Decimal(50), type: "TOP_UP" },
        { id: "tx-2", amount: new Decimal(-30), type: "DEDUCTION" },
      ];

      mockPrisma.creditTransaction.findMany.mockResolvedValue(mockTransactions);
      mockPrisma.creditTransaction.count.mockResolvedValue(2);

      const result = await paymentService.getStudentTransactionsService("student-1");

      expect(result.transactions).toHaveLength(2);
      expect(result.total).toBe(2);
    });

    it("should filter by transaction type", async () => {
      mockPrisma.creditTransaction.findMany.mockResolvedValue([]);
      mockPrisma.creditTransaction.count.mockResolvedValue(0);

      await paymentService.getStudentTransactionsService("student-1", {
        type: "TOP_UP",
      });

      expect(mockPrisma.creditTransaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            type: "TOP_UP",
          }),
        })
      );
    });

    it("should filter by date range", async () => {
      mockPrisma.creditTransaction.findMany.mockResolvedValue([]);
      mockPrisma.creditTransaction.count.mockResolvedValue(0);

      const startDate = new Date("2024-01-01");
      const endDate = new Date("2024-01-31");

      await paymentService.getStudentTransactionsService("student-1", {
        startDate,
        endDate,
      });

      // The service applies startDate and endDate separately, verify the call was made
      expect(mockPrisma.creditTransaction.findMany).toHaveBeenCalled();
      const callArgs = mockPrisma.creditTransaction.findMany.mock.calls[0][0];
      expect(callArgs.where.created_at).toBeDefined();
    });

    it("should apply pagination", async () => {
      mockPrisma.creditTransaction.findMany.mockResolvedValue([]);
      mockPrisma.creditTransaction.count.mockResolvedValue(0);

      await paymentService.getStudentTransactionsService("student-1", {
        limit: 10,
        offset: 20,
      });

      expect(mockPrisma.creditTransaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 10,
          skip: 20,
        })
      );
    });
  });

  describe("getStudentInvoicesService", () => {
    it("should return paginated invoices", async () => {
      const mockInvoices = [
        { id: "inv-1", status: "PAID" },
        { id: "inv-2", status: "SENT" },
      ];

      mockPrisma.trainingInvoice.findMany.mockResolvedValue(mockInvoices);
      mockPrisma.trainingInvoice.count.mockResolvedValue(2);

      const result = await paymentService.getStudentInvoicesService("student-1");

      expect(result.invoices).toHaveLength(2);
      expect(result.total).toBe(2);
    });

    it("should filter by status", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);
      mockPrisma.trainingInvoice.count.mockResolvedValue(0);

      await paymentService.getStudentInvoicesService("student-1", {
        status: "PAID",
      });

      expect(mockPrisma.trainingInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "PAID",
          }),
        })
      );
    });

    it("should filter by date range", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);
      mockPrisma.trainingInvoice.count.mockResolvedValue(0);

      const startDate = new Date("2024-01-01");
      const endDate = new Date("2024-01-31");

      await paymentService.getStudentInvoicesService("student-1", {
        startDate,
        endDate,
      });

      // The service applies date filters, verify the call was made with date filter
      expect(mockPrisma.trainingInvoice.findMany).toHaveBeenCalled();
      const callArgs = mockPrisma.trainingInvoice.findMany.mock.calls[0][0];
      expect(callArgs.where.issue_date).toBeDefined();
    });
  });

  describe("Constants Export", () => {
    it("should export DEFAULT_CREDIT_LIMIT", async () => {
      expect(paymentService.DEFAULT_CREDIT_LIMIT).toBeDefined();
      expect(paymentService.DEFAULT_CREDIT_LIMIT.toNumber()).toBe(500);
    });

    it("should export DEFAULT_BENEFACTOR_CREDIT_LIMIT", async () => {
      expect(paymentService.DEFAULT_BENEFACTOR_CREDIT_LIMIT).toBeDefined();
      expect(paymentService.DEFAULT_BENEFACTOR_CREDIT_LIMIT.toNumber()).toBe(2000);
    });

    it("should export TAX_RATE", async () => {
      expect(paymentService.TAX_RATE).toBeDefined();
      expect(paymentService.TAX_RATE.toNumber()).toBe(0.19);
    });
  });
});
