import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock Prisma client
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    priceListItem: {
      findMany: jest.fn(),
    },
    creditTransaction: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      aggregate: jest.fn(),
    },
    student: {
      update: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

// Import modules after mocking
const prisma = (await import("../../../../src/prismaClient.js")).default as any;

const {
  autoBookRegistrationFeesService,
  getAutoBookedFeesForStudent,
  refundAutoBookedFee,
  calculateAutoBookedFeesTotal,
} = await import("../../../../src/services/db/fahrschule/registrationFeeService.js");

describe("Registration Fee Service Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("autoBookRegistrationFeesService", () => {
    const mockPriceListItems = [
      {
        id: "item-1",
        entry_type: { name: "Grundbetrag" },
        class: { id: "class-b", name: "Klasse B" },
        class_id: "class-b",
        main_class_price: new Decimal(350),
        charge_per_class: false,
        auto_book_on_registration: true,
        tax_rate: { rate: new Decimal(0.19) },
      },
      {
        id: "item-2",
        entry_type: { name: "Lehrmaterial" },
        class: { id: "class-b", name: "Klasse B" },
        class_id: "class-b",
        main_class_price: new Decimal(50),
        charge_per_class: true,
        auto_book_on_registration: true,
        tax_rate: { rate: new Decimal(0.19) },
      },
    ];

    const mockPriceListItemsMultiClass = [
      {
        id: "item-1",
        entry_type: { name: "Grundbetrag" },
        class: { id: "class-b", name: "Klasse B" },
        class_id: "class-b",
        main_class_price: new Decimal(350),
        charge_per_class: false,
        auto_book_on_registration: true,
        tax_rate: { rate: new Decimal(0.19) },
      },
      {
        id: "item-1a",
        entry_type: { name: "Grundbetrag" },
        class: { id: "class-a", name: "Klasse A" },
        class_id: "class-a",
        main_class_price: new Decimal(400),
        charge_per_class: false,
        auto_book_on_registration: true,
        tax_rate: { rate: new Decimal(0.19) },
      },
      {
        id: "item-2",
        entry_type: { name: "Lehrmaterial" },
        class: { id: "class-b", name: "Klasse B" },
        class_id: "class-b",
        main_class_price: new Decimal(50),
        charge_per_class: true,
        auto_book_on_registration: true,
        tax_rate: { rate: new Decimal(0.19) },
      },
      {
        id: "item-2a",
        entry_type: { name: "Lehrmaterial" },
        class: { id: "class-a", name: "Klasse A" },
        class_id: "class-a",
        main_class_price: new Decimal(60),
        charge_per_class: true,
        auto_book_on_registration: true,
        tax_rate: { rate: new Decimal(0.19) },
      },
    ];

    // Create mock transaction client that mirrors prisma methods
    let mockTxClient: any;

    beforeEach(() => {
      // Setup mock transaction client with all necessary methods
      mockTxClient = {
        priceListItem: {
          findMany: jest.fn().mockResolvedValue(mockPriceListItems),
        },
        creditTransaction: {
          create: jest.fn().mockImplementation((args: any) =>
            Promise.resolve({
              id: `tx-${Date.now()}`,
              ...args.data,
              created_at: new Date(),
            })
          ),
        },
        student: {
          update: jest.fn().mockResolvedValue({ id: "student-1" }),
        },
      };

      // Mock $transaction to execute callback with the mock tx client
      prisma.$transaction.mockImplementation(async (callback: any) => {
        return callback(mockTxClient);
      });

      // Also set up direct prisma mocks for backward compatibility
      prisma.priceListItem.findMany.mockResolvedValue(mockPriceListItems);
      prisma.creditTransaction.create.mockImplementation((args: any) =>
        Promise.resolve({
          id: `tx-${Date.now()}`,
          ...args.data,
          created_at: new Date(),
        })
      );
      prisma.student.update.mockResolvedValue({ id: "student-1" });
    });

    it("should return empty result when no auto-book items exist", async () => {
      // Override mock for this test to return empty array
      mockTxClient.priceListItem.findMany.mockResolvedValue([]);

      const result = await autoBookRegistrationFeesService(
        "student-1",
        ["class-b"],
        "price-list-1"
      );

      expect(result.transactions).toHaveLength(0);
      expect(result.totalAmount.toNumber()).toBe(0);
      expect(result.itemsBooked).toHaveLength(0);
    });

    it("should book fees with auto_book_on_registration=true", async () => {
      const result = await autoBookRegistrationFeesService(
        "student-1",
        ["class-b"],
        "price-list-1"
      );

      // Check that the transaction client's findMany was called with correct params
      expect(mockTxClient.priceListItem.findMany).toHaveBeenCalledWith({
        where: {
          price_list_id: "price-list-1",
          auto_book_on_registration: true,
          status: "ACTIVE",
          deleted_at: null,
          archived_at: null,
        },
        include: {
          entry_type: { select: { name: true } },
          class: { select: { id: true, name: true } },
          tax_rate: { select: { rate: true } },
        },
      });

      expect(result.transactions.length).toBeGreaterThan(0);
    });

    it("should charge once when charge_per_class=false", async () => {
      // Override mock for this test
      mockTxClient.priceListItem.findMany.mockResolvedValue([
        {
          ...mockPriceListItems[0],
          charge_per_class: false,
        },
      ]);

      const result = await autoBookRegistrationFeesService(
        "student-1",
        ["class-b", "class-a"], // Multiple classes
        "price-list-1"
      );

      // Should only create one transaction for Grundbetrag despite multiple classes
      expect(
        result.itemsBooked.filter(item => item.description === "Grundbetrag")
      ).toHaveLength(1);
    });

    it("should charge per class when charge_per_class=true", async () => {
      const multiClassItems = [
        {
          id: "item-1",
          entry_type: { name: "Lehrmaterial" },
          class: { id: "class-b", name: "Klasse B" },
          class_id: "class-b",
          main_class_price: new Decimal(50),
          charge_per_class: true,
          auto_book_on_registration: true,
          tax_rate: { rate: new Decimal(0.19) },
        },
        {
          id: "item-2",
          entry_type: { name: "Lehrmaterial" },
          class: { id: "class-a", name: "Klasse A" },
          class_id: "class-a",
          main_class_price: new Decimal(50),
          charge_per_class: true,
          auto_book_on_registration: true,
          tax_rate: { rate: new Decimal(0.19) },
        },
      ];

      // Override mock for this test
      mockTxClient.priceListItem.findMany.mockResolvedValue(multiClassItems);

      const result = await autoBookRegistrationFeesService(
        "student-1",
        ["class-b", "class-a"],
        "price-list-1"
      );

      // Should create transactions for each class
      expect(
        result.itemsBooked.filter(item => item.description.includes("Lehrmaterial"))
      ).toHaveLength(2);
    });

    it("should create transactions with auto_booked=true", async () => {
      await autoBookRegistrationFeesService("student-1", ["class-b"], "price-list-1");

      // Check the transaction client's creditTransaction.create was called
      expect(mockTxClient.creditTransaction.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          auto_booked: true,
          type: "DEDUCTION",
        }),
      });
    });

    it("should update student.to_pay balance", async () => {
      await autoBookRegistrationFeesService("student-1", ["class-b"], "price-list-1");

      // Check the transaction client's student.update was called
      expect(mockTxClient.student.update).toHaveBeenCalledWith({
        where: { id: "student-1" },
        data: {
          to_pay: {
            increment: expect.any(Number),
          },
        },
      });
    });

    it("should not update to_pay when total is zero", async () => {
      // Override mock for this test to return empty array
      mockTxClient.priceListItem.findMany.mockResolvedValue([]);

      await autoBookRegistrationFeesService("student-1", ["class-b"], "price-list-1");

      // Verify student.update was NOT called
      expect(mockTxClient.student.update).not.toHaveBeenCalled();
    });

    it("should use external transaction client when provided", async () => {
      // Create an external transaction client
      const externalTxClient = {
        priceListItem: {
          findMany: jest.fn().mockResolvedValue(mockPriceListItems),
        },
        creditTransaction: {
          create: jest.fn().mockImplementation((args: any) =>
            Promise.resolve({
              id: `ext-tx-${Date.now()}`,
              ...args.data,
              created_at: new Date(),
            })
          ),
        },
        student: {
          update: jest.fn().mockResolvedValue({ id: "student-1" }),
        },
      };

      const result = await autoBookRegistrationFeesService(
        "student-1",
        ["class-b"],
        "price-list-1",
        externalTxClient as any
      );

      // Should NOT call prisma.$transaction when external client is provided
      expect(prisma.$transaction).not.toHaveBeenCalled();

      // Should use the external client's methods
      expect(externalTxClient.priceListItem.findMany).toHaveBeenCalled();
      expect(externalTxClient.creditTransaction.create).toHaveBeenCalled();
      expect(externalTxClient.student.update).toHaveBeenCalled();
      expect(result.transactions.length).toBeGreaterThan(0);
    });

    it("should handle multiple entry types in a single call", async () => {
      // Mock has both Grundbetrag and Lehrmaterial entry types
      mockTxClient.priceListItem.findMany.mockResolvedValue(mockPriceListItems);

      const result = await autoBookRegistrationFeesService(
        "student-1",
        ["class-b"],
        "price-list-1"
      );

      // Should book both entry types
      expect(result.itemsBooked.length).toBe(2);
      expect(result.itemsBooked.map(item => item.description)).toContain("Grundbetrag");
      expect(result.itemsBooked.map(item => item.description)).toContain(
        "Lehrmaterial - Klasse B"
      );
    });

    it("should calculate correct total amount from multiple items", async () => {
      mockTxClient.priceListItem.findMany.mockResolvedValue(mockPriceListItems);

      const result = await autoBookRegistrationFeesService(
        "student-1",
        ["class-b"],
        "price-list-1"
      );

      // Grundbetrag (350) + Lehrmaterial (50) = 400
      expect(result.totalAmount.toNumber()).toBe(400);
    });

    it("should update student balance with correct total amount", async () => {
      mockTxClient.priceListItem.findMany.mockResolvedValue(mockPriceListItems);

      await autoBookRegistrationFeesService("student-1", ["class-b"], "price-list-1");

      // Verify the exact increment amount (350 + 50 = 400)
      expect(mockTxClient.student.update).toHaveBeenCalledWith({
        where: { id: "student-1" },
        data: {
          to_pay: {
            increment: 400,
          },
        },
      });
    });

    it("should return empty result when classIds array is empty", async () => {
      const result = await autoBookRegistrationFeesService(
        "student-1",
        [], // Empty class array
        "price-list-1"
      );

      // No items can be matched without classes
      expect(result.transactions).toHaveLength(0);
      expect(result.totalAmount.toNumber()).toBe(0);
      expect(result.itemsBooked).toHaveLength(0);
    });

    it("should return empty result when no matching classes found", async () => {
      mockTxClient.priceListItem.findMany.mockResolvedValue(mockPriceListItems);

      const result = await autoBookRegistrationFeesService(
        "student-1",
        ["class-c", "class-d"], // Classes that don't match any price list items
        "price-list-1"
      );

      // No matching items for these classes
      expect(result.transactions).toHaveLength(0);
      expect(result.totalAmount.toNumber()).toBe(0);
      expect(result.itemsBooked).toHaveLength(0);
    });

    it("should handle multiple classes with charge_per_class correctly", async () => {
      mockTxClient.priceListItem.findMany.mockResolvedValue(mockPriceListItemsMultiClass);

      const result = await autoBookRegistrationFeesService(
        "student-1",
        ["class-b", "class-a"],
        "price-list-1"
      );

      // Grundbetrag should be charged once (charge_per_class=false)
      const grundbetragItems = result.itemsBooked.filter(item =>
        item.description === "Grundbetrag"
      );
      expect(grundbetragItems).toHaveLength(1);

      // Lehrmaterial should be charged for each class (charge_per_class=true)
      const lehrmaterialItems = result.itemsBooked.filter(item =>
        item.description.includes("Lehrmaterial")
      );
      expect(lehrmaterialItems).toHaveLength(2);

      // Total: Grundbetrag (350) + Lehrmaterial B (50) + Lehrmaterial A (60) = 460
      expect(result.totalAmount.toNumber()).toBe(460);
    });

    it("should include class information in itemsBooked for charge_per_class items", async () => {
      const chargePerClassItems = [
        {
          id: "item-1",
          entry_type: { name: "Prüfungsgebühr" },
          class: { id: "class-b", name: "Klasse B" },
          class_id: "class-b",
          main_class_price: new Decimal(200),
          charge_per_class: true,
          auto_book_on_registration: true,
          tax_rate: { rate: new Decimal(0.19) },
        },
      ];

      mockTxClient.priceListItem.findMany.mockResolvedValue(chargePerClassItems);

      const result = await autoBookRegistrationFeesService(
        "student-1",
        ["class-b"],
        "price-list-1"
      );

      expect(result.itemsBooked[0]).toMatchObject({
        description: "Prüfungsgebühr - Klasse B",
        classId: "class-b",
        className: "Klasse B",
        priceListItemId: "item-1",
      });
    });

    it("should not include class name in description for non-charge_per_class items", async () => {
      const singleChargeItems = [
        {
          id: "item-1",
          entry_type: { name: "Verwaltungsgebühr" },
          class: { id: "class-b", name: "Klasse B" },
          class_id: "class-b",
          main_class_price: new Decimal(100),
          charge_per_class: false,
          auto_book_on_registration: true,
          tax_rate: { rate: new Decimal(0.19) },
        },
      ];

      mockTxClient.priceListItem.findMany.mockResolvedValue(singleChargeItems);

      const result = await autoBookRegistrationFeesService(
        "student-1",
        ["class-b"],
        "price-list-1"
      );

      // Description should NOT include class name
      expect(result.itemsBooked[0].description).toBe("Verwaltungsgebühr");
    });

    it("should create transactions with correct data structure", async () => {
      mockTxClient.priceListItem.findMany.mockResolvedValue([mockPriceListItems[0]]);

      await autoBookRegistrationFeesService("student-1", ["class-b"], "price-list-1");

      expect(mockTxClient.creditTransaction.create).toHaveBeenCalledWith({
        data: {
          student_id: "student-1",
          amount: new Decimal(350),
          type: "DEDUCTION",
          description: "Grundbetrag",
          date: expect.any(Date),
          auto_booked: true,
          price_list_item_id: "item-1",
        },
      });
    });

    it("should process all classes for charge_per_class items in order", async () => {
      mockTxClient.priceListItem.findMany.mockResolvedValue(mockPriceListItemsMultiClass);

      const result = await autoBookRegistrationFeesService(
        "student-1",
        ["class-b", "class-a"],
        "price-list-1"
      );

      // Verify class B is processed first for Lehrmaterial
      const lehrmaterialItems = result.itemsBooked.filter(item =>
        item.description.includes("Lehrmaterial")
      );
      expect(lehrmaterialItems[0].classId).toBe("class-b");
      expect(lehrmaterialItems[1].classId).toBe("class-a");
    });

    it("should skip classes without matching price list items for charge_per_class", async () => {
      // Only class B has price list items
      mockTxClient.priceListItem.findMany.mockResolvedValue([
        {
          id: "item-1",
          entry_type: { name: "Lehrmaterial" },
          class: { id: "class-b", name: "Klasse B" },
          class_id: "class-b",
          main_class_price: new Decimal(50),
          charge_per_class: true,
          auto_book_on_registration: true,
          tax_rate: { rate: new Decimal(0.19) },
        },
      ]);

      const result = await autoBookRegistrationFeesService(
        "student-1",
        ["class-b", "class-c"], // class-c has no price list item
        "price-list-1"
      );

      // Should only book for class-b
      expect(result.itemsBooked).toHaveLength(1);
      expect(result.itemsBooked[0].classId).toBe("class-b");
    });
  });

  describe("getAutoBookedFeesForStudent", () => {
    it("should return auto-booked transactions for student", async () => {
      const mockTransactions = [
        {
          id: "tx-1",
          student_id: "student-1",
          amount: new Decimal(350),
          auto_booked: true,
          type: "DEDUCTION",
        },
      ];

      prisma.creditTransaction.findMany.mockResolvedValue(mockTransactions);

      const result = await getAutoBookedFeesForStudent("student-1");

      expect(prisma.creditTransaction.findMany).toHaveBeenCalledWith({
        where: {
          student_id: "student-1",
          auto_booked: true,
          deleted_at: null,
        },
        include: {
          price_list_item: {
            include: {
              entry_type: true,
              class: true,
            },
          },
        },
        orderBy: {
          created_at: "desc",
        },
      });

      expect(result).toEqual(mockTransactions);
    });

    it("should return empty array when no auto-booked fees exist", async () => {
      prisma.creditTransaction.findMany.mockResolvedValue([]);

      const result = await getAutoBookedFeesForStudent("student-1");

      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
    });

    it("should return multiple transactions sorted by created_at desc", async () => {
      const mockTransactions = [
        {
          id: "tx-2",
          student_id: "student-1",
          amount: new Decimal(50),
          auto_booked: true,
          type: "DEDUCTION",
          created_at: new Date("2024-01-02"),
        },
        {
          id: "tx-1",
          student_id: "student-1",
          amount: new Decimal(350),
          auto_booked: true,
          type: "DEDUCTION",
          created_at: new Date("2024-01-01"),
        },
      ];

      prisma.creditTransaction.findMany.mockResolvedValue(mockTransactions);

      const result = await getAutoBookedFeesForStudent("student-1");

      expect(result).toHaveLength(2);
      expect(prisma.creditTransaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: {
            created_at: "desc",
          },
        })
      );
    });

    it("should include price_list_item with entry_type and class relations", async () => {
      const mockTransactionsWithRelations = [
        {
          id: "tx-1",
          student_id: "student-1",
          amount: new Decimal(350),
          auto_booked: true,
          type: "DEDUCTION",
          price_list_item: {
            id: "item-1",
            entry_type: {
              id: "entry-1",
              name: "Grundbetrag",
            },
            class: {
              id: "class-b",
              name: "Klasse B",
            },
          },
        },
      ];

      prisma.creditTransaction.findMany.mockResolvedValue(mockTransactionsWithRelations);

      const result = await getAutoBookedFeesForStudent("student-1");

      expect(result[0].price_list_item).toBeDefined();
      expect(result[0].price_list_item.entry_type.name).toBe("Grundbetrag");
      expect(result[0].price_list_item.class.name).toBe("Klasse B");
    });
  });

  describe("refundAutoBookedFee", () => {
    const mockOriginalTransaction = {
      id: "tx-1",
      student_id: "student-1",
      amount: new Decimal(350),
      auto_booked: true,
      type: "DEDUCTION",
      description: "Grundbetrag",
      price_list_item_id: "item-1",
    };

    let mockTxClient: any;

    beforeEach(() => {
      mockTxClient = {
        creditTransaction: {
          create: jest.fn().mockResolvedValue({
            id: "refund-tx-1",
            type: "REFUND",
            amount: mockOriginalTransaction.amount,
            student_id: mockOriginalTransaction.student_id,
            description: `Rückerstattung: ${mockOriginalTransaction.description}`,
          }),
        },
        student: {
          update: jest.fn().mockResolvedValue({ id: "student-1" }),
        },
      };

      prisma.creditTransaction.findUnique.mockResolvedValue(mockOriginalTransaction);
      prisma.$transaction.mockImplementation(async (callback: any) => {
        return callback(mockTxClient);
      });
    });

    it("should throw error if transaction not found", async () => {
      prisma.creditTransaction.findUnique.mockResolvedValue(null);

      await expect(refundAutoBookedFee("nonexistent", "refund reason")).rejects.toThrow(
        "Transaction not found"
      );
    });

    it("should throw error if transaction was not auto-booked", async () => {
      prisma.creditTransaction.findUnique.mockResolvedValue({
        ...mockOriginalTransaction,
        auto_booked: false,
      });

      await expect(refundAutoBookedFee("tx-1", "refund reason")).rejects.toThrow(
        "Transaction was not auto-booked"
      );
    });

    it("should throw error if transaction is not a deduction", async () => {
      prisma.creditTransaction.findUnique.mockResolvedValue({
        ...mockOriginalTransaction,
        type: "ADDITION",
      });

      await expect(refundAutoBookedFee("tx-1", "refund reason")).rejects.toThrow(
        "Can only refund deduction transactions"
      );
    });

    it("should throw error if transaction type is REFUND", async () => {
      prisma.creditTransaction.findUnique.mockResolvedValue({
        ...mockOriginalTransaction,
        type: "REFUND",
      });

      await expect(refundAutoBookedFee("tx-1", "refund reason")).rejects.toThrow(
        "Can only refund deduction transactions"
      );
    });

    it("should create refund transaction and update student balance", async () => {
      const result = await refundAutoBookedFee("tx-1", "Student cancelled registration");

      expect(prisma.$transaction).toHaveBeenCalled();
      expect(result).toBeDefined();
    });

    it("should create refund transaction with correct data", async () => {
      await refundAutoBookedFee("tx-1", "Student requested cancellation");

      expect(mockTxClient.creditTransaction.create).toHaveBeenCalledWith({
        data: {
          student_id: "student-1",
          amount: new Decimal(350),
          type: "REFUND",
          description: "Rückerstattung: Grundbetrag",
          date: expect.any(Date),
          auto_booked: false, // Refunds are not auto-booked
          original_transaction_id: "tx-1",
          refund_reason: "Student requested cancellation",
          price_list_item_id: "item-1",
        },
      });
    });

    it("should decrement student to_pay balance by refund amount", async () => {
      await refundAutoBookedFee("tx-1", "Refund reason");

      expect(mockTxClient.student.update).toHaveBeenCalledWith({
        where: { id: "student-1" },
        data: {
          to_pay: {
            decrement: 350, // Same as original amount
          },
        },
      });
    });

    it("should not update student balance if student_id is null", async () => {
      prisma.creditTransaction.findUnique.mockResolvedValue({
        ...mockOriginalTransaction,
        student_id: null,
      });

      await refundAutoBookedFee("tx-1", "Refund reason");

      // student.update should not be called when student_id is null
      expect(mockTxClient.student.update).not.toHaveBeenCalled();
    });

    it("should return the created refund transaction", async () => {
      const result = await refundAutoBookedFee("tx-1", "Refund reason");

      expect(result).toMatchObject({
        id: "refund-tx-1",
        type: "REFUND",
      });
    });

    it("should link refund to original transaction via original_transaction_id", async () => {
      await refundAutoBookedFee("tx-1", "Refund reason");

      expect(mockTxClient.creditTransaction.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          original_transaction_id: "tx-1",
        }),
      });
    });

    it("should store the refund reason", async () => {
      const reason = "Student moved to another city";
      await refundAutoBookedFee("tx-1", reason);

      expect(mockTxClient.creditTransaction.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          refund_reason: reason,
        }),
      });
    });

    it("should preserve price_list_item_id in refund transaction", async () => {
      await refundAutoBookedFee("tx-1", "Refund reason");

      expect(mockTxClient.creditTransaction.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          price_list_item_id: "item-1",
        }),
      });
    });

    it("should handle refund for different amounts", async () => {
      const highValueTransaction = {
        ...mockOriginalTransaction,
        amount: new Decimal(1500),
      };
      prisma.creditTransaction.findUnique.mockResolvedValue(highValueTransaction);

      await refundAutoBookedFee("tx-1", "Refund reason");

      expect(mockTxClient.creditTransaction.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          amount: new Decimal(1500),
        }),
      });

      expect(mockTxClient.student.update).toHaveBeenCalledWith({
        where: { id: "student-1" },
        data: {
          to_pay: {
            decrement: 1500,
          },
        },
      });
    });
  });

  describe("calculateAutoBookedFeesTotal", () => {
    it("should calculate total auto-booked fees", async () => {
      prisma.creditTransaction.aggregate.mockResolvedValue({
        _sum: {
          amount: new Decimal(400),
        },
      });

      const result = await calculateAutoBookedFeesTotal("student-1");

      expect(prisma.creditTransaction.aggregate).toHaveBeenCalledWith({
        where: {
          student_id: "student-1",
          auto_booked: true,
          type: "DEDUCTION",
          deleted_at: null,
        },
        _sum: {
          amount: true,
        },
      });

      expect(result.toNumber()).toBe(400);
    });

    it("should return zero when no auto-booked fees exist", async () => {
      prisma.creditTransaction.aggregate.mockResolvedValue({
        _sum: {
          amount: null,
        },
      });

      const result = await calculateAutoBookedFeesTotal("student-1");

      expect(result.toNumber()).toBe(0);
    });
  });
});
