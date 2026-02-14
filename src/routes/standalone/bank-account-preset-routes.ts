import express from "express";
import {
  getBankAccountPresetsController,
  getBankAccountPresetController,
  getBankAccountOptionsController,
  createBankAccountPresetController,
  updateBankAccountPresetController,
  deleteBankAccountPresetController,
  setDefaultBankAccountPresetController,
} from "@/controllers/standalone/bank-account-preset-controller.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const bankAccountPresetRoutes = express.Router();

// Fields allowed for bank account preset create
const createBankAccountPresetFields = [
  "business_id",
  "name",
  "bank_name",
  "iban",
  "bic",
  "account_holder",
  "is_default",
];

// Fields allowed for bank account preset update
const updateBankAccountPresetFields = [
  "business_id",
  "name",
  "bank_name",
  "iban",
  "bic",
  "account_holder",
  "is_default",
];

// Fields for set default
const setDefaultFields = ["business_id"];

// ============================================================
// Bank Account Preset Routes
// ============================================================

// GET /bank-account-presets - List all bank account presets for a business
bankAccountPresetRoutes.get("/", authenticateAccount, getBankAccountPresetsController);

// GET /bank-account-presets/options - Get all bank account options (company + presets) for dropdown
bankAccountPresetRoutes.get("/options", authenticateAccount, getBankAccountOptionsController);

// POST /bank-account-presets - Create a new bank account preset
bankAccountPresetRoutes.post(
  "/",
  authenticateAccount,
  validateExactFields(createBankAccountPresetFields),
  auditLogMiddleware("BankAccountPreset"),
  createBankAccountPresetController
);

// GET /bank-account-presets/:id - Get a single bank account preset
bankAccountPresetRoutes.get("/:id", authenticateAccount, getBankAccountPresetController);

// PATCH /bank-account-presets/:id - Update a bank account preset
bankAccountPresetRoutes.patch(
  "/:id",
  authenticateAccount,
  validateExactFields(updateBankAccountPresetFields),
  auditLogMiddleware("BankAccountPreset"),
  updateBankAccountPresetController
);

// DELETE /bank-account-presets/:id - Delete a bank account preset
bankAccountPresetRoutes.delete(
  "/:id",
  authenticateAccount,
  auditLogMiddleware("BankAccountPreset"),
  deleteBankAccountPresetController
);

// POST /bank-account-presets/:id/default - Set a preset as default
bankAccountPresetRoutes.post(
  "/:id/default",
  authenticateAccount,
  validateExactFields(setDefaultFields),
  auditLogMiddleware("BankAccountPreset"),
  setDefaultBankAccountPresetController
);

export default bankAccountPresetRoutes;
