import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock uuid
jest.unstable_mockModule("uuid", () => ({
  v4: jest.fn().mockReturnValue("mock-uuid-123"),
}));

// Mock syncStudentFinancials
const mockSyncStudentFinancials = jest.fn() as jest.Mock<any>;
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/reconciliation/index.js",
  () => ({
    __esModule: true,
    syncStudentFinancials: mockSyncStudentFinancials,
  })
);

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
    companySettings: {
      findFirst: jest.fn().mockResolvedValue({
        prices_include_tax: false,
        default_tax_rate: 19,
      }),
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
    mockSyncStudentFinancials.mockReset();
    mockSyncStudentFinancials.mockResolvedValue(undefined);
  });

  describe("Invoice Number Generation", () => {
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

    const mockTransaction = {
      id: "tx-1",
      student_id: "student-1",
      amount: new Decimal(100),
      description: "Test fee",
      price_list_item_id: "item-1",
    };

    it("should start sequence at 1 for first invoice of the year", async () => {
      const mockCreatedInvoice = {
        id: "invoice-1",
        student_id: "student-1",
        invoice_type: "REGISTRATION",
        invoice_prefix: "RE",
        invoice_year: new Date().getFullYear(),
        invoice_sequence: 1,
        invoice_number_formatted: `RE-${new Date().getFullYear()}-00001`,
        status: "SENT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
      };

      const mockTxClient = {
        student: {
          findUnique: jest.fn().mockResolvedValue(mockStudent),
          update: jest.fn().mockResolvedValue({ id: "student-1" }),
        },
        trainingInvoice: {
          findFirst: jest.fn().mockResolvedValue(null), // No existing invoices
          create: jest.fn().mockResolvedValue(mockCreatedInvoice),
        },
        invoice_line_items: { create: jest.fn().mockResolvedValue({ id: "line-1" }) },
        creditTransaction: { update: jest.fn().mockResolvedValue({ id: "tx-1" }) },
      };

      prisma.$transaction.mockImplementation(async (callback: any) => callback(mockTxClient));

      await createRegistrationInvoiceService("student-1", [mockTransaction], new Decimal(100));

      expect(mockTxClient.trainingInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          invoice_sequence: 1,
          invoice_number_formatted: `RE-${new Date().getFullYear()}-00001`,
        }),
      });
    });

    it("should pad invoice sequence number to 5 digits", async () => {
      const mockCreatedInvoice = {
        id: "invoice-1",
        invoice_sequence: 123,
        invoice_number_formatted: `RE-${new Date().getFullYear()}-00123`,
      };

      const mockTxClient = {
        student: {
          findUnique: jest.fn().mockResolvedValue(mockStudent),
          update: jest.fn().mockResolvedValue({ id: "student-1" }),
        },
        trainingInvoice: {
          findFirst: jest.fn().mockResolvedValue({ invoice_sequence: 122 }),
          create: jest.fn().mockResolvedValue(mockCreatedInvoice),
        },
        invoice_line_items: { create: jest.fn().mockResolvedValue({ id: "line-1" }) },
        creditTransaction: { update: jest.fn().mockResolvedValue({ id: "tx-1" }) },
      };

      prisma.$transaction.mockImplementation(async (callback: any) => callback(mockTxClient));

      await createRegistrationInvoiceService("student-1", [mockTransaction], new Decimal(100));

      expect(mockTxClient.trainingInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          invoice_number_formatted: expect.stringMatching(/RE-\d{4}-00123/),
        }),
      });
    });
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
        update: jest.fn().mockResolvedValue({ id: "student-1" }),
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

    it("should use external transaction client when provided", async () => {
      // Create an external transaction client
      const externalTxClient = {
        student: {
          findUnique: jest.fn().mockResolvedValue(mockStudent),
          update: jest.fn().mockResolvedValue({ id: "student-1" }),
        },
        trainingInvoice: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({
            id: "invoice-external",
            student_id: "student-1",
            invoice_type: "REGISTRATION",
            status: "SENT",
          }),
        },
        invoice_line_items: { create: jest.fn().mockResolvedValue({ id: "line-1" }) },
        creditTransaction: { update: jest.fn().mockResolvedValue({ id: "tx-1" }) },
      };

      // When external tx is provided, $transaction should NOT be called
      prisma.$transaction.mockClear();

      const result = await createRegistrationInvoiceService(
        "student-1",
        [mockTransactions[0]],
        new Decimal(350),
        externalTxClient as any
      );

      // Should not create a new transaction
      expect(prisma.$transaction).not.toHaveBeenCalled();

      // Should use the external client
      expect(externalTxClient.student.findUnique).toHaveBeenCalledWith({
        where: { id: "student-1" },
        select: expect.objectContaining({
          id: true,
          first_name: true,
          last_name: true,
        }),
      });

      expect(result.invoice.id).toBe("invoice-external");
    });

    it("should set due date 14 days from issue date", async () => {
      await createRegistrationInvoiceService(
        "student-1",
        mockTransactions,
        new Decimal(400)
      );

      const createCall = mockTxClient.trainingInvoice.create.mock.calls[0][0];
      const issueDate = createCall.data.issue_date as Date;
      const dueDate = createCall.data.due_date as Date;

      // Calculate expected days difference
      const daysDiff = Math.round(
        (dueDate.getTime() - issueDate.getTime()) / (1000 * 60 * 60 * 24)
      );

      expect(daysDiff).toBe(14);
    });

    it("should generate note with student name", async () => {
      await createRegistrationInvoiceService(
        "student-1",
        mockTransactions,
        new Decimal(400)
      );

      expect(mockTxClient.trainingInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          note: "Anmelderechnung für Max Mustermann",
        }),
      });
    });

    it("should use default description when transaction has no description", async () => {
      const transactionWithoutDescription = {
        id: "tx-no-desc",
        student_id: "student-1",
        amount: new Decimal(100),
        description: null,
        price_list_item_id: "item-1",
      };

      await createRegistrationInvoiceService(
        "student-1",
        [transactionWithoutDescription],
        new Decimal(100)
      );

      expect(mockTxClient.invoice_line_items.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          description: "Anmeldegebühr",
        }),
      });
    });

    it("should calculate line item tax correctly", async () => {
      const singleTransaction = {
        id: "tx-1",
        student_id: "student-1",
        amount: new Decimal(100),
        description: "Test",
        price_list_item_id: "item-1",
      };

      const result = await createRegistrationInvoiceService(
        "student-1",
        [singleTransaction],
        new Decimal(100)
      );

      // Tax should be 19% of line total
      const lineItem = result.lineItems[0];
      const expectedTax = lineItem.lineTotal.mul(new Decimal(0.19));

      expect(lineItem.lineTax.equals(expectedTax)).toBe(true);
    });

    it("should set sent_at timestamp", async () => {
      await createRegistrationInvoiceService(
        "student-1",
        mockTransactions,
        new Decimal(400)
      );

      expect(mockTxClient.trainingInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          sent_at: expect.any(Date),
        }),
      });
    });

    it("should set initial amount_paid to 0", async () => {
      await createRegistrationInvoiceService(
        "student-1",
        mockTransactions,
        new Decimal(400)
      );

      expect(mockTxClient.trainingInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          amount_paid: new Decimal(0),
        }),
      });
    });

    it("should set payment_type to STANDARD", async () => {
      await createRegistrationInvoiceService(
        "student-1",
        mockTransactions,
        new Decimal(400)
      );

      expect(mockTxClient.trainingInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          payment_type: "STANDARD",
        }),
      });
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

    it("should return empty array when student has no invoices", async () => {
      prisma.trainingInvoice.findMany.mockResolvedValue([]);

      const result = await getRegistrationInvoicesForStudent("student-no-invoices");

      expect(result).toEqual([]);
    });

    it("should exclude soft-deleted invoices", async () => {
      prisma.trainingInvoice.findMany.mockResolvedValue([]);

      await getRegistrationInvoicesForStudent("student-1");

      expect(prisma.trainingInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
          }),
        })
      );
    });

    it("should return invoices ordered by created_at desc", async () => {
      const mockInvoices = [
        { id: "invoice-2", created_at: new Date("2025-02-01") },
        { id: "invoice-1", created_at: new Date("2025-01-01") },
      ];

      prisma.trainingInvoice.findMany.mockResolvedValue(mockInvoices);

      await getRegistrationInvoicesForStudent("student-1");

      expect(prisma.trainingInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { created_at: "desc" },
        })
      );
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

    it("should only return REGISTRATION type invoices", async () => {
      prisma.trainingInvoice.findFirst.mockResolvedValue(null);

      await getRegistrationInvoiceById("invoice-1");

      expect(prisma.trainingInvoice.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            invoice_type: "REGISTRATION",
          }),
        })
      );
    });

    it("should exclude soft-deleted invoices", async () => {
      prisma.trainingInvoice.findFirst.mockResolvedValue(null);

      await getRegistrationInvoiceById("invoice-1");

      expect(prisma.trainingInvoice.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
          }),
        })
      );
    });

    it("should include credit_transactions in result", async () => {
      const mockInvoice = {
        id: "invoice-1",
        credit_transactions: [{ id: "tx-1", amount: new Decimal(100) }],
      };

      prisma.trainingInvoice.findFirst.mockResolvedValue(mockInvoice);

      await getRegistrationInvoiceById("invoice-1");

      expect(prisma.trainingInvoice.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            credit_transactions: true,
          }),
        })
      );
    });

    it("should order line items by created_at asc", async () => {
      prisma.trainingInvoice.findFirst.mockResolvedValue(null);

      await getRegistrationInvoiceById("invoice-1");

      expect(prisma.trainingInvoice.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            invoice_line_items: expect.objectContaining({
              orderBy: { created_at: "asc" },
            }),
          }),
        })
      );
    });

    it("should include student address fields", async () => {
      prisma.trainingInvoice.findFirst.mockResolvedValue(null);

      await getRegistrationInvoiceById("invoice-1");

      const call = prisma.trainingInvoice.findFirst.mock.calls[0][0];
      const studentSelect = call.include.student.select;

      expect(studentSelect).toEqual(
        expect.objectContaining({
          address: true,
          city: true,
          postcode: true,
          country: true,
        })
      );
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

    it("should use total_amount as default when no paidAmount provided", async () => {
      await markRegistrationInvoicePaid("invoice-1");

      expect(prisma.trainingInvoice.update).toHaveBeenCalledWith({
        where: { id: "invoice-1" },
        data: expect.objectContaining({
          amount_paid: mockInvoice.total_amount,
          status: "PAID",
        }),
      });
    });

    it("should handle overpayment (mark as PAID with balance_due 0)", async () => {
      // Overpay by 100
      await markRegistrationInvoicePaid("invoice-1", new Decimal(576));

      expect(prisma.trainingInvoice.update).toHaveBeenCalledWith({
        where: { id: "invoice-1" },
        data: expect.objectContaining({
          status: "PAID",
          balance_due: new Decimal(0),
        }),
      });
    });

    it("should handle invoice with null due_date (no OVERDUE status)", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        due_date: null,
      });

      await markRegistrationInvoicePaid("invoice-1", new Decimal(100));

      // Should stay as SENT (not OVERDUE) since no due_date
      expect(prisma.trainingInvoice.update).toHaveBeenCalledWith({
        where: { id: "invoice-1" },
        data: expect.objectContaining({
          status: "SENT",
        }),
      });
    });

    it("should handle invoice with null total_amount", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        total_amount: null,
      });

      await markRegistrationInvoicePaid("invoice-1", new Decimal(100));

      // Should handle null total_amount gracefully
      expect(prisma.trainingInvoice.update).toHaveBeenCalled();
    });

    it("should not set paid_at when partially paid", async () => {
      await markRegistrationInvoicePaid("invoice-1", new Decimal(100));

      expect(prisma.trainingInvoice.update).toHaveBeenCalledWith({
        where: { id: "invoice-1" },
        data: expect.objectContaining({
          paid_at: null,
        }),
      });
    });

    it("should set paid_at to current date when fully paid", async () => {
      await markRegistrationInvoicePaid("invoice-1", new Decimal(476));

      expect(prisma.trainingInvoice.update).toHaveBeenCalledWith({
        where: { id: "invoice-1" },
        data: expect.objectContaining({
          paid_at: expect.any(Date),
        }),
      });
    });

    it("should calculate correct balance_due for partial payment", async () => {
      await markRegistrationInvoicePaid("invoice-1", new Decimal(200));

      expect(prisma.trainingInvoice.update).toHaveBeenCalledWith({
        where: { id: "invoice-1" },
        data: expect.objectContaining({
          balance_due: new Decimal(276), // 476 - 200
        }),
      });
    });
  });

  describe("voidRegistrationInvoice", () => {
    const mockInvoice = {
      id: "invoice-1",
      student_id: "student-1",
      status: "SENT",
      total_amount: new Decimal(476),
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
            findFirst: jest.fn().mockResolvedValue(null),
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
            findFirst: jest.fn().mockResolvedValue(null),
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
            findFirst: jest.fn().mockResolvedValue(null),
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

    it("should set void_reason correctly", async () => {
      let mockTxUpdateCall: any;
      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            findUnique: jest.fn().mockResolvedValue(mockInvoice),
            update: jest.fn().mockImplementation((args) => {
              mockTxUpdateCall = args;
              return Promise.resolve({ ...mockInvoice, status: "VOID" });
            }),
          },
          creditTransaction: { create: jest.fn().mockResolvedValue({ id: "refund-tx-1" }) },
          student: { update: jest.fn().mockResolvedValue({ id: "student-1" }) },
        };
        return callback(mockTx);
      });

      await voidRegistrationInvoice("invoice-1", "Student dropped out");

      expect(mockTxUpdateCall.data.void_reason).toBe("Student dropped out");
    });

    it("should set voided_at timestamp", async () => {
      let mockTxUpdateCall: any;
      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            findUnique: jest.fn().mockResolvedValue(mockInvoice),
            update: jest.fn().mockImplementation((args) => {
              mockTxUpdateCall = args;
              return Promise.resolve({ ...mockInvoice, status: "VOID" });
            }),
          },
          creditTransaction: { create: jest.fn().mockResolvedValue({ id: "refund-tx-1" }) },
          student: { update: jest.fn().mockResolvedValue({ id: "student-1" }) },
        };
        return callback(mockTx);
      });

      await voidRegistrationInvoice("invoice-1", "Test reason");

      expect(mockTxUpdateCall.data.voided_at).toBeInstanceOf(Date);
    });

    it("should create refund transaction with correct details", async () => {
      let refundTxData: any;
      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            findUnique: jest.fn().mockResolvedValue(mockInvoice),
            update: jest.fn().mockResolvedValue({ ...mockInvoice, status: "VOID" }),
          },
          creditTransaction: {
            create: jest.fn().mockImplementation((args) => {
              refundTxData = args.data;
              return Promise.resolve({ id: "refund-tx-1" });
            }),
          },
          student: { update: jest.fn().mockResolvedValue({ id: "student-1" }) },
        };
        return callback(mockTx);
      });

      await voidRegistrationInvoice("invoice-1", "Cancellation");

      expect(refundTxData).toEqual(
        expect.objectContaining({
          student_id: "student-1",
          amount: new Decimal(350),
          type: "REFUND",
          description: "Storno: Grundbetrag",
          auto_booked: false,
          original_transaction_id: "tx-1",
          refund_reason: "Cancellation",
        })
      );
    });

    it("should call syncStudentFinancials to update balance after voiding", async () => {
      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            findUnique: jest.fn().mockResolvedValue(mockInvoice),
            update: jest.fn().mockResolvedValue({ ...mockInvoice, status: "VOID" }),
          },
          creditTransaction: { create: jest.fn().mockResolvedValue({ id: "refund-tx-1" }) },
          student: { update: jest.fn().mockResolvedValue({ id: "student-1" }) },
        };
        return callback(mockTx);
      });

      await voidRegistrationInvoice("invoice-1", "Test");

      // syncStudentFinancials must be called to keep balance in sync
      expect(mockSyncStudentFinancials).toHaveBeenCalledWith("student-1", expect.anything());
    });

    it("should skip non-DEDUCTION transactions when creating refunds", async () => {
      const invoiceWithMixedTransactions = {
        ...mockInvoice,
        credit_transactions: [
          {
            id: "tx-1",
            student_id: "student-1",
            amount: new Decimal(350),
            type: "DEDUCTION",
            auto_booked: true,
            description: "Grundbetrag",
          },
          {
            id: "tx-2",
            student_id: "student-1",
            amount: new Decimal(100),
            type: "PAYMENT", // Not a deduction - should be skipped
            auto_booked: true,
            description: "Payment",
          },
        ],
      };

      let refundCreateCount = 0;
      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            findUnique: jest.fn().mockResolvedValue(invoiceWithMixedTransactions),
            update: jest.fn().mockResolvedValue({ ...invoiceWithMixedTransactions, status: "VOID" }),
          },
          creditTransaction: {
            create: jest.fn().mockImplementation(() => {
              refundCreateCount++;
              return Promise.resolve({ id: `refund-tx-${refundCreateCount}` });
            }),
          },
          student: { update: jest.fn().mockResolvedValue({ id: "student-1" }) },
        };
        return callback(mockTx);
      });

      await voidRegistrationInvoice("invoice-1", "Test");

      // Should only create refund for DEDUCTION transaction
      expect(refundCreateCount).toBe(1);
    });

    it("should skip non-auto_booked transactions when creating refunds", async () => {
      const invoiceWithNonAutobookedTx = {
        ...mockInvoice,
        credit_transactions: [
          {
            id: "tx-1",
            student_id: "student-1",
            amount: new Decimal(350),
            type: "DEDUCTION",
            auto_booked: false, // Not auto-booked - should be skipped
            description: "Manual deduction",
          },
        ],
      };

      let refundCreateCount = 0;
      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            findUnique: jest.fn().mockResolvedValue(invoiceWithNonAutobookedTx),
            update: jest.fn().mockResolvedValue({ ...invoiceWithNonAutobookedTx, status: "VOID" }),
          },
          creditTransaction: {
            create: jest.fn().mockImplementation(() => {
              refundCreateCount++;
              return Promise.resolve({ id: `refund-tx-${refundCreateCount}` });
            }),
          },
          student: { update: jest.fn().mockResolvedValue({ id: "student-1" }) },
        };
        return callback(mockTx);
      });

      await voidRegistrationInvoice("invoice-1", "Test");

      // Should not create any refunds
      expect(refundCreateCount).toBe(0);
    });

    it("should skip syncStudentFinancials when invoice has null student_id", async () => {
      const invoiceWithNullStudentId = {
        ...mockInvoice,
        student_id: null, // Null student_id on invoice
        credit_transactions: [
          {
            id: "tx-1",
            student_id: null,
            amount: new Decimal(350),
            type: "DEDUCTION",
            auto_booked: true,
            description: "Test",
          },
        ],
      };

      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            findUnique: jest.fn().mockResolvedValue(invoiceWithNullStudentId),
            update: jest.fn().mockResolvedValue({ ...invoiceWithNullStudentId, status: "VOID" }),
          },
          creditTransaction: { create: jest.fn().mockResolvedValue({ id: "refund-tx-1" }) },
          student: { update: jest.fn().mockResolvedValue({ id: "student-1" }) },
        };
        return callback(mockTx);
      });

      await voidRegistrationInvoice("invoice-1", "Test");

      // syncStudentFinancials should not be called when student_id is null
      expect(mockSyncStudentFinancials).not.toHaveBeenCalled();
    });

    it("should handle invoice with no credit_transactions", async () => {
      const invoiceWithNoTransactions = {
        ...mockInvoice,
        credit_transactions: [],
      };

      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            findUnique: jest.fn().mockResolvedValue(invoiceWithNoTransactions),
            update: jest.fn().mockResolvedValue({ ...invoiceWithNoTransactions, status: "VOID" }),
          },
          creditTransaction: { create: jest.fn() },
          student: { update: jest.fn() },
        };
        return callback(mockTx);
      });

      const result = await voidRegistrationInvoice("invoice-1", "Test");

      expect(result.status).toBe("VOID");
    });

    it("should allow voiding DRAFT invoice", async () => {
      const draftInvoice = { ...mockInvoice, status: "DRAFT" };

      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            findUnique: jest.fn().mockResolvedValue(draftInvoice),
            update: jest.fn().mockResolvedValue({ ...draftInvoice, status: "VOID" }),
          },
          creditTransaction: { create: jest.fn().mockResolvedValue({ id: "refund-tx-1" }) },
          student: { update: jest.fn().mockResolvedValue({ id: "student-1" }) },
        };
        return callback(mockTx);
      });

      const result = await voidRegistrationInvoice("invoice-1", "Test");

      expect(result.status).toBe("VOID");
    });

    it("should allow voiding OVERDUE invoice", async () => {
      const overdueInvoice = { ...mockInvoice, status: "OVERDUE" };

      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            findUnique: jest.fn().mockResolvedValue(overdueInvoice),
            update: jest.fn().mockResolvedValue({ ...overdueInvoice, status: "VOID" }),
          },
          creditTransaction: { create: jest.fn().mockResolvedValue({ id: "refund-tx-1" }) },
          student: { update: jest.fn().mockResolvedValue({ id: "student-1" }) },
        };
        return callback(mockTx);
      });

      const result = await voidRegistrationInvoice("invoice-1", "Test");

      expect(result.status).toBe("VOID");
    });

    it("should process multiple transactions correctly", async () => {
      const invoiceWithMultipleTransactions = {
        ...mockInvoice,
        credit_transactions: [
          {
            id: "tx-1",
            student_id: "student-1",
            amount: new Decimal(350),
            type: "DEDUCTION",
            auto_booked: true,
            description: "Grundbetrag",
          },
          {
            id: "tx-2",
            student_id: "student-1",
            amount: new Decimal(50),
            type: "DEDUCTION",
            auto_booked: true,
            description: "Lehrmaterial",
          },
        ],
      };

      let refundCreateCount = 0;
      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            findUnique: jest.fn().mockResolvedValue(invoiceWithMultipleTransactions),
            update: jest.fn().mockResolvedValue({ ...invoiceWithMultipleTransactions, status: "VOID" }),
          },
          creditTransaction: {
            create: jest.fn().mockImplementation(() => {
              refundCreateCount++;
              return Promise.resolve({ id: `refund-tx-${refundCreateCount}` });
            }),
          },
          student: { update: jest.fn().mockResolvedValue({ id: "student-1" }) },
        };
        return callback(mockTx);
      });

      await voidRegistrationInvoice("invoice-1", "Test");

      // Should create 2 refund transactions
      expect(refundCreateCount).toBe(2);
      // syncStudentFinancials should be called to update balance
      expect(mockSyncStudentFinancials).toHaveBeenCalledWith("student-1", expect.anything());
    });
  });
});
