/**
 * Payment Reminder Routes Integration Tests
 *
 * Tests the payment reminder API endpoints for:
 * - Getting overdue invoices
 * - Creating payment reminders
 * - Processing payment reminders (cron job)
 * - Clearing booking restrictions
 * - Permission-based access control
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

// Mock payment reminder controllers
const mockGetPaymentReminders = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockCreatePaymentReminder = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockGetOverdueInvoices = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockProcessPaymentReminders = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockClearBookingRestriction = jest.fn((req: any, res: any) => res.json({ success: true }));

jest.unstable_mockModule("../../../../src/controllers/fahrschule/payment-reminder-controller.js", () => ({
  __esModule: true,
  getPaymentRemindersController: mockGetPaymentReminders,
  createPaymentReminderController: mockCreatePaymentReminder,
  getOverdueInvoicesController: mockGetOverdueInvoices,
  processPaymentRemindersController: mockProcessPaymentReminders,
  clearBookingRestrictionController: mockClearBookingRestriction,
}));

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/payment-reminder-validation-middleware.js",
  () => ({
    __esModule: true,
    createReminderValidatorMiddleware: (req: any, res: any, next: any) => next(),
  })
);

// Control flags for middleware behavior
let shouldAuthenticate = true;
let hasReadInvoicesPermission = true;
let hasUpdateInvoicesPermission = true;
let hasManagePaymentsPermission = true;

// Mock account auth middleware
const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "account-123",
    entity_type: "USER",
    entity_id: "user-123",
    permissions: ["READ_INVOICES", "UPDATE_INVOICES", "MANAGE_PAYMENTS"],
  };
  next();
});

const mockRequirePermissions = jest.fn((permission: string) => (req: any, res: any, next: any) => {
  if (permission === "READ_INVOICES" && !hasReadInvoicesPermission) {
    return res.status(403).json({ success: false, message: "Forbidden" });
  }
  if (permission === "UPDATE_INVOICES" && !hasUpdateInvoicesPermission) {
    return res.status(403).json({ success: false, message: "Forbidden" });
  }
  if (permission === "MANAGE_PAYMENTS" && !hasManagePaymentsPermission) {
    return res.status(403).json({ success: false, message: "Forbidden" });
  }
  next();
});

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
  requirePermissions: mockRequirePermissions,
}));

describe("Payment Reminder Routes Integration Tests", () => {
  let app: express.Express;

  beforeAll(async () => {
    // Import routes after mocks are set up
    const routeModule = await import("../../../../src/routes/fahrschule/payment-reminder-routes.js");
    const { paymentReminderRoutes, invoiceReminderRoutes, studentRestrictionRoutes } = routeModule;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/payment-reminders", paymentReminderRoutes);
    app.use("/api/v1/fahrschule/invoices/:invoiceId", invoiceReminderRoutes);
    app.use("/api/v1/fahrschule/students/:studentId", studentRestrictionRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
    hasReadInvoicesPermission = true;
    hasUpdateInvoicesPermission = true;
    hasManagePaymentsPermission = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated overdue invoices request", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/payment-reminders/overdue").expect(401);
    });

    it("should return 401 for unauthenticated process reminders request", async () => {
      shouldAuthenticate = false;

      await request(app).post("/api/v1/fahrschule/payment-reminders/process").expect(401);
    });

    it("should return 401 for unauthenticated get reminders request", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/invoices/inv-123/reminders").expect(401);
    });

    it("should return 401 for unauthenticated create reminder request", async () => {
      shouldAuthenticate = false;

      await request(app).post("/api/v1/fahrschule/invoices/inv-123/reminders").send({}).expect(401);
    });

    it("should return 401 for unauthenticated clear restriction request", async () => {
      shouldAuthenticate = false;

      await request(app).post("/api/v1/fahrschule/students/student-123/clear-restriction").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetOverdueInvoices.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/payment-reminders/overdue")
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("Permission Checks", () => {
    it("should return 403 for overdue invoices without READ_INVOICES permission", async () => {
      hasReadInvoicesPermission = false;

      await request(app).get("/api/v1/fahrschule/payment-reminders/overdue").expect(403);
    });

    it("should return 403 for process reminders without MANAGE_PAYMENTS permission", async () => {
      hasManagePaymentsPermission = false;

      await request(app).post("/api/v1/fahrschule/payment-reminders/process").expect(403);
    });

    it("should return 403 for get reminders without READ_INVOICES permission", async () => {
      hasReadInvoicesPermission = false;

      await request(app).get("/api/v1/fahrschule/invoices/inv-123/reminders").expect(403);
    });

    it("should return 403 for create reminder without UPDATE_INVOICES permission", async () => {
      hasUpdateInvoicesPermission = false;

      await request(app).post("/api/v1/fahrschule/invoices/inv-123/reminders").send({}).expect(403);
    });

    it("should return 403 for clear restriction without MANAGE_PAYMENTS permission", async () => {
      hasManagePaymentsPermission = false;

      await request(app).post("/api/v1/fahrschule/students/student-123/clear-restriction").expect(403);
    });
  });

  describe("GET /payment-reminders/overdue", () => {
    it("should get overdue invoices", async () => {
      const mockData = [
        {
          id: "inv-1",
          student_id: "student-1",
          amount: 500,
          due_date: "2024-01-15",
          days_overdue: 15,
          reminder_count: 1,
        },
        {
          id: "inv-2",
          student_id: "student-2",
          amount: 750,
          due_date: "2024-01-10",
          days_overdue: 20,
          reminder_count: 2,
        },
      ];
      mockGetOverdueInvoices.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/payment-reminders/overdue")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(mockGetOverdueInvoices).toHaveBeenCalled();
    });

    it("should return empty array when no overdue invoices", async () => {
      mockGetOverdueInvoices.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/payment-reminders/overdue")
        .expect(200);

      expect(response.body.data).toEqual([]);
    });

    it("should include reminder level information", async () => {
      mockGetOverdueInvoices.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [
            { id: "inv-1", reminder_level: 1, next_reminder_date: "2024-02-01" },
            { id: "inv-2", reminder_level: 2, next_reminder_date: "2024-02-05" },
            { id: "inv-3", reminder_level: 3, booking_restricted: true },
          ],
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/payment-reminders/overdue")
        .expect(200);

      expect(response.body.data[2].booking_restricted).toBe(true);
    });
  });

  describe("POST /payment-reminders/process", () => {
    it("should process all overdue invoices and send reminders", async () => {
      mockProcessPaymentReminders.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            processed: 5,
            reminders_sent: 3,
            restrictions_applied: 1,
          },
          message: "Payment reminders processed successfully",
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/payment-reminders/process")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.processed).toBe(5);
      expect(response.body.data.reminders_sent).toBe(3);
      expect(mockProcessPaymentReminders).toHaveBeenCalled();
    });

    it("should handle no invoices to process", async () => {
      mockProcessPaymentReminders.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { processed: 0, reminders_sent: 0, restrictions_applied: 0 },
          message: "No overdue invoices to process",
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/payment-reminders/process")
        .expect(200);

      expect(response.body.data.processed).toBe(0);
    });

    it("should report partial failures", async () => {
      mockProcessPaymentReminders.mockImplementation((req: any, res: any) => {
        res.status(207).json({
          success: true,
          data: {
            processed: 5,
            reminders_sent: 3,
            failed: [
              { invoice_id: "inv-1", error: "Email delivery failed" },
              { invoice_id: "inv-2", error: "Student has no email" },
            ],
          },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/payment-reminders/process")
        .expect(207);

      expect(response.body.data.failed).toHaveLength(2);
    });
  });

  describe("GET /invoices/:invoiceId/reminders", () => {
    it("should get reminders for a specific invoice", async () => {
      const mockData = [
        { id: "rem-1", level: 1, sent_at: "2024-01-20", method: "EMAIL" },
        { id: "rem-2", level: 2, sent_at: "2024-02-01", method: "EMAIL" },
      ];
      mockGetPaymentReminders.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/invoices/inv-123/reminders")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(mockGetPaymentReminders).toHaveBeenCalled();
    });

    it("should return empty array when no reminders sent", async () => {
      mockGetPaymentReminders.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/invoices/inv-123/reminders")
        .expect(200);

      expect(response.body.data).toEqual([]);
    });

    it("should pass invoice ID correctly", async () => {
      mockGetPaymentReminders.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/invoices/test-invoice-id/reminders")
        .expect(200);

      expect(response.body.params.invoiceId).toBe("test-invoice-id");
    });
  });

  describe("POST /invoices/:invoiceId/reminders", () => {
    it("should create a payment reminder for an invoice", async () => {
      const reminderData = {
        level: 2,
        method: "EMAIL",
        notes: "Second reminder sent",
      };

      mockCreatePaymentReminder.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "rem-new", invoice_id: "inv-123", sent_at: new Date().toISOString(), ...reminderData },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/inv-123/reminders")
        .send(reminderData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.level).toBe(2);
      expect(mockCreatePaymentReminder).toHaveBeenCalled();
    });

    it("should handle invoice not found", async () => {
      mockCreatePaymentReminder.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Invoice not found" });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/non-existent/reminders")
        .send({ level: 1 })
        .expect(404);

      expect(response.body.success).toBe(false);
    });

    it("should pass invoice ID correctly", async () => {
      mockCreatePaymentReminder.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, params: req.params });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/my-invoice-id/reminders")
        .send({ level: 1 })
        .expect(201);

      expect(response.body.params.invoiceId).toBe("my-invoice-id");
    });
  });

  describe("POST /students/:studentId/clear-restriction", () => {
    it("should clear booking restriction for a student", async () => {
      mockClearBookingRestriction.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { student_id: "student-123", booking_restricted: false },
          message: "Booking restriction cleared",
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/students/student-123/clear-restriction")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.booking_restricted).toBe(false);
      expect(mockClearBookingRestriction).toHaveBeenCalled();
    });

    it("should handle student not found", async () => {
      mockClearBookingRestriction.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Student not found" });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/students/non-existent/clear-restriction")
        .expect(404);

      expect(response.body.success).toBe(false);
    });

    it("should handle student without restriction", async () => {
      mockClearBookingRestriction.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { student_id: "student-123", booking_restricted: false },
          message: "Student had no booking restriction",
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/students/student-123/clear-restriction")
        .expect(200);

      expect(response.body.success).toBe(true);
    });

    it("should pass student ID correctly", async () => {
      mockClearBookingRestriction.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/students/test-student-id/clear-restriction")
        .expect(200);

      expect(response.body.params.studentId).toBe("test-student-id");
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetOverdueInvoices.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [],
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/payment-reminders/overdue")
        .expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app)
        .get("/api/v1/fahrschule/payment-reminders/overdue")
        .expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });

  describe("Reminder Levels", () => {
    it("should handle level 1 reminder (first reminder)", async () => {
      mockCreatePaymentReminder.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "rem-1", level: 1, fee_amount: 0 },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/inv-123/reminders")
        .send({ level: 1 })
        .expect(201);

      expect(response.body.data.level).toBe(1);
      expect(response.body.data.fee_amount).toBe(0);
    });

    it("should handle level 2 reminder (second reminder with fee)", async () => {
      mockCreatePaymentReminder.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "rem-2", level: 2, fee_amount: 5 },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/inv-123/reminders")
        .send({ level: 2 })
        .expect(201);

      expect(response.body.data.level).toBe(2);
      expect(response.body.data.fee_amount).toBe(5);
    });

    it("should handle level 3 reminder (final notice with restriction)", async () => {
      mockCreatePaymentReminder.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "rem-3", level: 3, fee_amount: 10, booking_restricted: true },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/inv-123/reminders")
        .send({ level: 3 })
        .expect(201);

      expect(response.body.data.level).toBe(3);
      expect(response.body.data.booking_restricted).toBe(true);
    });
  });

  describe("Reminder Methods", () => {
    it("should handle EMAIL reminder method", async () => {
      mockCreatePaymentReminder.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "rem-1", method: "EMAIL", email_sent: true },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/inv-123/reminders")
        .send({ level: 1, method: "EMAIL" })
        .expect(201);

      expect(response.body.data.method).toBe("EMAIL");
    });

    it("should handle POSTAL reminder method", async () => {
      mockCreatePaymentReminder.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "rem-1", method: "POSTAL", letter_generated: true },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/invoices/inv-123/reminders")
        .send({ level: 2, method: "POSTAL" })
        .expect(201);

      expect(response.body.data.method).toBe("POSTAL");
    });
  });
});
