import { Router } from "express";
import {
  getStudentBalanceController,
  canStudentBookController,
  getStudentTransactionsController,
  createTopUpController,
  createDeductionController,
  createRefundController,
  recordInvoicePaymentController,
} from "@/controllers/fahrschule/payment-controller.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import {
  topUpValidatorMiddleware,
  deductionValidatorMiddleware,
  refundValidatorMiddleware,
  invoicePaymentValidatorMiddleware,
} from "@/middleware/validators/fahrschule/payment-validation-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const paymentRoutes = Router();

// Student balance and booking status
paymentRoutes.get("/students/:studentId/balance", authenticateAccount, getStudentBalanceController);

paymentRoutes.get("/students/:studentId/can-book", authenticateAccount, canStudentBookController);

// Student transactions
paymentRoutes.get(
  "/students/:studentId/transactions",
  authenticateAccount,
  getStudentTransactionsController
);

// Top-up (credit)
paymentRoutes.post(
  "/students/:studentId/top-up",
  authenticateAccount,
  topUpValidatorMiddleware,
  auditLogMiddleware("CreditTransaction"),
  createTopUpController
);

// Deduction
paymentRoutes.post(
  "/students/:studentId/deduct",
  authenticateAccount,
  deductionValidatorMiddleware,
  auditLogMiddleware("CreditTransaction"),
  createDeductionController
);

// Refund
paymentRoutes.post(
  "/transactions/:transactionId/refund",
  authenticateAccount,
  refundValidatorMiddleware,
  auditLogMiddleware("CreditTransaction"),
  createRefundController
);

// Invoice payment
paymentRoutes.post(
  "/invoices/:invoiceId/pay",
  authenticateAccount,
  invoicePaymentValidatorMiddleware,
  auditLogMiddleware("TrainingInvoice"),
  recordInvoicePaymentController
);

export default paymentRoutes;
