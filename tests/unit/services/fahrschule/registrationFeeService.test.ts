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

    beforeEach(() => {
      prisma.creditTransaction.findUnique.mockResolvedValue(mockOriginalTransaction);
      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          creditTransaction: {
            create: jest.fn().mockResolvedValue({
              id: "refund-tx-1",
              type: "REFUND",
              amount: mockOriginalTransaction.amount,
            }),
          },
          student: {
            update: jest.fn().mockResolvedValue({ id: "student-1" }),
          },
        };
        return callback(mockTx);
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

    it("should create refund transaction and update student balance", async () => {
      const result = await refundAutoBookedFee("tx-1", "Student cancelled registration");

      expect(prisma.$transaction).toHaveBeenCalled();
      expect(result).toBeDefined();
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
