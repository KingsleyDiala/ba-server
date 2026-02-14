import express from "express";
import {
  getCostEstimates,
  getCostEstimateById,
  createNewCostEstimate,
  updateExistingCostEstimate,
  deleteCostEstimateById,
  generatePdf,
  getPdf,
  sendByEmail,
  getConversion,
} from "../controllers/cost-estimate-controller.js";
import {
  authenticateAccount,
  authorizeAccountPermissions,
} from "../middleware/account-auth-middleware.js";
import {
  validateCreateCostEstimate,
  validateUpdateCostEstimate,
  validateSendEmail,
} from "../middleware/validators/fahrschule/cost-estimate-validation-middleware.js";

const router = express.Router();

// =============================================================================
// Cost Estimate Routes
// =============================================================================

/**
 * @route   GET /cost-estimates
 * @desc    Get all cost estimates with pagination and filtering
 * @access  Private (READ_COST_ESTIMATE)
 */
router.get(
  "/",
  authenticateAccount,
  authorizeAccountPermissions("READ_COST_ESTIMATE"),
  getCostEstimates
);

/**
 * @route   GET /cost-estimates/:id
 * @desc    Get a single cost estimate by ID
 * @access  Private (READ_COST_ESTIMATE)
 */
router.get(
  "/:id",
  authenticateAccount,
  authorizeAccountPermissions("READ_COST_ESTIMATE"),
  getCostEstimateById
);

/**
 * @route   POST /cost-estimates
 * @desc    Create a new cost estimate
 * @access  Private (CREATE_COST_ESTIMATE)
 */
router.post(
  "/",
  authenticateAccount,
  authorizeAccountPermissions("CREATE_COST_ESTIMATE"),
  validateCreateCostEstimate,
  createNewCostEstimate
);

/**
 * @route   PATCH /cost-estimates/:id
 * @desc    Update an existing cost estimate
 * @access  Private (UPDATE_COST_ESTIMATE)
 */
router.patch(
  "/:id",
  authenticateAccount,
  authorizeAccountPermissions("UPDATE_COST_ESTIMATE"),
  validateUpdateCostEstimate,
  updateExistingCostEstimate
);

/**
 * @route   DELETE /cost-estimates/:id
 * @desc    Delete a cost estimate
 * @access  Private (DELETE_COST_ESTIMATE)
 */
router.delete(
  "/:id",
  authenticateAccount,
  authorizeAccountPermissions("DELETE_COST_ESTIMATE"),
  deleteCostEstimateById
);

/**
 * @route   POST /cost-estimates/:id/pdf
 * @desc    Generate PDF for a cost estimate
 * @access  Private (CREATE_COST_ESTIMATE)
 */
router.post(
  "/:id/pdf",
  authenticateAccount,
  authorizeAccountPermissions("CREATE_COST_ESTIMATE"),
  generatePdf
);

/**
 * @route   GET /cost-estimates/:id/pdf
 * @desc    Get PDF URL for a cost estimate
 * @access  Private (READ_COST_ESTIMATE)
 */
router.get(
  "/:id/pdf",
  authenticateAccount,
  authorizeAccountPermissions("READ_COST_ESTIMATE"),
  getPdf
);

/**
 * @route   POST /cost-estimates/:id/send
 * @desc    Send cost estimate via email
 * @access  Private (CREATE_COST_ESTIMATE)
 */
router.post(
  "/:id/send",
  authenticateAccount,
  authorizeAccountPermissions("CREATE_COST_ESTIMATE"),
  validateSendEmail,
  sendByEmail
);

/**
 * @route   GET /cost-estimates/:id/conversion
 * @desc    Get conversion data for creating a student from cost estimate
 * @access  Private (READ_COST_ESTIMATE)
 */
router.get(
  "/:id/conversion",
  authenticateAccount,
  authorizeAccountPermissions("READ_COST_ESTIMATE"),
  getConversion
);

export default router;
