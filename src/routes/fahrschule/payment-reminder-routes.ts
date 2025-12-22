import { Router } from "express";
import {
  getPaymentRemindersController,
  createPaymentReminderController,
  getOverdueInvoicesController,
  processPaymentRemindersController,
  clearBookingRestrictionController,
} from "@/controllers/fahrschule/payment-reminder-controller.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import { createReminderValidatorMiddleware } from "@/middleware/validators/fahrschule/payment-reminder-validation-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const paymentReminderRoutes = Router();

// Get overdue invoices needing reminders
paymentReminderRoutes.get("/overdue", authenticateAccount, getOverdueInvoicesController);

// Process all overdue invoices and send reminders (for cron job)
paymentReminderRoutes.post("/process", authenticateAccount, processPaymentRemindersController);

// Invoice-based reminder routes (to be mounted under /invoices/:invoiceId)
const invoiceReminderRoutes = Router({ mergeParams: true });

// Get reminders for an invoice
invoiceReminderRoutes.get("/reminders", authenticateAccount, getPaymentRemindersController);

// Create reminder for an invoice
invoiceReminderRoutes.post(
  "/reminders",
  authenticateAccount,
  createReminderValidatorMiddleware,
  auditLogMiddleware("payment_reminders"),
  createPaymentReminderController
);

// Student-based routes (to be mounted under /students/:studentId)
const studentRestrictionRoutes = Router({ mergeParams: true });

// Clear booking restriction for a student
studentRestrictionRoutes.post(
  "/clear-restriction",
  authenticateAccount,
  auditLogMiddleware("Student"),
  clearBookingRestrictionController
);

export { paymentReminderRoutes, invoiceReminderRoutes, studentRestrictionRoutes };
