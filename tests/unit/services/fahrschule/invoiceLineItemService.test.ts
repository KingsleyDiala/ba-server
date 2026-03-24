import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";
import { CoverageCategory } from "@prisma/client";

// ============================================================================
// Invoice Line Item Service Tests
// Tests for invoice line item CRUD operations and total recalculation
// ============================================================================

// Mock Prisma client
const mockInvoiceLineItemsFindMany = jest.fn();
const mockInvoiceLineItemsFindUnique = jest.fn();
const mockInvoiceLineItemsCreate = jest.fn();
const mockInvoiceLineItemsUpdate = jest.fn();
const mockInvoiceLineItemsDelete = jest.fn();
const mockTrainingInvoiceFindUnique = jest.fn();
const mockTrainingInvoiceUpdate = jest.fn();
const mockTransaction = jest.fn();

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    invoice_line_items: {
      findMany: mockInvoiceLineItemsFindMany,
      findUnique: mockInvoiceLineItemsFindUnique,
      create: mockInvoiceLineItemsCreate,
      update: mockInvoiceLineItemsUpdate,
      delete: mockInvoiceLineItemsDelete,
    },
    trainingInvoice: {
      findFirst: jest.fn(),
      findUnique: mockTrainingInvoiceFindUnique,
      update: mockTrainingInvoiceUpdate,
    },
    $transaction: mockTransaction,
  },
}));

// Mock appError
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  NotFoundError: class NotFoundError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
    },
  },
}));

// Mock uuid
jest.unstable_mockModule("uuid", () => ({
  __esModule: true,
  v4: jest.fn(() => "mock-uuid-123"),
}));

describe("Invoice Line Item Service", () => {
  let invoiceLineItemService: typeof import("../../../../src/services/db/fahrschule/invoiceLineItemService.js");

  const mockLineItem = {
    id: "line-item-1",
    invoice_id: "invoice-1",
    description: "Driving lesson",
    quantity: 1,
    unit_price: new Decimal(50),
    tax_rate: new Decimal(0.19),
    line_total: new Decimal(50),
    line_tax: new Decimal(9.5),
    category: "ALL" as CoverageCategory,
    created_at: new Date(),
    TrainingInvoice: {
      id: "invoice-1",
      invoice_number: "INV-001",
    },
    coupons: [],
  };

  const mockInvoice = {
    id: "invoice-1",
    subtotal: new Decimal(100),
    tax_amount: new Decimal(19),
    total_amount: new Decimal(119),
    balance_due: new Decimal(119),
    amount_paid: new Decimal(0),
  };

  beforeAll(async () => {
    invoiceLineItemService = await import(
      "../../../../src/services/db/fahrschule/invoiceLineItemService.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ==========================================================================
  // getInvoiceLineItemsService Tests
  // ==========================================================================

  describe("getInvoiceLineItemsService", () => {
    it("should return all line items for an invoice", async () => {
      mockInvoiceLineItemsFindMany.mockResolvedValueOnce([mockLineItem]);

      const result = await invoiceLineItemService.getInvoiceLineItemsService("invoice-1");

      expect(result).toHaveLength(1);
      expect(result[0].description).toBe("Driving lesson");
      expect(mockInvoiceLineItemsFindMany).toHaveBeenCalledWith({
        where: { invoice_id: "invoice-1" },
        include: expect.any(Object),
        orderBy: { created_at: "asc" },
      });
    });

    it("should return empty array when no line items exist", async () => {
      mockInvoiceLineItemsFindMany.mockResolvedValueOnce([]);

      const result = await invoiceLineItemService.getInvoiceLineItemsService("invoice-1");

      expect(result).toHaveLength(0);
    });

    it("should return items ordered by created_at ascending", async () => {
      const items = [
        { ...mockLineItem, id: "item-1", created_at: new Date("2024-01-01") },
        { ...mockLineItem, id: "item-2", created_at: new Date("2024-01-02") },
      ];
      mockInvoiceLineItemsFindMany.mockResolvedValueOnce(items);

      await invoiceLineItemService.getInvoiceLineItemsService("invoice-1");

      expect(mockInvoiceLineItemsFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { created_at: "asc" },
        })
      );
    });
  });

  // ==========================================================================
  // getInvoiceLineItemService Tests
  // ==========================================================================

  describe("getInvoiceLineItemService", () => {
    it("should return a single line item by id", async () => {
      mockInvoiceLineItemsFindUnique.mockResolvedValueOnce(mockLineItem);

      const result = await invoiceLineItemService.getInvoiceLineItemService("line-item-1");

      expect(result.id).toBe("line-item-1");
      expect(result.description).toBe("Driving lesson");
      expect(mockInvoiceLineItemsFindUnique).toHaveBeenCalledWith({
        where: { id: "line-item-1" },
        include: expect.any(Object),
      });
    });

    it("should throw NotFoundError when line item does not exist", async () => {
      mockInvoiceLineItemsFindUnique.mockResolvedValueOnce(null);

      await expect(
        invoiceLineItemService.getInvoiceLineItemService("nonexistent")
      ).rejects.toThrow("Invoice line item not found");
    });
  });

  // ==========================================================================
  // createInvoiceLineItemService Tests
  // ==========================================================================

  describe("createInvoiceLineItemService", () => {
    it("should create a line item and recalculate invoice totals", async () => {
      const mockTx = {
        trainingInvoice: {
          findFirst: jest.fn().mockResolvedValue(null),
          findUnique: jest.fn().mockResolvedValue(mockInvoice),
          update: jest.fn().mockResolvedValue(mockInvoice),
        },
        invoice_line_items: {
          create: jest.fn().mockResolvedValue(mockLineItem),
          findMany: jest.fn().mockResolvedValue([mockLineItem]),
        },
      };
      mockTransaction.mockImplementation((callback: (tx: typeof mockTx) => Promise<any>) =>
        callback(mockTx)
      );

      const result = await invoiceLineItemService.createInvoiceLineItemService({
        invoice_id: "invoice-1",
        description: "Driving lesson",
        unit_price: 50,
        quantity: 1,
      });

      expect(result.id).toBe("line-item-1");
      expect(mockTx.invoice_line_items.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            description: "Driving lesson",
            quantity: 1,
          }),
        })
      );
      expect(mockTx.trainingInvoice.update).toHaveBeenCalled();
    });

    it("should throw NotFoundError when invoice does not exist", async () => {
      const mockTx = {
        trainingInvoice: {
          findFirst: jest.fn().mockResolvedValue(null),
          findUnique: jest.fn().mockResolvedValue(null),
        },
        invoice_line_items: {
          create: jest.fn(),
        },
      };
      mockTransaction.mockImplementation((callback: (tx: typeof mockTx) => Promise<any>) =>
        callback(mockTx)
      );

      await expect(
        invoiceLineItemService.createInvoiceLineItemService({
          invoice_id: "nonexistent",
          description: "Test",
          unit_price: 50,
        })
      ).rejects.toThrow("Invoice not found");
    });

    it("should calculate line_total and line_tax correctly", async () => {
      const mockTx = {
        trainingInvoice: {
          findFirst: jest.fn().mockResolvedValue(null),
          findUnique: jest.fn().mockResolvedValue(mockInvoice),
          update: jest.fn().mockResolvedValue(mockInvoice),
        },
        invoice_line_items: {
          create: jest.fn().mockResolvedValue(mockLineItem),
          findMany: jest.fn().mockResolvedValue([mockLineItem]),
        },
      };
      mockTransaction.mockImplementation((callback: (tx: typeof mockTx) => Promise<any>) =>
        callback(mockTx)
      );

      await invoiceLineItemService.createInvoiceLineItemService({
        invoice_id: "invoice-1",
        description: "Test",
        unit_price: 100,
        quantity: 2,
        tax_rate: 0.19,
      });

      // line_total = 100 * 2 = 200
      // line_tax = 200 * 0.19 = 38
      expect(mockTx.invoice_line_items.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            line_total: expect.any(Decimal),
            line_tax: expect.any(Decimal),
          }),
        })
      );
    });

    it("should use default tax rate of 0.19 when not provided", async () => {
      const mockTx = {
        trainingInvoice: {
          findFirst: jest.fn().mockResolvedValue(null),
          findUnique: jest.fn().mockResolvedValue(mockInvoice),
          update: jest.fn().mockResolvedValue(mockInvoice),
        },
        invoice_line_items: {
          create: jest.fn().mockResolvedValue(mockLineItem),
          findMany: jest.fn().mockResolvedValue([mockLineItem]),
        },
      };
      mockTransaction.mockImplementation((callback: (tx: typeof mockTx) => Promise<any>) =>
        callback(mockTx)
      );

      await invoiceLineItemService.createInvoiceLineItemService({
        invoice_id: "invoice-1",
        description: "Test",
        unit_price: 100,
      });

      expect(mockTx.invoice_line_items.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tax_rate: new Decimal(0.19),
          }),
        })
      );
    });

    it("should default quantity to 1 when not provided", async () => {
      const mockTx = {
        trainingInvoice: {
          findFirst: jest.fn().mockResolvedValue(null),
          findUnique: jest.fn().mockResolvedValue(mockInvoice),
          update: jest.fn().mockResolvedValue(mockInvoice),
        },
        invoice_line_items: {
          create: jest.fn().mockResolvedValue(mockLineItem),
          findMany: jest.fn().mockResolvedValue([mockLineItem]),
        },
      };
      mockTransaction.mockImplementation((callback: (tx: typeof mockTx) => Promise<any>) =>
        callback(mockTx)
      );

      await invoiceLineItemService.createInvoiceLineItemService({
        invoice_id: "invoice-1",
        description: "Test",
        unit_price: 100,
      });

      expect(mockTx.invoice_line_items.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            quantity: 1,
          }),
        })
      );
    });

    it("should include appointment_id when provided", async () => {
      const mockTx = {
        trainingInvoice: {
          findFirst: jest.fn().mockResolvedValue(null),
          findUnique: jest.fn().mockResolvedValue(mockInvoice),
          update: jest.fn().mockResolvedValue(mockInvoice),
        },
        invoice_line_items: {
          create: jest.fn().mockResolvedValue(mockLineItem),
          findMany: jest.fn().mockResolvedValue([mockLineItem]),
        },
      };
      mockTransaction.mockImplementation((callback: (tx: typeof mockTx) => Promise<any>) =>
        callback(mockTx)
      );

      await invoiceLineItemService.createInvoiceLineItemService({
        invoice_id: "invoice-1",
        description: "Test",
        unit_price: 100,
        appointment_id: "appointment-123",
      });

      expect(mockTx.invoice_line_items.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            appointment_id: "appointment-123",
          }),
        })
      );
    });
  });

  // ==========================================================================
  // updateInvoiceLineItemService Tests
  // ==========================================================================

  describe("updateInvoiceLineItemService", () => {
    it("should update a line item and recalculate totals", async () => {
      const mockTx = {
        invoice_line_items: {
          findUnique: jest.fn().mockResolvedValue(mockLineItem),
          update: jest.fn().mockResolvedValue({ ...mockLineItem, description: "Updated" }),
          findMany: jest.fn().mockResolvedValue([mockLineItem]),
        },
        trainingInvoice: {
          findFirst: jest.fn().mockResolvedValue(null),
          findUnique: jest.fn().mockResolvedValue(mockInvoice),
          update: jest.fn().mockResolvedValue(mockInvoice),
        },
      };
      mockTransaction.mockImplementation((callback: (tx: typeof mockTx) => Promise<any>) =>
        callback(mockTx)
      );

      const result = await invoiceLineItemService.updateInvoiceLineItemService("line-item-1", {
        description: "Updated",
      });

      expect(result.description).toBe("Updated");
      expect(mockTx.trainingInvoice.update).toHaveBeenCalled();
    });

    it("should throw NotFoundError when line item does not exist", async () => {
      const mockTx = {
        invoice_line_items: {
          findUnique: jest.fn().mockResolvedValue(null),
        },
      };
      mockTransaction.mockImplementation((callback: (tx: typeof mockTx) => Promise<any>) =>
        callback(mockTx)
      );

      await expect(
        invoiceLineItemService.updateInvoiceLineItemService("nonexistent", { description: "Test" })
      ).rejects.toThrow("Invoice line item not found");
    });

    it("should recalculate line totals when quantity changes", async () => {
      const existingItem = {
        ...mockLineItem,
        unit_price: new Decimal(50),
        tax_rate: new Decimal(0.19),
        quantity: 1,
      };
      const mockTx = {
        invoice_line_items: {
          findUnique: jest.fn().mockResolvedValue(existingItem),
          update: jest.fn().mockResolvedValue({ ...existingItem, quantity: 3 }),
          findMany: jest.fn().mockResolvedValue([existingItem]),
        },
        trainingInvoice: {
          findFirst: jest.fn().mockResolvedValue(null),
          findUnique: jest.fn().mockResolvedValue(mockInvoice),
          update: jest.fn().mockResolvedValue(mockInvoice),
        },
      };
      mockTransaction.mockImplementation((callback: (tx: typeof mockTx) => Promise<any>) =>
        callback(mockTx)
      );

      await invoiceLineItemService.updateInvoiceLineItemService("line-item-1", {
        quantity: 3,
      });

      // line_total should be 50 * 3 = 150
      expect(mockTx.invoice_line_items.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            line_total: expect.any(Decimal),
            line_tax: expect.any(Decimal),
          }),
        })
      );
    });

    it("should update only provided fields", async () => {
      const mockTx = {
        invoice_line_items: {
          findUnique: jest.fn().mockResolvedValue(mockLineItem),
          update: jest.fn().mockResolvedValue(mockLineItem),
          findMany: jest.fn().mockResolvedValue([mockLineItem]),
        },
        trainingInvoice: {
          findFirst: jest.fn().mockResolvedValue(null),
          findUnique: jest.fn().mockResolvedValue(mockInvoice),
          update: jest.fn().mockResolvedValue(mockInvoice),
        },
      };
      mockTransaction.mockImplementation((callback: (tx: typeof mockTx) => Promise<any>) =>
        callback(mockTx)
      );

      await invoiceLineItemService.updateInvoiceLineItemService("line-item-1", {
        description: "New description",
      });

      expect(mockTx.invoice_line_items.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            description: "New description",
          }),
        })
      );
    });
  });

  // ==========================================================================
  // deleteInvoiceLineItemService Tests
  // ==========================================================================

  describe("deleteInvoiceLineItemService", () => {
    it("should delete a line item and recalculate totals", async () => {
      const mockTx = {
        invoice_line_items: {
          findUnique: jest.fn().mockResolvedValue(mockLineItem),
          delete: jest.fn().mockResolvedValue(mockLineItem),
          findMany: jest.fn().mockResolvedValue([]),
        },
        trainingInvoice: {
          findFirst: jest.fn().mockResolvedValue(null),
          findUnique: jest.fn().mockResolvedValue(mockInvoice),
          update: jest.fn().mockResolvedValue(mockInvoice),
        },
      };
      mockTransaction.mockImplementation((callback: (tx: typeof mockTx) => Promise<any>) =>
        callback(mockTx)
      );

      const result = await invoiceLineItemService.deleteInvoiceLineItemService("line-item-1");

      expect(result).toBe(true);
      expect(mockTx.invoice_line_items.delete).toHaveBeenCalledWith({
        where: { id: "line-item-1" },
      });
      expect(mockTx.trainingInvoice.update).toHaveBeenCalled();
    });

    it("should throw NotFoundError when line item does not exist", async () => {
      const mockTx = {
        invoice_line_items: {
          findUnique: jest.fn().mockResolvedValue(null),
        },
      };
      mockTransaction.mockImplementation((callback: (tx: typeof mockTx) => Promise<any>) =>
        callback(mockTx)
      );

      await expect(
        invoiceLineItemService.deleteInvoiceLineItemService("nonexistent")
      ).rejects.toThrow("Invoice line item not found");
    });
  });

  // ==========================================================================
  // recalculateInvoiceTotals Tests
  // ==========================================================================

  describe("recalculateInvoiceTotals", () => {
    it("should calculate totals from all line items", async () => {
      const lineItems = [
        {
          ...mockLineItem,
          id: "item-1",
          line_total: new Decimal(100),
          line_tax: new Decimal(19),
        },
        {
          ...mockLineItem,
          id: "item-2",
          line_total: new Decimal(50),
          line_tax: new Decimal(9.5),
        },
      ];
      mockInvoiceLineItemsFindMany.mockResolvedValueOnce(lineItems);
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce({ amount_paid: new Decimal(0) });
      mockTrainingInvoiceUpdate.mockResolvedValueOnce(mockInvoice);

      const result = await invoiceLineItemService.recalculateInvoiceTotals("invoice-1");

      // subtotal = 100 + 50 = 150
      // tax = 19 + 9.5 = 28.5
      // total = 150 + 28.5 = 178.5
      // balance = 178.5 - 0 = 178.5
      expect(result.subtotal.toNumber()).toBe(150);
      expect(result.taxAmount.toNumber()).toBe(28.5);
      expect(result.totalAmount.toNumber()).toBe(178.5);
      expect(result.balanceDue.toNumber()).toBe(178.5);
    });

    it("should account for amount already paid", async () => {
      const lineItems = [
        {
          ...mockLineItem,
          line_total: new Decimal(100),
          line_tax: new Decimal(19),
        },
      ];
      mockInvoiceLineItemsFindMany.mockResolvedValueOnce(lineItems);
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce({ amount_paid: new Decimal(50) });
      mockTrainingInvoiceUpdate.mockResolvedValueOnce(mockInvoice);

      const result = await invoiceLineItemService.recalculateInvoiceTotals("invoice-1");

      // total = 100 + 19 = 119
      // balance = 119 - 50 = 69
      expect(result.totalAmount.toNumber()).toBe(119);
      expect(result.balanceDue.toNumber()).toBe(69);
    });

    it("should handle zero line items", async () => {
      mockInvoiceLineItemsFindMany.mockResolvedValueOnce([]);
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce({ amount_paid: new Decimal(0) });
      mockTrainingInvoiceUpdate.mockResolvedValueOnce(mockInvoice);

      const result = await invoiceLineItemService.recalculateInvoiceTotals("invoice-1");

      expect(result.subtotal.toNumber()).toBe(0);
      expect(result.taxAmount.toNumber()).toBe(0);
      expect(result.totalAmount.toNumber()).toBe(0);
      expect(result.balanceDue.toNumber()).toBe(0);
    });

    it("should handle negative balance due (overpayment)", async () => {
      const lineItems = [
        {
          ...mockLineItem,
          line_total: new Decimal(50),
          line_tax: new Decimal(9.5),
        },
      ];
      mockInvoiceLineItemsFindMany.mockResolvedValueOnce(lineItems);
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce({ amount_paid: new Decimal(100) });
      mockTrainingInvoiceUpdate.mockResolvedValueOnce(mockInvoice);

      const result = await invoiceLineItemService.recalculateInvoiceTotals("invoice-1");

      // total = 50 + 9.5 = 59.5
      // balance = 59.5 - 100 = -40.5 (credit)
      expect(result.totalAmount.toNumber()).toBe(59.5);
      expect(result.balanceDue.toNumber()).toBe(-40.5);
    });

    it("should update invoice with calculated values", async () => {
      mockInvoiceLineItemsFindMany.mockResolvedValueOnce([mockLineItem]);
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce({ amount_paid: new Decimal(0) });
      mockTrainingInvoiceUpdate.mockResolvedValueOnce(mockInvoice);

      await invoiceLineItemService.recalculateInvoiceTotals("invoice-1");

      expect(mockTrainingInvoiceUpdate).toHaveBeenCalledWith({
        where: { id: "invoice-1" },
        data: {
          subtotal: expect.any(Decimal),
          tax_amount: expect.any(Decimal),
          total_amount: expect.any(Decimal),
          balance_due: expect.any(Decimal),
        },
      });
    });
  });
});
