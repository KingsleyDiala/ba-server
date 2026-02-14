/**
 * Recurring Invoice Controller Unit Tests
 *
 * Tests the recurring invoice controller functions for:
 * - CRUD operations on recurring schedules
 * - Schedule status management (pause, resume, cancel)
 * - Manual invoice generation
 * - Error handling
 */

import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import type { Request, Response, NextFunction } from "express";

// Silence console.warn and console.error during tests
const originalWarn = console.warn;
const originalError = console.error;
beforeAll(() => {
  console.warn = jest.fn();
  console.error = jest.fn();
});
afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
});

// Mock the recurring invoice service
jest.unstable_mockModule("../../../../src/services/db/standalone/recurringInvoiceService.js", () => ({
  __esModule: true,
  getAllRecurringSchedulesService: jest.fn() as jest.Mock<any>,
  getRecurringScheduleService: jest.fn() as jest.Mock<any>,
  createRecurringScheduleService: jest.fn() as jest.Mock<any>,
  updateRecurringScheduleService: jest.fn() as jest.Mock<any>,
  pauseRecurringScheduleService: jest.fn() as jest.Mock<any>,
  resumeRecurringScheduleService: jest.fn() as jest.Mock<any>,
  cancelRecurringScheduleService: jest.fn() as jest.Mock<any>,
  generateInvoiceFromScheduleService: jest.fn() as jest.Mock<any>,
}));

// Helper to create mock request/response
function createMockReqRes() {
  const req = {
    params: {},
    body: {},
    query: {},
    account: { id: "account-123" },
    headers: {},
  } as unknown as Request;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    send: jest.fn().mockReturnThis(),
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

describe("Recurring Invoice Controller", () => {
  let service: any;
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    service = await import("../../../../src/services/db/standalone/recurringInvoiceService.js");
    controller = await import("../../../../src/controllers/standalone/recurring-invoice-controller.js");
  });

  describe("getRecurringSchedulesController", () => {
    it("should return 200 with all schedules for a business", async () => {
      const { req, res } = createMockReqRes();
      req.query = { business_id: "business-123" };

      const mockSchedules = [
        {
          id: "schedule-1",
          name: "Monthly Service",
          frequency: "MONTHLY",
          status: "ACTIVE",
        },
        {
          id: "schedule-2",
          name: "Weekly Maintenance",
          frequency: "WEEKLY",
          status: "PAUSED",
        },
      ];
      (service.getAllRecurringSchedulesService as jest.Mock<any>).mockResolvedValue({
        data: mockSchedules,
        total: 2,
      });

      await controller.getRecurringSchedulesController(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: expect.objectContaining({
            schedules: mockSchedules,
            total: 2,
          }),
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res } = createMockReqRes();
      req.query = {};

      await controller.getRecurringSchedulesController(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
        })
      );
    });

    it("should support pagination parameters", async () => {
      const { req, res } = createMockReqRes();
      req.query = { business_id: "business-123", limit: "10", page: "2" };

      (service.getAllRecurringSchedulesService as jest.Mock<any>).mockResolvedValue({
        data: [],
        total: 50,
      });

      await controller.getRecurringSchedulesController(req, res);

      expect(service.getAllRecurringSchedulesService).toHaveBeenCalledWith(
        expect.objectContaining({
          limit: 10,
          offset: 10, // (page 2 - 1) * limit 10
        })
      );
    });

    it("should support offset parameter", async () => {
      const { req, res } = createMockReqRes();
      req.query = { business_id: "business-123", limit: "10", offset: "20" };

      (service.getAllRecurringSchedulesService as jest.Mock<any>).mockResolvedValue({
        data: [],
        total: 50,
      });

      await controller.getRecurringSchedulesController(req, res);

      expect(service.getAllRecurringSchedulesService).toHaveBeenCalledWith(
        expect.objectContaining({
          offset: 20,
        })
      );
    });

    it("should support status filtering", async () => {
      const { req, res } = createMockReqRes();
      req.query = { business_id: "business-123", status: "ACTIVE" };

      (service.getAllRecurringSchedulesService as jest.Mock<any>).mockResolvedValue({
        data: [],
        total: 0,
      });

      await controller.getRecurringSchedulesController(req, res);

      expect(service.getAllRecurringSchedulesService).toHaveBeenCalledWith(
        expect.objectContaining({
          status: "ACTIVE",
        })
      );
    });

    it("should support customer_id filtering", async () => {
      const { req, res } = createMockReqRes();
      req.query = { business_id: "business-123", customer_id: "customer-123" };

      (service.getAllRecurringSchedulesService as jest.Mock<any>).mockResolvedValue({
        data: [],
        total: 0,
      });

      await controller.getRecurringSchedulesController(req, res);

      expect(service.getAllRecurringSchedulesService).toHaveBeenCalledWith(
        expect.objectContaining({
          customer_id: "customer-123",
        })
      );
    });
  });

  describe("getRecurringScheduleController", () => {
    it("should return 200 when schedule is found", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "schedule-123" };
      req.query = { business_id: "business-123" };

      const mockSchedule = {
        id: "schedule-123",
        name: "Monthly Service",
        frequency: "MONTHLY",
        interval: 1,
        status: "ACTIVE",
        next_run_date: "2024-02-01",
      };
      (service.getRecurringScheduleService as jest.Mock<any>).mockResolvedValue(mockSchedule);

      await controller.getRecurringScheduleController(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockSchedule,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "schedule-123" };
      req.query = {};

      await controller.getRecurringScheduleController(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
    });
  });

  describe("createRecurringScheduleController", () => {
    it("should return 201 on successful creation", async () => {
      const { req, res } = createMockReqRes();
      req.body = {
        business_id: "business-123",
        customer_id: "customer-123",
        name: "New Monthly Service",
        frequency: "MONTHLY",
        interval: 1,
        anchor_date: "2024-01-01",
        line_items: [{ description: "Service", quantity: 1, unit_price: 100.0 }],
      };

      const mockCreated = {
        id: "schedule-new",
        ...req.body,
        status: "ACTIVE",
        next_run_date: "2024-02-01",
      };
      (service.createRecurringScheduleService as jest.Mock<any>).mockResolvedValue(mockCreated);

      await controller.createRecurringScheduleController(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockCreated,
        })
      );
    });
  });

  describe("updateRecurringScheduleController", () => {
    it("should return 200 on successful update", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "schedule-123" };
      req.body = {
        business_id: "business-123",
        name: "Updated Schedule Name",
        notes: "Updated notes",
      };

      const mockUpdated = { id: "schedule-123", ...req.body };
      (service.updateRecurringScheduleService as jest.Mock<any>).mockResolvedValue(mockUpdated);

      await controller.updateRecurringScheduleController(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockUpdated,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "schedule-123" };
      req.body = { name: "Updated" };

      await controller.updateRecurringScheduleController(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
    });
  });

  describe("pauseRecurringScheduleController", () => {
    it("should return 200 on successful pause", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "schedule-123" };
      req.body = { business_id: "business-123" };

      const mockPaused = {
        id: "schedule-123",
        status: "PAUSED",
        paused_at: new Date().toISOString(),
      };
      (service.pauseRecurringScheduleService as jest.Mock<any>).mockResolvedValue(mockPaused);

      await controller.pauseRecurringScheduleController(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockPaused,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "schedule-123" };
      req.body = {};

      await controller.pauseRecurringScheduleController(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
    });
  });

  describe("resumeRecurringScheduleController", () => {
    it("should return 200 on successful resume", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "schedule-123" };
      req.body = { business_id: "business-123" };

      const mockResumed = {
        id: "schedule-123",
        status: "ACTIVE",
        resumed_at: new Date().toISOString(),
      };
      (service.resumeRecurringScheduleService as jest.Mock<any>).mockResolvedValue(mockResumed);

      await controller.resumeRecurringScheduleController(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockResumed,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "schedule-123" };
      req.body = {};

      await controller.resumeRecurringScheduleController(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
    });
  });

  describe("cancelRecurringScheduleController", () => {
    it("should return 200 on successful cancel", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "schedule-123" };
      req.body = { business_id: "business-123" };

      const mockCancelled = {
        id: "schedule-123",
        status: "CANCELLED",
        cancelled_at: new Date().toISOString(),
      };
      (service.cancelRecurringScheduleService as jest.Mock<any>).mockResolvedValue(mockCancelled);

      await controller.cancelRecurringScheduleController(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockCancelled,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "schedule-123" };
      req.body = {};

      await controller.cancelRecurringScheduleController(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
    });
  });

  describe("generateInvoiceController", () => {
    it("should return 201 on successful invoice generation", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "schedule-123" };
      req.body = { business_id: "business-123" };

      const mockSchedule = {
        id: "schedule-123",
        status: "ACTIVE",
      };
      (service.getRecurringScheduleService as jest.Mock<any>).mockResolvedValue(mockSchedule);

      const mockResult = {
        invoice: {
          id: "invoice-new",
          invoice_number_formatted: "REC-2024-00001",
          total_amount: 100.0,
        },
        schedule: {
          id: "schedule-123",
          generated_invoices_count: 6,
        },
      };
      (service.generateInvoiceFromScheduleService as jest.Mock<any>).mockResolvedValue(mockResult);

      await controller.generateInvoiceController(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockResult,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "schedule-123" };
      req.body = {};

      await controller.generateInvoiceController(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should verify schedule belongs to business before generating", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "schedule-123" };
      req.body = { business_id: "business-123" };

      (service.getRecurringScheduleService as jest.Mock<any>).mockResolvedValue({
        id: "schedule-123",
      });
      (service.generateInvoiceFromScheduleService as jest.Mock<any>).mockResolvedValue({
        invoice: {},
        schedule: {},
      });

      await controller.generateInvoiceController(req, res);

      // Verify getRecurringScheduleService was called with correct args
      expect(service.getRecurringScheduleService).toHaveBeenCalledWith(
        "schedule-123",
        "business-123"
      );
    });
  });
});
