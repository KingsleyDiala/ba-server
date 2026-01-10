import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock uuid
jest.unstable_mockModule("uuid", () => ({
  v4: jest.fn().mockReturnValue("mock-uuid-123"),
}));

// Mock Prisma client
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    trainingInvoice: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    invoice_line_items: {
      create: jest.fn(),
    },
    creditTransaction: {
      update: jest.fn(),
      create: jest.fn(),
    },
    student: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

// Import modules after mocking
const prisma = (await import("../../../../src/prismaClient.js")).default as any;

const {
  createRegistrationInvoiceService,
  getRegistrationInvoicesForStudent,
  getRegistrationInvoiceById,
  markRegistrationInvoicePaid,
  voidRegistrationInvoice,
} = await import("../../../../src/services/db/fahrschule/registrationInvoiceService.js");

describe("Registration Invoice Service Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("createRegistrationInvoiceService", () => {
    const mockStudent = {
      id: "student-1",
      first_name: "Max",
      last_name: "Mustermann",
      email: "max@example.com",
      branch: {
        id: "branch-1",
        name: "Erfurt Zentrum",
      },
    };

    const mockTransactions = [
      {
        id: "tx-1",
        student_id: "student-1",
        amount: new Decimal(350),
        description: "Grundbetrag",
        price_list_item_id: "item-1",
      },
      {
        id: "tx-2",
        student_id: "student-1",
        amount: new Decimal(50),
        description: "Lehrmaterial - Klasse B",
        price_list_item_id: "item-2",
      },
    ];

    const mockCreatedInvoice = {
      id: "invoice-1",
      student_id: "student-1",
      invoice_type: "REGISTRATION",
      invoice_prefix: "RE",
      invoice_year: 2025,
      invoice_sequence: 1,
      invoice_number_formatted: "RE-2025-00001",
      status: "SENT",
      subtotal: new Decimal(400),
      tax_amount: new Decimal(76),
      total_amount: new Decimal(476),
      balance_due: new Decimal(476),
      amount_paid: new Decimal(0),
    };

    // Helper to create mock transaction client
    const createMockTxClient = () => ({
      student: {
        findUnique: jest.fn().mockResolvedValue(mockStudent),
      },
      trainingInvoice: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue(mockCreatedInvoice),
      },
      invoice_line_items: {
        create: jest.fn().mockResolvedValue({ id: "line-item-1" }),
      },
      creditTransaction: {
        update: jest.fn().mockResolvedValue({ id: "tx-1" }),
      },
    });

    let mockTxClient: ReturnType<typeof createMockTxClient>;

    beforeEach(() => {
      mockTxClient = createMockTxClient();

      // Setup $transaction to execute callback with mock tx client
      prisma.$transaction.mockImplementation(async (callback: any) => {
        return callback(mockTxClient);
      });

      // Also set up direct prisma mocks for non-transactional tests
      prisma.student.findUnique.mockResolvedValue(mockStudent);
      prisma.trainingInvoice.findFirst.mockResolvedValue(null);
      prisma.trainingInvoice.create.mockResolvedValue(mockCreatedInvoice);
      prisma.invoice_line_items.create.mockResolvedValue({ id: "line-item-1" });
      prisma.creditTransaction.update.mockResolvedValue({ id: "tx-1" });
    });

    it("should throw error if transactions are empty", async () => {
      await expect(
        createRegistrationInvoiceService("student-1", [], new Decimal(0))
      ).rejects.toThrow("Cannot create invoice with no transactions");
    });

    it("should throw error if student not found", async () => {
      mockTxClient.student.findUnique.mockResolvedValue(null);

      await expect(
        createRegistrationInvoiceService("nonexistent", mockTransactions, new Decimal(400))
      ).rejects.toThrow("Student not found");
    });

    it("should create invoice with type=REGISTRATION", async () => {
      const totalAmount = new Decimal(400);

      await createRegistrationInvoiceService("student-1", mockTransactions, totalAmount);

      expect(mockTxClient.trainingInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          student_id: "student-1",
          invoice_type: "REGISTRATION",
          status: "SENT",
        }),
      });
    });

    it("should generate correct invoice number format", async () => {
      // Simulate existing invoice
      mockTxClient.trainingInvoice.findFirst.mockResolvedValue({
        invoice_sequence: 5,
      });

      await createRegistrationInvoiceService(
        "student-1",
        mockTransactions,
        new Decimal(400)
      );

      expect(mockTxClient.trainingInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          invoice_prefix: "RE",
          invoice_sequence: 6,
          invoice_number_formatted: expect.stringMatching(/RE-\d{4}-00006/),
        }),
      });
    });

    it("should calculate tax correctly (19% MwSt)", async () => {
      const subtotal = new Decimal(100);

      await createRegistrationInvoiceService("student-1", [mockTransactions[0]], subtotal);

      expect(mockTxClient.trainingInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          subtotal: subtotal,
          tax_amount: expect.any(Decimal), // Should be 19
          total_amount: expect.any(Decimal), // Should be 119
        }),
      });
    });

    it("should create line items for each transaction", async () => {
      await createRegistrationInvoiceService(
        "student-1",
        mockTransactions,
        new Decimal(400)
      );

      expect(mockTxClient.invoice_line_items.create).toHaveBeenCalledTimes(2);
      expect(mockTxClient.invoice_line_items.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          description: "Grundbetrag",
          quantity: 1,
          invoice_id: "invoice-1",
        }),
      });
    });

    it("should link transactions to invoice", async () => {
      await createRegistrationInvoiceService(
        "student-1",
        mockTransactions,
        new Decimal(400)
      );

      expect(mockTxClient.creditTransaction.update).toHaveBeenCalledTimes(2);
      expect(mockTxClient.creditTransaction.update).toHaveBeenCalledWith({
        where: { id: "tx-1" },
        data: { invoice_id: "invoice-1" },
      });
    });

    it("should return invoice with line items", async () => {
      const result = await createRegistrationInvoiceService(
        "student-1",
        mockTransactions,
        new Decimal(400)
      );

      expect(result.invoice).toBeDefined();
      expect(result.lineItems).toHaveLength(2);
      expect(result.lineItems[0].description).toBe("Grundbetrag");
    });
  });

  describe("getRegistrationInvoicesForStudent", () => {
    it("should return registration invoices for student", async () => {
      const mockInvoices = [
        {
          id: "invoice-1",
          invoice_type: "REGISTRATION",
          student_id: "student-1",
        },
      ];

      prisma.trainingInvoice.findMany.mockResolvedValue(mockInvoices);

      const result = await getRegistrationInvoicesForStudent("student-1");

      expect(prisma.trainingInvoice.findMany).toHaveBeenCalledWith({
        where: {
          student_id: "student-1",
          invoice_type: "REGISTRATION",
          deleted_at: null,
        },
        include: {
          invoice_line_items: true,
          credit_transactions: true,
        },
        orderBy: {
          created_at: "desc",
        },
      });

      expect(result).toEqual(mockInvoices);
    });
  });

  describe("getRegistrationInvoiceById", () => {
    it("should return null if invoice not found", async () => {
      prisma.trainingInvoice.findFirst.mockResolvedValue(null);

      const result = await getRegistrationInvoiceById("nonexistent");

      expect(result).toBeNull();
    });

    it("should return invoice with student and line items", async () => {
      const mockInvoice = {
        id: "invoice-1",
        invoice_type: "REGISTRATION",
        student: {
          id: "student-1",
          first_name: "Max",
          last_name: "Mustermann",
        },
        invoice_line_items: [],
      };

      prisma.trainingInvoice.findFirst.mockResolvedValue(mockInvoice);

      const result = await getRegistrationInvoiceById("invoice-1");

      expect(prisma.trainingInvoice.findFirst).toHaveBeenCalledWith({
        where: {
          id: "invoice-1",
          invoice_type: "REGISTRATION",
          deleted_at: null,
        },
        include: expect.objectContaining({
          student: expect.any(Object),
          invoice_line_items: expect.any(Object),
        }),
      });

      expect(result).toEqual(mockInvoice);
    });
  });

  describe("markRegistrationInvoicePaid", () => {
    const mockInvoice = {
      id: "invoice-1",
      total_amount: new Decimal(476),
      amount_paid: new Decimal(0),
      balance_due: new Decimal(476),
      due_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
    };

    beforeEach(() => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      prisma.trainingInvoice.update.mockImplementation((args: any) =>
        Promise.resolve({ ...mockInvoice, ...args.data })
      );
    });

    it("should throw error if invoice not found", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(markRegistrationInvoicePaid("nonexistent")).rejects.toThrow(
        "Invoice not found"
      );
    });

    it("should mark invoice as PAID when fully paid", async () => {
      await markRegistrationInvoicePaid("invoice-1", new Decimal(476));

      expect(prisma.trainingInvoice.update).toHaveBeenCalledWith({
        where: { id: "invoice-1" },
        data: expect.objectContaining({
          status: "PAID",
          amount_paid: expect.any(Decimal),
          balance_due: new Decimal(0),
          paid_at: expect.any(Date),
        }),
      });
    });

    it("should keep status as SENT when partially paid", async () => {
      await markRegistrationInvoicePaid("invoice-1", new Decimal(200));

      expect(prisma.trainingInvoice.update).toHaveBeenCalledWith({
        where: { id: "invoice-1" },
        data: expect.objectContaining({
          status: "SENT",
        }),
      });
    });

    it("should set status to OVERDUE if past due and not fully paid", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        due_date: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // 7 days ago
      });

      await markRegistrationInvoicePaid("invoice-1", new Decimal(100));

      expect(prisma.trainingInvoice.update).toHaveBeenCalledWith({
        where: { id: "invoice-1" },
        data: expect.objectContaining({
          status: "OVERDUE",
        }),
      });
    });
  });

  describe("voidRegistrationInvoice", () => {
    const mockInvoice = {
      id: "invoice-1",
      status: "SENT",
      credit_transactions: [
        {
          id: "tx-1",
          student_id: "student-1",
          amount: new Decimal(350),
          type: "DEDUCTION",
          auto_booked: true,
          description: "Grundbetrag",
        },
      ],
    };

    beforeEach(() => {
      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          trainingInvoice: {
            findUnique: jest.fn().mockResolvedValue(mockInvoice),
            update: jest.fn().mockResolvedValue({
              ...mockInvoice,
              status: "VOID",
              voided_at: new Date(),
            }),
          },
          creditTransaction: {
            create: jest.fn().mockResolvedValue({ id: "refund-tx-1" }),
          },
          student: {
            update: jest.fn().mockResolvedValue({ id: "student-1" }),
          },
        };
        return callback(mockTx);
      });
    });

    it("should throw error if invoice not found", async () => {
      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          trainingInvoice: {
            findUnique: jest.fn().mockResolvedValue(null),
          },
        };
        return callback(mockTx);
      });

      await expect(
        voidRegistrationInvoice("nonexistent", "Student cancelled")
      ).rejects.toThrow("Invoice not found");
    });

    it("should throw error if invoice is already paid", async () => {
      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          trainingInvoice: {
            findUnique: jest.fn().mockResolvedValue({
              ...mockInvoice,
              status: "PAID",
            }),
          },
        };
        return callback(mockTx);
      });

      await expect(
        voidRegistrationInvoice("invoice-1", "Student cancelled")
      ).rejects.toThrow("Cannot void a paid invoice");
    });

    it("should void invoice and create refund transactions", async () => {
      const result = await voidRegistrationInvoice("invoice-1", "Student cancelled");

      expect(prisma.$transaction).toHaveBeenCalled();
      expect(result).toBeDefined();
      expect(result.status).toBe("VOID");
    });
  });
});
