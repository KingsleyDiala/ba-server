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

import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";
import { recurringInvoiceLimiter } from "@/middleware/rateLimiterMiddlware.js";

const recurringRoutes = express.Router();

// Fields allowed for recurring schedule create
const createScheduleFields = [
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
const actionFields: string[] = [];

// ============================================================
// Recurring Schedule Routes
// ============================================================

// GET /recurring - List all recurring schedules for a business
recurringRoutes.get("/", recurringInvoiceLimiter, getRecurringSchedulesController);

// POST /recurring - Create a new recurring schedule
recurringRoutes.post(
  "/",
  recurringInvoiceLimiter,
  validateExactFields(createScheduleFields),
  auditLogMiddleware("RecurringInvoiceSchedule"),
  createRecurringScheduleController
);

// GET /recurring/:id - Get a single recurring schedule
recurringRoutes.get("/:id", recurringInvoiceLimiter, getRecurringScheduleController);

// PATCH /recurring/:id - Update a recurring schedule
recurringRoutes.patch(
  "/:id",
  recurringInvoiceLimiter,
  validateExactFields(updateScheduleFields),
  auditLogMiddleware("RecurringInvoiceSchedule"),
  updateRecurringScheduleController
);

// POST /recurring/:id/pause - Pause a recurring schedule
recurringRoutes.post(
  "/:id/pause",
  recurringInvoiceLimiter,
  validateExactFields(actionFields),
  auditLogMiddleware("RecurringInvoiceSchedule"),
  pauseRecurringScheduleController
);

// POST /recurring/:id/resume - Resume a paused schedule
recurringRoutes.post(
  "/:id/resume",
  recurringInvoiceLimiter,
  validateExactFields(actionFields),
  auditLogMiddleware("RecurringInvoiceSchedule"),
  resumeRecurringScheduleController
);

// POST /recurring/:id/cancel - Cancel a recurring schedule
recurringRoutes.post(
  "/:id/cancel",
  recurringInvoiceLimiter,
  validateExactFields(actionFields),
  auditLogMiddleware("RecurringInvoiceSchedule"),
  cancelRecurringScheduleController
);

// POST /recurring/:id/generate - Manually generate an invoice
recurringRoutes.post(
  "/:id/generate",
  recurringInvoiceLimiter,
  validateExactFields(actionFields),
  auditLogMiddleware("RecurringInvoiceSchedule"),
  generateInvoiceController
);

export default recurringRoutes;
