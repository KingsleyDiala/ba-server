import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  finalizeInvoiceService,
  voidInvoiceService,
  createCreditNoteService,
} from "@/services/db/fahrschule/paymentService.js";
import { getInvoicePDFService } from "@/services/db/fahrschule/invoiceService.js";
import {
  sendInvoiceEmail,
  sendVoidNotificationEmail,
  sendCreditNoteEmail,
  isConfigured,
} from "@/services/email/invoiceEmailService.js";
import { getLanguageFromReq } from "@/utils/response-translation-helper.js";
import { translateSuccess } from "@/utils/translate.js";

/**
 * @desc    Finalize invoice (DRAFT -> SENT) and optionally send email
 * @route   POST /api/v1/fahrschule/invoices/:id/finalize
 * @access  Private
 */
export const finalizeInvoiceController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { id } = req.params;
    const userId = (req as any).user?.id;

    const result = await finalizeInvoiceService(id, {
      userId,
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });

    // Try to generate PDF and send email if email service is configured
    let emailSent = false;
    if (isConfigured()) {
      try {
        const pdfBuffer = await getInvoicePDFService(id);
        const emailResult = await sendInvoiceEmail({
          invoiceId: id,
          pdfBuffer,
        });
        emailSent = emailResult.success;
      } catch (emailError) {
        console.error("Failed to send invoice email:", emailError);
        // Don't fail the request if email fails
      }
    }

    res.json({
      success: true,
      message: translateSuccess("invoice.finalized", language),
      data: {
        ...result,
        emailSent,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Void an invoice
 * @route   POST /api/v1/fahrschule/invoices/:id/void
 * @access  Private
 */
export const voidInvoiceController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { id } = req.params;
    const { reason } = req.body;
    const userId = (req as any).user?.id;

    const invoice = await voidInvoiceService(id, reason, {
      userId,
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });

    // Send void notification email if configured
    let emailSent = false;
    if (isConfigured()) {
      try {
        const emailResult = await sendVoidNotificationEmail(id);
        emailSent = emailResult.success;
      } catch (emailError) {
        console.error("Failed to send void notification:", emailError);
      }
    }

    res.json({
      success: true,
      message: translateSuccess("invoice.voided", language),
      data: {
        invoice,
        emailSent,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Create credit note (Gutschrift) for an invoice
 * @route   POST /api/v1/fahrschule/invoices/:id/credit-note
 * @access  Private
 */
export const createCreditNoteController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { id } = req.params;
    const { reason, line_items } = req.body;
    const userId = (req as any).user?.id;

    const creditNote = await createCreditNoteService(
      id,
      { reason, line_items },
      {
        userId,
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
      }
    );

    // Send credit note email if configured
    let emailSent = false;
    if (creditNote && isConfigured()) {
      try {
        const emailResult = await sendCreditNoteEmail(creditNote.id);
        emailSent = emailResult.success;
      } catch (emailError) {
        console.error("Failed to send credit note email:", emailError);
      }
    }

    res.status(201).json({
      success: true,
      message: translateSuccess("invoice.credit_note_created", language),
      data: {
        creditNote,
        emailSent,
      },
    });
  } catch (error) {
    next(error);
  }
});
