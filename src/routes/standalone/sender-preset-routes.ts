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

import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const senderPresetRoutes = express.Router();

// Fields allowed for sender preset create
const createSenderPresetFields = ["name", "sender_name", "phone", "address", "is_default"];

// Fields allowed for sender preset update
const updateSenderPresetFields = ["name", "sender_name", "phone", "address", "is_default"];

// Fields for set default
const setDefaultFields: string[] = [];

// ============================================================
// Sender Preset Routes
// ============================================================

// GET /sender-presets - List all sender presets for a business
senderPresetRoutes.get("/", getSenderPresetsController);

// GET /sender-presets/options - Get all sender options (company + presets) for dropdown
senderPresetRoutes.get("/options", getSenderOptionsController);

// POST /sender-presets - Create a new sender preset
senderPresetRoutes.post(
  "/",

  validateExactFields(createSenderPresetFields),
  auditLogMiddleware("InvoiceSenderPreset"),
  createSenderPresetController
);

// GET /sender-presets/:id - Get a single sender preset
senderPresetRoutes.get("/:id", getSenderPresetController);

// PATCH /sender-presets/:id - Update a sender preset
senderPresetRoutes.patch(
  "/:id",

  validateExactFields(updateSenderPresetFields),
  auditLogMiddleware("InvoiceSenderPreset"),
  updateSenderPresetController
);

// DELETE /sender-presets/:id - Delete a sender preset
senderPresetRoutes.delete(
  "/:id",

  auditLogMiddleware("InvoiceSenderPreset"),
  deleteSenderPresetController
);

// POST /sender-presets/:id/default - Set a preset as default
senderPresetRoutes.post(
  "/:id/default",

  validateExactFields(setDefaultFields),
  auditLogMiddleware("InvoiceSenderPreset"),
  setDefaultSenderPresetController
);

export default senderPresetRoutes;
