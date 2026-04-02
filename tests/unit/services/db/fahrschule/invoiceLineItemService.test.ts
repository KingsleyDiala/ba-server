/**
 * Invoice Line Item Service Unit Tests
 *
 * Tests line item CRUD and invoice total recalculation:
 * - getInvoiceLineItemsService - Get all line items for an invoice
 * - getInvoiceLineItemService - Get single line item by ID
 * - createInvoiceLineItemService - Create line item with tax calculation
 * - updateInvoiceLineItemService - Update line item and recalculate totals
 * - deleteInvoiceLineItemService - Delete line item and recalculate totals
 * - recalculateInvoiceTotals - Recalculate invoice totals from line items
 *
 * CRITICAL: Tests atomic transactions and decimal precision for financial accuracy
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock UUID
jest.unstable_mockModule("uuid", () => ({
  __esModule: true,
  v4: jest.fn().mockReturnValue("generated-uuid"),
}));

// Mock Prisma client with $transaction
// Use a single mock tx client that persists across tests
const mockTxClient = {
  trainingInvoice: {
    findFirst: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  invoice_line_items: {
    findMany: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
    delete: jest.fn() as jest.Mock<any>,
  },
};

const mockPrisma = {
  invoice_line_items: {
    findMany: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
  },
  trainingInvoice: {
    findFirst: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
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

// Mock app error
jest.unstable_mockModule("../../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  NotFoundError: class NotFoundError extends Error {
    statusCode = 404;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
    },
  },
}));

// Import error class
const { NotFoundError } = await import("../../../../../src/middleware/appError.js");

// Import service after mocking
const {
  getInvoiceLineItemsService,
  getInvoiceLineItemService,
  createInvoiceLineItemService,
  updateInvoiceLineItemService,
  deleteInvoiceLineItemService,
  recalculateInvoiceTotals,
} = await import("../../../../../src/services/db/fahrschule/invoiceLineItemService.js");

describe("InvoiceLineItemService", () => {
  const mockInvoice = {
    id: "invoice-123",
    student_id: "student-123",
    subtotal: new Decimal(100),
    tax_amount: new Decimal(19),
    total_amount: new Decimal(119),
    amount_paid: new Decimal(0),
    balance_due: new Decimal(119),
    status: "SENT",
  };

  const mockLineItem = {
    id: "line-item-123",
    invoice_id: "invoice-123",
    description: "Fahrstunde B",
    quantity: 2,
    unit_price: new Decimal(50),
    tax_rate: new Decimal(0.19),
    line_total: new Decimal(100),
    line_tax: new Decimal(19),
    category: "ALL",
    created_at: new Date(),
    TrainingInvoice: mockInvoice,
    coupons: [],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    // Reset all mock tx client functions
    Object.values(mockTxClient.trainingInvoice).forEach((fn: any) => fn.mockReset());
    Object.values(mockTxClient.invoice_line_items).forEach((fn: any) => fn.mockReset());
  });

  describe("getInvoiceLineItemsService", () => {
    it("should return all line items for an invoice", async () => {
      const items = [mockLineItem, { ...mockLineItem, id: "line-item-456" }];
      mockPrisma.invoice_line_items.findMany.mockResolvedValue(items);

      const result = await getInvoiceLineItemsService("invoice-123");

      expect(result).toHaveLength(2);
      expect(mockPrisma.invoice_line_items.findMany).toHaveBeenCalledWith({
        where: { invoice_id: "invoice-123" },
        include: expect.any(Object),
        orderBy: { created_at: "asc" },
      });
    });

    it("should return empty array when no line items exist", async () => {
      mockPrisma.invoice_line_items.findMany.mockResolvedValue([]);

      const result = await getInvoiceLineItemsService("invoice-123");

      expect(result).toEqual([]);
    });
  });

  describe("getInvoiceLineItemService", () => {
    it("should return a single line item by ID", async () => {
      mockPrisma.invoice_line_items.findUnique.mockResolvedValue(mockLineItem);

      const result = await getInvoiceLineItemService("line-item-123");

      expect(result).toEqual(mockLineItem);
      expect(mockPrisma.invoice_line_items.findUnique).toHaveBeenCalledWith({
        where: { id: "line-item-123" },
        include: expect.any(Object),
      });
    });

    it("should throw NotFoundError when line item does not exist", async () => {
      mockPrisma.invoice_line_items.findUnique.mockResolvedValue(null);

      await expect(getInvoiceLineItemService("nonexistent")).rejects.toThrow(NotFoundError);
    });
  });

  describe("createInvoiceLineItemService", () => {
    it("should create a line item with correct tax calculations", async () => {
      mockTxClient.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockTxClient.invoice_line_items.create.mockResolvedValue({
        ...mockLineItem,
        id: "generated-uuid",
      });
      mockTxClient.invoice_line_items.findMany.mockResolvedValue([
        { ...mockLineItem, id: "generated-uuid" },
      ]);
      mockTxClient.trainingInvoice.update.mockResolvedValue(mockInvoice);

      const result = await createInvoiceLineItemService({
        invoice_id: "invoice-123",
        description: "Fahrstunde B",
        quantity: 2,
        unit_price: 50,
      });

      expect(mockPrisma.$transaction).toHaveBeenCalled();
      expect(mockTxClient.invoice_line_items.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          id: "generated-uuid",
          description: "Fahrstunde B",
          quantity: 2,
          unit_price: new Decimal(50),
          tax_rate: new Decimal(0.19), // Default tax rate
          line_total: new Decimal(100), // 50 * 2
          line_tax: new Decimal(19), // 100 * 0.19
          category: "ALL",
        }),
        include: expect.any(Object),
      });
    });

    it("should throw NotFoundError when invoice does not exist", async () => {
      mockTxClient.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(
        createInvoiceLineItemService({
          invoice_id: "nonexistent",
          description: "Test",
          unit_price: 50,
        })
      ).rejects.toThrow(NotFoundError);
    });

    it("should use custom tax rate when provided", async () => {
      mockTxClient.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockTxClient.invoice_line_items.create.mockResolvedValue(mockLineItem);
      mockTxClient.invoice_line_items.findMany.mockResolvedValue([mockLineItem]);
      mockTxClient.trainingInvoice.update.mockResolvedValue(mockInvoice);

      await createInvoiceLineItemService({
        invoice_id: "invoice-123",
        description: "Lehrmaterial",
        unit_price: 30,
        tax_rate: 0.07, // Reduced tax rate for books
      });

      expect(mockTxClient.invoice_line_items.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          tax_rate: new Decimal(0.07),
          line_total: new Decimal(30),
          line_tax: new Decimal(2.1), // 30 * 0.07
        }),
        include: expect.any(Object),
      });
    });

    it("should use quantity of 1 when not provided", async () => {
      mockTxClient.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockTxClient.invoice_line_items.create.mockResolvedValue(mockLineItem);
      mockTxClient.invoice_line_items.findMany.mockResolvedValue([mockLineItem]);
      mockTxClient.trainingInvoice.update.mockResolvedValue(mockInvoice);

      await createInvoiceLineItemService({
        invoice_id: "invoice-123",
        description: "Single item",
        unit_price: 100,
      });

      expect(mockTxClient.invoice_line_items.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          quantity: 1,
          line_total: new Decimal(100),
        }),
        include: expect.any(Object),
      });
    });

    it("should recalculate invoice totals after creation", async () => {
      mockTxClient.trainingInvoice.findUnique
        .mockResolvedValueOnce(mockInvoice) // For validation
        .mockResolvedValueOnce({ ...mockInvoice, amount_paid: new Decimal(50) }); // For recalculation
      mockTxClient.invoice_line_items.create.mockResolvedValue(mockLineItem);
      mockTxClient.invoice_line_items.findMany.mockResolvedValue([
        {
          line_total: new Decimal(100),
          line_tax: new Decimal(19),
        },
      ]);
      mockTxClient.trainingInvoice.update.mockResolvedValue(mockInvoice);

      await createInvoiceLineItemService({
        invoice_id: "invoice-123",
        description: "Test",
        unit_price: 100,
      });

      expect(mockTxClient.trainingInvoice.update).toHaveBeenCalledWith({
        where: { id: "invoice-123" },
        data: {
          subtotal: new Decimal(100),
          tax_amount: new Decimal(19),
          total_amount: new Decimal(119),
          balance_due: new Decimal(69), // 119 - 50 (amount_paid)
        },
      });
    });
  });

  describe("updateInvoiceLineItemService", () => {
    it("should update line item and recalculate totals", async () => {
      const existingItem = {
        id: "line-item-123",
        invoice_id: "invoice-123",
        unit_price: new Decimal(50),
        tax_rate: new Decimal(0.19),
        quantity: 2,
      };

      mockTxClient.invoice_line_items.findUnique.mockResolvedValue(existingItem);
      mockTxClient.invoice_line_items.update.mockResolvedValue({
        ...mockLineItem,
        unit_price: new Decimal(60),
        line_total: new Decimal(120),
        line_tax: new Decimal(22.8),
      });
      mockTxClient.invoice_line_items.findMany.mockResolvedValue([
        {
          line_total: new Decimal(120),
          line_tax: new Decimal(22.8),
        },
      ]);
      mockTxClient.trainingInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        amount_paid: new Decimal(0),
      });
      mockTxClient.trainingInvoice.update.mockResolvedValue(mockInvoice);

      const result = await updateInvoiceLineItemService("line-item-123", {
        unit_price: 60,
      });

      expect(mockTxClient.invoice_line_items.update).toHaveBeenCalledWith({
        where: { id: "line-item-123" },
        data: expect.objectContaining({
          unit_price: new Decimal(60),
          line_total: new Decimal(120), // 60 * 2
          line_tax: new Decimal(22.8), // 120 * 0.19
        }),
        include: expect.any(Object),
      });
    });

    it("should throw NotFoundError when line item does not exist", async () => {
      mockTxClient.invoice_line_items.findUnique.mockResolvedValue(null);

      await expect(
        updateInvoiceLineItemService("nonexistent", { unit_price: 60 })
      ).rejects.toThrow(NotFoundError);
    });

    it("should update quantity and recalculate totals", async () => {
      mockTxClient.invoice_line_items.findUnique.mockResolvedValue({
        id: "line-item-123",
        invoice_id: "invoice-123",
        unit_price: new Decimal(50),
        tax_rate: new Decimal(0.19),
        quantity: 2,
      });
      mockTxClient.invoice_line_items.update.mockResolvedValue(mockLineItem);
      mockTxClient.invoice_line_items.findMany.mockResolvedValue([
        { line_total: new Decimal(150), line_tax: new Decimal(28.5) },
      ]);
      mockTxClient.trainingInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        amount_paid: new Decimal(0),
      });
      mockTxClient.trainingInvoice.update.mockResolvedValue(mockInvoice);

      await updateInvoiceLineItemService("line-item-123", {
        quantity: 3,
      });

      expect(mockTxClient.invoice_line_items.update).toHaveBeenCalledWith({
        where: { id: "line-item-123" },
        data: expect.objectContaining({
          quantity: 3,
          line_total: new Decimal(150), // 50 * 3
          line_tax: new Decimal(28.5), // 150 * 0.19
        }),
        include: expect.any(Object),
      });
    });

    it("should update tax rate and recalculate line tax", async () => {
      mockTxClient.invoice_line_items.findUnique.mockResolvedValue({
        id: "line-item-123",
        invoice_id: "invoice-123",
        unit_price: new Decimal(100),
        tax_rate: new Decimal(0.19),
        quantity: 1,
      });
      mockTxClient.invoice_line_items.update.mockResolvedValue(mockLineItem);
      mockTxClient.invoice_line_items.findMany.mockResolvedValue([
        { line_total: new Decimal(100), line_tax: new Decimal(7) },
      ]);
      mockTxClient.trainingInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        amount_paid: new Decimal(0),
      });
      mockTxClient.trainingInvoice.update.mockResolvedValue(mockInvoice);

      await updateInvoiceLineItemService("line-item-123", {
        tax_rate: 0.07,
      });

      expect(mockTxClient.invoice_line_items.update).toHaveBeenCalledWith({
        where: { id: "line-item-123" },
        data: expect.objectContaining({
          tax_rate: new Decimal(0.07),
          line_tax: new Decimal(7), // 100 * 0.07
        }),
        include: expect.any(Object),
      });
    });
  });

  describe("deleteInvoiceLineItemService", () => {
    it("should delete line item and recalculate invoice totals", async () => {
      mockTxClient.invoice_line_items.findUnique.mockResolvedValue({
        id: "line-item-123",
        invoice_id: "invoice-123",
      });
      mockTxClient.invoice_line_items.delete.mockResolvedValue(mockLineItem);
      // After deletion, no line items remain
      mockTxClient.invoice_line_items.findMany.mockResolvedValue([]);
      mockTxClient.trainingInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        amount_paid: new Decimal(0),
      });
      mockTxClient.trainingInvoice.update.mockResolvedValue(mockInvoice);

      const result = await deleteInvoiceLineItemService("line-item-123");

      expect(result).toBe(true);
      expect(mockTxClient.invoice_line_items.delete).toHaveBeenCalledWith({
        where: { id: "line-item-123" },
      });
    });

    it("should throw NotFoundError when line item does not exist", async () => {
      mockTxClient.invoice_line_items.findUnique.mockResolvedValue(null);

      await expect(deleteInvoiceLineItemService("nonexistent")).rejects.toThrow(
        NotFoundError
      );
    });

    it("should recalculate totals to zero when last line item deleted", async () => {
      mockTxClient.invoice_line_items.findUnique.mockResolvedValue({
        id: "line-item-123",
        invoice_id: "invoice-123",
      });
      mockTxClient.invoice_line_items.delete.mockResolvedValue(mockLineItem);
      mockTxClient.invoice_line_items.findMany.mockResolvedValue([]);
      mockTxClient.trainingInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        amount_paid: new Decimal(0),
      });
      mockTxClient.trainingInvoice.update.mockResolvedValue(mockInvoice);

      await deleteInvoiceLineItemService("line-item-123");

      expect(mockTxClient.trainingInvoice.update).toHaveBeenCalledWith({
        where: { id: "invoice-123" },
        data: {
          subtotal: new Decimal(0),
          tax_amount: new Decimal(0),
          total_amount: new Decimal(0),
          balance_due: new Decimal(0),
        },
      });
    });
  });

  describe("recalculateInvoiceTotals", () => {
    it("should calculate correct totals from line items", async () => {
      const lineItems = [
        { line_total: new Decimal(100), line_tax: new Decimal(19) },
        { line_total: new Decimal(50), line_tax: new Decimal(9.5) },
        { line_total: new Decimal(200), line_tax: new Decimal(38) },
      ];

      mockTxClient.invoice_line_items.findMany.mockResolvedValue(lineItems);
      mockTxClient.trainingInvoice.findUnique.mockResolvedValue({
        id: "invoice-123",
        amount_paid: new Decimal(100),
      });
      mockTxClient.trainingInvoice.update.mockResolvedValue({});

      const result = await recalculateInvoiceTotals("invoice-123", mockTxClient as any);

      expect(result).toEqual({
        subtotal: new Decimal(350), // 100 + 50 + 200
        taxAmount: new Decimal(66.5), // 19 + 9.5 + 38
        totalAmount: new Decimal(416.5), // 350 + 66.5
        balanceDue: new Decimal(316.5), // 416.5 - 100
      });
    });

    it("should return zeros when no line items exist", async () => {
      mockTxClient.invoice_line_items.findMany.mockResolvedValue([]);
      mockTxClient.trainingInvoice.findUnique.mockResolvedValue({
        id: "invoice-123",
        amount_paid: new Decimal(0),
      });
      mockTxClient.trainingInvoice.update.mockResolvedValue({});

      const result = await recalculateInvoiceTotals("invoice-123", mockTxClient as any);

      expect(result.subtotal).toEqual(new Decimal(0));
      expect(result.taxAmount).toEqual(new Decimal(0));
      expect(result.totalAmount).toEqual(new Decimal(0));
      expect(result.balanceDue).toEqual(new Decimal(0));
    });

    it("should handle negative balance due (overpayment)", async () => {
      mockTxClient.invoice_line_items.findMany.mockResolvedValue([
        { line_total: new Decimal(100), line_tax: new Decimal(19) },
      ]);
      mockTxClient.trainingInvoice.findUnique.mockResolvedValue({
        id: "invoice-123",
        amount_paid: new Decimal(200), // Paid more than total
      });
      mockTxClient.trainingInvoice.update.mockResolvedValue({});

      const result = await recalculateInvoiceTotals("invoice-123", mockTxClient as any);

      expect(result.balanceDue).toEqual(new Decimal(-81)); // 119 - 200
    });
  });

  describe("Decimal Precision", () => {
    it("should handle precise decimal calculations", async () => {
      mockTxClient.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockTxClient.invoice_line_items.create.mockResolvedValue(mockLineItem);
      mockTxClient.invoice_line_items.findMany.mockResolvedValue([mockLineItem]);
      mockTxClient.trainingInvoice.update.mockResolvedValue(mockInvoice);

      await createInvoiceLineItemService({
        invoice_id: "invoice-123",
        description: "Precise item",
        quantity: 3,
        unit_price: new Decimal("33.33"),
        tax_rate: new Decimal("0.19"),
      });

      expect(mockTxClient.invoice_line_items.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          unit_price: new Decimal("33.33"),
          line_total: new Decimal("99.99"), // 33.33 * 3
          line_tax: new Decimal("19"), // 99.99 * 0.19 rounded to 2dp
        }),
        include: expect.any(Object),
      });
    });

    it("should handle Decimal input types", async () => {
      mockTxClient.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockTxClient.invoice_line_items.create.mockResolvedValue(mockLineItem);
      mockTxClient.invoice_line_items.findMany.mockResolvedValue([mockLineItem]);
      mockTxClient.trainingInvoice.update.mockResolvedValue(mockInvoice);

      // Pass Decimal directly
      await createInvoiceLineItemService({
        invoice_id: "invoice-123",
        description: "Decimal input",
        unit_price: new Decimal("123.45"),
      });

      expect(mockTxClient.invoice_line_items.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          unit_price: new Decimal("123.45"),
        }),
        include: expect.any(Object),
      });
    });
  });

  describe("Category Handling", () => {
    it("should use provided category", async () => {
      mockTxClient.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockTxClient.invoice_line_items.create.mockResolvedValue(mockLineItem);
      mockTxClient.invoice_line_items.findMany.mockResolvedValue([mockLineItem]);
      mockTxClient.trainingInvoice.update.mockResolvedValue(mockInvoice);

      await createInvoiceLineItemService({
        invoice_id: "invoice-123",
        description: "Theory lesson",
        unit_price: 50,
        category: "THEORY" as any,
      });

      expect(mockTxClient.invoice_line_items.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          category: "THEORY",
        }),
        include: expect.any(Object),
      });
    });

    it("should update category when provided", async () => {
      mockTxClient.invoice_line_items.findUnique.mockResolvedValue({
        id: "line-item-123",
        invoice_id: "invoice-123",
        unit_price: new Decimal(50),
        tax_rate: new Decimal(0.19),
        quantity: 1,
        category: "ALL",
      });
      mockTxClient.invoice_line_items.update.mockResolvedValue(mockLineItem);
      mockTxClient.invoice_line_items.findMany.mockResolvedValue([mockLineItem]);
      mockTxClient.trainingInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        amount_paid: new Decimal(0),
      });
      mockTxClient.trainingInvoice.update.mockResolvedValue(mockInvoice);

      await updateInvoiceLineItemService("line-item-123", {
        category: "PRACTICAL" as any,
      });

      expect(mockTxClient.invoice_line_items.update).toHaveBeenCalledWith({
        where: { id: "line-item-123" },
        data: expect.objectContaining({
          category: "PRACTICAL",
        }),
        include: expect.any(Object),
      });
    });
  });
});
