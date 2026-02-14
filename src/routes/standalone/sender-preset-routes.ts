import express from "express";
import {
  getSenderPresetsController,
  getSenderPresetController,
  getSenderOptionsController,
  createSenderPresetController,
  updateSenderPresetController,
  deleteSenderPresetController,
  setDefaultSenderPresetController,
} from "@/controllers/standalone/invoice-sender-preset-controller.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const senderPresetRoutes = express.Router();

// Fields allowed for sender preset create
const createSenderPresetFields = [
  "business_id",
  "name",
  "sender_name",
  "phone",
  "address",
  "is_default",
];

// Fields allowed for sender preset update
const updateSenderPresetFields = [
  "business_id",
  "name",
  "sender_name",
  "phone",
  "address",
  "is_default",
];

// Fields for set default
const setDefaultFields = ["business_id"];

// ============================================================
// Sender Preset Routes
// ============================================================

// GET /sender-presets - List all sender presets for a business
senderPresetRoutes.get("/", authenticateAccount, getSenderPresetsController);

// GET /sender-presets/options - Get all sender options (company + presets) for dropdown
senderPresetRoutes.get("/options", authenticateAccount, getSenderOptionsController);

// POST /sender-presets - Create a new sender preset
senderPresetRoutes.post(
  "/",
  authenticateAccount,
  validateExactFields(createSenderPresetFields),
  auditLogMiddleware("InvoiceSenderPreset"),
  createSenderPresetController
);

// GET /sender-presets/:id - Get a single sender preset
senderPresetRoutes.get("/:id", authenticateAccount, getSenderPresetController);

// PATCH /sender-presets/:id - Update a sender preset
senderPresetRoutes.patch(
  "/:id",
  authenticateAccount,
  validateExactFields(updateSenderPresetFields),
  auditLogMiddleware("InvoiceSenderPreset"),
  updateSenderPresetController
);

// DELETE /sender-presets/:id - Delete a sender preset
senderPresetRoutes.delete(
  "/:id",
  authenticateAccount,
  auditLogMiddleware("InvoiceSenderPreset"),
  deleteSenderPresetController
);

// POST /sender-presets/:id/default - Set a preset as default
senderPresetRoutes.post(
  "/:id/default",
  authenticateAccount,
  validateExactFields(setDefaultFields),
  auditLogMiddleware("InvoiceSenderPreset"),
  setDefaultSenderPresetController
);

export default senderPresetRoutes;
