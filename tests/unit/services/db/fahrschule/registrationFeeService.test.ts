/**
 * Registration Fee Service Unit Tests
 *
 * Tests automatic booking of registration fees:
 * - autoBookRegistrationFeesService - Auto-book fees when student is created
 * - getAutoBookedFeesForStudent - Get all auto-booked fees
 * - refundAutoBookedFee - Refund an auto-booked fee
 * - calculateAutoBookedFeesTotal - Calculate total auto-booked fees
 *
 * CRITICAL: Tests atomic transactions and financial calculations
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock transaction client
const mockTxClient = {
  priceListItem: {
    findMany: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
  },
  creditTransaction: {
    create: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
    findMany: jest.fn() as jest.Mock<any>,
    aggregate: jest.fn() as jest.Mock<any>,
  },
  student: {
    update: jest.fn() as jest.Mock<any>,
  },
};

// Mock Prisma client
const mockPrisma = {
  priceListItem: {
    findMany: jest.fn() as jest.Mock<any>,
  },
  creditTransaction: {
    create: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
    findMany: jest.fn() as jest.Mock<any>,
    aggregate: jest.fn() as jest.Mock<any>,
  },
  student: {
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
  autoBookRegistrationFeesService,
  getAutoBookedFeesForStudent,
  refundAutoBookedFee,
  calculateAutoBookedFeesTotal,
} = await import("../../../../../src/services/db/fahrschule/registrationFeeService.js");

describe("RegistrationFeeService", () => {
  const studentId = "student-123";
  const classIds = ["class-b", "class-be"];
  const priceListId = "price-list-123";

  const mockPriceListItem = {
    id: "price-item-1",
    price_list_id: priceListId,
    auto_book_on_registration: true,
    status: "ACTIVE",
    charge_per_class: false,
    main_class_price: new Decimal(50),
    class_id: "class-b",
    entry_type: { name: "Anmeldegebühr" },
    class: { id: "class-b", name: "Klasse B" },
    tax_rate: { rate: new Decimal(0.19) },
  };

  const mockCreditTransaction = {
    id: "tx-123",
    student_id: studentId,
    amount: new Decimal(50),
    type: "DEDUCTION",
    description: "Anmeldegebühr",
    date: new Date(),
    auto_booked: true,
    price_list_item_id: "price-item-1",
  };

  beforeEach(() => {
    jest.clearAllMocks();
    // Reset mock tx client
    Object.values(mockTxClient.priceListItem).forEach((fn: any) => fn.mockReset());
    Object.values(mockTxClient.creditTransaction).forEach((fn: any) => fn.mockReset());
    Object.values(mockTxClient.student).forEach((fn: any) => fn.mockReset());
    // Set default for priceListItem.findUnique (used in refundAutoBookedFee)
    mockTxClient.priceListItem.findUnique.mockResolvedValue({
      id: "price-item-1",
      tax_rate: { rate: new Decimal(0.19) },
    });
  });

  describe("autoBookRegistrationFeesService", () => {
    it("should auto-book registration fees for a student", async () => {
      mockTxClient.priceListItem.findMany.mockResolvedValue([mockPriceListItem]);
      mockTxClient.creditTransaction.create.mockResolvedValue(mockCreditTransaction);
      mockTxClient.student.update.mockResolvedValue({ id: studentId });

      const result = await autoBookRegistrationFeesService(
        studentId,
        classIds,
        priceListId
      );

      expect(result.transactions).toHaveLength(1);
      expect(result.totalAmount).toEqual(new Decimal(50));
      expect(result.itemsBooked).toHaveLength(1);
      expect(result.itemsBooked[0].description).toBe("Anmeldegebühr");
    });

    it("should return empty result when no auto-book items exist", async () => {
      mockTxClient.priceListItem.findMany.mockResolvedValue([]);

      const result = await autoBookRegistrationFeesService(
        studentId,
        classIds,
        priceListId
      );

      expect(result.transactions).toHaveLength(0);
      expect(result.totalAmount).toEqual(new Decimal(0));
      expect(result.itemsBooked).toHaveLength(0);
    });

    it("should charge per class when charge_per_class is true", async () => {
      const perClassItem = {
        ...mockPriceListItem,
        charge_per_class: true,
      };
      const perClassItemBE = {
        ...perClassItem,
        id: "price-item-2",
        class_id: "class-be",
        class: { id: "class-be", name: "Klasse BE" },
      };

      mockTxClient.priceListItem.findMany.mockResolvedValue([
        perClassItem,
        perClassItemBE,
      ]);
      mockTxClient.creditTransaction.create
        .mockResolvedValueOnce({
          ...mockCreditTransaction,
          description: "Anmeldegebühr - Klasse B",
        })
        .mockResolvedValueOnce({
          ...mockCreditTransaction,
          id: "tx-456",
          description: "Anmeldegebühr - Klasse BE",
        });
      mockTxClient.student.update.mockResolvedValue({ id: studentId });

      const result = await autoBookRegistrationFeesService(
        studentId,
        classIds,
        priceListId
      );

      expect(result.transactions).toHaveLength(2);
      expect(result.totalAmount).toEqual(new Decimal(100)); // 50 * 2 classes
      expect(mockTxClient.creditTransaction.create).toHaveBeenCalledTimes(2);
    });

    it("should charge once when charge_per_class is false", async () => {
      mockTxClient.priceListItem.findMany.mockResolvedValue([mockPriceListItem]);
      mockTxClient.creditTransaction.create.mockResolvedValue(mockCreditTransaction);
      mockTxClient.student.update.mockResolvedValue({ id: studentId });

      const result = await autoBookRegistrationFeesService(
        studentId,
        classIds,
        priceListId
      );

      // Only one charge even though student has multiple classes
      expect(result.transactions).toHaveLength(1);
      expect(result.totalAmount).toEqual(new Decimal(50));
    });

    it("should not update student to_pay balance directly (handled by registrationInvoiceService)", async () => {
      mockTxClient.priceListItem.findMany.mockResolvedValue([mockPriceListItem]);
      mockTxClient.creditTransaction.create.mockResolvedValue(mockCreditTransaction);

      await autoBookRegistrationFeesService(studentId, classIds, priceListId);

      // student.update is NOT called - to_pay update moved to registrationInvoiceService
      expect(mockTxClient.student.update).not.toHaveBeenCalled();
    });

    it("should query only active auto-book items", async () => {
      mockTxClient.priceListItem.findMany.mockResolvedValue([]);

      await autoBookRegistrationFeesService(studentId, classIds, priceListId);

      expect(mockTxClient.priceListItem.findMany).toHaveBeenCalledWith({
        where: {
          price_list_id: priceListId,
          auto_book_on_registration: true,
          status: "ACTIVE",
          deleted_at: null,
          archived_at: null,
        },
        include: expect.any(Object),
      });
    });

    it("should use provided transaction client", async () => {
      const customTx = {
        priceListItem: {
          findMany: jest.fn().mockResolvedValue([]),
        },
        creditTransaction: {
          create: jest.fn(),
        },
        student: {
          update: jest.fn(),
        },
      };

      await autoBookRegistrationFeesService(
        studentId,
        classIds,
        priceListId,
        customTx as any
      );

      expect(customTx.priceListItem.findMany).toHaveBeenCalled();
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it("should not update student balance when totalAmount is zero", async () => {
      mockTxClient.priceListItem.findMany.mockResolvedValue([]);

      await autoBookRegistrationFeesService(studentId, classIds, priceListId);

      expect(mockTxClient.student.update).not.toHaveBeenCalled();
    });

    it("should handle multiple entry types", async () => {
      const items = [
        mockPriceListItem,
        {
          ...mockPriceListItem,
          id: "price-item-2",
          main_class_price: new Decimal(30),
          entry_type: { name: "Lehrmaterial" },
        },
      ];

      mockTxClient.priceListItem.findMany.mockResolvedValue(items);
      mockTxClient.creditTransaction.create
        .mockResolvedValueOnce(mockCreditTransaction)
        .mockResolvedValueOnce({
          ...mockCreditTransaction,
          id: "tx-456",
          amount: new Decimal(30),
        });
      mockTxClient.student.update.mockResolvedValue({ id: studentId });

      const result = await autoBookRegistrationFeesService(
        studentId,
        classIds,
        priceListId
      );

      expect(result.transactions).toHaveLength(2);
      expect(result.totalAmount).toEqual(new Decimal(80)); // 50 + 30
    });
  });

  describe("getAutoBookedFeesForStudent", () => {
    it("should return all auto-booked fees for a student", async () => {
      const transactions = [
        mockCreditTransaction,
        { ...mockCreditTransaction, id: "tx-456" },
      ];
      mockPrisma.creditTransaction.findMany.mockResolvedValue(transactions);

      const result = await getAutoBookedFeesForStudent(studentId);

      expect(result).toHaveLength(2);
      expect(mockPrisma.creditTransaction.findMany).toHaveBeenCalledWith({
        where: {
          student_id: studentId,
          auto_booked: true,
          deleted_at: null,
        },
        include: expect.any(Object),
        orderBy: { created_at: "desc" },
      });
    });

    it("should return empty array when no auto-booked fees exist", async () => {
      mockPrisma.creditTransaction.findMany.mockResolvedValue([]);

      const result = await getAutoBookedFeesForStudent(studentId);

      expect(result).toEqual([]);
    });
  });

  describe("refundAutoBookedFee", () => {
    it("should refund an auto-booked fee", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue(mockCreditTransaction);
      mockTxClient.creditTransaction.create.mockResolvedValue({
        ...mockCreditTransaction,
        id: "refund-tx",
        type: "REFUND",
        description: "Rückerstattung: Anmeldegebühr",
      });
      mockTxClient.student.update.mockResolvedValue({ id: studentId });

      const result = await refundAutoBookedFee("tx-123", "Student withdrew");

      expect(result.type).toBe("REFUND");
      expect(mockTxClient.creditTransaction.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          student_id: studentId,
          amount: new Decimal(50),
          type: "REFUND",
          description: "Rückerstattung: Anmeldegebühr",
          auto_booked: false,
          original_transaction_id: "tx-123",
          refund_reason: "Student withdrew",
        }),
      });
    });

    it("should decrement student to_pay balance by gross amount (including tax)", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue(mockCreditTransaction);
      mockTxClient.creditTransaction.create.mockResolvedValue({
        ...mockCreditTransaction,
        type: "REFUND",
      });
      mockTxClient.student.update.mockResolvedValue({ id: studentId });

      await refundAutoBookedFee("tx-123", "Refund reason");

      // Gross amount = 50 + (50 * 0.19) = 59.5
      expect(mockTxClient.student.update).toHaveBeenCalledWith({
        where: { id: studentId },
        data: {
          to_pay: {
            decrement: 59.5,
          },
        },
      });
    });

    it("should throw error when transaction not found", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue(null);

      await expect(
        refundAutoBookedFee("nonexistent", "Reason")
      ).rejects.toThrow(/not found/i);
    });

    it("should throw error when transaction was not auto-booked", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue({
        ...mockCreditTransaction,
        auto_booked: false,
      });

      await expect(
        refundAutoBookedFee("tx-123", "Reason")
      ).rejects.toThrow(/not auto-booked/i);
    });

    it("should throw error when transaction is not a deduction", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue({
        ...mockCreditTransaction,
        type: "TOP_UP",
      });

      await expect(
        refundAutoBookedFee("tx-123", "Reason")
      ).rejects.toThrow(/deduction/i);
    });
  });

  describe("calculateAutoBookedFeesTotal", () => {
    it("should calculate total of auto-booked fees", async () => {
      mockPrisma.creditTransaction.aggregate.mockResolvedValue({
        _sum: {
          amount: new Decimal(150),
        },
      });

      const result = await calculateAutoBookedFeesTotal(studentId);

      expect(result).toEqual(new Decimal(150));
      expect(mockPrisma.creditTransaction.aggregate).toHaveBeenCalledWith({
        where: {
          student_id: studentId,
          auto_booked: true,
          type: "DEDUCTION",
          deleted_at: null,
        },
        _sum: {
          amount: true,
        },
      });
    });

    it("should return zero when no auto-booked fees exist", async () => {
      mockPrisma.creditTransaction.aggregate.mockResolvedValue({
        _sum: {
          amount: null,
        },
      });

      const result = await calculateAutoBookedFeesTotal(studentId);

      expect(result).toEqual(new Decimal(0));
    });
  });

  describe("Decimal Precision", () => {
    it("should handle precise decimal amounts", async () => {
      const preciseItem = {
        ...mockPriceListItem,
        main_class_price: new Decimal("49.99"),
      };

      mockTxClient.priceListItem.findMany.mockResolvedValue([preciseItem]);
      mockTxClient.creditTransaction.create.mockResolvedValue({
        ...mockCreditTransaction,
        amount: new Decimal("49.99"),
      });
      mockTxClient.student.update.mockResolvedValue({ id: studentId });

      const result = await autoBookRegistrationFeesService(
        studentId,
        classIds,
        priceListId
      );

      expect(result.totalAmount.toString()).toBe("49.99");
    });

    it("should correctly sum multiple precise amounts", async () => {
      const items = [
        { ...mockPriceListItem, main_class_price: new Decimal("33.33") },
        {
          ...mockPriceListItem,
          id: "item-2",
          main_class_price: new Decimal("66.67"),
          entry_type: { name: "Other Fee" },
        },
      ];

      mockTxClient.priceListItem.findMany.mockResolvedValue(items);
      mockTxClient.creditTransaction.create
        .mockResolvedValueOnce({ ...mockCreditTransaction, amount: new Decimal("33.33") })
        .mockResolvedValueOnce({ ...mockCreditTransaction, amount: new Decimal("66.67") });
      mockTxClient.student.update.mockResolvedValue({ id: studentId });

      const result = await autoBookRegistrationFeesService(
        studentId,
        classIds,
        priceListId
      );

      expect(result.totalAmount.toString()).toBe("100");
    });
  });

  describe("Edge Cases", () => {
    it("should handle empty classIds array", async () => {
      mockTxClient.priceListItem.findMany.mockResolvedValue([mockPriceListItem]);

      const result = await autoBookRegistrationFeesService(
        studentId,
        [], // No classes
        priceListId
      );

      // No matching class, so no fees booked
      expect(result.transactions).toHaveLength(0);
      expect(result.totalAmount).toEqual(new Decimal(0));
    });

    it("should handle charge_per_class with no matching items", async () => {
      const perClassItem = {
        ...mockPriceListItem,
        charge_per_class: true,
        class_id: "class-a", // Different class
      };

      mockTxClient.priceListItem.findMany.mockResolvedValue([perClassItem]);

      const result = await autoBookRegistrationFeesService(
        studentId,
        classIds, // Only has class-b, class-be
        priceListId
      );

      // class-a not in student's classes
      expect(result.transactions).toHaveLength(0);
    });
  });
});
