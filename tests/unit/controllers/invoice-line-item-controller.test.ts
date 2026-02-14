import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock invoice line item service
jest.unstable_mockModule("../../../src/services/db/fahrschule/invoiceLineItemService.js", () => ({
  __esModule: true,
  getInvoiceLineItemsService: jest.fn(),
  getInvoiceLineItemService: jest.fn(),
  createInvoiceLineItemService: jest.fn(),
  updateInvoiceLineItemService: jest.fn(),
  deleteInvoiceLineItemService: jest.fn(),
}));

// Mock translation helpers
jest.unstable_mockModule("../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({})),
}));

jest.unstable_mockModule("../../../src/utils/translate.js", () => ({
  __esModule: true,
  translateSuccess: jest.fn(
    (key: string, _lang: string, params?: Record<string, any>) =>
      `Success: ${key} ${params ? JSON.stringify(params) : ""}`
  ),
  translateError: jest.fn((key: string) => `Error: ${key}`),
}));

// Import mocked services
const lineItemService = (await import(
  "../../../src/services/db/fahrschule/invoiceLineItemService.js"
)) as any;

// Import controller functions dynamically after all mocks
const {
  getInvoiceLineItemsController,
  getInvoiceLineItemController,
  createInvoiceLineItemController,
  updateInvoiceLineItemController,
  deleteInvoiceLineItemController,
} = await import("../../../src/controllers/fahrschule/invoice-line-item-controller.js");

describe("Invoice Line Item Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  const mockLineItem = {
    id: "line-1",
    invoice_id: "invoice-1",
    description: "Driving Lesson (45 min)",
    quantity: 2,
    unit_price: new Decimal(50),
    tax_rate: new Decimal(0.19),
    line_total: new Decimal(100),
    line_tax: new Decimal(19),
    category: "PRACTICAL",
    invoice: {
      id: "invoice-1",
      invoice_number: 1001,
      student_id: "student-1",
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      getLanguage: jest.fn().mockReturnValue("en"),
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("getInvoiceLineItemsController", () => {
    it("should return all line items for an invoice", async () => {
      mockReq.params = { invoiceId: "invoice-1" };
      const mockLineItems = [
        mockLineItem,
        { ...mockLineItem, id: "line-2", description: "Theory Session" },
      ];
      lineItemService.getInvoiceLineItemsService.mockResolvedValue(mockLineItems);

      await getInvoiceLineItemsController(mockReq, mockRes, mockNext);

      expect(lineItemService.getInvoiceLineItemsService).toHaveBeenCalledWith("invoice-1");
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockLineItems,
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { invoiceId: "invoice-1" };
      const error = new Error("Database error");
      lineItemService.getInvoiceLineItemsService.mockRejectedValue(error);

      await getInvoiceLineItemsController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("getInvoiceLineItemController", () => {
    it("should return single line item by ID", async () => {
      mockReq.params = { id: "line-1" };
      lineItemService.getInvoiceLineItemService.mockResolvedValue(mockLineItem);

      await getInvoiceLineItemController(mockReq, mockRes, mockNext);

      expect(lineItemService.getInvoiceLineItemService).toHaveBeenCalledWith("line-1");
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockLineItem,
      });
    });
  });

  describe("createInvoiceLineItemController", () => {
    it("should create line item successfully", async () => {
      mockReq.params = { invoiceId: "invoice-1" };
      mockReq.body = {
        description: "New Lesson",
        quantity: 1,
        unit_price: 75,
        tax_rate: 0.19,
        category: "PRACTICAL",
      };

      const createdLineItem = {
        ...mockLineItem,
        id: "line-new",
        description: "New Lesson",
        quantity: 1,
        unit_price: new Decimal(75),
        line_total: new Decimal(75),
        line_tax: new Decimal(14.25),
      };
      lineItemService.createInvoiceLineItemService.mockResolvedValue(createdLineItem);

      await createInvoiceLineItemController(mockReq, mockRes, mockNext);

      expect(lineItemService.createInvoiceLineItemService).toHaveBeenCalledWith({
        invoice_id: "invoice-1",
        description: "New Lesson",
        quantity: 1,
        unit_price: 75,
        tax_rate: 0.19,
        category: "PRACTICAL",
      });
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.line_item_added"),
        data: createdLineItem,
      });
    });
  });

  describe("updateInvoiceLineItemController", () => {
    it("should update line item successfully", async () => {
      mockReq.params = { id: "line-1" };
      mockReq.body = {
        quantity: 3,
        description: "Updated Description",
      };

      const updatedLineItem = {
        ...mockLineItem,
        quantity: 3,
        description: "Updated Description",
        line_total: new Decimal(150),
        line_tax: new Decimal(28.5),
      };
      lineItemService.updateInvoiceLineItemService.mockResolvedValue(updatedLineItem);

      await updateInvoiceLineItemController(mockReq, mockRes, mockNext);

      expect(lineItemService.updateInvoiceLineItemService).toHaveBeenCalledWith(
        "line-1",
        mockReq.body
      );
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.line_item_updated"),
        data: updatedLineItem,
      });
    });
  });

  describe("deleteInvoiceLineItemController", () => {
    it("should delete line item successfully", async () => {
      mockReq.params = { id: "line-1" };
      lineItemService.deleteInvoiceLineItemService.mockResolvedValue(true);

      await deleteInvoiceLineItemController(mockReq, mockRes, mockNext);

      expect(lineItemService.deleteInvoiceLineItemService).toHaveBeenCalledWith("line-1");
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("invoice.line_item_deleted"),
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "line-1" };
      const error = new Error("Line item not found");
      lineItemService.deleteInvoiceLineItemService.mockRejectedValue(error);

      await deleteInvoiceLineItemController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });
});
