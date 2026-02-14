import express from "express";

import { authenticateAccount, requirePermissions } from "@/middleware/account-auth-middleware.js";

import {
  getCreditTransactions,
  getCreditTransaction,
  createCreditTransaction,
  updateCreditTransaction,
  deleteCreditTransactions,
} from "@/controllers/fahrschule/creditTransactionController.js";
import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import {
  createCreditTransactionValidatorMiddleware,
  deleteCreditTransactionValidatorMiddleware,
  updateCreditTransactionValidatorMiddleware,
} from "@/middleware/validators/fahrschule/creditTransactionMiddleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const allowedCreateFields = [
  "student_id",
  "benefactor_id",
  "amount",
  "type",
  "description",
  "appointment_id",
  "payment_method_id",
  "invoice_id",
  "email_invoice",
  "date",
];

const allowedEditFields = [...allowedCreateFields, "deleted_at", "archived_at"];

const creditTransactionRoutes = express.Router();

creditTransactionRoutes
  .route("/")
  .get(authenticateAccount, requirePermissions("MANAGE_PAYMENTS"), getCreditTransactions)
  .post(
    authenticateAccount,
    requirePermissions("MANAGE_PAYMENTS"),
    validateExactFields(allowedCreateFields),
    createCreditTransactionValidatorMiddleware,
    auditLogMiddleware("CreditTransaction"),
    createCreditTransaction
  )
  .delete(
    authenticateAccount,
    requirePermissions("MANAGE_PAYMENTS"),
    validateExactFields(["ids"]),
    deleteCreditTransactionValidatorMiddleware,
    auditLogMiddleware("CreditTransaction"),
    deleteCreditTransactions
  );

creditTransactionRoutes
  .route("/:id")
  .get(authenticateAccount, requirePermissions("MANAGE_PAYMENTS"), getCreditTransaction)
  .patch(
    authenticateAccount,
    requirePermissions("MANAGE_PAYMENTS"),
    validateExactFields(allowedEditFields),
    updateCreditTransactionValidatorMiddleware,
    auditLogMiddleware("CreditTransaction"),
    updateCreditTransaction
  );

export default creditTransactionRoutes;
