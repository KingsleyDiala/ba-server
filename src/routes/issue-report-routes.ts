/**
 * Issue Report Routes
 * Handles all issue reporting endpoints
 */

import express from "express";
import {
  createIssueReport,
  getIssueReport,
  getIssueReports,
  deleteIssueReport,
} from "@/controllers/issue-report-controller.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";

const router = express.Router();

// All issue report routes require authentication
router.use(authenticateAccount);

/**
 * @route   POST /api/issue-reports
 * @desc    Create a new issue report
 * @access  Private
 * @body    title, description, category, priority, screenshot_file_id?, device_info, user_context?, recent_logs?
 */
router.post("/", createIssueReport);

/**
 * @route   GET /api/issue-reports
 * @desc    Get all issue reports for authenticated user
 * @access  Private
 * @query   page, limit
 */
router.get("/", getIssueReports);

/**
 * @route   GET /api/issue-reports/:id
 * @desc    Get a single issue report by ID
 * @access  Private
 */
router.get("/:id", getIssueReport);

/**
 * @route   DELETE /api/issue-reports/:id
 * @desc    Delete an issue report
 * @access  Private
 */
router.delete("/:id", deleteIssueReport);

export default router;
