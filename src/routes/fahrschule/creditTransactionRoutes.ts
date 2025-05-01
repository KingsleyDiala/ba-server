import express from "express";

import { protect } from "../../middleware/authMiddleware.js";

import {
  getCreditTransactions,
  getCreditTransaction,
  createCreditTransaction,
  updateCreditTransaction,
  deleteCreditTransactions,
} from "../../../src/controllers/fahrschule/creditTransactionController.js";
import validateExactFields from "../../../src/middleware/validators/fahrschule/validateExactFields.js";
import {
  createCreditTransactionValidatorMiddleware,
  deleteCreditTransactionValidatorMiddleware,
  updateCreditTransactionValidatorMiddleware,
} from "../../../src/middleware/validators/fahrschule/creditTransactionMiddleware.js";

const allowedCreateFields = [
  "student_id",
  "amount",
  "type",
  "description",
  "appointment_id",
  "payment_method_id",
  "invoice_id",
  "email_invoice",
  "date",
];

const allowedEditFields = [...allowedCreateFields, "deleted_at"];

const creditTransactionRoutes = express.Router();

creditTransactionRoutes
  .route("/")
  .get(protect, getCreditTransactions)
  .post(
    protect,
    validateExactFields(allowedCreateFields),
    createCreditTransactionValidatorMiddleware,
    createCreditTransaction
  )
  .delete(
    protect,
    validateExactFields(["ids"]),
    deleteCreditTransactionValidatorMiddleware,
    deleteCreditTransactions
  );

creditTransactionRoutes
  .route("/:id")
  .get(protect, getCreditTransaction)
  .patch(
    protect,
    validateExactFields(allowedEditFields),
    updateCreditTransactionValidatorMiddleware,
    updateCreditTransaction
  );

export default creditTransactionRoutes;
