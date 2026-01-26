/**
 * Webhook Routes
 * Handles all external webhook endpoints (Jira, etc.)
 * These routes do NOT require user authentication - they use webhook secrets instead
 */

import express from "express";
import { handleJiraWebhook } from "@/controllers/issue-report-controller.js";

const router = express.Router();

/**
 * @route   POST /api/webhooks/jira/issue-status
 * @desc    Handle Jira issue status change webhooks
 * @access  Public (authenticated via webhook secret header)
 * @header  x-jira-webhook-secret
 */
router.post("/jira/issue-status", handleJiraWebhook);

export default router;
