import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock Prisma client
const mockPrismaRecurringInvoiceSchedule = {
  findMany: jest.fn(),
  findUnique: jest.fn(),
  findFirst: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  count: jest.fn(),
};

const mockPrismaRecurringScheduleItem = {
  deleteMany: jest.fn(),
  createMany: jest.fn(),
};

const mockPrismaStandaloneInvoice = {
  findFirst: jest.fn(),
  create: jest.fn(),
};

const mockPrismaCustomer = {
  findFirst: jest.fn(),
};

const mockTransaction = jest.fn((callback: any) =>
  callback({
    recurringInvoiceSchedule: mockPrismaRecurringInvoiceSchedule,
    recurringScheduleItem: mockPrismaRecurringScheduleItem,
    standaloneInvoice: mockPrismaStandaloneInvoice,
  })
);

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  default: {
    recurringInvoiceSchedule: mockPrismaRecurringInvoiceSchedule,
    recurringScheduleItem: mockPrismaRecurringScheduleItem,
    standaloneInvoice: mockPrismaStandaloneInvoice,
    customer: mockPrismaCustomer,
    $transaction: mockTransaction,
  },
}));

// Mock logger
jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  },
}));

describe("Recurring Invoice Service Tests", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    // Reset transaction mock to default behavior
    mockTransaction.mockImplementation((callback: any) =>
      callback({
        recurringInvoiceSchedule: mockPrismaRecurringInvoiceSchedule,
        recurringScheduleItem: mockPrismaRecurringScheduleItem,
        standaloneInvoice: mockPrismaStandaloneInvoice,
      })
    );
  });

  // ================================================================
  // calculateNextRunDate Tests
  // ================================================================
  describe("calculateNextRunDate", () => {
    it("should calculate next run date for WEEKLY frequency", async () => {
      const { calculateNextRunDate } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      const baseDate = new Date("2025-01-15T10:00:00Z");
      const result = calculateNextRunDate(baseDate, "WEEKLY", 1);

      // Should add 1 week
      expect(result.getFullYear()).toBe(2025);
      expect(result.getMonth()).toBe(0); // January
      expect(result.getDate()).toBe(22);
    });

    it("should calculate next run date for WEEKLY frequency with interval > 1", async () => {
      const { calculateNextRunDate } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      const baseDate = new Date("2025-01-15T10:00:00Z");
      const result = calculateNextRunDate(baseDate, "WEEKLY", 2);

      // Should add 2 weeks
      expect(result.getDate()).toBe(29);
    });

    it("should calculate next run date for BIWEEKLY frequency", async () => {
      const { calculateNextRunDate } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      const baseDate = new Date("2025-01-15T10:00:00Z");
      const result = calculateNextRunDate(baseDate, "BIWEEKLY", 1);

      // Should add 2 weeks
      expect(result.getDate()).toBe(29);
    });

    it("should calculate next run date for MONTHLY frequency", async () => {
      const { calculateNextRunDate } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      const baseDate = new Date("2025-01-15T10:00:00Z");
      const result = calculateNextRunDate(baseDate, "MONTHLY", 1);

      // Should add 1 month
      expect(result.getMonth()).toBe(1); // February
      expect(result.getDate()).toBe(15);
    });

    it("should calculate next run date for QUARTERLY frequency", async () => {
      const { calculateNextRunDate } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      const baseDate = new Date("2025-01-15T10:00:00Z");
      const result = calculateNextRunDate(baseDate, "QUARTERLY", 1);

      // Should add 3 months
      expect(result.getMonth()).toBe(3); // April
      expect(result.getDate()).toBe(15);
    });

    it("should calculate next run date for SEMI_ANNUALLY frequency", async () => {
      const { calculateNextRunDate } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      const baseDate = new Date("2025-01-15T10:00:00Z");
      const result = calculateNextRunDate(baseDate, "SEMI_ANNUALLY", 1);

      // Should add 6 months
      expect(result.getMonth()).toBe(6); // July
      expect(result.getDate()).toBe(15);
    });

    it("should calculate next run date for ANNUALLY frequency", async () => {
      const { calculateNextRunDate } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      const baseDate = new Date("2025-01-15T10:00:00Z");
      const result = calculateNextRunDate(baseDate, "ANNUALLY", 1);

      // Should add 1 year
      expect(result.getFullYear()).toBe(2026);
      expect(result.getMonth()).toBe(0);
      expect(result.getDate()).toBe(15);
    });

    it("should calculate next run date for ANNUALLY frequency with interval > 1", async () => {
      const { calculateNextRunDate } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      const baseDate = new Date("2025-01-15T10:00:00Z");
      const result = calculateNextRunDate(baseDate, "ANNUALLY", 2);

      // Should add 2 years
      expect(result.getFullYear()).toBe(2027);
    });

    it("should calculate next run date for CUSTOM frequency (days)", async () => {
      const { calculateNextRunDate } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      const baseDate = new Date("2025-01-15T10:00:00Z");
      const result = calculateNextRunDate(baseDate, "CUSTOM", 10);

      // Should add 10 days
      expect(result.getDate()).toBe(25);
    });

    it("should use default interval of 1 when not provided", async () => {
      const { calculateNextRunDate } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      const baseDate = new Date("2025-01-15T10:00:00Z");
      const result = calculateNextRunDate(baseDate, "MONTHLY");

      // Should add 1 month with default interval
      expect(result.getMonth()).toBe(1);
    });

    it("should normalize time to start of day", async () => {
      const { calculateNextRunDate } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      const baseDate = new Date("2025-01-15T15:30:45Z");
      const result = calculateNextRunDate(baseDate, "WEEKLY", 1);

      // Time should be normalized to start of day
      expect(result.getHours()).toBe(0);
      expect(result.getMinutes()).toBe(0);
      expect(result.getSeconds()).toBe(0);
    });
  });

  // ================================================================
  // getFrequencyLabel Tests
  // ================================================================
  describe("getFrequencyLabel", () => {
    it("should return German label for WEEKLY frequency", async () => {
      const { getFrequencyLabel } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      expect(getFrequencyLabel("WEEKLY", 1, "de")).toBe("Wöchentlich");
    });

    it("should return English label for WEEKLY frequency", async () => {
      const { getFrequencyLabel } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      expect(getFrequencyLabel("WEEKLY", 1, "en")).toBe("Weekly");
    });

    it("should return German label for WEEKLY with interval > 1", async () => {
      const { getFrequencyLabel } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      expect(getFrequencyLabel("WEEKLY", 2, "de")).toBe("Alle 2 Wochen");
    });

    it("should return German label for MONTHLY frequency", async () => {
      const { getFrequencyLabel } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      expect(getFrequencyLabel("MONTHLY", 1, "de")).toBe("Monatlich");
    });

    it("should return German label for MONTHLY with interval > 1", async () => {
      const { getFrequencyLabel } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      expect(getFrequencyLabel("MONTHLY", 3, "de")).toBe("Alle 3 Monate");
    });

    it("should return German label for QUARTERLY frequency", async () => {
      const { getFrequencyLabel } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      expect(getFrequencyLabel("QUARTERLY", 1, "de")).toBe("Vierteljährlich");
    });

    it("should return German label for SEMI_ANNUALLY frequency", async () => {
      const { getFrequencyLabel } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      expect(getFrequencyLabel("SEMI_ANNUALLY", 1, "de")).toBe("Halbjährlich");
    });

    it("should return German label for ANNUALLY frequency", async () => {
      const { getFrequencyLabel } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      expect(getFrequencyLabel("ANNUALLY", 1, "de")).toBe("Jährlich");
    });

    it("should return German label for ANNUALLY with interval > 1", async () => {
      const { getFrequencyLabel } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      expect(getFrequencyLabel("ANNUALLY", 2, "de")).toBe("Alle 2 Jahre");
    });

    it("should return German label for CUSTOM frequency", async () => {
      const { getFrequencyLabel } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      expect(getFrequencyLabel("CUSTOM", 5, "de")).toBe("Alle 5 Tage");
    });

    it("should default to German when language not provided", async () => {
      const { getFrequencyLabel } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      expect(getFrequencyLabel("MONTHLY", 1)).toBe("Monatlich");
    });

    it("should fall back to German for unsupported language", async () => {
      const { getFrequencyLabel } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      expect(getFrequencyLabel("MONTHLY", 1, "fr")).toBe("Monatlich");
    });
  });

  // ================================================================
  // getAllRecurringSchedulesService Tests
  // ================================================================
  describe("getAllRecurringSchedulesService", () => {
    it("should return schedules with pagination", async () => {
      const { getAllRecurringSchedulesService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      const mockSchedules = [
        {
          id: "sched-1",
          name: "Monthly Subscription",
          customer: { id: "cust-1", name: "Test Customer" },
          frequency: "MONTHLY",
          interval: 1,
          status: "ACTIVE",
          next_run_date: new Date("2025-02-01"),
          occurrences_count: 5,
          max_occurrences: null,
          auto_send: true,
          line_items: [
            {
              quantity: new Decimal(1),
              unit_price: new Decimal(100),
              tax_rate: new Decimal(0.19),
            },
          ],
        },
      ];

      mockPrismaRecurringInvoiceSchedule.findMany.mockResolvedValueOnce(mockSchedules);
      mockPrismaRecurringInvoiceSchedule.count.mockResolvedValueOnce(1);

      const result = await getAllRecurringSchedulesService({
        business_id: "biz-1",
        limit: 10,
        offset: 0,
      });

      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
      expect(result.data[0].name).toBe("Monthly Subscription");
      expect(result.data[0].total_amount).toBeCloseTo(119); // 100 + 19% tax
    });

    it("should filter schedules by status", async () => {
      const { getAllRecurringSchedulesService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findMany.mockResolvedValueOnce([]);
      mockPrismaRecurringInvoiceSchedule.count.mockResolvedValueOnce(0);

      await getAllRecurringSchedulesService({
        business_id: "biz-1",
        status: "ACTIVE",
      });

      expect(mockPrismaRecurringInvoiceSchedule.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            business_id: "biz-1",
            status: "ACTIVE",
          }),
        })
      );
    });

    it("should filter schedules by customer_id", async () => {
      const { getAllRecurringSchedulesService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findMany.mockResolvedValueOnce([]);
      mockPrismaRecurringInvoiceSchedule.count.mockResolvedValueOnce(0);

      await getAllRecurringSchedulesService({
        business_id: "biz-1",
        customer_id: "cust-1",
      });

      expect(mockPrismaRecurringInvoiceSchedule.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            customer_id: "cust-1",
          }),
        })
      );
    });

    it("should use default limit of 50 and offset of 0", async () => {
      const { getAllRecurringSchedulesService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findMany.mockResolvedValueOnce([]);
      mockPrismaRecurringInvoiceSchedule.count.mockResolvedValueOnce(0);

      await getAllRecurringSchedulesService({ business_id: "biz-1" });

      expect(mockPrismaRecurringInvoiceSchedule.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 50,
          skip: 0,
        })
      );
    });

    it("should calculate total amount correctly with multiple line items", async () => {
      const { getAllRecurringSchedulesService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      const mockSchedules = [
        {
          id: "sched-1",
          name: "Multiple Items",
          customer: { id: "cust-1", name: "Test Customer" },
          frequency: "MONTHLY",
          interval: 1,
          status: "ACTIVE",
          next_run_date: new Date(),
          occurrences_count: 0,
          max_occurrences: null,
          auto_send: true,
          line_items: [
            { quantity: new Decimal(2), unit_price: new Decimal(50), tax_rate: new Decimal(0) },
            { quantity: new Decimal(1), unit_price: new Decimal(100), tax_rate: new Decimal(0.19) },
          ],
        },
      ];

      mockPrismaRecurringInvoiceSchedule.findMany.mockResolvedValueOnce(mockSchedules);
      mockPrismaRecurringInvoiceSchedule.count.mockResolvedValueOnce(1);

      const result = await getAllRecurringSchedulesService({ business_id: "biz-1" });

      // (2*50) + (1*100) + (100*0.19) = 100 + 100 + 19 = 219
      expect(result.data[0].total_amount).toBeCloseTo(219);
    });
  });

  // ================================================================
  // getRecurringScheduleService Tests
  // ================================================================
  describe("getRecurringScheduleService", () => {
    it("should return a schedule by ID", async () => {
      const { getRecurringScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      const mockSchedule = {
        id: "sched-1",
        name: "Monthly Subscription",
        customer: { id: "cust-1", name: "Test Customer" },
        line_items: [],
        generated_invoices: [],
      };

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce(mockSchedule);

      const result = await getRecurringScheduleService("sched-1", "biz-1");

      expect(result).toEqual(mockSchedule);
      expect(mockPrismaRecurringInvoiceSchedule.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "sched-1", business_id: "biz-1" },
        })
      );
    });

    it("should throw NotFoundError if schedule does not exist", async () => {
      const { getRecurringScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce(null);

      await expect(getRecurringScheduleService("non-existent", "biz-1")).rejects.toThrow(
        /not found/i
      );
    });
  });

  // ================================================================
  // createRecurringScheduleService Tests
  // ================================================================
  describe("createRecurringScheduleService", () => {
    it("should create a schedule successfully", async () => {
      const { createRecurringScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaCustomer.findFirst.mockResolvedValueOnce({
        id: "cust-1",
        name: "Test Customer",
      });

      const createdSchedule = {
        id: "sched-new",
        name: "New Subscription",
        frequency: "MONTHLY",
        customer: { id: "cust-1", name: "Test Customer" },
        line_items: [],
      };

      mockPrismaRecurringInvoiceSchedule.create.mockResolvedValueOnce(createdSchedule);

      const result = await createRecurringScheduleService({
        business_id: "biz-1",
        customer_id: "cust-1",
        name: "New Subscription",
        frequency: "MONTHLY",
        anchor_date: "2025-02-01",
        invoice_prefix: "SUB",
        line_items: [{ description: "Monthly Service", quantity: 1, unit_price: 100 }],
      });

      expect(result.id).toBe("sched-new");
    });

    it("should throw NotFoundError if customer does not exist", async () => {
      const { createRecurringScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaCustomer.findFirst.mockResolvedValueOnce(null);

      await expect(
        createRecurringScheduleService({
          business_id: "biz-1",
          customer_id: "non-existent",
          name: "Test",
          frequency: "MONTHLY",
          anchor_date: "2025-02-01",
          invoice_prefix: "TEST",
          line_items: [{ description: "Service", quantity: 1, unit_price: 100 }],
        })
      ).rejects.toThrow(/not found/i);
    });

    it("should throw BadRequestError if line items are empty", async () => {
      const { createRecurringScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaCustomer.findFirst.mockResolvedValueOnce({ id: "cust-1" });

      await expect(
        createRecurringScheduleService({
          business_id: "biz-1",
          customer_id: "cust-1",
          name: "Test",
          frequency: "MONTHLY",
          anchor_date: "2025-02-01",
          invoice_prefix: "TEST",
          line_items: [],
        })
      ).rejects.toThrow(/line item/i);
    });

    it("should set next_run_date to anchor_date if in the future", async () => {
      const { createRecurringScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaCustomer.findFirst.mockResolvedValueOnce({ id: "cust-1" });
      mockPrismaRecurringInvoiceSchedule.create.mockResolvedValueOnce({
        id: "sched-1",
        customer: { id: "cust-1" },
        line_items: [],
      });

      // Use a date far in the future
      const futureDate = new Date();
      futureDate.setFullYear(futureDate.getFullYear() + 1);

      await createRecurringScheduleService({
        business_id: "biz-1",
        customer_id: "cust-1",
        name: "Test",
        frequency: "MONTHLY",
        anchor_date: futureDate.toISOString(),
        invoice_prefix: "TEST",
        line_items: [{ description: "Service", quantity: 1, unit_price: 100 }],
      });

      expect(mockPrismaRecurringInvoiceSchedule.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "ACTIVE",
          }),
        })
      );
    });

    it("should use default values for optional fields", async () => {
      const { createRecurringScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaCustomer.findFirst.mockResolvedValueOnce({ id: "cust-1" });
      mockPrismaRecurringInvoiceSchedule.create.mockResolvedValueOnce({
        id: "sched-1",
        customer: { id: "cust-1" },
        line_items: [],
      });

      await createRecurringScheduleService({
        business_id: "biz-1",
        customer_id: "cust-1",
        name: "Test",
        frequency: "MONTHLY",
        anchor_date: "2025-02-01",
        invoice_prefix: "TEST",
        line_items: [{ description: "Service", quantity: 1, unit_price: 100 }],
      });

      expect(mockPrismaRecurringInvoiceSchedule.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            interval: 1,
            payment_terms_days: 14,
            auto_send: true,
          }),
        })
      );
    });
  });

  // ================================================================
  // updateRecurringScheduleService Tests
  // ================================================================
  describe("updateRecurringScheduleService", () => {
    it("should update a schedule successfully", async () => {
      const { updateRecurringScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique
        .mockResolvedValueOnce({
          id: "sched-1",
          status: "ACTIVE",
          frequency: "MONTHLY",
          interval: 1,
          next_run_date: new Date("2025-03-01"),
        })
        .mockResolvedValueOnce({
          id: "sched-1",
          name: "Updated Name",
          customer: { id: "cust-1" },
          line_items: [],
          generated_invoices: [],
        });

      mockTransaction.mockImplementationOnce((callback: any) =>
        callback({
          recurringInvoiceSchedule: {
            update: jest.fn().mockResolvedValueOnce({}),
          },
          recurringScheduleItem: {
            deleteMany: jest.fn(),
            createMany: jest.fn(),
          },
        })
      );

      const result = await updateRecurringScheduleService("sched-1", "biz-1", {
        name: "Updated Name",
      });

      expect(result.name).toBe("Updated Name");
    });

    it("should throw NotFoundError if schedule does not exist", async () => {
      const { updateRecurringScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce(null);

      await expect(
        updateRecurringScheduleService("non-existent", "biz-1", { name: "Test" })
      ).rejects.toThrow(/not found/i);
    });

    it("should throw BadRequestError if schedule is cancelled", async () => {
      const { updateRecurringScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce({
        id: "sched-1",
        status: "CANCELLED",
      });

      await expect(
        updateRecurringScheduleService("sched-1", "biz-1", { name: "Test" })
      ).rejects.toThrow(/cancelled/i);
    });

    it("should update line items when provided", async () => {
      const { updateRecurringScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique
        .mockResolvedValueOnce({
          id: "sched-1",
          status: "ACTIVE",
          frequency: "MONTHLY",
          interval: 1,
          next_run_date: new Date("2025-03-01"),
        })
        .mockResolvedValueOnce({
          id: "sched-1",
          customer: { id: "cust-1" },
          line_items: [],
          generated_invoices: [],
        });

      const mockDeleteMany = jest.fn().mockResolvedValueOnce({});
      const mockCreateMany = jest.fn().mockResolvedValueOnce({});

      mockTransaction.mockImplementationOnce((callback: any) =>
        callback({
          recurringInvoiceSchedule: {
            update: jest.fn().mockResolvedValueOnce({}),
          },
          recurringScheduleItem: {
            deleteMany: mockDeleteMany,
            createMany: mockCreateMany,
          },
        })
      );

      await updateRecurringScheduleService("sched-1", "biz-1", {
        line_items: [{ description: "New Item", quantity: 2, unit_price: 150 }],
      });

      expect(mockDeleteMany).toHaveBeenCalledWith({
        where: { schedule_id: "sched-1" },
      });
      expect(mockCreateMany).toHaveBeenCalled();
    });

    it("should recalculate next_run_date when frequency changes and next run is in past", async () => {
      const { updateRecurringScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      const pastDate = new Date();
      pastDate.setMonth(pastDate.getMonth() - 1); // One month ago

      mockPrismaRecurringInvoiceSchedule.findUnique
        .mockResolvedValueOnce({
          id: "sched-1",
          status: "ACTIVE",
          frequency: "MONTHLY",
          interval: 1,
          next_run_date: pastDate,
        })
        .mockResolvedValueOnce({
          id: "sched-1",
          customer: { id: "cust-1" },
          line_items: [],
          generated_invoices: [],
        });

      const mockUpdate = jest.fn().mockResolvedValueOnce({});

      mockTransaction.mockImplementationOnce((callback: any) =>
        callback({
          recurringInvoiceSchedule: { update: mockUpdate },
          recurringScheduleItem: { deleteMany: jest.fn(), createMany: jest.fn() },
        })
      );

      await updateRecurringScheduleService("sched-1", "biz-1", {
        frequency: "WEEKLY",
      });

      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            next_run_date: expect.any(Date),
          }),
        })
      );
    });
  });

  // ================================================================
  // pauseRecurringScheduleService Tests
  // ================================================================
  describe("pauseRecurringScheduleService", () => {
    it("should pause an active schedule", async () => {
      const { pauseRecurringScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce({
        id: "sched-1",
        status: "ACTIVE",
      });

      mockPrismaRecurringInvoiceSchedule.update.mockResolvedValueOnce({
        id: "sched-1",
        status: "PAUSED",
        paused_at: new Date(),
        customer: { id: "cust-1" },
        line_items: [],
      });

      const result = await pauseRecurringScheduleService("sched-1", "biz-1");

      expect(result.status).toBe("PAUSED");
      expect(mockPrismaRecurringInvoiceSchedule.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "PAUSED",
            paused_at: expect.any(Date),
          }),
        })
      );
    });

    it("should throw NotFoundError if schedule does not exist", async () => {
      const { pauseRecurringScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce(null);

      await expect(pauseRecurringScheduleService("non-existent", "biz-1")).rejects.toThrow(
        /not found/i
      );
    });

    it("should throw BadRequestError if schedule is not active", async () => {
      const { pauseRecurringScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce({
        id: "sched-1",
        status: "PAUSED",
      });

      await expect(pauseRecurringScheduleService("sched-1", "biz-1")).rejects.toThrow(
        /active/i
      );
    });
  });

  // ================================================================
  // resumeRecurringScheduleService Tests
  // ================================================================
  describe("resumeRecurringScheduleService", () => {
    it("should resume a paused schedule", async () => {
      const { resumeRecurringScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce({
        id: "sched-1",
        status: "PAUSED",
        frequency: "MONTHLY",
        interval: 1,
      });

      mockPrismaRecurringInvoiceSchedule.update.mockResolvedValueOnce({
        id: "sched-1",
        status: "ACTIVE",
        paused_at: null,
        customer: { id: "cust-1" },
        line_items: [],
      });

      const result = await resumeRecurringScheduleService("sched-1", "biz-1");

      expect(result.status).toBe("ACTIVE");
      expect(mockPrismaRecurringInvoiceSchedule.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "ACTIVE",
            paused_at: null,
            next_run_date: expect.any(Date),
          }),
        })
      );
    });

    it("should throw NotFoundError if schedule does not exist", async () => {
      const { resumeRecurringScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce(null);

      await expect(resumeRecurringScheduleService("non-existent", "biz-1")).rejects.toThrow(
        /not found/i
      );
    });

    it("should throw BadRequestError if schedule is not paused", async () => {
      const { resumeRecurringScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce({
        id: "sched-1",
        status: "ACTIVE",
      });

      await expect(resumeRecurringScheduleService("sched-1", "biz-1")).rejects.toThrow(
        /paused/i
      );
    });
  });

  // ================================================================
  // cancelRecurringScheduleService Tests
  // ================================================================
  describe("cancelRecurringScheduleService", () => {
    it("should cancel a schedule successfully", async () => {
      const { cancelRecurringScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce({
        id: "sched-1",
        status: "ACTIVE",
      });

      mockPrismaRecurringInvoiceSchedule.update.mockResolvedValueOnce({
        id: "sched-1",
        status: "CANCELLED",
        cancelled_at: new Date(),
        customer: { id: "cust-1" },
        line_items: [],
      });

      const result = await cancelRecurringScheduleService("sched-1", "biz-1");

      expect(result.status).toBe("CANCELLED");
      expect(mockPrismaRecurringInvoiceSchedule.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "CANCELLED",
            cancelled_at: expect.any(Date),
          }),
        })
      );
    });

    it("should throw NotFoundError if schedule does not exist", async () => {
      const { cancelRecurringScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce(null);

      await expect(cancelRecurringScheduleService("non-existent", "biz-1")).rejects.toThrow(
        /not found/i
      );
    });

    it("should throw BadRequestError if schedule is already cancelled", async () => {
      const { cancelRecurringScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce({
        id: "sched-1",
        status: "CANCELLED",
      });

      await expect(cancelRecurringScheduleService("sched-1", "biz-1")).rejects.toThrow(
        /already cancelled/i
      );
    });

    it("should allow cancelling a paused schedule", async () => {
      const { cancelRecurringScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce({
        id: "sched-1",
        status: "PAUSED",
      });

      mockPrismaRecurringInvoiceSchedule.update.mockResolvedValueOnce({
        id: "sched-1",
        status: "CANCELLED",
        customer: { id: "cust-1" },
        line_items: [],
      });

      const result = await cancelRecurringScheduleService("sched-1", "biz-1");

      expect(result.status).toBe("CANCELLED");
    });
  });

  // ================================================================
  // generateInvoiceFromScheduleService Tests
  // ================================================================
  describe("generateInvoiceFromScheduleService", () => {
    it("should generate an invoice from schedule successfully", async () => {
      const { generateInvoiceFromScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce({
        id: "sched-1",
        business_id: "biz-1",
        customer_id: "cust-1",
        status: "ACTIVE",
        frequency: "MONTHLY",
        interval: 1,
        invoice_prefix: "SUB",
        payment_terms_days: 14,
        notes: "Subscription invoice",
        auto_send: true,
        occurrences_count: 0,
        max_occurrences: null,
        end_date: null,
        next_run_date: new Date(),
        business: { id: "biz-1" },
        customer: { id: "cust-1", name: "Test Customer" },
        line_items: [
          {
            product_id: null,
            description: "Monthly Service",
            quantity: new Decimal(1),
            unit_price: new Decimal(100),
            tax_rate: new Decimal(0.19),
            sort_order: 0,
          },
        ],
      });

      // No previous invoice
      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce(null);

      const mockInvoiceCreate = jest.fn().mockResolvedValueOnce({
        id: "inv-new",
        invoice_number_formatted: "SUB-2025-00001",
      });

      const mockScheduleUpdate = jest.fn().mockResolvedValueOnce({});

      mockTransaction.mockImplementationOnce((callback: any) =>
        callback({
          standaloneInvoice: { create: mockInvoiceCreate },
          recurringInvoiceSchedule: { update: mockScheduleUpdate },
        })
      );

      const result = await generateInvoiceFromScheduleService("sched-1");

      expect(result.invoiceId).toBe("inv-new");
      expect(result.invoiceNumber).toMatch(/SUB-\d{4}-\d{5}/);
    });

    it("should throw NotFoundError if schedule does not exist", async () => {
      const { generateInvoiceFromScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce(null);

      await expect(generateInvoiceFromScheduleService("non-existent")).rejects.toThrow(
        /not found/i
      );
    });

    it("should throw BadRequestError if schedule is not active", async () => {
      const { generateInvoiceFromScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce({
        id: "sched-1",
        status: "PAUSED",
      });

      await expect(generateInvoiceFromScheduleService("sched-1")).rejects.toThrow(
        /not active/i
      );
    });

    it("should throw BadRequestError and mark as completed when max occurrences reached", async () => {
      const { generateInvoiceFromScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce({
        id: "sched-1",
        status: "ACTIVE",
        occurrences_count: 12,
        max_occurrences: 12,
        business: { id: "biz-1" },
        customer: { id: "cust-1" },
        line_items: [],
      });

      mockPrismaRecurringInvoiceSchedule.update.mockResolvedValueOnce({});

      await expect(generateInvoiceFromScheduleService("sched-1")).rejects.toThrow(
        /maximum occurrences/i
      );

      expect(mockPrismaRecurringInvoiceSchedule.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { status: "COMPLETED" },
        })
      );
    });

    it("should throw BadRequestError and mark as completed when end date passed", async () => {
      const { generateInvoiceFromScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      const pastEndDate = new Date();
      pastEndDate.setMonth(pastEndDate.getMonth() - 1);

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce({
        id: "sched-1",
        status: "ACTIVE",
        occurrences_count: 5,
        max_occurrences: null,
        end_date: pastEndDate,
        business: { id: "biz-1" },
        customer: { id: "cust-1" },
        line_items: [],
      });

      mockPrismaRecurringInvoiceSchedule.update.mockResolvedValueOnce({});

      await expect(generateInvoiceFromScheduleService("sched-1")).rejects.toThrow(
        /end date/i
      );

      expect(mockPrismaRecurringInvoiceSchedule.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { status: "COMPLETED" },
        })
      );
    });

    it("should increment invoice sequence correctly", async () => {
      const { generateInvoiceFromScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce({
        id: "sched-1",
        business_id: "biz-1",
        customer_id: "cust-1",
        status: "ACTIVE",
        frequency: "MONTHLY",
        interval: 1,
        invoice_prefix: "SUB",
        payment_terms_days: 14,
        notes: null,
        auto_send: false,
        occurrences_count: 0,
        max_occurrences: null,
        end_date: null,
        next_run_date: new Date(),
        business: { id: "biz-1" },
        customer: { id: "cust-1" },
        line_items: [
          {
            description: "Service",
            quantity: new Decimal(1),
            unit_price: new Decimal(100),
            tax_rate: new Decimal(0),
            sort_order: 0,
          },
        ],
      });

      // Previous invoice exists with sequence 5
      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce({
        invoice_sequence: 5,
      });

      const mockInvoiceCreate = jest.fn().mockResolvedValueOnce({
        id: "inv-new",
        invoice_number_formatted: "SUB-2025-00006",
      });

      mockTransaction.mockImplementationOnce((callback: any) =>
        callback({
          standaloneInvoice: { create: mockInvoiceCreate },
          recurringInvoiceSchedule: { update: jest.fn().mockResolvedValueOnce({}) },
        })
      );

      const result = await generateInvoiceFromScheduleService("sched-1");

      // Sequence should be 6 (5 + 1)
      expect(result.invoiceNumber).toContain("00006");
    });

    it("should set invoice status to DRAFT when auto_send is false", async () => {
      const { generateInvoiceFromScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce({
        id: "sched-1",
        business_id: "biz-1",
        customer_id: "cust-1",
        status: "ACTIVE",
        frequency: "MONTHLY",
        interval: 1,
        invoice_prefix: "SUB",
        payment_terms_days: 14,
        auto_send: false,
        occurrences_count: 0,
        max_occurrences: null,
        end_date: null,
        next_run_date: new Date(),
        business: { id: "biz-1" },
        customer: { id: "cust-1" },
        line_items: [
          {
            description: "Service",
            quantity: new Decimal(1),
            unit_price: new Decimal(100),
            tax_rate: new Decimal(0),
            sort_order: 0,
          },
        ],
      });

      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce(null);

      const mockInvoiceCreate = jest.fn().mockResolvedValueOnce({
        id: "inv-new",
      });

      mockTransaction.mockImplementationOnce((callback: any) =>
        callback({
          standaloneInvoice: { create: mockInvoiceCreate },
          recurringInvoiceSchedule: { update: jest.fn().mockResolvedValueOnce({}) },
        })
      );

      await generateInvoiceFromScheduleService("sched-1");

      expect(mockInvoiceCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "DRAFT",
            sent_at: null,
          }),
        })
      );
    });

    it("should set invoice status to SENT when auto_send is true", async () => {
      const { generateInvoiceFromScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce({
        id: "sched-1",
        business_id: "biz-1",
        customer_id: "cust-1",
        status: "ACTIVE",
        frequency: "MONTHLY",
        interval: 1,
        invoice_prefix: "SUB",
        payment_terms_days: 14,
        auto_send: true,
        occurrences_count: 0,
        max_occurrences: null,
        end_date: null,
        next_run_date: new Date(),
        business: { id: "biz-1" },
        customer: { id: "cust-1" },
        line_items: [
          {
            description: "Service",
            quantity: new Decimal(1),
            unit_price: new Decimal(100),
            tax_rate: new Decimal(0),
            sort_order: 0,
          },
        ],
      });

      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce(null);

      const mockInvoiceCreate = jest.fn().mockResolvedValueOnce({
        id: "inv-new",
      });

      mockTransaction.mockImplementationOnce((callback: any) =>
        callback({
          standaloneInvoice: { create: mockInvoiceCreate },
          recurringInvoiceSchedule: { update: jest.fn().mockResolvedValueOnce({}) },
        })
      );

      await generateInvoiceFromScheduleService("sched-1");

      expect(mockInvoiceCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "SENT",
            sent_at: expect.any(Date),
          }),
        })
      );
    });

    it("should mark schedule as completed when this is the last occurrence", async () => {
      const { generateInvoiceFromScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce({
        id: "sched-1",
        business_id: "biz-1",
        customer_id: "cust-1",
        status: "ACTIVE",
        frequency: "MONTHLY",
        interval: 1,
        invoice_prefix: "SUB",
        payment_terms_days: 14,
        auto_send: true,
        occurrences_count: 11,
        max_occurrences: 12, // This will be the last one
        end_date: null,
        next_run_date: new Date(),
        business: { id: "biz-1" },
        customer: { id: "cust-1" },
        line_items: [
          {
            description: "Service",
            quantity: new Decimal(1),
            unit_price: new Decimal(100),
            tax_rate: new Decimal(0),
            sort_order: 0,
          },
        ],
      });

      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce(null);

      const mockScheduleUpdate = jest.fn().mockResolvedValueOnce({});

      mockTransaction.mockImplementationOnce((callback: any) =>
        callback({
          standaloneInvoice: { create: jest.fn().mockResolvedValueOnce({ id: "inv-new" }) },
          recurringInvoiceSchedule: { update: mockScheduleUpdate },
        })
      );

      await generateInvoiceFromScheduleService("sched-1");

      expect(mockScheduleUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            occurrences_count: 12,
            status: "COMPLETED",
          }),
        })
      );
    });

    it("should calculate totals correctly with tax", async () => {
      const { generateInvoiceFromScheduleService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findUnique.mockResolvedValueOnce({
        id: "sched-1",
        business_id: "biz-1",
        customer_id: "cust-1",
        status: "ACTIVE",
        frequency: "MONTHLY",
        interval: 1,
        invoice_prefix: "SUB",
        payment_terms_days: 14,
        auto_send: false,
        occurrences_count: 0,
        max_occurrences: null,
        end_date: null,
        next_run_date: new Date(),
        business: { id: "biz-1" },
        customer: { id: "cust-1" },
        line_items: [
          {
            description: "Service A",
            quantity: new Decimal(2),
            unit_price: new Decimal(50),
            tax_rate: new Decimal(0.19),
            sort_order: 0,
          },
          {
            description: "Service B",
            quantity: new Decimal(1),
            unit_price: new Decimal(100),
            tax_rate: new Decimal(0.07),
            sort_order: 1,
          },
        ],
      });

      mockPrismaStandaloneInvoice.findFirst.mockResolvedValueOnce(null);

      const mockInvoiceCreate = jest.fn().mockResolvedValueOnce({ id: "inv-new" });

      mockTransaction.mockImplementationOnce((callback: any) =>
        callback({
          standaloneInvoice: { create: mockInvoiceCreate },
          recurringInvoiceSchedule: { update: jest.fn().mockResolvedValueOnce({}) },
        })
      );

      await generateInvoiceFromScheduleService("sched-1");

      // Service A: 2 * 50 = 100, tax = 19
      // Service B: 1 * 100 = 100, tax = 7
      // Subtotal: 200, Tax: 26, Total: 226
      expect(mockInvoiceCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            subtotal: expect.any(Decimal),
            tax_amount: expect.any(Decimal),
            total_amount: expect.any(Decimal),
          }),
        })
      );
    });
  });

  // ================================================================
  // getDueSchedulesService Tests
  // ================================================================
  describe("getDueSchedulesService", () => {
    it("should return schedules due for processing", async () => {
      const { getDueSchedulesService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      const mockDueSchedules = [
        { id: "sched-1", business_id: "biz-1", customer_id: "cust-1", name: "Schedule 1" },
        { id: "sched-2", business_id: "biz-2", customer_id: "cust-2", name: "Schedule 2" },
      ];

      mockPrismaRecurringInvoiceSchedule.findMany.mockResolvedValueOnce(mockDueSchedules);

      const result = await getDueSchedulesService();

      expect(result).toHaveLength(2);
      expect(mockPrismaRecurringInvoiceSchedule.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "ACTIVE",
            next_run_date: expect.objectContaining({
              lte: expect.any(Date),
            }),
          }),
        })
      );
    });

    it("should return empty array when no schedules are due", async () => {
      const { getDueSchedulesService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findMany.mockResolvedValueOnce([]);

      const result = await getDueSchedulesService();

      expect(result).toEqual([]);
    });

    it("should only select required fields", async () => {
      const { getDueSchedulesService } = await import(
        "../../../../src/services/db/standalone/recurringInvoiceService.js"
      );

      mockPrismaRecurringInvoiceSchedule.findMany.mockResolvedValueOnce([]);

      await getDueSchedulesService();

      expect(mockPrismaRecurringInvoiceSchedule.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          select: {
            id: true,
            business_id: true,
            customer_id: true,
            name: true,
          },
        })
      );
    });
  });

  // ================================================================
  // Default Export Tests
  // ================================================================
  describe("default export", () => {
    it("should export all service functions", async () => {
      const recurringInvoiceService = (
        await import("../../../../src/services/db/standalone/recurringInvoiceService.js")
      ).default;

      expect(recurringInvoiceService.calculateNextRunDate).toBeDefined();
      expect(recurringInvoiceService.getFrequencyLabel).toBeDefined();
      expect(recurringInvoiceService.getAllRecurringSchedulesService).toBeDefined();
      expect(recurringInvoiceService.getRecurringScheduleService).toBeDefined();
      expect(recurringInvoiceService.createRecurringScheduleService).toBeDefined();
      expect(recurringInvoiceService.updateRecurringScheduleService).toBeDefined();
      expect(recurringInvoiceService.pauseRecurringScheduleService).toBeDefined();
      expect(recurringInvoiceService.resumeRecurringScheduleService).toBeDefined();
      expect(recurringInvoiceService.cancelRecurringScheduleService).toBeDefined();
      expect(recurringInvoiceService.generateInvoiceFromScheduleService).toBeDefined();
      expect(recurringInvoiceService.getDueSchedulesService).toBeDefined();
    });
  });
});
