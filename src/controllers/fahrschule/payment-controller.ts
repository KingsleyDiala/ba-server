import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getStudentBalanceService,
  canStudentBookService,
  getStudentTransactionsService,
  createTopUpService,
  createDeductionService,
  createRefundService,
  recordInvoicePaymentService,
} from "@/services/db/fahrschule/paymentService.js";
import {
  recordCashPaymentService,
  getStudentCashPaymentsService,
  CashPaymentMethod,
} from "@/services/db/fahrschule/cashPaymentService.js";
import { getLanguageFromReq } from "@/utils/response-translation-helper.js";
import { translateSuccess } from "@/utils/translate.js";

// Helper to transform transactions for frontend (rename Prisma relation fields)
function transformTransaction(transaction: any) {
  const { other_CreditTransaction, CreditTransaction, ...rest } = transaction;
  return {
    ...rest,
    refund_transactions: other_CreditTransaction || [],
    original_transaction: CreditTransaction || null,
  };
}

function transformTransactions(transactions: any[]) {
  return transactions.map(transformTransaction);
}

/**
 * @desc    Get student balance
 * @route   GET /api/v1/fahrschule/payments/students/:studentId/balance
 * @access  Private
 */
export const getStudentBalanceController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId } = req.params;
    const balance = await getStudentBalanceService(studentId);

    res.json({
      success: true,
      data: { balance: balance.toNumber() },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Check if student can book (has sufficient balance/within credit limit)
 * @route   GET /api/v1/fahrschule/payments/students/:studentId/can-book
 * @access  Private
 */
export const canStudentBookController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId } = req.params;
    const language = getLanguageFromReq(req);
    const result = await canStudentBookService(studentId, language);

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Get student transactions with pagination and filters
 * @route   GET /api/v1/fahrschule/payments/students/:studentId/transactions
 * @access  Private
 */
export const getStudentTransactionsController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { studentId } = req.params;
      const {
        page = "1",
        limit = "20",
        type,
        startDate,
        endDate,
      } = req.query as {
        page?: string;
        limit?: string;
        type?: string;
        startDate?: string;
        endDate?: string;
      };

      const pageNum = parseInt(page, 10);
      const limitNum = parseInt(limit, 10);
      const offset = (pageNum - 1) * limitNum;

      const result = await getStudentTransactionsService(studentId, {
        limit: limitNum,
        offset,
        type: type as any,
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined,
      });

      // Transform transactions to rename Prisma relation fields for frontend
      res.json({
        success: true,
        data: {
          ...result,
          transactions: transformTransactions(result.transactions),
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Create top-up (credit) for student
 * @route   POST /api/v1/fahrschule/payments/students/:studentId/top-up
 * @access  Private
 */
export const createTopUpController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { studentId } = req.params;
    const { amount, description, gateway_provider, gateway_reference } = req.body;

    const transaction = await createTopUpService({
      student_id: studentId,
      amount,
      description,
      gateway_provider,
      gateway_reference,
    });

    res.status(201).json({
      success: true,
      message: translateSuccess("payment.top_up_success", language, {
        amount: transaction.amount.toNumber(),
      }),
      data: transformTransaction(transaction),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Create deduction for student
 * @route   POST /api/v1/fahrschule/payments/students/:studentId/deduct
 * @access  Private
 */
export const createDeductionController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { studentId } = req.params;
    const { amount, description, invoice_id } = req.body;

    const transaction = await createDeductionService({
      student_id: studentId,
      amount,
      description,
      invoice_id,
    });

    res.status(201).json({
      success: true,
      message: translateSuccess("payment.processed", language),
      data: transformTransaction(transaction),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Create refund for a transaction
 * @route   POST /api/v1/fahrschule/payments/transactions/:transactionId/refund
 * @access  Private
 */
export const createRefundController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { transactionId } = req.params;
    const { amount, reason } = req.body;

    const refund = await createRefundService({
      original_transaction_id: transactionId,
      amount,
      reason,
    });

    res.status(201).json({
      success: true,
      message: translateSuccess("payment.refund_processed", language, {
        amount: refund.amount.toNumber(),
      }),
      data: transformTransaction(refund),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Record payment on invoice
 * @route   POST /api/v1/fahrschule/payments/invoices/:invoiceId/pay
 * @access  Private
 */
export const recordInvoicePaymentController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { invoiceId } = req.params;
      const { amount, gateway_provider, gateway_reference } = req.body;

      const result = await recordInvoicePaymentService({
        invoice_id: invoiceId,
        amount,
        gateway_provider,
        gateway_reference,
      });

      res.json({
        success: true,
        message: translateSuccess("payment.processed", language),
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Record a cash/card/bank transfer payment (generates Quittung)
 * @route   POST /api/v1/fahrschule/payments/cash
 * @access  Private (MANAGE_PAYMENTS permission)
 */
export const recordCashPaymentController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const {
      student_id,
      benefactor_id,
      amount,
      payment_method,
      description,
      notes,
      transaction_reference,
    } = req.body;

    const auditContext = {
      userId: (req as any).account?.id,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    };

    const result = await recordCashPaymentService(
      {
        student_id,
        benefactor_id,
        amount,
        payment_method: payment_method as CashPaymentMethod,
        description,
        received_by: auditContext.userId,
        notes,
        transaction_reference,
      },
      auditContext
    );

    res.status(201).json({
      success: true,
      message: translateSuccess("payment.cash_received", language, {
        amount: result.transaction.amount.toNumber(),
        receipt_number: result.receipt.invoice_number_formatted,
      }),
      data: {
        transaction: result.transaction,
        receipt: result.receipt,
        balance: result.student_balance.toNumber(),
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Get cash payments for a student
 * @route   GET /api/v1/fahrschule/payments/students/:studentId/cash-payments
 * @access  Private (MANAGE_PAYMENTS permission)
 */
export const getStudentCashPaymentsController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { studentId } = req.params;
      const {
        page = "1",
        limit = "20",
        payment_method,
        startDate,
        endDate,
      } = req.query as {
        page?: string;
        limit?: string;
        payment_method?: string;
        startDate?: string;
        endDate?: string;
      };

      const pageNum = parseInt(page, 10);
      const limitNum = parseInt(limit, 10);
      const offset = (pageNum - 1) * limitNum;

      const result = await getStudentCashPaymentsService(studentId, {
        limit: limitNum,
        offset,
        payment_method: payment_method as CashPaymentMethod,
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined,
      });

      res.json({
        success: true,
        data: {
          ...result,
          page: pageNum,
          limit: limitNum,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);
