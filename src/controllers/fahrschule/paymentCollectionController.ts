import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getPayerInfo,
  getUnpaidInvoices,
  processPaymentCollection,
  voidPayment,
  getPaymentRecord,
  listPaymentRecords,
  getPaymentCollectionSettings,
  getAdvancePaymentPreview,
  getPaymentReceiptPDFService,
  regenerateAllPaymentReceiptsPDFs,
  PaymentCollectionInput,
} from "@/services/db/fahrschule/paymentCollectionService.js";
import { getLanguageFromReq } from "@/utils/response-translation-helper.js";
import { translateSuccess } from "@/utils/translate.js";
import { sendReceiptEmailService } from "@/services/db/fahrschule/studentEmailService.js";
import { getCompanySettings } from "@/services/db/fahrschule/companySettings.js";
import {
  formatGermanNumber,
  formatGermanDate,
  PAYMENT_METHOD_LABELS,
} from "@/services/db/fahrschule/receiptService.js";
import { logger } from "@/utils/logger.js";

/**
 * @desc    Get payer information (student or benefactor)
 * @route   GET /api/v1/fahrschule/payment-collection/payers/:type/:id
 * @access  Private
 */
export const getPayerInfoController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { type, id } = req.params;

    const payerType = type as "student" | "benefactor";
    const payerInfo = await getPayerInfo(payerType, id, language);

    res.json({
      success: true,
      data: payerInfo,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Get unpaid invoices for a payer
 * @route   GET /api/v1/fahrschule/payment-collection/invoices/:type/:id
 * @access  Private
 */
export const getUnpaidInvoicesController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { type, id } = req.params;

    const payerType = type as "student" | "benefactor";
    const invoices = await getUnpaidInvoices(payerType, id, language);

    res.json({
      success: true,
      data: invoices,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Get advance payment preview (shows how payment will be allocated to invoices)
 * @route   GET /api/v1/fahrschule/payment-collection/preview/:type/:id
 * @access  Private
 */
export const getAdvancePaymentPreviewController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { type, id } = req.params;
      const { amount } = req.query;

      if (!amount || isNaN(parseFloat(amount as string))) {
        res.status(400).json({
          success: false,
          message: "Amount is required and must be a valid number",
        });
        return;
      }

      const payerType = type as "student" | "benefactor";
      const paymentAmount = parseFloat(amount as string);

      const preview = await getAdvancePaymentPreview(payerType, id, paymentAmount, language);

      res.json({
        success: true,
        data: preview,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Process payment collection (main wizard submission)
 * @route   POST /api/v1/fahrschule/payment-collection/process
 * @access  Private
 */
export const processPaymentController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const userId = (req as any).user?.id;
    const accountId = (req as any).account?.id;

    // Extract emailReceipt flag from request body (default to true for automatic email)
    const { emailReceipt = true, ...bodyData } = req.body;

    const input: PaymentCollectionInput = {
      ...bodyData,
      recordedById: accountId || userId,
    };

    const result = await processPaymentCollection(input, language);

    // Send receipt email automatically if emailReceipt is true
    if (emailReceipt && result.receipt) {
      try {
        // Get payer info for email (includes updated balance)
        const payerInfo = await getPayerInfo(input.payerType, input.payerId, language);
        const companySettings = await getCompanySettings();

        // Format payment method(s) for display
        const paymentMethodsDisplay = input.paymentMethods
          .map(
            (pm: { method: string; amount: number }) =>
              PAYMENT_METHOD_LABELS[pm.method] || pm.method
          )
          .join(", ");

        // Log smart top-up details for audit
        if (result.isSmartTopUp && result.allocations.length > 0) {
          const settledInvoices = result.allocations.map(a => ({
            invoice: a.invoiceNumber,
            amount: formatGermanNumber(a.amountAllocated),
            status: a.newStatus,
          }));
          logger.info(`🧾 Smart Top-Up: Settled ${result.allocations.length} invoice(s)`, {
            payerId: input.payerId,
            payerType: input.payerType,
            settledInvoices,
            remainingCredit: formatGermanNumber(result.paymentRecord.overpaymentCredited),
          });
        }

        // Generate the actual PDF for the receipt
        const pdfBuffer = await getPaymentReceiptPDFService(result.paymentRecord.id, language);

        // Send receipt email with PDF attachment
        await sendReceiptEmailService({
          email: payerInfo.email,
          firstName: payerInfo.name.split(" ")[0], // Use first part of name
          receiptNumber: result.receipt.receiptNumber,
          amount: formatGermanNumber(result.paymentRecord.totalAmount),
          paymentMethod: paymentMethodsDisplay,
          paymentDate: formatGermanDate(new Date()),
          newBalance: formatGermanNumber(payerInfo.balance),
          branchName: companySettings.company_name || "Fahrschule",
          pdfBuffer,
          language: language as "de" | "en",
        });

        logger.info(
          `📧 Receipt email sent to ${payerInfo.email} for payment ${result.paymentRecord.paymentNumber}`
        );
      } catch (emailError) {
        // Log error but don't fail the payment - email is secondary
        logger.error("Failed to send receipt email:", emailError);
      }
    }

    res.status(201).json({
      success: true,
      message: translateSuccess("payment.recorded", language),
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Void a completed payment
 * @route   POST /api/v1/fahrschule/payment-collection/:paymentId/void
 * @access  Private (Admin only)
 */
export const voidPaymentController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { paymentId } = req.params;
    const { reason } = req.body;
    const accountId = (req as any).account?.id;

    await voidPayment(paymentId, reason, accountId, language);

    res.json({
      success: true,
      message: translateSuccess("payment.voided", language),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Get a single payment record
 * @route   GET /api/v1/fahrschule/payment-collection/:paymentId
 * @access  Private
 */
export const getPaymentRecordController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { paymentId } = req.params;

    const payment = await getPaymentRecord(paymentId, language);

    res.json({
      success: true,
      data: payment,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    List payment records with pagination and filters
 * @route   GET /api/v1/fahrschule/payment-collection
 * @access  Private
 */
export const listPaymentRecordsController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const {
      page = "1",
      pageSize = "20",
      studentId,
      benefactorId,
      status,
      startDate,
      endDate,
    } = req.query;

    // Determine payer type and ID for filtering
    let payerType: "student" | "benefactor" | undefined;
    let payerId: string | undefined;
    if (studentId) {
      payerType = "student";
      payerId = studentId as string;
    } else if (benefactorId) {
      payerType = "benefactor";
      payerId = benefactorId as string;
    }

    const result = await listPaymentRecords({
      page: parseInt(page as string, 10),
      pageSize: parseInt(pageSize as string, 10),
      payerType,
      payerId,
      status: status as "COMPLETED" | "VOIDED" | undefined,
      startDate: startDate ? new Date(startDate as string) : undefined,
      endDate: endDate ? new Date(endDate as string) : undefined,
    });

    res.json({
      success: true,
      data: result.data,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Get payment collection settings
 * @route   GET /api/v1/fahrschule/payment-collection/settings
 * @access  Private
 */
export const getPaymentCollectionSettingsController: RequestHandler = asyncHandler(
  async (_req, res, next) => {
    try {
      const settings = await getPaymentCollectionSettings();

      res.json({
        success: true,
        data: settings,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Get payment receipt PDF (Quittung)
 * @route   GET /api/v1/fahrschule/payment-collection/:paymentId/receipt-pdf
 * @access  Private
 */
export const getPaymentReceiptPDFController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { paymentId } = req.params;

      const pdfBuffer = await getPaymentReceiptPDFService(paymentId, language);

      // Get payment record for the filename
      const payment = await getPaymentRecord(paymentId, language);
      const receiptNumber = payment.receipt?.receipt_number || paymentId;
      const filename = `Quittung-${receiptNumber}.pdf`;

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `inline; filename="${filename}"`);
      res.setHeader("Content-Length", pdfBuffer.length);

      res.send(pdfBuffer);
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Regenerate all payment receipt PDFs with updated template
 * @route   POST /api/v1/fahrschule/payment-collection/admin/regenerate-receipts
 * @access  Private (Admin only)
 */
export const regeneratePaymentReceiptsController: RequestHandler = asyncHandler(
  async (_req, res, next) => {
    try {
      const results = await regenerateAllPaymentReceiptsPDFs();

      res.json({
        success: true,
        message: `Regenerated ${results.success} of ${results.total} payment receipts`,
        data: results,
      });
    } catch (error) {
      next(error);
    }
  }
);
