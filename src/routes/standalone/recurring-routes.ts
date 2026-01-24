import express from "express";
import {
  getRecurringSchedulesController,
  getRecurringScheduleController,
  createRecurringScheduleController,
  updateRecurringScheduleController,
  pauseRecurringScheduleController,
  resumeRecurringScheduleController,
  cancelRecurringScheduleController,
  generateInvoiceController,
} from "@/controllers/standalone/recurring-invoice-controller.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const recurringRoutes = express.Router();

// Fields allowed for recurring schedule create
const createScheduleFields = [
  "business_id",
  "customer_id",
  "name",
  "frequency",
  "interval",
  "anchor_date",
  "end_date",
  "max_occurrences",
  "invoice_prefix",
  "payment_terms_days",
  "notes",
  "auto_send",
  "line_items",
];

// Fields allowed for recurring schedule update
const updateScheduleFields = [
  "business_id",
  "name",
  "frequency",
  "interval",
  "end_date",
  "max_occurrences",
  "payment_terms_days",
  "notes",
  "auto_send",
  "line_items",
];

// Fields for actions
const actionFields = ["business_id"];

// ============================================================
// Recurring Schedule Routes
// ============================================================

// GET /recurring - List all recurring schedules for a business
recurringRoutes.get("/", authenticateAccount, getRecurringSchedulesController);

// POST /recurring - Create a new recurring schedule
recurringRoutes.post(
  "/",
  authenticateAccount,
  validateExactFields(createScheduleFields),
  auditLogMiddleware("RecurringInvoiceSchedule"),
  createRecurringScheduleController
);

// GET /recurring/:id - Get a single recurring schedule
recurringRoutes.get("/:id", authenticateAccount, getRecurringScheduleController);

// PATCH /recurring/:id - Update a recurring schedule
recurringRoutes.patch(
  "/:id",
  authenticateAccount,
  validateExactFields(updateScheduleFields),
  auditLogMiddleware("RecurringInvoiceSchedule"),
  updateRecurringScheduleController
);

// POST /recurring/:id/pause - Pause a recurring schedule
recurringRoutes.post(
  "/:id/pause",
  authenticateAccount,
  validateExactFields(actionFields),
  auditLogMiddleware("RecurringInvoiceSchedule"),
  pauseRecurringScheduleController
);

// POST /recurring/:id/resume - Resume a paused schedule
recurringRoutes.post(
  "/:id/resume",
  authenticateAccount,
  validateExactFields(actionFields),
  auditLogMiddleware("RecurringInvoiceSchedule"),
  resumeRecurringScheduleController
);

// POST /recurring/:id/cancel - Cancel a recurring schedule
recurringRoutes.post(
  "/:id/cancel",
  authenticateAccount,
  validateExactFields(actionFields),
  auditLogMiddleware("RecurringInvoiceSchedule"),
  cancelRecurringScheduleController
);

// POST /recurring/:id/generate - Manually generate an invoice
recurringRoutes.post(
  "/:id/generate",
  authenticateAccount,
  validateExactFields(actionFields),
  auditLogMiddleware("RecurringInvoiceSchedule"),
  generateInvoiceController
);

export default recurringRoutes;
