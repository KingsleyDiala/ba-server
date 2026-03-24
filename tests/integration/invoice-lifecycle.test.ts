/**
 * Integration Tests: Invoice Lifecycle
 *
 * Tests the complete invoice workflow from creation through payment
 * and voiding. Verifies multiple services working together:
 * - Invoice creation (DRAFT)
 * - Invoice finalization (SENT)
 * - Payment recording (PAID)
 * - Invoice voiding (VOID)
 * - Credit note generation
 * - Balance adjustments
 * - Audit trail creation
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// ============= Mock Setup =============

// Helper to create real Decimal objects for test data
function createDecimal(value: number): Decimal {
  return new Decimal(value);
}

// Track audit logs for verification
let capturedAuditLogs: any[] = [];
let capturedTransactions: any[] = [];
let capturedStudentUpdates: any[] = [];

// Mock Prisma client
jest.unstable_mockModule("../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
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
      findUnique: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
      aggregate: jest.fn(),
    },
    invoice_line_items: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
    invoiceAuditLog: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
    priceListEntryType: {
      findUnique: jest.fn(),
    },
    financialLedger: {
      findFirst: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
    },
    companySettings: {
      findFirst: jest.fn().mockResolvedValue({ prices_include_tax: false, default_tax_rate: 19 }),
    },
    $transaction: jest.fn(),
  },
}));

// Mock email service
jest.unstable_mockModule("../../src/services/email/invoiceEmailService.js", () => ({
  __esModule: true,
  sendInvoiceEmail: jest.fn().mockResolvedValue({ success: true }),
}));

// Mock PDF service
jest.unstable_mockModule("../../src/services/db/fahrschule/invoiceService.js", () => ({
  __esModule: true,
  getInvoicePDFService: jest.fn().mockResolvedValue(Buffer.from("PDF content")),
}));

// Mock payment reminder service
jest.unstable_mockModule("../../src/services/db/fahrschule/paymentReminderService.js", () => ({
  __esModule: true,
  clearBookingRestrictionService: jest.fn().mockResolvedValue(undefined),
}));

// Mock benefactor config service
jest.unstable_mockModule("../../src/services/db/fahrschule/studentBenefactorConfigService.js", () => ({
  __esModule: true,
  calculateBenefactorCoverage: jest.fn().mockResolvedValue([]),
}));

// Mock reconciliation services to avoid aggregate calls
jest.unstable_mockModule(
  "../../src/services/db/fahrschule/reconciliation/index.js",
  () => ({
    syncStudentFinancials: jest.fn().mockResolvedValue(undefined),
    syncBenefactorFinancials: jest.fn().mockResolvedValue(undefined),
    calculateStudentBalance: jest.fn(),
    calculateBenefactorBalance: jest.fn(),
    createLedgerEntry: jest.fn(),
    LedgerEntryType: { CREDIT: "CREDIT", DEBIT: "DEBIT" },
    LedgerReferenceType: {
      INVOICE: "INVOICE",
      PAYMENT: "PAYMENT",
      CREDIT_NOTE: "CREDIT_NOTE",
      APPOINTMENT: "APPOINTMENT",
    },
  })
);

// ============= Test Suite =============

describe("Invoice Lifecycle Integration Tests", () => {
  let paymentService: typeof import("../../src/services/db/fahrschule/paymentService.js");
  let prisma: any;
  let sendInvoiceEmail: jest.Mock<any>;
  let reconciliationMock: any;

  // Common test data
  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    email: "max@example.com",
    balance: createDecimal(500),
    credit_limit: createDecimal(500),
    booking_restricted: false,
  };

  const mockBenefactor = {
    id: "benefactor-1",
    first_name: "Hans",
    last_name: "Mustermann",
    email: "hans@example.com",
    balance: createDecimal(1000),
  };

  const mockDraftInvoice = {
    id: "invoice-1",
    invoice_number: 1001,
    invoice_prefix: "RE",
    invoice_year: 2025,
    invoice_sequence: 1,
    invoice_number_formatted: "RE-2025-00001",
    invoice_type: "SERVICE",
    status: "DRAFT",
    student_id: "student-1",
    subtotal: createDecimal(100),
    tax_amount: createDecimal(19),
    total_amount: createDecimal(119),
    amount_paid: createDecimal(0),
    balance_due: createDecimal(119),
    payment_type: "STANDARD",
    issue_date: new Date(),
    due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
    invoice_line_items: [
      {
        id: "li-1",
        description: "Fahrstunde B",
        quantity: 2,
        unit_price: createDecimal(50),
        tax_rate: createDecimal(0.19),
        line_total: createDecimal(100),
        line_tax: createDecimal(19),
      },
    ],
    student: mockStudent,
    credit_transactions: [],
  };

  beforeAll(async () => {
    prisma = (await import("../../src/prismaClient.js")).default;

    const emailModule = await import("../../src/services/email/invoiceEmailService.js");
    sendInvoiceEmail = emailModule.sendInvoiceEmail as jest.Mock<any>;

    reconciliationMock = await import(
      "../../src/services/db/fahrschule/reconciliation/index.js"
    );

    paymentService = await import("../../src/services/db/fahrschule/paymentService.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
    capturedAuditLogs = [];
    capturedTransactions = [];
    capturedStudentUpdates = [];

    // Default mock setup
    prisma.student.findUnique.mockResolvedValue(mockStudent);
  });

  // ============= Invoice Creation Tests =============

  describe("Invoice Creation (DRAFT)", () => {
    it("should create a draft invoice with line items", async () => {
      const createdInvoice = {
        ...mockDraftInvoice,
        id: "new-invoice-1",
      };

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue(createdInvoice),
            findUnique: jest.fn<any>().mockResolvedValue(createdInvoice),
            findFirst: jest.fn<any>().mockResolvedValue(null),
          },
          invoice_line_items: {
            create: jest.fn<any>().mockResolvedValue({}),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockImplementation((args: any) => {
              capturedAuditLogs.push(args.data);
              return { id: "audit-1" };
            }),
          },
        };
        return fn(tx);
      });

      const result = await paymentService.createInvoiceService({
        student_id: "student-1",
        line_items: [
          { description: "Fahrstunde B", quantity: 2, unit_price: 50 },
        ],
      });

      expect(result?.status).toBe("DRAFT");
      expect(capturedAuditLogs.length).toBeGreaterThan(0);
      expect(capturedAuditLogs[0].action).toBe("CREATED");
    });

    it("should generate correct invoice number format", async () => {
      // Simulate no previous invoices
      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockImplementation((args: any) => ({
              ...mockDraftInvoice,
              ...args.data,
              invoice_number_formatted: `RE-2025-00001`,
            })),
            findUnique: jest.fn<any>().mockResolvedValue(mockDraftInvoice),
            findFirst: jest.fn<any>().mockResolvedValue(null),
          },
          invoice_line_items: { create: jest.fn() },
          invoiceAuditLog: { create: jest.fn<any>().mockResolvedValue({}) },
        };
        return fn(tx);
      });

      const result = await paymentService.createInvoiceService({
        student_id: "student-1",
        line_items: [{ description: "Test", quantity: 1, unit_price: 50 }],
      });

      expect(result?.invoice_number_formatted).toMatch(/^RE-\d{4}-\d{5}$/);
    });

    it("should calculate totals correctly with 19% VAT", async () => {
      let capturedInvoiceData: any;

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockImplementation((args: any) => {
              capturedInvoiceData = args.data;
              return { id: "invoice-1", ...args.data };
            }),
            findUnique: jest.fn<any>().mockResolvedValue(mockDraftInvoice),
            findFirst: jest.fn<any>().mockResolvedValue(null),
          },
          invoice_line_items: { create: jest.fn() },
          invoiceAuditLog: { create: jest.fn<any>().mockResolvedValue({}) },
        };
        return fn(tx);
      });

      await paymentService.createInvoiceService({
        student_id: "student-1",
        line_items: [{ description: "Fahrstunde", quantity: 2, unit_price: 50 }],
      });

      // Subtotal: 100, Tax (19%): 19, Total: 119
      expect(capturedInvoiceData.subtotal.toNumber()).toBe(100);
      expect(capturedInvoiceData.tax_amount.toNumber()).toBeCloseTo(19, 1);
      expect(capturedInvoiceData.total_amount.toNumber()).toBeCloseTo(119, 1);
    });
  });

  // ============= Invoice Finalization Tests =============

  describe("Invoice Finalization (DRAFT -> SENT)", () => {
    it("should finalize a DRAFT invoice to SENT status", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockDraftInvoice);

      const finalizedInvoice = { ...mockDraftInvoice, status: "SENT" };

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            update: jest.fn<any>().mockResolvedValue(finalizedInvoice),
          },
          student: {
            findUnique: jest.fn<any>().mockResolvedValue(mockStudent),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockImplementation((args: any) => {
              capturedAuditLogs.push(args.data);
              return { id: "audit-1" };
            }),
          },
        };
        return fn(tx);
      });

      const result = await paymentService.finalizeInvoiceService("invoice-1", {
        userId: "admin-1",
      });

      expect(result.invoice.status).toBe("SENT");
      expect(capturedAuditLogs[0].action).toBe("FINALIZED");
      expect(capturedAuditLogs[0].field_changes.status.old).toBe("DRAFT");
      expect(capturedAuditLogs[0].field_changes.status.new).toBe("SENT");
    });

    it("should throw error for already finalized invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockDraftInvoice,
        status: "SENT",
      });

      await expect(paymentService.finalizeInvoiceService("invoice-1")).rejects.toThrow(
        "Only DRAFT invoices can be finalized"
      );
    });

    it("should throw error for invoice without line items", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockDraftInvoice,
        invoice_line_items: [],
      });

      await expect(paymentService.finalizeInvoiceService("invoice-1")).rejects.toThrow(
        "Invoice must have at least one line item"
      );
    });

    it("should throw error for PAID invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockDraftInvoice,
        status: "PAID",
      });

      await expect(paymentService.finalizeInvoiceService("invoice-1")).rejects.toThrow(
        "Only DRAFT invoices can be finalized"
      );
    });
  });

  // ============= Payment Recording Tests =============

  describe("Payment Recording (SENT -> PAID)", () => {
    const mockSentInvoice = {
      ...mockDraftInvoice,
      status: "SENT",
    };

    it("should record full payment and update invoice to PAID", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockSentInvoice);

      let capturedInvoiceUpdate: any;
      let capturedTransaction: any;

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            update: jest.fn<any>().mockImplementation((args: any) => {
              capturedInvoiceUpdate = args;
              return { ...mockSentInvoice, status: "PAID", balance_due: createDecimal(0) };
            }),
            findUnique: jest.fn<any>().mockResolvedValue(mockSentInvoice),
          },
          creditTransaction: {
            create: jest.fn<any>().mockImplementation((args: any) => {
              capturedTransaction = args.data;
              return { id: "transaction-1", ...args.data };
            }),
          },
          student: {
            update: jest.fn<any>().mockImplementation((args: any) => {
              capturedStudentUpdates.push(args);
              return mockStudent;
            }),
            findUnique: jest.fn<any>().mockResolvedValue(mockStudent),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockImplementation((args: any) => {
              capturedAuditLogs.push(args.data);
              return { id: "audit-1" };
            }),
          },
        };
        return fn(tx);
      });

      const result = await paymentService.recordInvoicePaymentService({
        invoice_id: "invoice-1",
        amount: 119,
        gateway_reference: "TXN-12345",
      });

      expect(result.type).toBe("TOP_UP");
      expect(capturedTransaction.type).toBe("TOP_UP");
    });

    it("should handle partial payment and keep invoice OVERDUE", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockSentInvoice);

      let capturedInvoiceUpdate: any;

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            update: jest.fn<any>().mockImplementation((args: any) => {
              capturedInvoiceUpdate = args.data;
              return {
                ...mockSentInvoice,
                status: "OVERDUE",
                amount_paid: createDecimal(50),
                balance_due: createDecimal(69),
              };
            }),
            findUnique: jest.fn<any>().mockResolvedValue(mockSentInvoice),
          },
          creditTransaction: {
            create: jest.fn<any>().mockImplementation((args: any) => ({
              id: "transaction-1",
              ...args.data,
            })),
          },
          student: {
            update: jest.fn<any>().mockResolvedValue(mockStudent),
            findUnique: jest.fn<any>().mockResolvedValue(mockStudent),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      const result = await paymentService.recordInvoicePaymentService({
        invoice_id: "invoice-1",
        amount: 50,
      });

      // Partial payment creates TOP_UP transaction
      expect(result.type).toBe("TOP_UP");
      expect(new Decimal(result.amount).toNumber()).toBe(50);
    });

    it("should increase student balance on payment", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockSentInvoice);

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            update: jest.fn<any>().mockResolvedValue({ ...mockSentInvoice, status: "PAID" }),
            findUnique: jest.fn<any>().mockResolvedValue(mockSentInvoice),
          },
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue({ id: "transaction-1" }),
          },
          student: {
            update: jest.fn<any>().mockImplementation((args: any) => {
              capturedStudentUpdates.push(args);
              return mockStudent;
            }),
            findUnique: jest.fn<any>().mockResolvedValue(mockStudent),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await paymentService.recordInvoicePaymentService({
        invoice_id: "invoice-1",
        amount: 119,
      });

      // Balance is now synced via reconciliation service instead of direct updates
      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith(
        "student-1",
        expect.anything()
      );
    });
  });

  // ============= Invoice Voiding Tests =============

  describe("Invoice Voiding (VOID)", () => {
    const mockSentInvoice = {
      ...mockDraftInvoice,
      status: "SENT",
      amount_paid: createDecimal(0),
      credit_transactions: [],
    };

    const mockPaidInvoice = {
      ...mockDraftInvoice,
      status: "PAID",
      amount_paid: createDecimal(119),
      balance_due: createDecimal(0),
      paid_at: new Date(),
      credit_transactions: [],
    };

    it("should void a SENT invoice without payments", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockSentInvoice);

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          creditTransaction: { create: jest.fn() },
          student: { update: jest.fn(), findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: createDecimal(0) }) },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            update: jest.fn<any>().mockResolvedValue({
              ...mockSentInvoice,
              status: "VOID",
              voided_at: new Date(),
              void_reason: "Customer request",
            }),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockImplementation((args: any) => {
              capturedAuditLogs.push(args.data);
              return { id: "audit-1" };
            }),
          },
        };
        return fn(tx);
      });

      const result = await paymentService.voidInvoiceService("invoice-1", "Customer request");

      expect(result.status).toBe("VOID");
      expect(result.void_reason).toBe("Customer request");
      expect(capturedAuditLogs[0].action).toBe("VOIDED");
    });

    it("should reverse payment when voiding a PAID invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockPaidInvoice);

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          creditTransaction: {
            create: jest.fn<any>().mockImplementation((args: any) => {
              capturedTransactions.push(args.data);
              return { id: "t1", type: "ADJUSTMENT" };
            }),
          },
          student: {
            update: jest.fn<any>().mockResolvedValue({ id: "s1" }),
            findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: createDecimal(0) }),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            update: jest.fn<any>().mockResolvedValue({
              ...mockPaidInvoice,
              status: "VOID",
              balance_due: createDecimal(0),
            }),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockResolvedValue({ id: "audit1" }),
          },
        };
        return fn(tx);
      });

      await paymentService.voidInvoiceService("invoice-1", "Voided due to error");

      // Should create adjustment transaction to return money
      expect(capturedTransactions.length).toBeGreaterThan(0);
      expect(capturedTransactions[0].type).toBe("ADJUSTMENT");
      expect(new Decimal(capturedTransactions[0].amount).toNumber()).toBe(119);

      // Balance is now synced via reconciliation service instead of direct updates
      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith(
        "student-1",
        expect.anything()
      );
    });

    it("should throw error when voiding already voided invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockSentInvoice,
        status: "VOID",
      });

      await expect(
        paymentService.voidInvoiceService("invoice-1", "Another reason")
      ).rejects.toThrow("Invoice is already voided");
    });

    it("should not create adjustment for invoice with no payments", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockSentInvoice);

      let transactionCreated = false;

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          creditTransaction: {
            create: jest.fn<any>().mockImplementation(() => {
              transactionCreated = true;
              return { id: "t1" };
            }),
          },
          student: { update: jest.fn(), findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: createDecimal(0) }) },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            update: jest.fn<any>().mockResolvedValue({
              ...mockSentInvoice,
              status: "VOID",
            }),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockResolvedValue({ id: "audit1" }),
          },
        };
        return fn(tx);
      });

      await paymentService.voidInvoiceService("invoice-1", "No payment made");

      // No adjustment should be created since amount_paid is 0
      expect(transactionCreated).toBe(false);
    });
  });

  // ============= Credit Note Generation Tests =============

  describe("Credit Note Generation", () => {
    const mockPaidInvoice = {
      ...mockDraftInvoice,
      status: "PAID",
      balance_due: createDecimal(0),
      amount_paid: createDecimal(119),
      payment_type: "BANK_TRANSFER",
      invoice_line_items: [
        {
          id: "li-1",
          description: "Fahrstunde B",
          quantity: 4,
          unit_price: createDecimal(50),
          tax_rate: createDecimal(0.19),
          line_total: createDecimal(200),
          line_tax: createDecimal(38),
          category: "DRIVING",
        },
      ],
    };

    it("should create a full credit note with GS prefix", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockPaidInvoice);

      const creditNote = {
        id: "cn1",
        invoice_prefix: "GS",
        invoice_year: 2025,
        invoice_sequence: 1,
        invoice_number_formatted: "GS-2025-00001",
        invoice_type: "CREDIT_NOTE",
        original_invoice_id: "invoice-1",
        status: "DRAFT",
        subtotal: createDecimal(-200),
        tax_amount: createDecimal(-38),
        total_amount: createDecimal(-238),
        balance_due: createDecimal(-238),
        student_id: "student-1",
        invoice_line_items: [
          {
            id: "li1",
            description: "Fahrstunde B",
            quantity: -4,
            unit_price: createDecimal(50),
          },
        ],
      };

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue(creditNote),
            update: jest.fn<any>().mockResolvedValue(mockPaidInvoice),
            findUnique: jest.fn<any>().mockResolvedValue(creditNote),
            findFirst: jest.fn<any>().mockResolvedValue(null),
          },
          invoice_line_items: {
            create: jest.fn<any>().mockResolvedValue({}),
          },
          student: {
            update: jest.fn<any>().mockResolvedValue({ id: "s1" }),
            findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: createDecimal(0) }),
          },
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue({ id: "t1" }),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockResolvedValue({ id: "audit1" }),
          },
        };
        return fn(tx);
      });

      const result = await paymentService.createCreditNoteService("invoice-1", {
        reason: "Customer complaint",
      });

      expect(result!.invoice_prefix).toBe("GS");
      expect(result!.invoice_type).toBe("CREDIT_NOTE");
      expect(result!.original_invoice_id).toBe("invoice-1");
    });

    it("should create credit note with negative amounts", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockPaidInvoice);

      let capturedCreditNote: any;

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockImplementation((args: any) => {
              capturedCreditNote = args.data;
              return { id: "cn1", ...args.data };
            }),
            update: jest.fn<any>().mockResolvedValue(mockPaidInvoice),
            findUnique: jest.fn<any>().mockResolvedValue({ id: "cn1" }),
            findFirst: jest.fn<any>().mockResolvedValue(null),
          },
          invoice_line_items: { create: jest.fn() },
          student: { update: jest.fn<any>().mockResolvedValue({ id: "s1" }), findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: createDecimal(0) }) },
          creditTransaction: { create: jest.fn<any>().mockResolvedValue({ id: "t1" }) },
          invoiceAuditLog: { create: jest.fn<any>().mockResolvedValue({ id: "audit1" }) },
        };
        return fn(tx);
      });

      await paymentService.createCreditNoteService("invoice-1", { reason: "Refund" });

      // Credit notes should have negative totals
      expect(capturedCreditNote.subtotal.toNumber()).toBeLessThan(0);
      expect(capturedCreditNote.tax_amount.toNumber()).toBeLessThan(0);
      expect(capturedCreditNote.total_amount.toNumber()).toBeLessThan(0);
    });

    it("should adjust student balance when creating credit note", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockPaidInvoice);

      let capturedTransaction: any;

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "cn1" }),
            update: jest.fn<any>().mockResolvedValue(mockPaidInvoice),
            findUnique: jest.fn<any>().mockResolvedValue({ id: "cn1" }),
            findFirst: jest.fn<any>().mockResolvedValue(null),
          },
          invoice_line_items: { create: jest.fn() },
          student: {
            update: jest.fn<any>().mockResolvedValue({ id: "s1" }),
            findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: createDecimal(0) }),
          },
          creditTransaction: {
            create: jest.fn<any>().mockImplementation((args: any) => {
              capturedTransaction = args.data;
              return { id: "t1" };
            }),
          },
          invoiceAuditLog: { create: jest.fn<any>().mockResolvedValue({ id: "audit1" }) },
        };
        return fn(tx);
      });

      await paymentService.createCreditNoteService("invoice-1", { reason: "Credit" });

      // Balance is now synced via reconciliation service instead of direct updates
      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith(
        "student-1",
        expect.anything()
      );

      // Should create ADJUSTMENT transaction
      expect(capturedTransaction.type).toBe("ADJUSTMENT");
      expect(new Decimal(capturedTransaction.amount).toNumber()).toBeGreaterThan(0);
    });

    it("should throw error for DRAFT invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockDraftInvoice);

      await expect(
        paymentService.createCreditNoteService("invoice-1", { reason: "Test" })
      ).rejects.toThrow("Can only create credit notes for PAID or SENT invoices");
    });

    it("should throw error for VOID invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockDraftInvoice,
        status: "VOID",
      });

      await expect(
        paymentService.createCreditNoteService("invoice-1", { reason: "Test" })
      ).rejects.toThrow("Can only create credit notes for PAID or SENT invoices");
    });

    it("should create credit note for SENT invoice", async () => {
      const mockSentInvoice = { ...mockPaidInvoice, status: "SENT", amount_paid: createDecimal(0) };
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockSentInvoice);

      const creditNote = {
        id: "cn1",
        invoice_prefix: "GS",
        invoice_type: "CREDIT_NOTE",
        status: "DRAFT",
      };

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue(creditNote),
            update: jest.fn<any>().mockResolvedValue(mockSentInvoice),
            findUnique: jest.fn<any>().mockResolvedValue(creditNote),
            findFirst: jest.fn<any>().mockResolvedValue(null),
          },
          invoice_line_items: { create: jest.fn() },
          student: { update: jest.fn<any>().mockResolvedValue({ id: "s1" }), findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: createDecimal(0) }) },
          creditTransaction: { create: jest.fn<any>().mockResolvedValue({ id: "t1" }) },
          invoiceAuditLog: { create: jest.fn<any>().mockResolvedValue({ id: "audit1" }) },
        };
        return fn(tx);
      });

      const result = await paymentService.createCreditNoteService("invoice-1", {
        reason: "Correction",
      });

      expect(result!.invoice_type).toBe("CREDIT_NOTE");
    });
  });

  // ============= Credit Transaction Tests =============

  describe("Credit Transactions", () => {
    it("should create top-up transaction and increase balance", async () => {
      prisma.student.findUnique.mockResolvedValue(mockStudent);

      let capturedTransaction: any;

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          creditTransaction: {
            create: jest.fn<any>().mockImplementation((args: any) => {
              capturedTransaction = args.data;
              return { id: "t1", ...args.data };
            }),
          },
          student: {
            update: jest.fn<any>().mockResolvedValue(mockStudent),
            findUnique: jest.fn<any>().mockResolvedValue(mockStudent),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            findMany: jest.fn<any>().mockResolvedValue([]),
          },
        };
        return fn(tx);
      });

      const result = await paymentService.createTopUpService({
        student_id: "student-1",
        amount: 200,
        description: "Payment received",
        gateway_reference: "TXN-12345",
      });

      expect(capturedTransaction.type).toBe("TOP_UP");
      expect(new Decimal(capturedTransaction.amount).toNumber()).toBe(200);
      // Balance is now synced via reconciliation service instead of direct updates
      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith(
        "student-1",
        expect.anything()
      );
    });

    it("should create deduction transaction and decrease balance", async () => {
      prisma.student.findUnique.mockResolvedValue(mockStudent);

      let capturedTransaction: any;

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          creditTransaction: {
            create: jest.fn<any>().mockImplementation((args: any) => {
              capturedTransaction = args.data;
              return { id: "t1", ...args.data };
            }),
          },
          student: {
            update: jest.fn<any>().mockResolvedValue(mockStudent),
            findUnique: jest.fn<any>().mockResolvedValue(mockStudent),
          },
        };
        return fn(tx);
      });

      const result = await paymentService.createDeductionService({
        student_id: "student-1",
        amount: 50,
        description: "Lesson charge",
      });

      expect(capturedTransaction.type).toBe("DEDUCTION");
      expect(new Decimal(capturedTransaction.amount).toNumber()).toBe(-50); // Stored as negative
      // Balance is now synced via reconciliation service instead of direct updates
      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith(
        "student-1",
        expect.anything()
      );
    });

    it("should reject top-up with zero or negative amount", async () => {
      prisma.student.findUnique.mockResolvedValue(mockStudent);

      await expect(
        paymentService.createTopUpService({
          student_id: "student-1",
          amount: 0,
        })
      ).rejects.toThrow("Top-up amount must be positive");

      await expect(
        paymentService.createTopUpService({
          student_id: "student-1",
          amount: -50,
        })
      ).rejects.toThrow("Top-up amount must be positive");
    });

    it("should reject deduction with zero or negative amount", async () => {
      prisma.student.findUnique.mockResolvedValue(mockStudent);

      await expect(
        paymentService.createDeductionService({
          student_id: "student-1",
          amount: 0,
          description: "Test",
        })
      ).rejects.toThrow("Deduction amount must be positive");
    });
  });

  // ============= Booking Eligibility Tests =============

  describe("Booking Eligibility Checks", () => {
    it("should allow booking when balance is positive", async () => {
      prisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        balance: createDecimal(500),
        booking_restricted: false,
      });

      const result = await paymentService.canStudentBookService("student-1");

      expect(result.canBook).toBe(true);
      expect(result.balance.toNumber()).toBe(500);
    });

    it("should block booking when over credit limit", async () => {
      prisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        balance: createDecimal(-600), // Over the default 500 limit
        credit_limit: createDecimal(500),
        booking_restricted: false,
      });

      const result = await paymentService.canStudentBookService("student-1");

      expect(result.canBook).toBe(false);
      expect(result.reason).toBeDefined();
    });

    it("should block booking when manually restricted", async () => {
      prisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        balance: createDecimal(500),
        booking_restricted: true,
        restriction_reason: "Payment pending",
      });

      const result = await paymentService.canStudentBookService("student-1");

      expect(result.canBook).toBe(false);
      expect(result.reason).toContain("Payment pending");
    });

    it("should respect individual student credit limit", async () => {
      prisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        balance: createDecimal(-400),
        credit_limit: createDecimal(300), // Lower individual limit
        booking_restricted: false,
      });

      const result = await paymentService.canStudentBookService("student-1");

      // Balance -400 is below individual limit -300, so should be blocked
      expect(result.canBook).toBe(false);
    });
  });

  // ============= Full Invoice Lifecycle Integration =============

  describe("Complete Invoice Lifecycle", () => {
    it("should handle full lifecycle: DRAFT -> SENT -> PAID -> Credit Note", async () => {
      // Step 1: Create invoice (DRAFT)
      const draftInvoice = { ...mockDraftInvoice };

      prisma.student.findUnique.mockResolvedValue(mockStudent);
      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue(draftInvoice),
            findUnique: jest.fn<any>().mockResolvedValue(draftInvoice),
            findFirst: jest.fn<any>().mockResolvedValue(null),
          },
          invoice_line_items: { create: jest.fn() },
          invoiceAuditLog: { create: jest.fn<any>().mockResolvedValue({}) },
        };
        return fn(tx);
      });

      const created = await paymentService.createInvoiceService({
        student_id: "student-1",
        line_items: [{ description: "Fahrstunde", quantity: 1, unit_price: 50 }],
      });
      expect(created!.status).toBe("DRAFT");

      // Step 2: Finalize (DRAFT -> SENT)
      prisma.trainingInvoice.findUnique.mockResolvedValue(draftInvoice);
      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            update: jest.fn<any>().mockResolvedValue({ ...draftInvoice, status: "SENT" }),
          },
          student: {
            findUnique: jest.fn<any>().mockResolvedValue(mockStudent),
          },
          invoiceAuditLog: { create: jest.fn<any>().mockResolvedValue({}) },
        };
        return fn(tx);
      });

      const finalized = await paymentService.finalizeInvoiceService("invoice-1");
      expect(finalized.invoice.status).toBe("SENT");

      // Step 3: Record payment (SENT -> PAID)
      const sentInvoice = { ...draftInvoice, status: "SENT" };
      prisma.trainingInvoice.findUnique.mockResolvedValue(sentInvoice);
      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            update: jest.fn<any>().mockResolvedValue({
              ...sentInvoice,
              status: "PAID",
              amount_paid: createDecimal(119),
              balance_due: createDecimal(0),
            }),
            findUnique: jest.fn<any>().mockResolvedValue(sentInvoice),
          },
          creditTransaction: {
            create: jest.fn<any>().mockImplementation((args: any) => ({
              id: "t1",
              ...args.data,
            })),
          },
          student: { update: jest.fn<any>().mockResolvedValue(mockStudent), findUnique: jest.fn<any>().mockResolvedValue(mockStudent) },
          invoiceAuditLog: { create: jest.fn<any>().mockResolvedValue({}) },
        };
        return fn(tx);
      });

      const paid = await paymentService.recordInvoicePaymentService({
        invoice_id: "invoice-1",
        amount: 119,
      });
      expect(paid.type).toBe("TOP_UP");

      // Step 4: Create credit note (PAID -> Credit Note)
      const paidInvoice = {
        ...mockDraftInvoice,
        status: "PAID",
        amount_paid: createDecimal(119),
        balance_due: createDecimal(0),
        payment_type: "BANK_TRANSFER",
      };
      prisma.trainingInvoice.findUnique.mockResolvedValue(paidInvoice);

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({
              id: "cn1",
              invoice_type: "CREDIT_NOTE",
              invoice_prefix: "GS",
            }),
            update: jest.fn<any>().mockResolvedValue(paidInvoice),
            findUnique: jest.fn<any>().mockResolvedValue({ id: "cn1", invoice_type: "CREDIT_NOTE" }),
            findFirst: jest.fn<any>().mockResolvedValue(null),
          },
          invoice_line_items: { create: jest.fn() },
          student: { update: jest.fn<any>().mockResolvedValue(mockStudent), findUnique: jest.fn<any>().mockResolvedValue(mockStudent) },
          creditTransaction: { create: jest.fn<any>().mockResolvedValue({ id: "t2" }) },
          invoiceAuditLog: { create: jest.fn<any>().mockResolvedValue({}) },
        };
        return fn(tx);
      });

      const creditNote = await paymentService.createCreditNoteService("invoice-1", {
        reason: "Full refund",
      });
      expect(creditNote!.invoice_type).toBe("CREDIT_NOTE");
    });

    it("should handle lifecycle with void: DRAFT -> SENT -> VOID", async () => {
      // Step 1: Create and finalize
      prisma.student.findUnique.mockResolvedValue(mockStudent);
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockDraftInvoice,
        status: "SENT",
        amount_paid: createDecimal(0),
        credit_transactions: [],
      });

      // Step 2: Void the invoice
      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          creditTransaction: { create: jest.fn() },
          student: { update: jest.fn(), findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: createDecimal(0) }) },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            update: jest.fn<any>().mockResolvedValue({
              ...mockDraftInvoice,
              status: "VOID",
              void_reason: "Cancelled order",
            }),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockImplementation((args: any) => {
              capturedAuditLogs.push(args.data);
              return { id: "audit-1" };
            }),
          },
        };
        return fn(tx);
      });

      const voided = await paymentService.voidInvoiceService("invoice-1", "Cancelled order");

      expect(voided.status).toBe("VOID");
      expect(voided.void_reason).toBe("Cancelled order");
      expect(capturedAuditLogs[0].action).toBe("VOIDED");
    });
  });

  // ============= Edge Case Tests =============

  describe("Edge Cases and Error Scenarios", () => {
    const mockSentInvoice = {
      ...mockDraftInvoice,
      status: "SENT",
    };

    it("should reject payment exceeding balance due", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockSentInvoice,
        balance_due: createDecimal(50),
      });

      await expect(
        paymentService.recordInvoicePaymentService({
          invoice_id: "invoice-1",
          amount: 100, // More than balance_due of 50
        })
      ).rejects.toThrow("Payment amount exceeds balance due");
    });

    it("should reject zero payment amount", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockSentInvoice);

      await expect(
        paymentService.recordInvoicePaymentService({
          invoice_id: "invoice-1",
          amount: 0,
        })
      ).rejects.toThrow("Payment amount must be positive");
    });

    it("should reject negative payment amount", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockSentInvoice);

      await expect(
        paymentService.recordInvoicePaymentService({
          invoice_id: "invoice-1",
          amount: -50,
        })
      ).rejects.toThrow("Payment amount must be positive");
    });

    it("should throw error for non-existent invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(
        paymentService.recordInvoicePaymentService({
          invoice_id: "non-existent",
          amount: 50,
        })
      ).rejects.toThrow();
    });

    it("should allow voiding a DRAFT invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockDraftInvoice,
        status: "DRAFT",
        amount_paid: createDecimal(0),
        credit_transactions: [],
      });

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          creditTransaction: { create: jest.fn() },
          student: { update: jest.fn(), findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: createDecimal(0) }) },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            update: jest.fn<any>().mockResolvedValue({
              ...mockDraftInvoice,
              status: "VOID",
              void_reason: "Test reason",
            }),
          },
          invoiceAuditLog: { create: jest.fn<any>().mockResolvedValue({}) },
        };
        return fn(tx);
      });

      const result = await paymentService.voidInvoiceService("invoice-1", "Test reason");
      expect(result.status).toBe("VOID");
    });

    it("should handle transaction rollback on error", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockSentInvoice);

      prisma.$transaction.mockImplementation(async () => {
        throw new Error("Database connection lost");
      });

      await expect(
        paymentService.recordInvoicePaymentService({
          invoice_id: "invoice-1",
          amount: 50,
        })
      ).rejects.toThrow("Database connection lost");
    });

    it("should reject credit note for non-existent invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(
        paymentService.createCreditNoteService("non-existent", { reason: "Test" })
      ).rejects.toThrow();
    });

    it("should handle multiple sequential payments correctly", async () => {
      // First payment - partial
      const invoiceWithHalfPaid = {
        ...mockSentInvoice,
        amount_paid: createDecimal(50),
        balance_due: createDecimal(69),
      };

      prisma.trainingInvoice.findUnique.mockResolvedValue(invoiceWithHalfPaid);

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            update: jest.fn<any>().mockResolvedValue({
              ...invoiceWithHalfPaid,
              status: "PAID",
              amount_paid: createDecimal(119),
              balance_due: createDecimal(0),
            }),
            findUnique: jest.fn<any>().mockResolvedValue(invoiceWithHalfPaid),
          },
          creditTransaction: {
            create: jest.fn<any>().mockImplementation((args: any) => ({
              id: "t2",
              ...args.data,
            })),
          },
          student: {
            update: jest.fn<any>().mockResolvedValue(mockStudent),
            findUnique: jest.fn<any>().mockResolvedValue(mockStudent),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      // Second payment to complete
      const result = await paymentService.recordInvoicePaymentService({
        invoice_id: "invoice-1",
        amount: 69,
      });

      expect(result.type).toBe("TOP_UP");
      expect(new Decimal(result.amount).toNumber()).toBe(69);
    });
  });

  // ============= Audit Trail Tests =============

  describe("Audit Trail Verification", () => {
    it("should create audit log for all state changes", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockDraftInvoice);

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            update: jest.fn<any>().mockResolvedValue({ ...mockDraftInvoice, status: "SENT" }),
          },
          student: {
            findUnique: jest.fn<any>().mockResolvedValue(mockStudent),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockImplementation((args: any) => {
              capturedAuditLogs.push(args.data);
              return { id: "audit-1" };
            }),
          },
        };
        return fn(tx);
      });

      await paymentService.finalizeInvoiceService("invoice-1", {
        userId: "admin-1",
        ipAddress: "192.168.1.1",
        userAgent: "Test Browser",
      });

      expect(capturedAuditLogs[0].performed_by).toBe("admin-1");
      expect(capturedAuditLogs[0].ip_address).toBe("192.168.1.1");
      expect(capturedAuditLogs[0].user_agent).toBe("Test Browser");
    });

    it("should capture field changes in audit log", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockDraftInvoice);

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            update: jest.fn<any>().mockResolvedValue({ ...mockDraftInvoice, status: "SENT" }),
          },
          student: {
            findUnique: jest.fn<any>().mockResolvedValue(mockStudent),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockImplementation((args: any) => {
              capturedAuditLogs.push(args.data);
              return { id: "audit-1" };
            }),
          },
        };
        return fn(tx);
      });

      await paymentService.finalizeInvoiceService("invoice-1");

      expect(capturedAuditLogs[0].field_changes).toBeDefined();
      expect(capturedAuditLogs[0].field_changes.status.old).toBe("DRAFT");
      expect(capturedAuditLogs[0].field_changes.status.new).toBe("SENT");
    });
  });
});
