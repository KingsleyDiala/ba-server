import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock payment reminder service
jest.unstable_mockModule("../../../src/services/db/fahrschule/paymentReminderService.js", () => ({
  __esModule: true,
  getPaymentRemindersService: jest.fn(),
  createPaymentReminderService: jest.fn(),
  getOverdueInvoicesNeedingRemindersService: jest.fn(),
  processPaymentRemindersService: jest.fn(),
  processConsolidatedPaymentRemindersService: jest.fn(),
  clearBookingRestrictionService: jest.fn(),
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
const reminderService = (await import(
  "../../../src/services/db/fahrschule/paymentReminderService.js"
)) as any;

// Import controller functions dynamically after all mocks
const {
  getPaymentRemindersController,
  createPaymentReminderController,
  getOverdueInvoicesController,
  processPaymentRemindersController,
  clearBookingRestrictionController,
} = await import("../../../src/controllers/fahrschule/payment-reminder-controller.js");

describe("Payment Reminder Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  const mockReminder = {
    id: "reminder-1",
    invoice_id: "invoice-1",
    reminder_type: "FIRST",
    sent_at: new Date("2024-01-15"),
    fee_amount: new Decimal(5),
    invoice: {
      id: "invoice-1",
      total_amount: new Decimal(100),
      balance_due: new Decimal(100),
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

  describe("getPaymentRemindersController", () => {
    it("should return payment reminders for an invoice", async () => {
      mockReq.params = { invoiceId: "invoice-1" };
      const mockReminders = [mockReminder];
      reminderService.getPaymentRemindersService.mockResolvedValue(mockReminders);

      await getPaymentRemindersController(mockReq, mockRes, mockNext);

      expect(reminderService.getPaymentRemindersService).toHaveBeenCalledWith("invoice-1");
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockReminders,
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { invoiceId: "invoice-1" };
      const error = new Error("Database error");
      reminderService.getPaymentRemindersService.mockRejectedValue(error);

      await getPaymentRemindersController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("createPaymentReminderController", () => {
    it("should create payment reminder successfully", async () => {
      mockReq.params = { invoiceId: "invoice-1" };
      mockReq.body = {
        reminder_type: "SECOND",
      };

      const createdReminder = {
        ...mockReminder,
        id: "reminder-2",
        reminder_type: "SECOND",
        fee_amount: new Decimal(10),
      };
      reminderService.createPaymentReminderService.mockResolvedValue(createdReminder);

      await createPaymentReminderController(mockReq, mockRes, mockNext);

      expect(reminderService.createPaymentReminderService).toHaveBeenCalledWith({
        invoice_id: "invoice-1",
        reminder_type: "SECOND",
      });
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("reminder.sent"),
        data: createdReminder,
      });
    });
  });

  describe("getOverdueInvoicesController", () => {
    it("should return overdue invoices needing reminders", async () => {
      const mockOverdueInvoices = [
        {
          invoice: {
            id: "invoice-1",
            due_date: new Date("2024-01-01"),
            balance_due: new Decimal(100),
          },
          daysPastDue: 15,
          nextReminderType: "FIRST",
          shouldRestrictBooking: false,
        },
        {
          invoice: {
            id: "invoice-2",
            due_date: new Date("2023-12-01"),
            balance_due: new Decimal(200),
          },
          daysPastDue: 45,
          nextReminderType: "THIRD",
          shouldRestrictBooking: true,
        },
      ];
      reminderService.getOverdueInvoicesNeedingRemindersService.mockResolvedValue(
        mockOverdueInvoices
      );

      await getOverdueInvoicesController(mockReq, mockRes, mockNext);

      expect(reminderService.getOverdueInvoicesNeedingRemindersService).toHaveBeenCalled();
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockOverdueInvoices,
      });
    });
  });

  describe("processPaymentRemindersController", () => {
    it("should process consolidated payment reminders and return results", async () => {
      const mockResult = {
        processed: 5,
        recipientsEmailed: 3,
        remindersCreated: 5,
        emailsSent: 3,
        bookingsRestricted: 1,
        errors: [],
      };
      reminderService.processConsolidatedPaymentRemindersService.mockResolvedValue(mockResult);

      await processPaymentRemindersController(mockReq, mockRes, mockNext);

      expect(reminderService.processConsolidatedPaymentRemindersService).toHaveBeenCalled();
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("reminder.reminders_processed"),
        data: mockResult,
      });
    });

    it("should include errors when some reminders fail", async () => {
      const mockResult = {
        processed: 3,
        recipientsEmailed: 2,
        remindersCreated: 3,
        emailsSent: 2,
        bookingsRestricted: 0,
        errors: [{ invoiceId: "invoice-3", error: "Student not found" }],
      };
      reminderService.processConsolidatedPaymentRemindersService.mockResolvedValue(mockResult);

      await processPaymentRemindersController(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.any(String),
        data: mockResult,
      });
    });
  });

  describe("clearBookingRestrictionController", () => {
    it("should clear booking restriction successfully", async () => {
      mockReq.params = { studentId: "student-1" };
      reminderService.clearBookingRestrictionService.mockResolvedValue(true);

      await clearBookingRestrictionController(mockReq, mockRes, mockNext);

      expect(reminderService.clearBookingRestrictionService).toHaveBeenCalledWith("student-1");
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("payment.restriction_lifted"),
      });
    });

    it("should return message when restriction not cleared", async () => {
      mockReq.params = { studentId: "student-1" };
      reminderService.clearBookingRestrictionService.mockResolvedValue(false);

      await clearBookingRestrictionController(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Restriction not cleared - overdue invoices still exist",
      });
    });
  });
});
