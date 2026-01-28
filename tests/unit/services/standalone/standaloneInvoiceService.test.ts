import { jest, describe, it, expect, beforeEach } from "@jest/globals";

// Mock Prisma client
const mockPrismaStandaloneInvoice = {
  findMany: jest.fn(),
  findFirst: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  updateMany: jest.fn(),
  count: jest.fn(),
  aggregate: jest.fn(),
  groupBy: jest.fn(),
};

const mockPrismaStandaloneInvoiceLineItem = {
  create: jest.fn(),
  deleteMany: jest.fn(),
};

const mockPrismaBusiness = {
  findFirst: jest.fn(),
};

const mockPrismaCustomer = {
  findFirst: jest.fn(),
};

const mockTransaction = jest.fn((callback: any) => callback({
  standaloneInvoice: mockPrismaStandaloneInvoice,
  standaloneInvoiceLineItem: mockPrismaStandaloneInvoiceLineItem,
}));

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  default: {
    standaloneInvoice: mockPrismaStandaloneInvoice,
    standaloneInvoiceLineItem: mockPrismaStandaloneInvoiceLineItem,
    business: mockPrismaBusiness,
    customer: mockPrismaCustomer,
    $transaction: mockTransaction,
  },
}));

// Mock email service
const mockSendStandaloneInvoiceEmail = jest.fn();
jest.unstable_mockModule("../../../../src/services/email/standaloneInvoiceEmailService.js", () => ({
  sendStandaloneInvoiceEmail: mockSendStandaloneInvoiceEmail,
}));

describe("Standalone Invoice Service Tests", () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  // ================================================================
  // getAllInvoicesService Tests
  // ================================================================
  describe("getAllInvoicesService", () => {
    it("should return invoices with pagination", async () => {
      const { getAllInvoicesService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      const mockInvoices = [
        { id: "inv-1", invoice_number_formatted: "INV-2025-00001", total_amount: 1000 },
        { id: "inv-2", invoice_number_formatted: "INV-2025-00002", total_amount: 2000 },
      ];

      mockPrismaStandaloneInvoice.findMany.mockResolvedValueOnce(mockInvoices);
      mockPrismaStandaloneInvoice.count.mockResolvedValueOnce(2);

      const result = await getAllInvoicesService({
        business_id: "biz-1",
        limit: 10,
        offset: 0,
      });

      expect(result.data).toEqual(mockInvoices);
      expect(result.total).toBe(2);
      expect(mockPrismaStandaloneInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            business_id: "biz-1",
            deleted_at: null,
          }),
        })
      );
    });

    it("should filter invoices by search term", async () => {
      const { getAllInvoicesService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findMany.mockResolvedValueOnce([]);
      mockPrismaStandaloneInvoice.count.mockResolvedValueOnce(0);

      await getAllInvoicesService({ business_id: "biz-1", search: "INV-2025" });

      expect(mockPrismaStandaloneInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              expect.objectContaining({ invoice_number_formatted: expect.objectContaining({ contains: "INV-2025" }) }),
            ]),
          }),
        })
      );
    });

    it("should filter invoices by status", async () => {
      const { getAllInvoicesService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findMany.mockResolvedValueOnce([]);
      mockPrismaStandaloneInvoice.count.mockResolvedValueOnce(0);

      await getAllInvoicesService({ business_id: "biz-1", status: "SENT" });

      expect(mockPrismaStandaloneInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "SENT",
          }),
        })
      );
    });

    it("should filter invoices by customer_id", async () => {
      const { getAllInvoicesService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findMany.mockResolvedValueOnce([]);
      mockPrismaStandaloneInvoice.count.mockResolvedValueOnce(0);

      await getAllInvoicesService({ business_id: "biz-1", customer_id: "cust-1" });

      expect(mockPrismaStandaloneInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            customer_id: "cust-1",
          }),
        })
      );
    });

    it("should filter invoices by date range", async () => {
      const { getAllInvoicesService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findMany.mockResolvedValueOnce([]);
      mockPrismaStandaloneInvoice.count.mockResolvedValueOnce(0);

      await getAllInvoicesService({
        business_id: "biz-1",
        from_date: "2025-01-01",
        to_date: "2025-01-31",
      });

      expect(mockPrismaStandaloneInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            issue_date: expect.objectContaining({
              gte: expect.any(Date),
              lte: expect.any(Date),
            }),
          }),
        })
      );
    });
  });

  // ================================================================
  // getInvoiceService Tests
  // ================================================================
  describe("getInvoiceService", () => {
    it("should return an invoice by ID", async () => {
      const { getInvoiceService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      const mockInvoice = {
        id: "inv-1",
        invoice_number_formatted: "INV-2025-00001",
        total_amount: 1000,
        customer: { id: "cust-1", name: "Test Customer" },
      };

      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce(mockInvoice);

      const result = await getInvoiceService("inv-1", "biz-1");

      expect(result).toEqual(mockInvoice);
      expect(mockPrismaStandaloneInvoice.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "inv-1", business_id: "biz-1", deleted_at: null },
        })
      );
    });

    it("should throw BadRequestError if ID is missing", async () => {
      const { getInvoiceService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      await expect(getInvoiceService("", "biz-1")).rejects.toThrow(/id.*required/i);
    });

    it("should throw NotFoundError if invoice does not exist", async () => {
      const { getInvoiceService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce(null);

      await expect(getInvoiceService("non-existent", "biz-1")).rejects.toThrow(/not found/i);
    });
  });

  // ================================================================
  // createInvoiceService Tests
  // ================================================================
  describe("createInvoiceService", () => {
    it("should create an invoice successfully", async () => {
      const { createInvoiceService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce({ id: "biz-1", invoice_prefix: "INV" });
      mockPrismaCustomer.findFirst.mockResolvedValueOnce({ id: "cust-1", name: "Test Customer" });
      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce(null); // for sequence

      const createdInvoice = { id: "inv-new", invoice_number_formatted: "INV-2025-00001" };

      mockTransaction.mockImplementationOnce((callback: any) =>
        callback({
          standaloneInvoice: { create: jest.fn().mockResolvedValueOnce(createdInvoice) },
          standaloneInvoiceLineItem: { create: jest.fn().mockResolvedValue({}) },
        })
      );

      // Mock for getInvoiceService at the end
      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce({
        ...createdInvoice,
        customer: { id: "cust-1", name: "Test Customer" },
      });

      const result = await createInvoiceService({
        business_id: "biz-1",
        customer_id: "cust-1",
        line_items: [
          { description: "Service 1", quantity: 1, unit_price: 100 },
        ],
      });

      expect(result.id).toBe("inv-new");
    });

    it("should throw NotFoundError if business does not exist", async () => {
      const { createInvoiceService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce(null);

      await expect(
        createInvoiceService({
          business_id: "non-existent",
          customer_id: "cust-1",
          line_items: [{ description: "Service 1", quantity: 1, unit_price: 100 }],
        })
      ).rejects.toThrow(/not found/i);
    });

    it("should throw NotFoundError if customer does not exist", async () => {
      const { createInvoiceService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce({ id: "biz-1" });
      mockPrismaCustomer.findFirst.mockResolvedValueOnce(null);

      await expect(
        createInvoiceService({
          business_id: "biz-1",
          customer_id: "non-existent",
          line_items: [{ description: "Service 1", quantity: 1, unit_price: 100 }],
        })
      ).rejects.toThrow(/not found/i);
    });

    it("should throw BadRequestError if line items are empty", async () => {
      const { createInvoiceService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce({ id: "biz-1" });
      mockPrismaCustomer.findFirst.mockResolvedValueOnce({ id: "cust-1" });

      await expect(
        createInvoiceService({
          business_id: "biz-1",
          customer_id: "cust-1",
          line_items: [],
        })
      ).rejects.toThrow(/line_items_required/i);
    });
  });

  // ================================================================
  // updateInvoiceService Tests
  // ================================================================
  describe("updateInvoiceService", () => {
    it("should update a draft invoice successfully", async () => {
      const { updateInvoiceService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findFirst
        .mockResolvedValueOnce({ id: "inv-1", status: "DRAFT" }) // exists check
        .mockResolvedValueOnce({ id: "inv-1", notes: "Updated notes" }); // getInvoiceService

      mockTransaction.mockImplementationOnce((callback: any) =>
        callback({
          standaloneInvoice: { update: jest.fn().mockResolvedValueOnce({}) },
          standaloneInvoiceLineItem: {
            deleteMany: jest.fn().mockResolvedValueOnce({}),
            create: jest.fn().mockResolvedValue({}),
          },
        })
      );

      const result = await updateInvoiceService("inv-1", "biz-1", { notes: "Updated notes" });

      expect(result.notes).toBe("Updated notes");
    });

    it("should throw NotFoundError if invoice does not exist", async () => {
      const { updateInvoiceService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce(null);

      await expect(
        updateInvoiceService("non-existent", "biz-1", { notes: "Test" })
      ).rejects.toThrow(/not found/i);
    });

    it("should throw BadRequestError if invoice is PAID or VOID", async () => {
      const { updateInvoiceService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce({ id: "inv-1", status: "PAID" });

      await expect(
        updateInvoiceService("inv-1", "biz-1", { notes: "Test" })
      ).rejects.toThrow();
    });

    it("should throw NotFoundError if new customer does not exist", async () => {
      const { updateInvoiceService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce({
        id: "inv-1",
        status: "DRAFT",
        customer_id: "cust-1",
      });
      mockPrismaCustomer.findFirst.mockResolvedValueOnce(null);

      await expect(
        updateInvoiceService("inv-1", "biz-1", { customer_id: "non-existent" })
      ).rejects.toThrow(/not found/i);
    });

    it("should throw BadRequestError if line items updated to empty", async () => {
      const { updateInvoiceService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce({ id: "inv-1", status: "DRAFT" });

      await expect(
        updateInvoiceService("inv-1", "biz-1", { line_items: [] })
      ).rejects.toThrow(/line_items_required/i);
    });
  });

  // ================================================================
  // sendInvoiceService Tests
  // ================================================================
  describe("sendInvoiceService", () => {
    it("should send a draft invoice successfully", async () => {
      const { sendInvoiceService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findFirst
        .mockResolvedValueOnce({
          id: "inv-1",
          status: "DRAFT",
          customer: { email: "customer@example.com" }
        }) // exists check
        .mockResolvedValueOnce({ id: "inv-1", status: "SENT", sent_at: new Date() }); // getInvoiceService

      mockPrismaStandaloneInvoice.update.mockResolvedValueOnce({});
      mockSendStandaloneInvoiceEmail.mockResolvedValueOnce({ success: true, messageId: "test-message-id" });

      const result = await sendInvoiceService("inv-1", "biz-1");

      expect(result.status).toBe("SENT");
      expect(mockSendStandaloneInvoiceEmail).toHaveBeenCalledWith({
        invoiceId: "inv-1",
        recipientEmail: "customer@example.com",
        businessId: "biz-1",
        language: undefined,
      });
      expect(mockPrismaStandaloneInvoice.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "inv-1" },
          data: expect.objectContaining({
            status: "SENT",
            sent_at: expect.any(Date),
          }),
        })
      );
    });

    it("should throw NotFoundError if invoice does not exist", async () => {
      const { sendInvoiceService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce(null);

      await expect(sendInvoiceService("non-existent", "biz-1")).rejects.toThrow(/not found/i);
    });

    it("should throw BadRequestError if invoice is not DRAFT, SENT, or OVERDUE", async () => {
      const { sendInvoiceService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce({
        id: "inv-1",
        status: "PAID",
        customer: { email: "customer@example.com" }
      });

      await expect(sendInvoiceService("inv-1", "biz-1")).rejects.toThrow();
    });

    it("should send invoice to custom email when provided", async () => {
      const { sendInvoiceService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findFirst
        .mockResolvedValueOnce({
          id: "inv-1",
          status: "SENT",
          customer: { email: "customer@example.com" }
        })
        .mockResolvedValueOnce({ id: "inv-1", status: "SENT", sent_at: new Date() });

      mockSendStandaloneInvoiceEmail.mockResolvedValueOnce({ success: true, messageId: "test-message-id" });

      const result = await sendInvoiceService("inv-1", "biz-1", undefined, "custom@example.com");

      expect(mockSendStandaloneInvoiceEmail).toHaveBeenCalledWith({
        invoiceId: "inv-1",
        recipientEmail: "custom@example.com",
        businessId: "biz-1",
        language: undefined,
      });
    });

    it("should throw error if email sending fails", async () => {
      const { sendInvoiceService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce({
        id: "inv-1",
        status: "DRAFT",
        customer: { email: "customer@example.com" }
      });

      mockSendStandaloneInvoiceEmail.mockResolvedValueOnce({ success: false, error: "Email service error" });

      await expect(sendInvoiceService("inv-1", "biz-1")).rejects.toThrow(/Email service error/);
    });
  });

  // ================================================================
  // markInvoicePaidService Tests
  // ================================================================
  describe("markInvoicePaidService", () => {
    it("should mark invoice as fully paid", async () => {
      const { markInvoicePaidService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findFirst
        .mockResolvedValueOnce({
          id: "inv-1",
          status: "SENT",
          balance_due: 1000,
          amount_paid: 0,
        })
        .mockResolvedValueOnce({ id: "inv-1", status: "PAID", paid_at: new Date() });

      mockPrismaStandaloneInvoice.update.mockResolvedValueOnce({});

      const result = await markInvoicePaidService("inv-1", "biz-1", {});

      expect(result.status).toBe("PAID");
      expect(mockPrismaStandaloneInvoice.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "inv-1" },
          data: expect.objectContaining({
            status: "PAID",
            amount_paid: 1000,
            balance_due: 0,
          }),
        })
      );
    });

    it("should mark invoice as partially paid", async () => {
      const { markInvoicePaidService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findFirst
        .mockResolvedValueOnce({
          id: "inv-1",
          status: "SENT",
          balance_due: 1000,
          amount_paid: 0,
        })
        .mockResolvedValueOnce({ id: "inv-1", status: "PARTIAL" });

      mockPrismaStandaloneInvoice.update.mockResolvedValueOnce({});

      const result = await markInvoicePaidService("inv-1", "biz-1", { amount: 500 });

      expect(result.status).toBe("PARTIAL");
      expect(mockPrismaStandaloneInvoice.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "PARTIAL",
            amount_paid: 500,
            balance_due: 500,
          }),
        })
      );
    });

    it("should throw NotFoundError if invoice does not exist", async () => {
      const { markInvoicePaidService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce(null);

      await expect(markInvoicePaidService("non-existent", "biz-1", {})).rejects.toThrow(/not found/i);
    });

    it("should throw BadRequestError if invoice is already PAID", async () => {
      const { markInvoicePaidService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce({ id: "inv-1", status: "PAID" });

      await expect(markInvoicePaidService("inv-1", "biz-1", {})).rejects.toThrow(/already_paid/i);
    });

    it("should throw BadRequestError if invoice is VOID", async () => {
      const { markInvoicePaidService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce({ id: "inv-1", status: "VOID" });

      await expect(markInvoicePaidService("inv-1", "biz-1", {})).rejects.toThrow(/already_voided/i);
    });
  });

  // ================================================================
  // voidInvoiceService Tests
  // ================================================================
  describe("voidInvoiceService", () => {
    it("should void an invoice successfully", async () => {
      const { voidInvoiceService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findFirst
        .mockResolvedValueOnce({ id: "inv-1", status: "SENT" })
        .mockResolvedValueOnce({ id: "inv-1", status: "VOID", voided_at: new Date() });

      mockPrismaStandaloneInvoice.update.mockResolvedValueOnce({});

      const result = await voidInvoiceService("inv-1", "biz-1", "Customer cancelled");

      expect(result.status).toBe("VOID");
      expect(mockPrismaStandaloneInvoice.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "inv-1" },
          data: expect.objectContaining({
            status: "VOID",
            voided_at: expect.any(Date),
            void_reason: "Customer cancelled",
          }),
        })
      );
    });

    it("should throw NotFoundError if invoice does not exist", async () => {
      const { voidInvoiceService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce(null);

      await expect(voidInvoiceService("non-existent", "biz-1")).rejects.toThrow(/not found/i);
    });

    it("should throw BadRequestError if invoice is already VOID", async () => {
      const { voidInvoiceService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce({ id: "inv-1", status: "VOID" });

      await expect(voidInvoiceService("inv-1", "biz-1")).rejects.toThrow(/already_voided/i);
    });

    it("should throw BadRequestError if invoice is PAID", async () => {
      const { voidInvoiceService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce({ id: "inv-1", status: "PAID" });

      await expect(voidInvoiceService("inv-1", "biz-1")).rejects.toThrow(/already_paid/i);
    });
  });

  // ================================================================
  // deleteInvoicesService Tests
  // ================================================================
  describe("deleteInvoicesService", () => {
    it("should soft delete draft invoices successfully", async () => {
      const { deleteInvoicesService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findMany.mockResolvedValueOnce([
        { id: "inv-1", status: "DRAFT" },
        { id: "inv-2", status: "VOID" },
      ]);

      mockPrismaStandaloneInvoice.updateMany.mockResolvedValueOnce({ count: 2 });

      const result = await deleteInvoicesService(["inv-1", "inv-2"], "biz-1");

      expect(result.count).toBe(2);
      expect(mockPrismaStandaloneInvoice.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: { in: ["inv-1", "inv-2"] }, business_id: "biz-1" },
          data: { deleted_at: expect.any(Date) },
        })
      );
    });

    it("should throw BadRequestError if ids array is empty", async () => {
      const { deleteInvoicesService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      await expect(deleteInvoicesService([], "biz-1")).rejects.toThrow(/required/i);
    });

    it("should throw NotFoundError if some IDs do not exist", async () => {
      const { deleteInvoicesService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findMany.mockResolvedValueOnce([{ id: "inv-1", status: "DRAFT" }]);

      await expect(
        deleteInvoicesService(["inv-1", "inv-2"], "biz-1")
      ).rejects.toThrow(/inv-2/i);
    });

    it("should throw BadRequestError if invoices are not DRAFT or VOID", async () => {
      const { deleteInvoicesService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.findMany.mockResolvedValueOnce([
        { id: "inv-1", status: "SENT" },
      ]);

      await expect(
        deleteInvoicesService(["inv-1"], "biz-1")
      ).rejects.toThrow(/only_draft_or_void_deletable/i);
    });
  });

  // ================================================================
  // getInvoiceStatsService Tests
  // ================================================================
  describe("getInvoiceStatsService", () => {
    it("should return invoice statistics", async () => {
      const { getInvoiceStatsService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.groupBy.mockResolvedValueOnce([
        { status: "DRAFT", _count: { id: 5 } },
        { status: "SENT", _count: { id: 10 } },
        { status: "PAID", _count: { id: 20 } },
      ]);

      mockPrismaStandaloneInvoice.aggregate.mockResolvedValueOnce({
        _sum: { total_amount: 50000, balance_due: 10000 },
        _count: { id: 35 },
      });

      mockPrismaStandaloneInvoice.count.mockResolvedValueOnce(3); // overdue

      const result = await getInvoiceStatsService("biz-1");

      expect(result).toEqual({
        totalInvoices: 35,
        draftCount: 5,
        sentCount: 10,
        paidCount: 20,
        overdueCount: 3,
        totalRevenue: 50000,
        totalOutstanding: 10000,
      });
    });

    it("should handle null aggregate values", async () => {
      const { getInvoiceStatsService } = await import(
        "../../../../src/services/db/standalone/standaloneInvoiceService.js"
      );

      mockPrismaStandaloneInvoice.groupBy.mockResolvedValueOnce([]);
      mockPrismaStandaloneInvoice.aggregate.mockResolvedValueOnce({
        _sum: { total_amount: null, balance_due: null },
        _count: { id: 0 },
      });
      mockPrismaStandaloneInvoice.count.mockResolvedValueOnce(0);

      const result = await getInvoiceStatsService("biz-1");

      expect(result).toEqual({
        totalInvoices: 0,
        draftCount: 0,
        sentCount: 0,
        paidCount: 0,
        overdueCount: 0,
        totalRevenue: 0,
        totalOutstanding: 0,
      });
    });
  });
});
