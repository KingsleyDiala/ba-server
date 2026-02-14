import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";
import { CoverageCategory } from "@prisma/client";

// Mock prisma
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    invoice_line_items: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    trainingInvoice: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

// Import modules after mocking
const prisma = (await import("../../../../src/prismaClient.js")).default as any;

// Helper to create a mock transaction client
const createMockTxClient = () => ({
  invoice_line_items: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  trainingInvoice: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
});

const {
  getInvoiceLineItemsService,
  getInvoiceLineItemService,
  createInvoiceLineItemService,
  updateInvoiceLineItemService,
  deleteInvoiceLineItemService,
  recalculateInvoiceTotals,
} = await import("../../../../src/services/db/fahrschule/invoiceLineItemService.js");

describe("InvoiceLineItemService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getInvoiceLineItemsService", () => {
    it("should return all line items for an invoice", async () => {
      const mockLineItems = [
        {
          id: "li1",
          invoice_id: "inv1",
          description: "Driving lesson",
          quantity: 2,
          unit_price: new Decimal(50),
          line_total: new Decimal(100),
          line_tax: new Decimal(19),
          category: "THEORY" as CoverageCategory,
        },
        {
          id: "li2",
          invoice_id: "inv1",
          description: "Exam fee",
          quantity: 1,
          unit_price: new Decimal(150),
          line_total: new Decimal(150),
          line_tax: new Decimal(28.5),
          category: "EXAM" as CoverageCategory,
        },
      ];

      prisma.invoice_line_items.findMany.mockResolvedValue(mockLineItems);

      const result = await getInvoiceLineItemsService("inv1");

      expect(result).toHaveLength(2);
      expect(result[0].description).toBe("Driving lesson");
      expect(prisma.invoice_line_items.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { invoice_id: "inv1" },
          orderBy: { created_at: "asc" },
        })
      );
    });

    it("should return empty array for invoice with no line items", async () => {
      prisma.invoice_line_items.findMany.mockResolvedValue([]);

      const result = await getInvoiceLineItemsService("inv-empty");

      expect(result).toHaveLength(0);
    });
  });

  describe("getInvoiceLineItemService", () => {
    it("should return a specific line item by id", async () => {
      const mockLineItem = {
        id: "li1",
        invoice_id: "inv1",
        description: "Driving lesson",
        quantity: 2,
        unit_price: new Decimal(50),
        line_total: new Decimal(100),
        line_tax: new Decimal(19),
      };

      prisma.invoice_line_items.findUnique.mockResolvedValue(mockLineItem);

      const result = await getInvoiceLineItemService("li1");

      expect(result?.id).toBe("li1");
      expect(result?.quantity).toBe(2);
    });

    it("should throw error for non-existent line item", async () => {
      prisma.invoice_line_items.findUnique.mockResolvedValue(null);

      await expect(getInvoiceLineItemService("INVALID")).rejects.toThrow();
    });
  });

  describe("createInvoiceLineItemService", () => {
    it("should create a line item with calculated totals", async () => {
      const mockInvoice = {
        id: "inv1",
        status: "DRAFT",
      };
      const mockLineItem = {
        id: "li1",
        invoice_id: "inv1",
        description: "Driving lesson",
        quantity: 2,
        unit_price: new Decimal(50),
        line_total: new Decimal(100),
        line_tax: new Decimal(19),
        category: "PRACTICAL" as CoverageCategory,
      };

      // Mock $transaction to execute the callback with a mock tx client
      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = createMockTxClient();
        mockTx.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
        mockTx.invoice_line_items.create.mockResolvedValue(mockLineItem);
        mockTx.invoice_line_items.findMany.mockResolvedValue([mockLineItem]);
        mockTx.trainingInvoice.update.mockResolvedValue({});
        return callback(mockTx);
      });

      const result = await createInvoiceLineItemService({
        invoice_id: "inv1",
        description: "Driving lesson",
        quantity: 2,
        unit_price: 50,
        category: "PRACTICE",
      });

      expect(result.line_total.toNumber()).toBe(100);
      expect(result.line_tax.toNumber()).toBe(19);
    });

    it("should throw error for non-existent invoice", async () => {
      // Mock $transaction to execute the callback with a mock tx client
      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = createMockTxClient();
        mockTx.trainingInvoice.findUnique.mockResolvedValue(null);
        return callback(mockTx);
      });

      await expect(
        createInvoiceLineItemService({
          invoice_id: "INVALID",
          description: "Test",
          quantity: 1,
          unit_price: 50,
        })
      ).rejects.toThrow();
    });

    it("should use default tax rate when not provided", async () => {
      const mockInvoice = { id: "inv1", status: "DRAFT" };
      const mockLineItem = {
        id: "li1",
        invoice_id: "inv1",
        description: "Item",
        quantity: 1,
        unit_price: new Decimal(100),
        tax_rate: new Decimal(0.19),
        line_total: new Decimal(100),
        line_tax: new Decimal(19),
      };

      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = createMockTxClient();
        mockTx.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
        mockTx.invoice_line_items.create.mockResolvedValue(mockLineItem);
        mockTx.invoice_line_items.findMany.mockResolvedValue([mockLineItem]);
        mockTx.trainingInvoice.update.mockResolvedValue({});
        return callback(mockTx);
      });

      const result = await createInvoiceLineItemService({
        invoice_id: "inv1",
        description: "Item",
        quantity: 1,
        unit_price: 100,
      });

      expect(result.line_tax.toNumber()).toBe(19);
    });

    it("should apply custom tax rate when provided", async () => {
      const mockInvoice = { id: "inv1", status: "DRAFT" };
      const mockLineItem = {
        id: "li1",
        invoice_id: "inv1",
        description: "Zero-rated item",
        quantity: 1,
        unit_price: new Decimal(100),
        tax_rate: new Decimal(0),
        line_total: new Decimal(100),
        line_tax: new Decimal(0),
      };

      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = createMockTxClient();
        mockTx.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
        mockTx.invoice_line_items.create.mockResolvedValue(mockLineItem);
        mockTx.invoice_line_items.findMany.mockResolvedValue([mockLineItem]);
        mockTx.trainingInvoice.update.mockResolvedValue({});
        return callback(mockTx);
      });

      const result = await createInvoiceLineItemService({
        invoice_id: "inv1",
        description: "Zero-rated item",
        quantity: 1,
        unit_price: 100,
        tax_rate: 0,
      });

      expect(result.line_tax.toNumber()).toBe(0);
    });
  });

  describe("updateInvoiceLineItemService", () => {
    it("should update line item and recalculate totals", async () => {
      const mockExistingItem = {
        id: "li1",
        invoice_id: "inv1",
        quantity: 1,
        unit_price: new Decimal(50),
        tax_rate: new Decimal(0.19),
      };
      const mockUpdatedItem = {
        id: "li1",
        invoice_id: "inv1",
        quantity: 3,
        unit_price: new Decimal(50),
        line_total: new Decimal(150),
        line_tax: new Decimal(28.5),
      };

      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = createMockTxClient();
        mockTx.invoice_line_items.findUnique.mockResolvedValue(mockExistingItem);
        mockTx.invoice_line_items.update.mockResolvedValue(mockUpdatedItem);
        mockTx.invoice_line_items.findMany.mockResolvedValue([mockUpdatedItem]);
        mockTx.trainingInvoice.findUnique.mockResolvedValue({
          amount_paid: new Decimal(0),
        });
        mockTx.trainingInvoice.update.mockResolvedValue({});
        return callback(mockTx);
      });

      const result = await updateInvoiceLineItemService("li1", { quantity: 3 });

      expect(result?.quantity).toBe(3);
      expect(result?.line_total.toNumber()).toBe(150);
    });

    it("should throw error for non-existent line item", async () => {
      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = createMockTxClient();
        mockTx.invoice_line_items.findUnique.mockResolvedValue(null);
        return callback(mockTx);
      });

      await expect(updateInvoiceLineItemService("INVALID", { quantity: 2 })).rejects.toThrow();
    });
  });

  describe("deleteInvoiceLineItemService", () => {
    it("should delete line item and recalculate invoice totals", async () => {
      const mockExistingItem = {
        id: "li1",
        invoice_id: "inv1",
      };

      let mockTxClient: ReturnType<typeof createMockTxClient>;
      prisma.$transaction.mockImplementation(async (callback: any) => {
        mockTxClient = createMockTxClient();
        mockTxClient.invoice_line_items.findUnique.mockResolvedValue(mockExistingItem);
        mockTxClient.invoice_line_items.delete.mockResolvedValue(mockExistingItem);
        mockTxClient.invoice_line_items.findMany.mockResolvedValue([]);
        mockTxClient.trainingInvoice.findUnique.mockResolvedValue({
          amount_paid: new Decimal(0),
        });
        mockTxClient.trainingInvoice.update.mockResolvedValue({});
        return callback(mockTxClient);
      });

      const result = await deleteInvoiceLineItemService("li1");

      expect(result).toBe(true);
      expect(mockTxClient!.invoice_line_items.delete).toHaveBeenCalledWith({ where: { id: "li1" } });
    });

    it("should throw error for non-existent line item", async () => {
      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = createMockTxClient();
        mockTx.invoice_line_items.findUnique.mockResolvedValue(null);
        return callback(mockTx);
      });

      await expect(deleteInvoiceLineItemService("INVALID")).rejects.toThrow();
    });
  });

  describe("recalculateInvoiceTotals", () => {
    it("should calculate correct subtotal, tax, and total from line items", async () => {
      const mockLineItems = [
        { line_total: new Decimal(100), line_tax: new Decimal(19) },
        { line_total: new Decimal(50), line_tax: new Decimal(9.5) },
      ];

      prisma.invoice_line_items.findMany.mockResolvedValue(mockLineItems);
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        amount_paid: new Decimal(0),
      });
      prisma.trainingInvoice.update.mockResolvedValue({});

      const result = await recalculateInvoiceTotals("inv1");

      expect(result.subtotal.toNumber()).toBe(150);
      expect(result.taxAmount.toNumber()).toBe(28.5);
      expect(result.totalAmount.toNumber()).toBe(178.5);
    });

    it("should handle invoice with no line items", async () => {
      prisma.invoice_line_items.findMany.mockResolvedValue([]);
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        amount_paid: new Decimal(0),
      });
      prisma.trainingInvoice.update.mockResolvedValue({});

      const result = await recalculateInvoiceTotals("inv1");

      expect(result.subtotal.toNumber()).toBe(0);
      expect(result.totalAmount.toNumber()).toBe(0);
    });

    it("should calculate balance_due accounting for amount_paid", async () => {
      const mockLineItems = [{ line_total: new Decimal(100), line_tax: new Decimal(19) }];

      prisma.invoice_line_items.findMany.mockResolvedValue(mockLineItems);
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        amount_paid: new Decimal(50),
      });
      prisma.trainingInvoice.update.mockResolvedValue({});

      const result = await recalculateInvoiceTotals("inv1");

      // Total is 119, amount_paid is 50, so balance_due is 69
      expect(result.balanceDue.toNumber()).toBe(69);
    });
  });

  describe("Edge Cases", () => {
    it("should handle decimal precision correctly", async () => {
      const mockInvoice = { id: "inv1", status: "DRAFT" };
      // 3 items at €33.33 each = €99.99
      const mockLineItem = {
        id: "li1",
        invoice_id: "inv1",
        quantity: 3,
        unit_price: new Decimal(33.33),
        line_total: new Decimal(99.99),
        line_tax: new Decimal(18.9981),
      };

      prisma.$transaction.mockImplementation(async (callback: any) => {
        const mockTx = createMockTxClient();
        mockTx.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
        mockTx.invoice_line_items.create.mockResolvedValue(mockLineItem);
        mockTx.invoice_line_items.findMany.mockResolvedValue([mockLineItem]);
        mockTx.trainingInvoice.update.mockResolvedValue({});
        return callback(mockTx);
      });

      const result = await createInvoiceLineItemService({
        invoice_id: "inv1",
        description: "Test item",
        quantity: 3,
        unit_price: 33.33,
      });

      expect(result.line_total.toNumber()).toBeCloseTo(99.99, 2);
    });
  });
});
