import { Router } from "express";
import {
  getStudentBalanceController,
  canStudentBookController,
  getStudentTransactionsController,
  createTopUpController,
  createDeductionController,
  createRefundController,
  recordInvoicePaymentController,
  recordCashPaymentController,
  getStudentCashPaymentsController,
} from "@/controllers/fahrschule/payment-controller.js";
import { authenticateAccount, requirePermissions } from "@/middleware/account-auth-middleware.js";
import {
  topUpValidatorMiddleware,
  deductionValidatorMiddleware,
  refundValidatorMiddleware,
  invoicePaymentValidatorMiddleware,
  cashPaymentValidatorMiddleware,
} from "@/middleware/validators/fahrschule/payment-validation-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const paymentRoutes = Router();

// Student balance and booking status
paymentRoutes.get(
  "/students/:studentId/balance",
  authenticateAccount,
  requirePermissions("MANAGE_PAYMENTS"),
  getStudentBalanceController
);

paymentRoutes.get(
  "/students/:studentId/can-book",
  authenticateAccount,
  requirePermissions("READ_INVOICES"),
  canStudentBookController
);

// Student transactions
paymentRoutes.get(
  "/students/:studentId/transactions",
  authenticateAccount,
  requirePermissions("MANAGE_PAYMENTS"),
  getStudentTransactionsController
);

// Top-up (credit)
paymentRoutes.post(
  "/students/:studentId/top-up",
  authenticateAccount,
  requirePermissions("MANAGE_PAYMENTS"),
  topUpValidatorMiddleware,
  auditLogMiddleware("CreditTransaction"),
  createTopUpController
);

// Deduction
paymentRoutes.post(
  "/students/:studentId/deduct",
  authenticateAccount,
  requirePermissions("MANAGE_PAYMENTS"),
  deductionValidatorMiddleware,
  auditLogMiddleware("CreditTransaction"),
  createDeductionController
);

// Refund
paymentRoutes.post(
  "/transactions/:transactionId/refund",
  authenticateAccount,
  requirePermissions("MANAGE_PAYMENTS"),
  refundValidatorMiddleware,
  auditLogMiddleware("CreditTransaction"),
  createRefundController
);

// Invoice payment
paymentRoutes.post(
  "/invoices/:invoiceId/pay",
  authenticateAccount,
  requirePermissions("MANAGE_PAYMENTS"),
  invoicePaymentValidatorMiddleware,
  auditLogMiddleware("TrainingInvoice"),
  recordInvoicePaymentController
);

// Cash/Card/Bank transfer payment (generates Quittung)
paymentRoutes.post(
  "/cash",
  authenticateAccount,
  requirePermissions("MANAGE_PAYMENTS"),
  cashPaymentValidatorMiddleware,
  auditLogMiddleware("CreditTransaction"),
  recordCashPaymentController
);

// Get student cash payments
paymentRoutes.get(
  "/students/:studentId/cash-payments",
  authenticateAccount,
  requirePermissions("MANAGE_PAYMENTS"),
  getStudentCashPaymentsController
);

export default paymentRoutes;
