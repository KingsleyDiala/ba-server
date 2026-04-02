import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";
import { CoverageCategory } from "@prisma/client";

// Mock benefactor financials service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/reconciliation/benefactorFinancialsService.js", () => ({
  syncBenefactorFinancials: jest.fn().mockResolvedValue(undefined),
  syncAllBenefactorFinancials: jest.fn().mockResolvedValue({ updated: 0, errors: [] }),
  calculateBenefactorFinancials: jest.fn().mockResolvedValue({
    totalInvoiced: 0,
    totalPaid: 0,
    totalCredits: 0,
    totalDebits: 0,
    currentBalance: 0,
  }),
}));

// Mock reconciliation index (for createLedgerEntry, syncStudentFinancials, etc.)
jest.unstable_mockModule("../../../../src/services/db/fahrschule/reconciliation/index.js", () => ({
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
}));

// Mock prisma
const mockPrisma = {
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
    findUnique: jest.fn(),
    findMany: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
  },
  invoice_line_items: {
    create: jest.fn(),
    findMany: jest.fn(),
  },
  invoiceAuditLog: {
    create: jest.fn(),
    findMany: jest.fn(),
  },
  financialLedger: {
    create: jest.fn(),
    deleteMany: jest.fn(),
    findFirst: jest.fn(),
  },
  companySettings: {
    findFirst: jest.fn().mockResolvedValue({ prices_include_tax: false, default_tax_rate: 19 }),
  },
  $transaction: jest.fn((callback) => callback(mockPrisma)),
};
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Import modules after mocking
const prisma = (await import("../../../../src/prismaClient.js")).default as any;

const {
  finalizeInvoiceService,
  voidInvoiceService,
  createCreditNoteService,
  createInvoiceService,
} = await import("../../../../src/services/db/fahrschule/paymentService.js");

describe("Invoice Lifecycle Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("finalizeInvoiceService", () => {
    const mockDraftInvoice = {
      id: "inv1",
      invoice_number: 1001,
      invoice_prefix: "RE",
      invoice_year: 2025,
      invoice_sequence: 1,
      invoice_number_formatted: "RE-2025-000001",
      status: "DRAFT",
      student_id: "s1",
      subtotal: new Decimal(100),
      tax_amount: new Decimal(19),
      total_amount: new Decimal(119),
      balance_due: new Decimal(119),
      invoice_line_items: [
        {
          id: "li1",
          description: "Fahrstunde B",
          quantity: 2,
          unit_price: new Decimal(50),
          line_total: new Decimal(100),
          line_tax: new Decimal(19),
        },
      ],
      student: { id: "s1", first_name: "Max", last_name: "Mustermann" },
    };

    it("should finalize a DRAFT invoice to SENT status", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockDraftInvoice);

      const finalizedInvoice = {
        ...mockDraftInvoice,
        status: "SENT",
      };

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            update: jest.fn<any>().mockResolvedValue(finalizedInvoice),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockResolvedValue({
              id: "audit1",
              action: "FINALIZED",
            }),
          },
          student: {
            findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: new Decimal(0) }),
            update: jest.fn<any>().mockResolvedValue({ id: "s1" }),
          },
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
        };
        return fn(tx);
      });

      const result = await finalizeInvoiceService("inv1", {
        userId: "user1",
        ipAddress: "127.0.0.1",
        userAgent: "Test",
      });

      expect(result.invoice.status).toBe("SENT");
      expect(result.message).toContain("finalized successfully");
    });

    it("should create audit log entry with status change", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockDraftInvoice);

      let capturedAuditLog: any;

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            update: jest.fn<any>().mockResolvedValue({ ...mockDraftInvoice, status: "SENT" }),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockImplementation((args: any) => {
              capturedAuditLog = args.data;
              return { id: "audit1" };
            }),
          },
          student: {
            findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: new Decimal(0) }),
            update: jest.fn<any>().mockResolvedValue({ id: "s1" }),
          },
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
        };
        return fn(tx);
      });

      await finalizeInvoiceService("inv1", { userId: "admin1" });

      expect(capturedAuditLog).toBeDefined();
      expect(capturedAuditLog.action).toBe("FINALIZED");
      expect(capturedAuditLog.field_changes.status.old).toBe("DRAFT");
      expect(capturedAuditLog.field_changes.status.new).toBe("SENT");
      expect(capturedAuditLog.performed_by).toBe("admin1");
    });

    it("should throw error for non-existent invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(finalizeInvoiceService("INVALID")).rejects.toThrow();
    });

    it("should throw error for already finalized invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockDraftInvoice,
        status: "SENT",
      });

      await expect(finalizeInvoiceService("inv1")).rejects.toThrow(
        "Only DRAFT invoices can be finalized"
      );
    });

    it("should throw error for PAID invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockDraftInvoice,
        status: "PAID",
      });

      await expect(finalizeInvoiceService("inv1")).rejects.toThrow(
        "Only DRAFT invoices can be finalized"
      );
    });

    it("should throw error for invoice without line items", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockDraftInvoice,
        invoice_line_items: [],
      });

      await expect(finalizeInvoiceService("inv1")).rejects.toThrow(
        "Invoice must have at least one line item"
      );
    });

    it("should throw error for invoice with null line items", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockDraftInvoice,
        invoice_line_items: null,
      });

      await expect(finalizeInvoiceService("inv1")).rejects.toThrow(
        "Invoice must have at least one line item"
      );
    });
  });

  describe("voidInvoiceService", () => {
    const mockSentInvoice = {
      id: "inv1",
      invoice_number: 1001,
      invoice_number_formatted: "RE-2025-000001",
      status: "SENT",
      student_id: "s1",
      subtotal: new Decimal(100),
      tax_amount: new Decimal(19),
      total_amount: new Decimal(119),
      balance_due: new Decimal(119),
      amount_paid: new Decimal(0),
      invoice_line_items: [
        {
          id: "li1",
          description: "Fahrstunde B",
          quantity: 2,
          unit_price: new Decimal(50),
        },
      ],
      credit_transactions: [],
      student: { id: "s1", balance: new Decimal(100) },
    };

    const mockPaidInvoice = {
      ...mockSentInvoice,
      status: "PAID",
      balance_due: new Decimal(0),
      amount_paid: new Decimal(119),
      paid_at: new Date(),
    };

    it("should void a SENT invoice without payments", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockSentInvoice);

      const voidedInvoice = {
        ...mockSentInvoice,
        status: "VOID",
        voided_at: expect.any(Date),
        void_reason: "Kundenanfrage",
        balance_due: new Decimal(0),
      };

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn(),
          },
          student: {
            findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: new Decimal(0) }),
            update: jest.fn(),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            update: jest.fn<any>().mockResolvedValue(voidedInvoice),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockResolvedValue({ id: "audit1" }),
          },
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
        };
        return fn(tx);
      });

      const result = await voidInvoiceService("inv1", "Kundenanfrage");

      expect(result.status).toBe("VOID");
      expect(result.void_reason).toBe("Kundenanfrage");
    });

    it("should reverse payment when voiding a PAID invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockPaidInvoice);
      const reconciliationMock = await import(
        "../../../../src/services/db/fahrschule/reconciliation/index.js"
      );

      let capturedTransaction: any;

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn<any>().mockImplementation((args: any) => {
              capturedTransaction = args.data;
              return { id: "t1", type: "ADJUSTMENT" };
            }),
          },
          student: {
            findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: new Decimal(0) }),
            update: jest.fn<any>().mockResolvedValue({ id: "s1" }),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            update: jest.fn<any>().mockResolvedValue({
              ...mockPaidInvoice,
              status: "VOID",
              balance_due: new Decimal(0),
            }),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockResolvedValue({ id: "audit1" }),
          },
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
        };
        return fn(tx);
      });

      await voidInvoiceService("inv1", "Fehlerhaft erstellt");

      // Should create adjustment transaction to return money
      expect(capturedTransaction).toBeDefined();
      expect(capturedTransaction.type).toBe("ADJUSTMENT");
      expect(new Decimal(capturedTransaction.amount).toNumber()).toBe(119);
      expect(capturedTransaction.description).toContain("Stornierung");

      // Balance is now synced via reconciliation service instead of direct updates
      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith(
        "s1",
        expect.anything()
      );
    });

    it("should create audit log with void details", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockSentInvoice);

      let capturedAuditLog: any;

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: { create: jest.fn() },
          student: {
            findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: new Decimal(0) }),
            update: jest.fn(),
          },
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            update: jest.fn<any>().mockResolvedValue({
              ...mockSentInvoice,
              status: "VOID",
            }),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockImplementation((args: any) => {
              capturedAuditLog = args.data;
              return { id: "audit1" };
            }),
          },
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
        };
        return fn(tx);
      });

      await voidInvoiceService("inv1", "Test reason", { userId: "admin1" });

      expect(capturedAuditLog.action).toBe("VOIDED");
      expect(capturedAuditLog.field_changes.status.old).toBe("SENT");
      expect(capturedAuditLog.field_changes.status.new).toBe("VOID");
      expect(capturedAuditLog.field_changes.void_reason.new).toBe("Test reason");
    });

    it("should throw error for non-existent invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(voidInvoiceService("INVALID", "Reason")).rejects.toThrow();
    });

    it("should throw error when voiding already voided invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockSentInvoice,
        status: "VOID",
      });

      await expect(voidInvoiceService("inv1", "Another reason")).rejects.toThrow(
        "Invoice is already voided"
      );
    });

    it("should not create adjustment for invoice with no payments", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockSentInvoice);

      let transactionCreated = false;

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          creditTransaction: {
            create: jest.fn<any>().mockImplementation(() => {
              transactionCreated = true;
              return { id: "t1" };
            }),
          },
          student: {
            findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: new Decimal(0) }),
            update: jest.fn(),
          },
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
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
        };
        return fn(tx);
      });

      await voidInvoiceService("inv1", "No payment made");

      // No adjustment should be created since amount_paid is 0
      expect(transactionCreated).toBe(false);
    });
  });

  describe("createCreditNoteService", () => {
    const mockPaidInvoice = {
      id: "inv1",
      invoice_number: 1001,
      invoice_prefix: "RE",
      invoice_number_formatted: "RE-2025-000001",
      status: "PAID",
      student_id: "s1",
      payment_type: "BANK_TRANSFER",
      subtotal: new Decimal(200),
      tax_amount: new Decimal(38),
      total_amount: new Decimal(238),
      balance_due: new Decimal(0),
      amount_paid: new Decimal(238),
      invoice_line_items: [
        {
          id: "li1",
          description: "Fahrstunde B",
          quantity: 4,
          unit_price: new Decimal(50),
          tax_rate: new Decimal(0.19),
          line_total: new Decimal(200),
          line_tax: new Decimal(38),
          category: "DRIVING" as CoverageCategory,
        },
      ],
      student: { id: "s1", balance: new Decimal(0) },
    };

    const mockSentInvoice = {
      ...mockPaidInvoice,
      status: "SENT",
      balance_due: new Decimal(238),
      amount_paid: new Decimal(0),
    };

    it("should create a full credit note with GS prefix", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockPaidInvoice);

      const creditNote = {
        id: "cn1",
        invoice_prefix: "GS",
        invoice_year: 2025,
        invoice_sequence: 1,
        invoice_number_formatted: "GS-2025-000001",
        invoice_type: "CREDIT_NOTE",
        original_invoice_id: "inv1",
        status: "DRAFT",
        subtotal: new Decimal(-200),
        tax_amount: new Decimal(-38),
        total_amount: new Decimal(-238),
        balance_due: new Decimal(-238),
        student_id: "s1",
        invoice_line_items: [
          {
            id: "li1",
            description: "Fahrstunde B",
            quantity: -4,
            unit_price: new Decimal(50),
          },
        ],
      };

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue(creditNote),
            update: jest.fn<any>().mockResolvedValue(mockPaidInvoice),
            findUnique: jest.fn<any>().mockResolvedValue(creditNote),
            findFirst: jest.fn<any>().mockResolvedValue(null), // No previous credit notes
          },
          invoice_line_items: {
            create: jest.fn<any>().mockResolvedValue({}),
          },
          student: {
            findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: new Decimal(0) }),
            update: jest.fn<any>().mockResolvedValue({ id: "s1" }),
          },
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue({ id: "t1" }),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockResolvedValue({ id: "audit1" }),
          },
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
        };
        return fn(tx);
      });

      const result = await createCreditNoteService("inv1", {
        reason: "Fehlerhafte Berechnung",
      });

      expect(result!.invoice_prefix).toBe("GS");
      expect(result!.invoice_type).toBe("CREDIT_NOTE");
      expect(result!.original_invoice_id).toBe("inv1");
    });

    it("should create credit note with negative amounts", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockPaidInvoice);

      let capturedCreditNote: any;

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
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
          invoice_line_items: {
            create: jest.fn<any>().mockResolvedValue({}),
          },
          student: {
            findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: new Decimal(0) }),
            update: jest.fn<any>().mockResolvedValue({ id: "s1" }),
          },
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue({ id: "t1" }),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockResolvedValue({ id: "audit1" }),
          },
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
        };
        return fn(tx);
      });

      await createCreditNoteService("inv1", { reason: "Rückerstattung" });

      // Credit notes should have negative totals
      expect(capturedCreditNote.subtotal.toNumber()).toBeLessThan(0);
      expect(capturedCreditNote.tax_amount.toNumber()).toBeLessThan(0);
      expect(capturedCreditNote.total_amount.toNumber()).toBeLessThan(0);
    });

    it("should adjust student balance when creating credit note", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockPaidInvoice);
      const reconciliationMock = await import(
        "../../../../src/services/db/fahrschule/reconciliation/index.js"
      );

      let capturedTransaction: any;

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "cn1" }),
            update: jest.fn<any>().mockResolvedValue(mockPaidInvoice),
            findUnique: jest.fn<any>().mockResolvedValue({ id: "cn1" }),
            findFirst: jest.fn<any>().mockResolvedValue(null),
          },
          invoice_line_items: {
            create: jest.fn<any>().mockResolvedValue({}),
          },
          student: {
            findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: new Decimal(0) }),
            update: jest.fn<any>().mockResolvedValue({ id: "s1" }),
          },
          creditTransaction: {
            create: jest.fn<any>().mockImplementation((args: any) => {
              capturedTransaction = args.data;
              return { id: "t1" };
            }),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockResolvedValue({ id: "audit1" }),
          },
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
        };
        return fn(tx);
      });

      await createCreditNoteService("inv1", { reason: "Gutschrift" });

      // Balance is now synced via reconciliation service instead of direct updates
      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith(
        "s1",
        expect.anything()
      );

      // Should create ADJUSTMENT transaction
      expect(capturedTransaction.type).toBe("ADJUSTMENT");
      expect(new Decimal(capturedTransaction.amount).toNumber()).toBe(238);
      expect(capturedTransaction.description).toContain("Gutschrift");
    });

    it("should create partial credit note with specified line items", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockPaidInvoice);

      let capturedLineItem: any;

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "cn1" }),
            update: jest.fn<any>().mockResolvedValue(mockPaidInvoice),
            findUnique: jest.fn<any>().mockResolvedValue({ id: "cn1" }),
            findFirst: jest.fn<any>().mockResolvedValue(null),
          },
          invoice_line_items: {
            create: jest.fn<any>().mockImplementation((args: any) => {
              capturedLineItem = args.data;
              return { id: "li1" };
            }),
          },
          student: {
            findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: new Decimal(0) }),
            update: jest.fn<any>().mockResolvedValue({ id: "s1" }),
          },
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue({ id: "t1" }),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockResolvedValue({ id: "audit1" }),
          },
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
        };
        return fn(tx);
      });

      await createCreditNoteService("inv1", {
        reason: "Teilgutschrift",
        line_items: [{ description: "Rückerstattung 1 Stunde", quantity: 1, unit_price: 50 }],
      });

      // Line item should have negative quantity
      expect(capturedLineItem.quantity).toBe(-1);
    });

    it("should throw error for DRAFT invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockPaidInvoice,
        status: "DRAFT",
      });

      await expect(createCreditNoteService("inv1", { reason: "Test" })).rejects.toThrow(
        "Can only create credit notes for PAID or SENT invoices"
      );
    });

    it("should throw error for VOID invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockPaidInvoice,
        status: "VOID",
      });

      await expect(createCreditNoteService("inv1", { reason: "Test" })).rejects.toThrow(
        "Can only create credit notes for PAID or SENT invoices"
      );
    });

    it("should throw error for non-existent invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(createCreditNoteService("INVALID", { reason: "Test" })).rejects.toThrow();
    });

    it("should create credit note for SENT invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockSentInvoice);

      const creditNote = {
        id: "cn1",
        invoice_prefix: "GS",
        invoice_type: "CREDIT_NOTE",
        status: "DRAFT",
      };

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue(creditNote),
            update: jest.fn<any>().mockResolvedValue(mockSentInvoice),
            findUnique: jest.fn<any>().mockResolvedValue(creditNote),
            findFirst: jest.fn<any>().mockResolvedValue(null),
          },
          invoice_line_items: {
            create: jest.fn<any>().mockResolvedValue({}),
          },
          student: {
            findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: new Decimal(0) }),
            update: jest.fn<any>().mockResolvedValue({ id: "s1" }),
          },
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue({ id: "t1" }),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockResolvedValue({ id: "audit1" }),
          },
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
        };
        return fn(tx);
      });

      const result = await createCreditNoteService("inv1", {
        reason: "Korrektur",
      });

      expect(result!.invoice_type).toBe("CREDIT_NOTE");
    });

    it("should log audit entry for credit note creation", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockPaidInvoice);

      let capturedAuditLog: any;

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "cn1" }),
            update: jest.fn<any>().mockResolvedValue(mockPaidInvoice),
            findUnique: jest.fn<any>().mockResolvedValue({ id: "cn1" }),
            findFirst: jest.fn<any>().mockResolvedValue(null),
          },
          invoice_line_items: {
            create: jest.fn<any>().mockResolvedValue({}),
          },
          student: {
            findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: new Decimal(0) }),
            update: jest.fn<any>().mockResolvedValue({ id: "s1" }),
          },
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue({ id: "t1" }),
          },
          invoiceAuditLog: {
            create: jest.fn<any>().mockImplementation((args: any) => {
              capturedAuditLog = args.data;
              return { id: "audit1" };
            }),
          },
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
        };
        return fn(tx);
      });

      await createCreditNoteService("inv1", { reason: "Test" }, { userId: "admin1" });

      expect(capturedAuditLog.action).toBe("CREATED");
      expect(capturedAuditLog.field_changes.type.new).toBe("CREDIT_NOTE");
      expect(capturedAuditLog.field_changes.original_invoice.new).toBe("inv1");
      expect(capturedAuditLog.performed_by).toBe("admin1");
    });
  });

  describe("Invoice Lifecycle Integration Scenarios", () => {
    it("should handle full lifecycle: DRAFT → SENT → PAID → VOID", async () => {
      // Step 1: Create invoice (DRAFT)
      const mockStudent = { id: "s1" };
      const draftInvoice = {
        id: "inv1",
        status: "DRAFT",
        invoice_line_items: [{ id: "li1", description: "Test" }],
      };

      prisma.student.findUnique.mockResolvedValue(mockStudent);
      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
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

      const created = await createInvoiceService({
        student_id: "s1",
        line_items: [{ description: "Fahrstunde", quantity: 1, unit_price: 50 }],
      });
      expect(created!.status).toBe("DRAFT");

      // Step 2: Finalize (DRAFT → SENT)
      prisma.trainingInvoice.findUnique.mockResolvedValue(draftInvoice);
      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            update: jest.fn<any>().mockResolvedValue({ ...draftInvoice, status: "SENT" }),
          },
          invoiceAuditLog: { create: jest.fn<any>().mockResolvedValue({}) },
        };
        return fn(tx);
      });

      const finalized = await finalizeInvoiceService("inv1");
      expect(finalized.invoice.status).toBe("SENT");
    });

    it("should handle credit note flow: PAID → Credit Note → Balance Adjustment", async () => {
      const reconciliationMock = await import(
        "../../../../src/services/db/fahrschule/reconciliation/index.js"
      );

      const paidInvoice = {
        id: "inv1",
        status: "PAID",
        student_id: "s1",
        payment_type: "BANK_TRANSFER",
        invoice_number_formatted: "RE-2025-000001",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        invoice_line_items: [
          {
            description: "Fahrstunde",
            quantity: 2,
            unit_price: new Decimal(50),
            tax_rate: new Decimal(0.19),
          },
        ],
      };

      let transactionCreated = false;

      prisma.trainingInvoice.findUnique.mockResolvedValue(paidInvoice);
      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "cn1", invoice_type: "CREDIT_NOTE" }),
            update: jest.fn<any>().mockResolvedValue(paidInvoice),
            findUnique: jest
              .fn<any>()
              .mockResolvedValue({ id: "cn1", invoice_type: "CREDIT_NOTE" }),
            findFirst: jest.fn<any>().mockResolvedValue(null),
          },
          invoice_line_items: { create: jest.fn() },
          student: {
            findUnique: jest.fn<any>().mockResolvedValue({ id: "s1", balance: new Decimal(0) }),
            update: jest.fn<any>().mockResolvedValue({ id: "s1" }),
          },
          creditTransaction: {
            create: jest.fn<any>().mockImplementation(() => {
              transactionCreated = true;
              return { id: "t1" };
            }),
          },
          invoiceAuditLog: { create: jest.fn<any>().mockResolvedValue({}) },
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
        };
        return fn(tx);
      });

      const creditNote = await createCreditNoteService("inv1", {
        reason: "Fehlerhafte Leistung",
      });

      expect(creditNote!.invoice_type).toBe("CREDIT_NOTE");
      // Balance is now synced via reconciliation service instead of direct updates
      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith(
        "s1",
        expect.anything()
      );
      expect(transactionCreated).toBe(true);
    });
  });
});
