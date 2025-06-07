import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllCreditTransactionsService,
  getCreditTransactionService,
  createCreditTransactionService,
  updateCreditTransactionService,
  deleteCreditTransactionsService,
  CreditTransactionCreateInput,
  CreditTransactionUpdateInput,
} from "../../../src/services/db/fahrschule/creditTransaction.js";

// @desc    Get all credit transactions
// @route   GET /api/v1/credit-transactions
// @access  Private
const getCreditTransactions: RequestHandler = asyncHandler(
  async (_, res, next) => {
    try {
      const transactions = await getAllCreditTransactionsService();
      res.status(200).json(transactions);
    } catch (error) {
      next(error);
    }
  }
);

// @desc    Get single credit transaction
// @route   GET /api/v1/credit-transactions/:id
// @access  Private
const getCreditTransaction: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!id) throw new Error("Transaction ID is required");
      const transaction = await getCreditTransactionService(id);
      res.status(200).json(transaction);
    } catch (error) {
      next(error);
    }
  }
);

// @desc    Create credit transaction
// @route   POST /api/v1/credit-transactions
// @access  Private
const createCreditTransaction: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const payload: CreditTransactionCreateInput = req.body;
      if (!payload.student_id || !payload.amount || !payload.type) {
        throw new Error("Student ID, amount, and type are required");
      }
      const transaction = await createCreditTransactionService(payload);
      res.status(201).json(transaction);
    } catch (error) {
      next(error);
    }
  }
);

// @desc    Update credit transaction
// @route   PATCH /api/v1/credit-transactions/:id
// @access  Private
const updateCreditTransaction: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const payload: CreditTransactionUpdateInput = req.body;
      if (!id) throw new Error("Transaction ID is required");
      const updatedTransaction = await updateCreditTransactionService(
        id,
        payload
      );
      res.status(200).json(updatedTransaction);
    } catch (error) {
      next(error);
    }
  }
);

// @desc    Delete credit transactions
// @route   DELETE /api/v1/credit-transactions
// @access  Private
const deleteCreditTransactions: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { ids }: { ids: string[] } = req.body;
      if (!ids?.length)
        throw new Error("At least one transaction ID is required");
      await deleteCreditTransactionsService(ids);
      res.status(200).json({
        message:
          ids.length > 1
            ? "Transactions deleted successfully"
            : "Transaction deleted successfully",
      });
    } catch (error) {
      next(error);
    }
  }
);

export {
  getCreditTransactions,
  getCreditTransaction,
  createCreditTransaction,
  updateCreditTransaction,
  deleteCreditTransactions,
};
