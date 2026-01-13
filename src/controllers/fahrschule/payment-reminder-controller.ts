import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getPaymentRemindersService,
  createPaymentReminderService,
  getOverdueInvoicesNeedingRemindersService,
  processConsolidatedPaymentRemindersService,
  clearBookingRestrictionService,
} from "@/services/db/fahrschule/paymentReminderService.js";
import { getLanguageFromReq } from "@/utils/response-translation-helper.js";
import { translateSuccess } from "@/utils/translate.js";

/**
 * @desc    Get payment reminders for an invoice
 * @route   GET /api/v1/fahrschule/invoices/:invoiceId/reminders
 * @access  Private
 */
export const getPaymentRemindersController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { invoiceId } = req.params;
      const reminders = await getPaymentRemindersService(invoiceId);

      res.json({
        success: true,
        data: reminders,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Create a payment reminder manually
 * @route   POST /api/v1/fahrschule/invoices/:invoiceId/reminders
 * @access  Private (Admin)
 */
export const createPaymentReminderController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { invoiceId } = req.params;
      const { reminder_type } = req.body;

      const reminder = await createPaymentReminderService({
        invoice_id: invoiceId,
        reminder_type,
      });

      res.status(201).json({
        success: true,
        message: translateSuccess("reminder.sent", language),
        data: reminder,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Get overdue invoices needing reminders
 * @route   GET /api/v1/fahrschule/payment-reminders/overdue
 * @access  Private (Admin)
 */
export const getOverdueInvoicesController: RequestHandler = asyncHandler(
  async (_req, res, next) => {
    try {
      const overdueInvoices = await getOverdueInvoicesNeedingRemindersService();

      res.json({
        success: true,
        data: overdueInvoices,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Process all overdue invoices and send consolidated reminders
 * @route   POST /api/v1/fahrschule/payment-reminders/process
 * @access  Private (Admin/System)
 *
 * Sends ONE consolidated email per recipient with ALL their overdue invoices.
 * For benefactors, invoices are grouped by student.
 */
export const processPaymentRemindersController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const result = await processConsolidatedPaymentRemindersService();

      res.json({
        success: true,
        message: translateSuccess("reminder.reminders_processed", language, {
          processed: result.processed,
          sent: result.emailsSent,
        }),
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Clear booking restriction for a student
 * @route   POST /api/v1/fahrschule/students/:studentId/clear-restriction
 * @access  Private (Admin)
 */
export const clearBookingRestrictionController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { studentId } = req.params;

      const cleared = await clearBookingRestrictionService(studentId);

      if (cleared) {
        res.json({
          success: true,
          message: translateSuccess("payment.restriction_lifted", language),
        });
      } else {
        res.json({
          success: true,
          message: "Restriction not cleared - overdue invoices still exist",
        });
      }
    } catch (error) {
      next(error);
    }
  }
);
