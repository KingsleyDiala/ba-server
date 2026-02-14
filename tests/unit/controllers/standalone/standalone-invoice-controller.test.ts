import { jest, describe, it, expect, beforeEach } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn) => fn),
}));

// Mock invoice service
jest.unstable_mockModule("../../../../src/services/db/standalone/standaloneInvoiceService.js", () => ({
  __esModule: true,
  getAllInvoicesService: jest.fn(),
  getInvoiceService: jest.fn(),
  createInvoiceService: jest.fn(),
  updateInvoiceService: jest.fn(),
  sendInvoiceService: jest.fn(),
  markInvoicePaidService: jest.fn(),
  voidInvoiceService: jest.fn(),
  deleteInvoicesService: jest.fn(),
  getInvoiceStatsService: jest.fn(),
}));

// Mock translation helpers
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createTranslationHelpers: jest.fn(() => ({
    tSuccess: jest.fn((key: string) => `success.${key}`),
    tError: jest.fn((key: string) => `error.${key}`),
  })),
}));

// Import mocked services
const invoiceService = (await import(
  "../../../../src/services/db/standalone/standaloneInvoiceService.js"
)) as any;

// Import controller functions after mocks
const {
  getInvoicesController,
  getInvoiceController,
  createInvoiceController,
  updateInvoiceController,
  sendInvoiceController,
  markInvoicePaidController,
  voidInvoiceController,
  deleteInvoicesController,
  getInvoiceStatsController,
} = await import("../../../../src/controllers/standalone/standalone-invoice-controller.js");

describe("Standalone Invoice Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  const mockInvoice = {
    id: "inv-1",
    invoice_number_formatted: "INV-2025-00001",
    status: "DRAFT",
    total_amount: 1000,
    balance_due: 1000,
    customer: {
      id: "cust-1",
      name: "Test Customer",
      email: "customer@example.com",
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      headers: {},
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  // ================================================================
  // getInvoicesController Tests
  // ================================================================
  describe("getInvoicesController", () => {
    it("should return invoices successfully", async () => {
      mockReq.query = { business_id: "biz-1", limit: "10", offset: "0" };

      const mockResult = {
        data: [mockInvoice],
        total: 1,
      };

      invoiceService.getAllInvoicesService.mockResolvedValue(mockResult);

      await getInvoicesController(mockReq, mockRes, mockNext);

      expect(invoiceService.getAllInvoicesService).toHaveBeenCalledWith(
        expect.objectContaining({
          business_id: "biz-1",
          limit: 10,
          offset: 0,
        }),
        "en"
      );

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: [mockInvoice],
        total: 1,
      });
    });

    it("should return 400 if business_id is missing", async () => {
      mockReq.query = {};

      await getInvoicesController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "error.validation.field_required",
      });
    });

    it("should handle filters", async () => {
      mockReq.query = {
        business_id: "biz-1",
        search: "INV-2025",
        status: "SENT",
        customer_id: "cust-1",
        from_date: "2025-01-01",
        to_date: "2025-01-31",
      };

      invoiceService.getAllInvoicesService.mockResolvedValue({ data: [], total: 0 });

      await getInvoicesController(mockReq, mockRes, mockNext);

      expect(invoiceService.getAllInvoicesService).toHaveBeenCalledWith(
        expect.objectContaining({
          business_id: "biz-1",
          search: "INV-2025",
          status: "SENT",
          customer_id: "cust-1",
          from_date: "2025-01-01",
          to_date: "2025-01-31",
        }),
        "en"
      );
    });

    it("should call next on error", async () => {
      mockReq.query = { business_id: "biz-1" };
      const error = new Error("Database error");
      invoiceService.getAllInvoicesService.mockRejectedValue(error);

      await getInvoicesController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // getInvoiceController Tests
  // ================================================================
  describe("getInvoiceController", () => {
    it("should return a single invoice by ID", async () => {
      mockReq.params = { id: "inv-1" };
      mockReq.query = { business_id: "biz-1" };

      invoiceService.getInvoiceService.mockResolvedValue(mockInvoice);

      await getInvoiceController(mockReq, mockRes, mockNext);

      expect(invoiceService.getInvoiceService).toHaveBeenCalledWith("inv-1", "biz-1", "en");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockInvoice,
      });
    });

    it("should return 400 if business_id is missing", async () => {
      mockReq.params = { id: "inv-1" };
      mockReq.query = {};

      await getInvoiceController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "error.validation.field_required",
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "non-existent" };
      mockReq.query = { business_id: "biz-1" };
      const error = new Error("Not found");
      invoiceService.getInvoiceService.mockRejectedValue(error);

      await getInvoiceController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // createInvoiceController Tests
  // ================================================================
  describe("createInvoiceController", () => {
    it("should create an invoice successfully", async () => {
      mockReq.body = {
        business_id: "biz-1",
        customer_id: "cust-1",
        line_items: [{ description: "Service 1", quantity: 1, unit_price: 100 }],
      };

      const newInvoice = { ...mockInvoice, id: "inv-new" };
      invoiceService.createInvoiceService.mockResolvedValue(newInvoice);

      await createInvoiceController(mockReq, mockRes, mockNext);

      expect(invoiceService.createInvoiceService).toHaveBeenCalledWith(mockReq.body, "en");
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: newInvoice,
      });
    });

    it("should call next on error", async () => {
      mockReq.body = {
        business_id: "biz-1",
        customer_id: "non-existent",
        line_items: [],
      };
      const error = new Error("Customer not found");
      invoiceService.createInvoiceService.mockRejectedValue(error);

      await createInvoiceController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // updateInvoiceController Tests
  // ================================================================
  describe("updateInvoiceController", () => {
    it("should update an invoice successfully", async () => {
      mockReq.params = { id: "inv-1" };
      mockReq.body = { business_id: "biz-1", notes: "Updated notes" };

      const updatedInvoice = { ...mockInvoice, notes: "Updated notes" };
      invoiceService.updateInvoiceService.mockResolvedValue(updatedInvoice);

      await updateInvoiceController(mockReq, mockRes, mockNext);

      expect(invoiceService.updateInvoiceService).toHaveBeenCalledWith(
        "inv-1",
        "biz-1",
        { notes: "Updated notes" },
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: updatedInvoice,
      });
    });

    it("should return 400 if business_id is missing", async () => {
      mockReq.params = { id: "inv-1" };
      mockReq.body = { notes: "Updated notes" };

      await updateInvoiceController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "error.validation.field_required",
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "non-existent" };
      mockReq.body = { business_id: "biz-1", notes: "Updated" };
      const error = new Error("Not found");
      invoiceService.updateInvoiceService.mockRejectedValue(error);

      await updateInvoiceController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // sendInvoiceController Tests
  // ================================================================
  describe("sendInvoiceController", () => {
    it("should send an invoice successfully", async () => {
      mockReq.params = { id: "inv-1" };
      mockReq.body = { business_id: "biz-1" };

      const sentInvoice = { ...mockInvoice, status: "SENT", sent_at: new Date() };
      invoiceService.sendInvoiceService.mockResolvedValue(sentInvoice);

      await sendInvoiceController(mockReq, mockRes, mockNext);

      expect(invoiceService.sendInvoiceService).toHaveBeenCalledWith("inv-1", "biz-1", "en", undefined);
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: sentInvoice,
        message: "success.invoice.sent",
      });
    });

    it("should send an invoice to custom email successfully", async () => {
      mockReq.params = { id: "inv-1" };
      mockReq.body = { business_id: "biz-1", email: "custom@example.com" };

      const sentInvoice = { ...mockInvoice, status: "SENT", sent_at: new Date() };
      invoiceService.sendInvoiceService.mockResolvedValue(sentInvoice);

      await sendInvoiceController(mockReq, mockRes, mockNext);

      expect(invoiceService.sendInvoiceService).toHaveBeenCalledWith("inv-1", "biz-1", "en", "custom@example.com");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: sentInvoice,
        message: "success.invoice.sent",
      });
    });

    it("should return 400 if business_id is missing", async () => {
      mockReq.params = { id: "inv-1" };
      mockReq.body = {};

      await sendInvoiceController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "error.validation.field_required",
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "inv-1" };
      mockReq.body = { business_id: "biz-1" };
      const error = new Error("Only draft invoices can be sent");
      invoiceService.sendInvoiceService.mockRejectedValue(error);

      await sendInvoiceController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // markInvoicePaidController Tests
  // ================================================================
  describe("markInvoicePaidController", () => {
    it("should mark invoice as paid successfully", async () => {
      mockReq.params = { id: "inv-1" };
      mockReq.body = {
        business_id: "biz-1",
        payment_method: "bank_transfer",
        payment_reference: "TXN123",
      };

      const paidInvoice = { ...mockInvoice, status: "PAID", paid_at: new Date() };
      invoiceService.markInvoicePaidService.mockResolvedValue(paidInvoice);

      await markInvoicePaidController(mockReq, mockRes, mockNext);

      expect(invoiceService.markInvoicePaidService).toHaveBeenCalledWith(
        "inv-1",
        "biz-1",
        { payment_method: "bank_transfer", payment_reference: "TXN123", amount: undefined },
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: paidInvoice,
      });
    });

    it("should mark invoice as partially paid", async () => {
      mockReq.params = { id: "inv-1" };
      mockReq.body = {
        business_id: "biz-1",
        amount: 500,
      };

      const partialInvoice = { ...mockInvoice, status: "PARTIAL", balance_due: 500 };
      invoiceService.markInvoicePaidService.mockResolvedValue(partialInvoice);

      await markInvoicePaidController(mockReq, mockRes, mockNext);

      expect(invoiceService.markInvoicePaidService).toHaveBeenCalledWith(
        "inv-1",
        "biz-1",
        { payment_method: undefined, payment_reference: undefined, amount: 500 },
        "en"
      );
    });

    it("should return 400 if business_id is missing", async () => {
      mockReq.params = { id: "inv-1" };
      mockReq.body = {};

      await markInvoicePaidController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "error.validation.field_required",
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "inv-1" };
      mockReq.body = { business_id: "biz-1" };
      const error = new Error("Invoice cannot be marked as paid");
      invoiceService.markInvoicePaidService.mockRejectedValue(error);

      await markInvoicePaidController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // voidInvoiceController Tests
  // ================================================================
  describe("voidInvoiceController", () => {
    it("should void an invoice successfully", async () => {
      mockReq.params = { id: "inv-1" };
      mockReq.body = { business_id: "biz-1", reason: "Customer cancelled" };

      const voidedInvoice = { ...mockInvoice, status: "VOID", voided_at: new Date() };
      invoiceService.voidInvoiceService.mockResolvedValue(voidedInvoice);

      await voidInvoiceController(mockReq, mockRes, mockNext);

      expect(invoiceService.voidInvoiceService).toHaveBeenCalledWith(
        "inv-1",
        "biz-1",
        "Customer cancelled",
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: voidedInvoice,
      });
    });

    it("should return 400 if business_id is missing", async () => {
      mockReq.params = { id: "inv-1" };
      mockReq.body = { reason: "Customer cancelled" };

      await voidInvoiceController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "error.validation.field_required",
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "inv-1" };
      mockReq.body = { business_id: "biz-1" };
      const error = new Error("Paid invoices cannot be voided");
      invoiceService.voidInvoiceService.mockRejectedValue(error);

      await voidInvoiceController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // deleteInvoicesController Tests
  // ================================================================
  describe("deleteInvoicesController", () => {
    it("should delete invoices successfully", async () => {
      mockReq.body = { ids: ["inv-1", "inv-2"], business_id: "biz-1" };

      invoiceService.deleteInvoicesService.mockResolvedValue({ count: 2 });

      await deleteInvoicesController(mockReq, mockRes, mockNext);

      expect(invoiceService.deleteInvoicesService).toHaveBeenCalledWith(
        ["inv-1", "inv-2"],
        "biz-1",
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: { count: 2 },
      });
    });

    it("should return 400 if business_id is missing", async () => {
      mockReq.body = { ids: ["inv-1"] };

      await deleteInvoicesController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "error.validation.field_required",
      });
    });

    it("should call next on error", async () => {
      mockReq.body = { ids: [], business_id: "biz-1" };
      const error = new Error("IDs required");
      invoiceService.deleteInvoicesService.mockRejectedValue(error);

      await deleteInvoicesController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // getInvoiceStatsController Tests
  // ================================================================
  describe("getInvoiceStatsController", () => {
    it("should return invoice statistics successfully", async () => {
      mockReq.query = { business_id: "biz-1" };

      const mockStats = {
        totalInvoices: 35,
        draftCount: 5,
        sentCount: 10,
        paidCount: 20,
        overdueCount: 3,
        totalRevenue: 50000,
        totalOutstanding: 10000,
      };

      invoiceService.getInvoiceStatsService.mockResolvedValue(mockStats);

      await getInvoiceStatsController(mockReq, mockRes, mockNext);

      expect(invoiceService.getInvoiceStatsService).toHaveBeenCalledWith("biz-1", "en");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockStats,
      });
    });

    it("should return 400 if business_id is missing", async () => {
      mockReq.query = {};

      await getInvoiceStatsController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "error.validation.field_required",
      });
    });

    it("should call next on error", async () => {
      mockReq.query = { business_id: "biz-1" };
      const error = new Error("Database error");
      invoiceService.getInvoiceStatsService.mockRejectedValue(error);

      await getInvoiceStatsController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });
});
