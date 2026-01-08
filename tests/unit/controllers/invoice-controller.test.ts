import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock invoice service
jest.unstable_mockModule("../../../src/services/db/fahrschule/invoiceService.js", () => ({
  __esModule: true,
  getAllInvoicesService: jest.fn(),
  getInvoicePDFService: jest.fn(),
  createInvoiceService: jest.fn(),
  updateInvoiceService: jest.fn(),
  deleteInvoicesService: jest.fn(),
  checkInvoiceExist: jest.fn(),
}));

// Import mocked services
const invoiceService = (await import(
  "../../../src/services/db/fahrschule/invoiceService.js"
)) as any;

// Import controller functions dynamically after all mocks
const {
  getAllInvoicesController,
  getInvoicePdfController,
  getInvoiceController,
  createInvoiceController,
  updateInvoiceController,
  deleteInvoicesController,
  checkInvoiceExistController,
} = await import("../../../src/controllers/fahrschule/invoice-controller.js");

describe("Invoice Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  const mockInvoice = {
    id: "invoice-1",
    invoice_number: 1001,
    student_id: "student-1",
    status: "DRAFT",
    total_amount: new Decimal(150.0),
    tax_amount: new Decimal(28.5),
    subtotal: new Decimal(121.5),
    issue_date: new Date("2024-03-01"),
    due_date: new Date("2024-03-15"),
    line_items: [
      {
        id: "line-1",
        description: "Driving Lesson",
        quantity: 2,
        unit_price: new Decimal(75),
        line_total: new Decimal(150),
      },
    ],
    student: {
      id: "student-1",
      first_name: "John",
      last_name: "Doe",
      email: "john@example.com",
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
      send: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  // =============================================================================
  // Get All Invoices Tests
  // =============================================================================

  describe("getAllInvoicesController", () => {
    it("should return all invoices successfully", async () => {
      const mockInvoices = [mockInvoice, { ...mockInvoice, id: "invoice-2", invoice_number: 1002 }];
      invoiceService.getAllInvoicesService.mockResolvedValue(mockInvoices);

      await getAllInvoicesController(mockReq, mockRes, mockNext);

      expect(invoiceService.getAllInvoicesService).toHaveBeenCalledWith({});
      expect(mockRes.json).toHaveBeenCalledWith(mockInvoices);
    });

    it("should return empty array when no invoices exist", async () => {
      invoiceService.getAllInvoicesService.mockResolvedValue([]);

      await getAllInvoicesController(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith([]);
    });

    it("should call next on error", async () => {
      const error = new Error("Database error");
      invoiceService.getAllInvoicesService.mockRejectedValue(error);

      await getAllInvoicesController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // =============================================================================
  // Get Invoice PDF Tests
  // =============================================================================

  describe("getInvoicePdfController", () => {
    it("should return PDF buffer with correct headers", async () => {
      mockReq.params = { id: "invoice-1" };
      const mockPdfBuffer = Buffer.from("fake-pdf-content");
      invoiceService.getInvoicePDFService.mockResolvedValue(mockPdfBuffer);

      await getInvoicePdfController(mockReq, mockRes, mockNext);

      expect(invoiceService.getInvoicePDFService).toHaveBeenCalledWith("invoice-1");
      expect(mockRes.set).toHaveBeenCalledWith({
        "Content-Type": "application/pdf",
        "Content-Disposition": "attachment; filename=invoice.pdf",
        "Content-Length": mockPdfBuffer.length.toString(),
      });
      expect(mockRes.send).toHaveBeenCalledWith(mockPdfBuffer);
    });

    it("should handle large PDF files", async () => {
      mockReq.params = { id: "invoice-1" };
      // Create a larger buffer to simulate a real PDF
      const mockPdfBuffer = Buffer.alloc(1024 * 100); // 100KB
      invoiceService.getInvoicePDFService.mockResolvedValue(mockPdfBuffer);

      await getInvoicePdfController(mockReq, mockRes, mockNext);

      expect(mockRes.set).toHaveBeenCalledWith({
        "Content-Type": "application/pdf",
        "Content-Disposition": "attachment; filename=invoice.pdf",
        "Content-Length": (1024 * 100).toString(),
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "invoice-1" };
      const error = new Error("PDF generation failed");
      invoiceService.getInvoicePDFService.mockRejectedValue(error);

      await getInvoicePdfController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });

    it("should handle non-existent invoice", async () => {
      mockReq.params = { id: "nonexistent" };
      const error = new Error("Invoice not found");
      invoiceService.getInvoicePDFService.mockRejectedValue(error);

      await getInvoicePdfController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // =============================================================================
  // Get Single Invoice Tests
  // =============================================================================

  describe("getInvoiceController", () => {
    it("should return a single invoice by ID", async () => {
      mockReq.params = { id: "invoice-1" };
      invoiceService.getAllInvoicesService.mockResolvedValue(mockInvoice);

      await getInvoiceController(mockReq, mockRes, mockNext);

      expect(invoiceService.getAllInvoicesService).toHaveBeenCalledWith({ id: "invoice-1" });
      expect(mockRes.json).toHaveBeenCalledWith(mockInvoice);
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "invoice-1" };
      const error = new Error("Invoice not found");
      invoiceService.getAllInvoicesService.mockRejectedValue(error);

      await getInvoiceController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });

    it("should handle missing invoice ID parameter", async () => {
      mockReq.params = {};
      invoiceService.getAllInvoicesService.mockResolvedValue(null);

      await getInvoiceController(mockReq, mockRes, mockNext);

      expect(invoiceService.getAllInvoicesService).toHaveBeenCalledWith({ id: undefined });
    });
  });

  // =============================================================================
  // Create Invoice Tests
  // =============================================================================

  describe("createInvoiceController", () => {
    it("should create an invoice successfully", async () => {
      mockReq.body = {
        student_id: "student-1",
        issue_date: "2024-03-01",
        due_date: "2024-03-15",
        line_items: [
          {
            description: "Driving Lesson",
            quantity: 2,
            unit_price: 75,
          },
        ],
      };

      invoiceService.createInvoiceService.mockResolvedValue(mockInvoice);

      await createInvoiceController(mockReq, mockRes, mockNext);

      expect(invoiceService.createInvoiceService).toHaveBeenCalledWith(mockReq.body);
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith(mockInvoice);
    });

    it("should create invoice with minimal data", async () => {
      mockReq.body = {
        student_id: "student-1",
      };

      const createdInvoice = { ...mockInvoice, line_items: [] };
      invoiceService.createInvoiceService.mockResolvedValue(createdInvoice);

      await createInvoiceController(mockReq, mockRes, mockNext);

      expect(invoiceService.createInvoiceService).toHaveBeenCalledWith(mockReq.body);
      expect(mockRes.status).toHaveBeenCalledWith(201);
    });

    it("should call next on error", async () => {
      mockReq.body = { student_id: "student-1" };
      const error = new Error("Student not found");
      invoiceService.createInvoiceService.mockRejectedValue(error);

      await createInvoiceController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });

    it("should handle validation error", async () => {
      mockReq.body = {};
      const error = new Error("student_id is required");
      invoiceService.createInvoiceService.mockRejectedValue(error);

      await createInvoiceController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // =============================================================================
  // Update Invoice Tests
  // =============================================================================

  describe("updateInvoiceController", () => {
    it("should update an invoice successfully", async () => {
      mockReq.params = { id: "invoice-1" };
      mockReq.body = {
        due_date: "2024-03-20",
        notes: "Updated payment terms",
      };

      const updatedInvoice = {
        ...mockInvoice,
        due_date: new Date("2024-03-20"),
        notes: "Updated payment terms",
      };
      invoiceService.updateInvoiceService.mockResolvedValue(updatedInvoice);

      await updateInvoiceController(mockReq, mockRes, mockNext);

      expect(invoiceService.updateInvoiceService).toHaveBeenCalledWith({
        id: "invoice-1",
        data: mockReq.body,
      });
      expect(mockRes.json).toHaveBeenCalledWith(updatedInvoice);
    });

    it("should update invoice status", async () => {
      mockReq.params = { id: "invoice-1" };
      mockReq.body = {
        status: "SENT",
      };

      const updatedInvoice = { ...mockInvoice, status: "SENT" };
      invoiceService.updateInvoiceService.mockResolvedValue(updatedInvoice);

      await updateInvoiceController(mockReq, mockRes, mockNext);

      expect(invoiceService.updateInvoiceService).toHaveBeenCalledWith({
        id: "invoice-1",
        data: { status: "SENT" },
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "invoice-1" };
      mockReq.body = { status: "INVALID" };
      const error = new Error("Invalid status");
      invoiceService.updateInvoiceService.mockRejectedValue(error);

      await updateInvoiceController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });

    it("should handle not found error", async () => {
      mockReq.params = { id: "nonexistent" };
      mockReq.body = { notes: "Update" };
      const error = new Error("Invoice not found");
      invoiceService.updateInvoiceService.mockRejectedValue(error);

      await updateInvoiceController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // =============================================================================
  // Delete Invoices Tests
  // =============================================================================

  describe("deleteInvoicesController", () => {
    it("should delete single invoice successfully", async () => {
      mockReq.body = { ids: ["invoice-1"] };
      invoiceService.deleteInvoicesService.mockResolvedValue(undefined);

      await deleteInvoicesController(mockReq, mockRes, mockNext);

      expect(invoiceService.deleteInvoicesService).toHaveBeenCalledWith(["invoice-1"]);
      expect(mockRes.json).toHaveBeenCalledWith({ success: true });
    });

    it("should delete multiple invoices successfully", async () => {
      mockReq.body = { ids: ["invoice-1", "invoice-2", "invoice-3"] };
      invoiceService.deleteInvoicesService.mockResolvedValue(undefined);

      await deleteInvoicesController(mockReq, mockRes, mockNext);

      expect(invoiceService.deleteInvoicesService).toHaveBeenCalledWith([
        "invoice-1",
        "invoice-2",
        "invoice-3",
      ]);
      expect(mockRes.json).toHaveBeenCalledWith({ success: true });
    });

    it("should call next on error", async () => {
      mockReq.body = { ids: ["invoice-1"] };
      const error = new Error("Cannot delete sent invoice");
      invoiceService.deleteInvoicesService.mockRejectedValue(error);

      await deleteInvoicesController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });

    it("should handle empty ids array", async () => {
      mockReq.body = { ids: [] };
      invoiceService.deleteInvoicesService.mockResolvedValue(undefined);

      await deleteInvoicesController(mockReq, mockRes, mockNext);

      expect(invoiceService.deleteInvoicesService).toHaveBeenCalledWith([]);
      expect(mockRes.json).toHaveBeenCalledWith({ success: true });
    });
  });

  // =============================================================================
  // Check Invoice Exist Tests
  // =============================================================================

  describe("checkInvoiceExistController", () => {
    it("should return true when invoice exists", async () => {
      mockReq.params = { id: "invoice-1" };
      invoiceService.checkInvoiceExist.mockResolvedValue(true);

      await checkInvoiceExistController(mockReq, mockRes, mockNext);

      expect(invoiceService.checkInvoiceExist).toHaveBeenCalledWith("invoice-1");
      expect(mockRes.json).toHaveBeenCalledWith({ exists: true });
    });

    it("should return false when invoice does not exist", async () => {
      mockReq.params = { id: "nonexistent" };
      invoiceService.checkInvoiceExist.mockResolvedValue(false);

      await checkInvoiceExistController(mockReq, mockRes, mockNext);

      expect(invoiceService.checkInvoiceExist).toHaveBeenCalledWith("nonexistent");
      expect(mockRes.json).toHaveBeenCalledWith({ exists: false });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "invoice-1" };
      const error = new Error("Database error");
      invoiceService.checkInvoiceExist.mockRejectedValue(error);

      await checkInvoiceExistController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });

    it("should handle missing id parameter", async () => {
      mockReq.params = {};
      invoiceService.checkInvoiceExist.mockResolvedValue(false);

      await checkInvoiceExistController(mockReq, mockRes, mockNext);

      expect(invoiceService.checkInvoiceExist).toHaveBeenCalledWith(undefined);
    });
  });
});
