/**
 * Registration Invoice Service Unit Tests
 *
 * Tests registration invoice creation and management:
 * - createRegistrationInvoiceService - Create invoice from auto-booked fees
 * - getRegistrationInvoicesForStudent - Get all registration invoices
 * - getRegistrationInvoiceById - Get single invoice by ID
 * - markRegistrationInvoicePaid - Mark invoice as paid
 * - voidRegistrationInvoice - Void an invoice with refunds
 *
 * CRITICAL: Tests atomic transactions and tax calculations
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock UUID
jest.unstable_mockModule("uuid", () => ({
  __esModule: true,
  v4: jest.fn().mockReturnValue("generated-uuid"),
}));

// Mock syncStudentFinancials
const mockSyncStudentFinancials = jest.fn() as jest.Mock<any>;
jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/reconciliation/index.js",
  () => ({
    __esModule: true,
    syncStudentFinancials: mockSyncStudentFinancials,
  })
);

// Mock transaction client
const mockTxClient = {
  student: {
    findUnique: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  trainingInvoice: {
    findFirst: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
    findMany: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  invoice_line_items: {
    create: jest.fn() as jest.Mock<any>,
  },
  creditTransaction: {
    update: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
  },
};

// Mock Prisma client
const mockPrisma = {
  trainingInvoice: {
    findFirst: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
    findMany: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  companySettings: {
    findFirst: jest.fn().mockResolvedValue({
      prices_include_tax: false,
      default_tax_rate: 19,
    }) as jest.Mock<any>,
  },
  $transaction: jest.fn().mockImplementation(async (callback: any) => {
    return callback(mockTxClient);
  }),
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Import service after mocking
const {
  createRegistrationInvoiceService,
  getRegistrationInvoicesForStudent,
  getRegistrationInvoiceById,
  markRegistrationInvoicePaid,
  voidRegistrationInvoice,
} = await import("../../../../../src/services/db/fahrschule/registrationInvoiceService.js");

describe("RegistrationInvoiceService", () => {
  const studentId = "student-123";

  const mockStudent = {
    id: studentId,
    first_name: "Max",
    last_name: "Mustermann",
    email: "max@example.com",
    branch: { id: "branch-1", name: "Main Branch" },
  };

  const mockTransaction = {
    id: "tx-123",
    student_id: studentId,
    amount: new Decimal(50),
    type: "DEDUCTION",
    description: "Anmeldegebühr",
    auto_booked: true,
    price_list_item_id: "price-item-1",
  };

  const mockInvoice = {
    id: "invoice-123",
    student_id: studentId,
    invoice_type: "REGISTRATION",
    invoice_prefix: "RE",
    invoice_year: 2025,
    invoice_sequence: 1,
    invoice_number_formatted: "RE-2025-00001",
    issue_date: new Date(),
    due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
    status: "SENT",
    subtotal: new Decimal(50),
    tax_amount: new Decimal(9.5),
    total_amount: new Decimal(59.5),
    balance_due: new Decimal(59.5),
    amount_paid: new Decimal(0),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    // Reset mock tx client
    Object.values(mockTxClient.student).forEach((fn: any) => fn.mockReset());
    Object.values(mockTxClient.trainingInvoice).forEach((fn: any) => fn.mockReset());
    Object.values(mockTxClient.invoice_line_items).forEach((fn: any) => fn.mockReset());
    Object.values(mockTxClient.creditTransaction).forEach((fn: any) => fn.mockReset());
    mockSyncStudentFinancials.mockReset();
    mockSyncStudentFinancials.mockResolvedValue(undefined);
  });

  describe("createRegistrationInvoiceService", () => {
    it("should create a registration invoice from transactions", async () => {
      mockTxClient.student.findUnique.mockResolvedValue(mockStudent);
      mockTxClient.trainingInvoice.findFirst.mockResolvedValue(null); // No previous invoice
      mockTxClient.trainingInvoice.create.mockResolvedValue(mockInvoice);
      mockTxClient.invoice_line_items.create.mockResolvedValue({});
      mockTxClient.creditTransaction.update.mockResolvedValue({});

      const result = await createRegistrationInvoiceService(
        studentId,
        [mockTransaction] as any,
        new Decimal(50)
      );

      expect(result.invoice).toBeDefined();
      expect(result.lineItems).toHaveLength(1);
      expect(mockTxClient.trainingInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          student_id: studentId,
          invoice_type: "REGISTRATION",
          invoice_prefix: "RE",
          status: "SENT",
        }),
      });
    });

    it("should throw error when no transactions provided", async () => {
      await expect(
        createRegistrationInvoiceService(studentId, [], new Decimal(0))
      ).rejects.toThrow(/no transactions/i);
    });

    it("should throw error when student not found", async () => {
      mockTxClient.student.findUnique.mockResolvedValue(null);

      await expect(
        createRegistrationInvoiceService(
          "nonexistent",
          [mockTransaction] as any,
          new Decimal(50)
        )
      ).rejects.toThrow(/not found/i);
    });

    it("should calculate tax correctly (19% VAT)", async () => {
      mockTxClient.student.findUnique.mockResolvedValue(mockStudent);
      mockTxClient.trainingInvoice.findFirst.mockResolvedValue(null);
      mockTxClient.trainingInvoice.create.mockResolvedValue(mockInvoice);
      mockTxClient.invoice_line_items.create.mockResolvedValue({});
      mockTxClient.creditTransaction.update.mockResolvedValue({});

      await createRegistrationInvoiceService(
        studentId,
        [mockTransaction] as any,
        new Decimal(100)
      );

      expect(mockTxClient.trainingInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          subtotal: new Decimal(100),
          tax_amount: new Decimal(19), // 100 * 0.19
          total_amount: new Decimal(119), // 100 + 19
          balance_due: new Decimal(119),
        }),
      });
    });

    it("should create line items for each transaction", async () => {
      const transactions = [
        mockTransaction,
        { ...mockTransaction, id: "tx-456", amount: new Decimal(30), description: "Lehrmaterial" },
      ];

      mockTxClient.student.findUnique.mockResolvedValue(mockStudent);
      mockTxClient.trainingInvoice.findFirst.mockResolvedValue(null);
      mockTxClient.trainingInvoice.create.mockResolvedValue(mockInvoice);
      mockTxClient.invoice_line_items.create.mockResolvedValue({});
      mockTxClient.creditTransaction.update.mockResolvedValue({});

      const result = await createRegistrationInvoiceService(
        studentId,
        transactions as any,
        new Decimal(80)
      );

      expect(result.lineItems).toHaveLength(2);
      expect(mockTxClient.invoice_line_items.create).toHaveBeenCalledTimes(2);
    });

    it("should link transactions to created invoice", async () => {
      mockTxClient.student.findUnique.mockResolvedValue(mockStudent);
      mockTxClient.trainingInvoice.findFirst.mockResolvedValue(null);
      mockTxClient.trainingInvoice.create.mockResolvedValue(mockInvoice);
      mockTxClient.invoice_line_items.create.mockResolvedValue({});
      mockTxClient.creditTransaction.update.mockResolvedValue({});

      await createRegistrationInvoiceService(
        studentId,
        [mockTransaction] as any,
        new Decimal(50)
      );

      expect(mockTxClient.creditTransaction.update).toHaveBeenCalledWith({
        where: { id: "tx-123" },
        data: { invoice_id: "invoice-123" },
      });
    });

    it("should generate sequential invoice numbers", async () => {
      const currentYear = new Date().getFullYear();
      // Last invoice was RE-{year}-00005
      mockTxClient.trainingInvoice.findFirst.mockResolvedValue({
        invoice_sequence: 5,
      });
      mockTxClient.student.findUnique.mockResolvedValue(mockStudent);
      mockTxClient.trainingInvoice.create.mockResolvedValue({
        ...mockInvoice,
        invoice_year: currentYear,
        invoice_sequence: 6,
        invoice_number_formatted: `RE-${currentYear}-00006`,
      });
      mockTxClient.invoice_line_items.create.mockResolvedValue({});
      mockTxClient.creditTransaction.update.mockResolvedValue({});

      await createRegistrationInvoiceService(
        studentId,
        [mockTransaction] as any,
        new Decimal(50)
      );

      expect(mockTxClient.trainingInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          invoice_sequence: 6,
          invoice_number_formatted: `RE-${currentYear}-00006`,
        }),
      });
    });

    it("should call syncStudentFinancials to update balance after invoice creation", async () => {
      mockTxClient.student.findUnique.mockResolvedValue(mockStudent);
      mockTxClient.trainingInvoice.findFirst.mockResolvedValue(null);
      mockTxClient.trainingInvoice.create.mockResolvedValue(mockInvoice);
      mockTxClient.invoice_line_items.create.mockResolvedValue({});
      mockTxClient.creditTransaction.update.mockResolvedValue({});

      await createRegistrationInvoiceService(
        studentId,
        [mockTransaction] as any,
        new Decimal(50)
      );

      // syncStudentFinancials must be called to keep balance in sync
      expect(mockSyncStudentFinancials).toHaveBeenCalledWith(studentId, mockTxClient);
    });

    it("should use provided transaction client", async () => {
      const customTx = {
        student: {
          findUnique: jest.fn().mockResolvedValue(mockStudent),
          update: jest.fn().mockResolvedValue({ id: studentId }),
        },
        trainingInvoice: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue(mockInvoice),
        },
        invoice_line_items: { create: jest.fn().mockResolvedValue({}) },
        creditTransaction: { update: jest.fn().mockResolvedValue({}) },
      };

      await createRegistrationInvoiceService(
        studentId,
        [mockTransaction] as any,
        new Decimal(50),
        customTx as any
      );

      expect(customTx.student.findUnique).toHaveBeenCalled();
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });
  });

  describe("getRegistrationInvoicesForStudent", () => {
    it("should return all registration invoices for a student", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([mockInvoice]);

      const result = await getRegistrationInvoicesForStudent(studentId);

      expect(result).toHaveLength(1);
      expect(mockPrisma.trainingInvoice.findMany).toHaveBeenCalledWith({
        where: {
          student_id: studentId,
          invoice_type: "REGISTRATION",
          deleted_at: null,
        },
        include: expect.any(Object),
        orderBy: { created_at: "desc" },
      });
    });

    it("should return empty array when no invoices exist", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);

      const result = await getRegistrationInvoicesForStudent(studentId);

      expect(result).toEqual([]);
    });
  });

  describe("getRegistrationInvoiceById", () => {
    it("should return invoice by ID", async () => {
      mockPrisma.trainingInvoice.findFirst.mockResolvedValue(mockInvoice);

      const result = await getRegistrationInvoiceById("invoice-123");

      expect(result).toEqual(mockInvoice);
      expect(mockPrisma.trainingInvoice.findFirst).toHaveBeenCalledWith({
        where: {
          id: "invoice-123",
          invoice_type: "REGISTRATION",
          deleted_at: null,
        },
        include: expect.any(Object),
      });
    });

    it("should return null when invoice not found", async () => {
      mockPrisma.trainingInvoice.findFirst.mockResolvedValue(null);

      const result = await getRegistrationInvoiceById("nonexistent");

      expect(result).toBeNull();
    });
  });

  describe("markRegistrationInvoicePaid", () => {
    it("should mark invoice as fully paid", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockPrisma.trainingInvoice.update.mockResolvedValue({
        ...mockInvoice,
        status: "PAID",
        amount_paid: new Decimal(59.5),
        balance_due: new Decimal(0),
      });

      const result = await markRegistrationInvoicePaid("invoice-123");

      expect(result.status).toBe("PAID");
      expect(mockPrisma.trainingInvoice.update).toHaveBeenCalledWith({
        where: { id: "invoice-123" },
        data: expect.objectContaining({
          status: "PAID",
          amount_paid: new Decimal(59.5),
          balance_due: new Decimal(0),
          paid_at: expect.any(Date),
        }),
      });
    });

    it("should keep SENT status when partially paid", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockPrisma.trainingInvoice.update.mockResolvedValue({
        ...mockInvoice,
        status: "SENT",
        amount_paid: new Decimal(30),
        balance_due: new Decimal(29.5),
      });

      const result = await markRegistrationInvoicePaid("invoice-123", new Decimal(30));

      expect(result.status).toBe("SENT");
    });

    it("should throw error when invoice not found", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(
        markRegistrationInvoicePaid("nonexistent")
      ).rejects.toThrow(/not found/i);
    });

    it("should mark as OVERDUE when partially paid and past due", async () => {
      const overdueInvoice = {
        ...mockInvoice,
        due_date: new Date("2020-01-01"), // Past date
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(overdueInvoice);
      mockPrisma.trainingInvoice.update.mockResolvedValue({
        ...overdueInvoice,
        status: "OVERDUE",
      });

      const result = await markRegistrationInvoicePaid("invoice-123", new Decimal(30));

      expect(result.status).toBe("OVERDUE");
    });
  });

  describe("voidRegistrationInvoice", () => {
    it("should void an unpaid invoice", async () => {
      const invoiceWithTransactions = {
        ...mockInvoice,
        credit_transactions: [mockTransaction],
      };

      mockTxClient.trainingInvoice.findUnique.mockResolvedValue(invoiceWithTransactions);
      mockTxClient.trainingInvoice.update.mockResolvedValue({
        ...mockInvoice,
        status: "VOID",
      });
      mockTxClient.creditTransaction.create.mockResolvedValue({});
      mockTxClient.student.update.mockResolvedValue({});

      const result = await voidRegistrationInvoice("invoice-123", "Student withdrew");

      expect(result.status).toBe("VOID");
      expect(mockTxClient.trainingInvoice.update).toHaveBeenCalledWith({
        where: { id: "invoice-123" },
        data: {
          status: "VOID",
          voided_at: expect.any(Date),
          void_reason: "Student withdrew",
        },
      });
    });

    it("should create refund transactions for auto-booked fees", async () => {
      const invoiceWithTransactions = {
        ...mockInvoice,
        credit_transactions: [mockTransaction],
      };

      mockTxClient.trainingInvoice.findUnique.mockResolvedValue(invoiceWithTransactions);
      mockTxClient.trainingInvoice.update.mockResolvedValue({ ...mockInvoice, status: "VOID" });
      mockTxClient.creditTransaction.create.mockResolvedValue({});
      mockTxClient.student.update.mockResolvedValue({});

      await voidRegistrationInvoice("invoice-123", "Void reason");

      expect(mockTxClient.creditTransaction.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          student_id: studentId,
          amount: new Decimal(50),
          type: "REFUND",
          description: "Storno: Anmeldegebühr",
          original_transaction_id: "tx-123",
          refund_reason: "Void reason",
        }),
      });
    });

    it("should call syncStudentFinancials to update balance after voiding", async () => {
      const invoiceWithTransactions = {
        ...mockInvoice,
        credit_transactions: [mockTransaction],
      };

      mockTxClient.trainingInvoice.findUnique.mockResolvedValue(invoiceWithTransactions);
      mockTxClient.trainingInvoice.update.mockResolvedValue({ ...mockInvoice, status: "VOID" });
      mockTxClient.creditTransaction.create.mockResolvedValue({});

      await voidRegistrationInvoice("invoice-123", "Reason");

      // syncStudentFinancials must be called to keep balance in sync
      expect(mockSyncStudentFinancials).toHaveBeenCalledWith(studentId, mockTxClient);
    });

    it("should throw error when invoice not found", async () => {
      mockTxClient.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(
        voidRegistrationInvoice("nonexistent", "Reason")
      ).rejects.toThrow(/not found/i);
    });

    it("should throw error when trying to void paid invoice", async () => {
      const paidInvoice = { ...mockInvoice, status: "PAID" };
      mockTxClient.trainingInvoice.findUnique.mockResolvedValue(paidInvoice);

      await expect(
        voidRegistrationInvoice("invoice-123", "Reason")
      ).rejects.toThrow(/paid/i);
    });

    it("should not create refund for non-auto-booked transactions", async () => {
      const invoiceWithManualTx = {
        ...mockInvoice,
        credit_transactions: [{ ...mockTransaction, auto_booked: false }],
      };

      mockTxClient.trainingInvoice.findUnique.mockResolvedValue(invoiceWithManualTx);
      mockTxClient.trainingInvoice.update.mockResolvedValue({ ...mockInvoice, status: "VOID" });

      await voidRegistrationInvoice("invoice-123", "Reason");

      expect(mockTxClient.creditTransaction.create).not.toHaveBeenCalled();
    });
  });

  describe("Invoice Number Generation", () => {
    it("should start at sequence 1 for new year", async () => {
      mockTxClient.trainingInvoice.findFirst.mockResolvedValue(null);
      mockTxClient.student.findUnique.mockResolvedValue(mockStudent);
      mockTxClient.trainingInvoice.create.mockResolvedValue(mockInvoice);
      mockTxClient.invoice_line_items.create.mockResolvedValue({});
      mockTxClient.creditTransaction.update.mockResolvedValue({});

      await createRegistrationInvoiceService(
        studentId,
        [mockTransaction] as any,
        new Decimal(50)
      );

      expect(mockTxClient.trainingInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          invoice_sequence: 1,
        }),
      });
    });

    it("should pad sequence number with zeros", async () => {
      mockTxClient.trainingInvoice.findFirst.mockResolvedValue(null);
      mockTxClient.student.findUnique.mockResolvedValue(mockStudent);
      mockTxClient.trainingInvoice.create.mockResolvedValue({
        ...mockInvoice,
        invoice_number_formatted: "RE-2025-00001",
      });
      mockTxClient.invoice_line_items.create.mockResolvedValue({});
      mockTxClient.creditTransaction.update.mockResolvedValue({});

      const result = await createRegistrationInvoiceService(
        studentId,
        [mockTransaction] as any,
        new Decimal(50)
      );

      expect(result.invoice.invoice_number_formatted).toMatch(/RE-\d{4}-\d{5}/);
    });
  });

  describe("Decimal Precision", () => {
    it("should handle precise tax calculations", async () => {
      mockTxClient.student.findUnique.mockResolvedValue(mockStudent);
      mockTxClient.trainingInvoice.findFirst.mockResolvedValue(null);
      mockTxClient.trainingInvoice.create.mockResolvedValue(mockInvoice);
      mockTxClient.invoice_line_items.create.mockResolvedValue({});
      mockTxClient.creditTransaction.update.mockResolvedValue({});

      const preciseAmount = new Decimal("99.99");
      await createRegistrationInvoiceService(
        studentId,
        [{ ...mockTransaction, amount: preciseAmount }] as any,
        preciseAmount
      );

      expect(mockTxClient.trainingInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          subtotal: new Decimal("99.99"),
          tax_amount: new Decimal("19"), // 99.99 * 0.19 rounded to 2dp
          total_amount: new Decimal("118.99"), // 99.99 + 19.00
        }),
      });
    });
  });
});
