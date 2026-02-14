/**
 * Recurring Invoice Routes Integration Tests
 *
 * Tests the recurring invoice schedule API endpoints for:
 * - CRUD operations on recurring schedules
 * - Schedule status management (pause, resume, cancel)
 * - Manual invoice generation
 * - Rate limiting
 * - Authentication and validation
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import request from "supertest";
import express from "express";

// Mock express-rate-limit
jest.unstable_mockModule("express-rate-limit", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn: any) => fn),
}));

// Mock audit log middleware
jest.unstable_mockModule("../../../../src/middleware/auditLogMiddleware.js", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock rate limiter middleware
jest.unstable_mockModule("../../../../src/middleware/rateLimiterMiddlware.js", () => ({
  __esModule: true,
  recurringInvoiceLimiter: jest.fn((req: any, res: any, next: any) => next()),
}));

// Mock recurring invoice controllers
const mockGetRecurringSchedules = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: { schedules: [], total: 0, page: 1, limit: 10 } })
);
const mockGetRecurringSchedule = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: null })
);
const mockCreateRecurringSchedule = jest.fn((req: any, res: any) =>
  res.status(201).json({ success: true })
);
const mockUpdateRecurringSchedule = jest.fn((req: any, res: any) =>
  res.json({ success: true })
);
const mockPauseRecurringSchedule = jest.fn((req: any, res: any) =>
  res.json({ success: true })
);
const mockResumeRecurringSchedule = jest.fn((req: any, res: any) =>
  res.json({ success: true })
);
const mockCancelRecurringSchedule = jest.fn((req: any, res: any) =>
  res.json({ success: true })
);
const mockGenerateInvoice = jest.fn((req: any, res: any) =>
  res.status(201).json({ success: true })
);

jest.unstable_mockModule(
  "../../../../src/controllers/standalone/recurring-invoice-controller.js",
  () => ({
    __esModule: true,
    getRecurringSchedulesController: mockGetRecurringSchedules,
    getRecurringScheduleController: mockGetRecurringSchedule,
    createRecurringScheduleController: mockCreateRecurringSchedule,
    updateRecurringScheduleController: mockUpdateRecurringSchedule,
    pauseRecurringScheduleController: mockPauseRecurringSchedule,
    resumeRecurringScheduleController: mockResumeRecurringSchedule,
    cancelRecurringScheduleController: mockCancelRecurringSchedule,
    generateInvoiceController: mockGenerateInvoice,
  })
);

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/validateExactFields.js",
  () => ({
    __esModule: true,
    default: jest.fn(() => (req: any, res: any, next: any) => next()),
  })
);

// Control flags for middleware behavior
let shouldAuthenticate = true;

// Mock account auth middleware
const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "account-123",
    entity_type: "ADMIN",
    entity_id: "admin-123",
  };
  next();
});

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
}));

describe("Recurring Invoice Routes Integration Tests", () => {
  let app: express.Express;
  let recurringRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import("../../../../src/routes/standalone/recurring-routes.js");
    recurringRoutes = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/standalone/recurring", recurringRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/standalone/recurring").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetRecurringSchedules.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { schedules: [], total: 0, page: 1, limit: 10 } });
      });

      const response = await request(app).get("/api/v1/standalone/recurring").expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /recurring", () => {
    it("should get all recurring schedules for a business", async () => {
      const mockSchedules = [
        {
          id: "schedule-1",
          name: "Monthly Service Fee",
          customer: { id: "customer-1", name: "Test Customer" },
          frequency: "MONTHLY",
          interval: 1,
          status: "ACTIVE",
          next_run_date: "2024-02-01",
          line_items: [{ description: "Service Fee", quantity: 1, unit_price: 100.0 }],
        },
        {
          id: "schedule-2",
          name: "Quarterly Subscription",
          customer: { id: "customer-2", name: "Another Customer" },
          frequency: "MONTHLY",
          interval: 3,
          status: "ACTIVE",
          next_run_date: "2024-04-01",
          line_items: [{ description: "Subscription", quantity: 1, unit_price: 300.0 }],
        },
      ];
      mockGetRecurringSchedules.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { schedules: mockSchedules, total: 2, page: 1, limit: 10 },
        });
      });

      const response = await request(app)
        .get("/api/v1/standalone/recurring?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.schedules).toHaveLength(2);
      expect(response.body.data.total).toBe(2);
      expect(mockGetRecurringSchedules).toHaveBeenCalled();
    });

    it("should support filtering by status", async () => {
      mockGetRecurringSchedules.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { schedules: [], total: 0, page: 1, limit: 10, query: req.query },
        });
      });

      const response = await request(app)
        .get("/api/v1/standalone/recurring?business_id=business-123&status=PAUSED")
        .expect(200);

      expect(response.body.data.query.status).toBe("PAUSED");
    });

    it("should support filtering by customer_id", async () => {
      mockGetRecurringSchedules.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { schedules: [], total: 0, page: 1, limit: 10, query: req.query },
        });
      });

      const response = await request(app)
        .get("/api/v1/standalone/recurring?business_id=business-123&customer_id=customer-123")
        .expect(200);

      expect(response.body.data.query.customer_id).toBe("customer-123");
    });

    it("should support pagination", async () => {
      mockGetRecurringSchedules.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { schedules: [], total: 50, page: 2, limit: 10, query: req.query },
        });
      });

      const response = await request(app)
        .get("/api/v1/standalone/recurring?business_id=business-123&page=2&limit=10")
        .expect(200);

      expect(response.body.data.page).toBe(2);
      expect(response.body.data.limit).toBe(10);
    });

    it("should return 400 when business_id is missing", async () => {
      mockGetRecurringSchedules.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "business_id is required" });
      });

      const response = await request(app).get("/api/v1/standalone/recurring").expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("GET /recurring/:id", () => {
    it("should get a single recurring schedule", async () => {
      const mockSchedule = {
        id: "schedule-123",
        name: "Monthly Service Fee",
        business_id: "business-123",
        customer: {
          id: "customer-123",
          name: "Test Customer",
          email: "customer@example.com",
        },
        frequency: "MONTHLY",
        interval: 1,
        anchor_date: "2024-01-01",
        next_run_date: "2024-02-01",
        status: "ACTIVE",
        invoice_prefix: "REC",
        payment_terms_days: 14,
        notes: "Monthly recurring invoice",
        auto_send: true,
        line_items: [
          { description: "Service Fee", quantity: 1, unit_price: 100.0, total: 100.0 },
        ],
        generated_invoices_count: 5,
      };
      mockGetRecurringSchedule.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockSchedule });
      });

      const response = await request(app)
        .get("/api/v1/standalone/recurring/schedule-123?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("schedule-123");
      expect(response.body.data.frequency).toBe("MONTHLY");
      expect(response.body.data.status).toBe("ACTIVE");
      expect(mockGetRecurringSchedule).toHaveBeenCalled();
    });

    it("should return 404 when schedule not found", async () => {
      mockGetRecurringSchedule.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Recurring schedule not found" });
      });

      const response = await request(app)
        .get("/api/v1/standalone/recurring/non-existent?business_id=business-123")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /recurring", () => {
    it("should create a new recurring schedule", async () => {
      const scheduleData = {
        business_id: "business-123",
        customer_id: "customer-123",
        name: "Weekly Maintenance",
        frequency: "WEEKLY",
        interval: 1,
        anchor_date: "2024-01-15",
        payment_terms_days: 7,
        notes: "Weekly maintenance service",
        auto_send: true,
        line_items: [{ description: "Maintenance", quantity: 1, unit_price: 50.0 }],
      };

      const mockCreated = {
        id: "schedule-new",
        ...scheduleData,
        status: "ACTIVE",
        next_run_date: "2024-01-22",
        generated_invoices_count: 0,
      };
      mockCreateRecurringSchedule.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: mockCreated });
      });

      const response = await request(app)
        .post("/api/v1/standalone/recurring")
        .send(scheduleData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Weekly Maintenance");
      expect(response.body.data.status).toBe("ACTIVE");
      expect(mockCreateRecurringSchedule).toHaveBeenCalled();
    });

    it("should create schedule with max_occurrences", async () => {
      const scheduleData = {
        business_id: "business-123",
        customer_id: "customer-123",
        name: "Limited Subscription",
        frequency: "MONTHLY",
        interval: 1,
        anchor_date: "2024-01-01",
        max_occurrences: 12,
        line_items: [{ description: "Subscription", quantity: 1, unit_price: 100.0 }],
      };

      mockCreateRecurringSchedule.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "schedule-new", ...scheduleData, status: "ACTIVE" },
        });
      });

      const response = await request(app)
        .post("/api/v1/standalone/recurring")
        .send(scheduleData)
        .expect(201);

      expect(response.body.success).toBe(true);
    });

    it("should create schedule with end_date", async () => {
      const scheduleData = {
        business_id: "business-123",
        customer_id: "customer-123",
        name: "Year-End Subscription",
        frequency: "MONTHLY",
        interval: 1,
        anchor_date: "2024-01-01",
        end_date: "2024-12-31",
        line_items: [{ description: "Service", quantity: 1, unit_price: 100.0 }],
      };

      mockCreateRecurringSchedule.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "schedule-new", ...scheduleData, status: "ACTIVE" },
        });
      });

      const response = await request(app)
        .post("/api/v1/standalone/recurring")
        .send(scheduleData)
        .expect(201);

      expect(response.body.success).toBe(true);
    });

    it("should return 400 when required fields are missing", async () => {
      mockCreateRecurringSchedule.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "business_id is required" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/recurring")
        .send({ name: "Test" })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("PATCH /recurring/:id", () => {
    it("should update a recurring schedule", async () => {
      const updateData = {
        business_id: "business-123",
        name: "Updated Schedule Name",
        notes: "Updated notes",
        payment_terms_days: 30,
      };
      mockUpdateRecurringSchedule.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "schedule-123", ...updateData } });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/recurring/schedule-123")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Updated Schedule Name");
      expect(mockUpdateRecurringSchedule).toHaveBeenCalled();
    });

    it("should update line items", async () => {
      const updateData = {
        business_id: "business-123",
        line_items: [
          { description: "New Service", quantity: 2, unit_price: 75.0 },
        ],
      };
      mockUpdateRecurringSchedule.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "schedule-123", ...updateData } });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/recurring/schedule-123")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
    });

    it("should return 404 when schedule not found", async () => {
      mockUpdateRecurringSchedule.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Recurring schedule not found" });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/recurring/non-existent")
        .send({ business_id: "business-123", name: "Updated" })
        .expect(404);

      expect(response.body.success).toBe(false);
    });

    it("should return 400 when business_id is missing", async () => {
      mockUpdateRecurringSchedule.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "business_id is required" });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/recurring/schedule-123")
        .send({ name: "Updated" })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /recurring/:id/pause", () => {
    it("should pause an active schedule", async () => {
      const mockPausedSchedule = {
        id: "schedule-123",
        name: "Monthly Service",
        status: "PAUSED",
        paused_at: new Date().toISOString(),
      };
      mockPauseRecurringSchedule.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockPausedSchedule });
      });

      const response = await request(app)
        .post("/api/v1/standalone/recurring/schedule-123/pause")
        .send({ business_id: "business-123" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("PAUSED");
      expect(mockPauseRecurringSchedule).toHaveBeenCalled();
    });

    it("should return 400 when schedule is already paused", async () => {
      mockPauseRecurringSchedule.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "Schedule is already paused" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/recurring/schedule-123/pause")
        .send({ business_id: "business-123" })
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it("should return 400 when schedule is cancelled", async () => {
      mockPauseRecurringSchedule.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "Cannot pause cancelled schedule" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/recurring/schedule-123/pause")
        .send({ business_id: "business-123" })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /recurring/:id/resume", () => {
    it("should resume a paused schedule", async () => {
      const mockResumedSchedule = {
        id: "schedule-123",
        name: "Monthly Service",
        status: "ACTIVE",
        resumed_at: new Date().toISOString(),
      };
      mockResumeRecurringSchedule.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockResumedSchedule });
      });

      const response = await request(app)
        .post("/api/v1/standalone/recurring/schedule-123/resume")
        .send({ business_id: "business-123" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("ACTIVE");
      expect(mockResumeRecurringSchedule).toHaveBeenCalled();
    });

    it("should return 400 when schedule is not paused", async () => {
      mockResumeRecurringSchedule.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "Schedule is not paused" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/recurring/schedule-123/resume")
        .send({ business_id: "business-123" })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /recurring/:id/cancel", () => {
    it("should cancel a recurring schedule", async () => {
      const mockCancelledSchedule = {
        id: "schedule-123",
        name: "Monthly Service",
        status: "CANCELLED",
        cancelled_at: new Date().toISOString(),
      };
      mockCancelRecurringSchedule.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockCancelledSchedule });
      });

      const response = await request(app)
        .post("/api/v1/standalone/recurring/schedule-123/cancel")
        .send({ business_id: "business-123" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("CANCELLED");
      expect(mockCancelRecurringSchedule).toHaveBeenCalled();
    });

    it("should return 400 when schedule is already cancelled", async () => {
      mockCancelRecurringSchedule.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "Schedule is already cancelled" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/recurring/schedule-123/cancel")
        .send({ business_id: "business-123" })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /recurring/:id/generate", () => {
    it("should manually generate an invoice from schedule", async () => {
      const mockGeneratedInvoice = {
        invoice: {
          id: "invoice-new",
          invoice_number_formatted: "REC-2024-00001",
          total_amount: 100.0,
          status: "DRAFT",
        },
        schedule: {
          id: "schedule-123",
          generated_invoices_count: 6,
          next_run_date: "2024-02-01",
        },
      };
      mockGenerateInvoice.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: mockGeneratedInvoice });
      });

      const response = await request(app)
        .post("/api/v1/standalone/recurring/schedule-123/generate")
        .send({ business_id: "business-123" })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.invoice).toBeDefined();
      expect(response.body.data.invoice.invoice_number_formatted).toBe("REC-2024-00001");
      expect(mockGenerateInvoice).toHaveBeenCalled();
    });

    it("should return 400 when schedule is cancelled", async () => {
      mockGenerateInvoice.mockImplementation((req: any, res: any) => {
        res
          .status(400)
          .json({ success: false, message: "Cannot generate invoice for cancelled schedule" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/recurring/schedule-123/generate")
        .send({ business_id: "business-123" })
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it("should return 400 when schedule is paused", async () => {
      mockGenerateInvoice.mockImplementation((req: any, res: any) => {
        res
          .status(400)
          .json({ success: false, message: "Cannot generate invoice for paused schedule" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/recurring/schedule-123/generate")
        .send({ business_id: "business-123" })
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it("should return 400 when max occurrences reached", async () => {
      mockGenerateInvoice.mockImplementation((req: any, res: any) => {
        res.status(400).json({ success: false, message: "Maximum occurrences reached" });
      });

      const response = await request(app)
        .post("/api/v1/standalone/recurring/schedule-123/generate")
        .send({ business_id: "business-123" })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("Route Parameter Validation", () => {
    it("should pass schedule ID correctly to controller", async () => {
      mockGetRecurringSchedule.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/standalone/recurring/test-schedule-id?business_id=business-123")
        .expect(200);

      expect(response.body.params.id).toBe("test-schedule-id");
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetRecurringSchedules.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { schedules: [], total: 0, page: 1, limit: 10 },
        });
      });

      const response = await request(app)
        .get("/api/v1/standalone/recurring?business_id=business-123")
        .expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app).get("/api/v1/standalone/recurring").expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });

  describe("Frequency Options", () => {
    it("should accept WEEKLY frequency", async () => {
      const scheduleData = {
        business_id: "business-123",
        customer_id: "customer-123",
        name: "Weekly Service",
        frequency: "WEEKLY",
        interval: 1,
        anchor_date: "2024-01-01",
        line_items: [{ description: "Service", quantity: 1, unit_price: 50.0 }],
      };

      mockCreateRecurringSchedule.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { ...scheduleData, id: "new" } });
      });

      const response = await request(app)
        .post("/api/v1/standalone/recurring")
        .send(scheduleData)
        .expect(201);

      expect(response.body.success).toBe(true);
    });

    it("should accept MONTHLY frequency", async () => {
      const scheduleData = {
        business_id: "business-123",
        customer_id: "customer-123",
        name: "Monthly Service",
        frequency: "MONTHLY",
        interval: 1,
        anchor_date: "2024-01-01",
        line_items: [{ description: "Service", quantity: 1, unit_price: 100.0 }],
      };

      mockCreateRecurringSchedule.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { ...scheduleData, id: "new" } });
      });

      const response = await request(app)
        .post("/api/v1/standalone/recurring")
        .send(scheduleData)
        .expect(201);

      expect(response.body.success).toBe(true);
    });

    it("should accept YEARLY frequency", async () => {
      const scheduleData = {
        business_id: "business-123",
        customer_id: "customer-123",
        name: "Annual Subscription",
        frequency: "YEARLY",
        interval: 1,
        anchor_date: "2024-01-01",
        line_items: [{ description: "Subscription", quantity: 1, unit_price: 1000.0 }],
      };

      mockCreateRecurringSchedule.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { ...scheduleData, id: "new" } });
      });

      const response = await request(app)
        .post("/api/v1/standalone/recurring")
        .send(scheduleData)
        .expect(201);

      expect(response.body.success).toBe(true);
    });
  });
});
