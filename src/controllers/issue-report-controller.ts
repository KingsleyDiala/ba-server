/**
 * Issue Report Controller
 * Handles HTTP requests for issue reporting
 */

import crypto from "crypto";
import { Request, Response } from "express";
import expressAsyncHandler from "express-async-handler";
import {
  createIssueReportService,
  getIssueReportByIdService,
  getAccountIssueReportsService,
  getRecentReportCountService,
  updateIssueReportStatusByJiraKeyService,
  deleteIssueReportService,
  type CreateIssueReportInput,
  type IssueCategory,
  type IssuePriority,
} from "@/services/db/fahrschule/issueReportService.js";
import { logger } from "@/utils/logger.js";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import {
  createTranslationHelpers,
  getLanguageFromReq,
} from "@/utils/response-translation-helper.js";

// Rate limiting: max 5 reports per hour per account
const MAX_REPORTS_PER_HOUR = 5;

/**
 * Valid categories and priorities
 */
const VALID_CATEGORIES: IssueCategory[] = ["BUG", "FEATURE_REQUEST", "UI_UX", "PERFORMANCE"];
const VALID_PRIORITIES: IssuePriority[] = ["LOW", "MEDIUM", "HIGH"];

/**
 * Create a new issue report
 * POST /api/issue-reports
 */
export const createIssueReport = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tError, tSuccess } = createTranslationHelpers(language);

  const accountId = req.user?.id;
  if (!accountId) {
    throw new BadRequestError(tError("issueReport.accountRequired"));
  }

  // Check rate limiting
  const recentCount = await getRecentReportCountService(accountId, 60);
  if (recentCount >= MAX_REPORTS_PER_HOUR) {
    throw new BadRequestError(tError("issueReport.rateLimitExceeded"));
  }

  // Validate request body
  const { title, description, category, priority, screenshots, device_info, recent_logs } =
    req.body;

  // Required fields
  if (!title || typeof title !== "string" || title.trim().length === 0) {
    throw new BadRequestError(tError("issueReport.titleRequired"));
  }
  if (title.length > 200) {
    throw new BadRequestError(tError("issueReport.titleTooLong"));
  }

  if (!description || typeof description !== "string" || description.trim().length === 0) {
    throw new BadRequestError(tError("issueReport.descriptionRequired"));
  }

  if (!category || !VALID_CATEGORIES.includes(category)) {
    throw new BadRequestError(tError("issueReport.invalidCategory"));
  }

  if (!priority || !VALID_PRIORITIES.includes(priority)) {
    throw new BadRequestError(tError("issueReport.invalidPriority"));
  }

  if (!device_info || typeof device_info !== "object") {
    throw new BadRequestError(tError("issueReport.deviceInfoRequired"));
  }

  // Build user context from authenticated user
  const user = req.user as
    | { id: string; email?: string; entity_type?: string; entity_id?: string }
    | undefined;
  const userContext = {
    userId: user?.entity_id || accountId,
    email: user?.email || "",
    userType: (user?.entity_type === "instructor" ? "instructor" : "student") as
      | "student"
      | "instructor",
    userName: req.body.user_context?.userName,
    currentScreen: req.body.user_context?.currentScreen,
  };

  // Validate screenshots array if provided
  let validatedScreenshots: Array<{ base64: string; filename: string }> | undefined;
  if (screenshots && Array.isArray(screenshots)) {
    // Limit to 5 screenshots max
    const limitedScreenshots = screenshots.slice(0, 5);
    validatedScreenshots = limitedScreenshots
      .filter(
        (s: { base64?: string; filename?: string }) =>
          s && typeof s.base64 === "string" && typeof s.filename === "string"
      )
      .map((s: { base64: string; filename: string }) => ({
        base64: s.base64,
        filename: s.filename,
      }));
  }

  // Create the issue report
  const input: CreateIssueReportInput = {
    title: title.trim(),
    description: description.trim(),
    category,
    priority,
    screenshots: validatedScreenshots,
    device_info,
    user_context: userContext,
    recent_logs: Array.isArray(recent_logs) ? recent_logs.slice(0, 50) : undefined,
    account_id: accountId,
  };

  const result = await createIssueReportService(input);

  res.status(201).json({
    success: true,
    message: tSuccess("issueReport.created"),
    data: {
      id: result.report.id,
      jira_ticket_key: result.jira_ticket_key,
      created_at: result.report.created_at,
    },
  });
});

/**
 * Get issue report by ID
 * GET /api/issue-reports/:id
 */
export const getIssueReport = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tError, tSuccess } = createTranslationHelpers(language);

  const accountId = req.user?.id;
  if (!accountId) {
    throw new BadRequestError(tError("issueReport.accountRequired"));
  }

  const reportId = req.params.id;
  const report = await getIssueReportByIdService(reportId);

  if (!report) {
    throw new NotFoundError(tError("issueReport.notFound"));
  }

  // Ensure user can only access their own reports
  if (report.account_id !== accountId) {
    throw new NotFoundError(tError("issueReport.notFound"));
  }

  res.status(200).json({
    success: true,
    message: tSuccess("issueReport.retrieved"),
    data: report,
  });
});

/**
 * Get all issue reports for authenticated user
 * GET /api/issue-reports
 */
export const getIssueReports = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tError, tSuccess } = createTranslationHelpers(language);

  const accountId = req.user?.id;
  if (!accountId) {
    throw new BadRequestError(tError("issueReport.accountRequired"));
  }

  const page = parseInt(req.query.page as string) || 1;
  const limit = Math.min(parseInt(req.query.limit as string) || 20, 50);
  const offset = (page - 1) * limit;

  const result = await getAccountIssueReportsService(accountId, { limit, offset });

  res.status(200).json({
    success: true,
    message: tSuccess("issueReport.listRetrieved"),
    data: result.reports,
    meta: {
      total: result.total,
      page,
      limit,
      total_pages: Math.ceil(result.total / limit),
    },
  });
});

/**
 * Delete an issue report
 * DELETE /api/issue-reports/:id
 */
export const deleteIssueReport = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tError, tSuccess } = createTranslationHelpers(language);

  const accountId = req.user?.id;
  if (!accountId) {
    throw new BadRequestError(tError("issueReport.accountRequired"));
  }

  const reportId = req.params.id;
  const deletedReport = await deleteIssueReportService(reportId, accountId);

  if (!deletedReport) {
    throw new NotFoundError(tError("issueReport.notFound"));
  }

  res.status(200).json({
    success: true,
    message: tSuccess("issueReport.deleted"),
  });
});

/**
 * Jira Webhook Handler - Process status change events from Jira
 * POST /api/webhooks/jira/issue-status
 *
 * This endpoint receives webhook events from Jira when issue statuses change.
 * It updates the local issue report status to match Jira.
 *
 * Expected Jira webhook payload structure:
 * {
 *   "webhookEvent": "jira:issue_updated",
 *   "issue": {
 *     "key": "PROJECT-123",
 *     "fields": {
 *       "status": {
 *         "name": "In Progress"
 *       }
 *     }
 *   },
 *   "changelog": {
 *     "items": [
 *       {
 *         "field": "status",
 *         "fromString": "Open",
 *         "toString": "In Progress"
 *       }
 *     ]
 *   }
 * }
 */
export const handleJiraWebhook = expressAsyncHandler(async (req: Request, res: Response) => {
  const webhookSecret = process.env.JIRA_WEBHOOK_SECRET;

  // Validate webhook secret if configured using timing-safe comparison
  // Accepts secret via query parameter (?secret=xxx) since Jira Cloud webhooks don't support custom headers
  if (webhookSecret) {
    const providedSecret = (req.query.secret as string) || "";
    const secretBuffer = Buffer.from(webhookSecret);
    const providedBuffer = Buffer.from(providedSecret);

    // Check length first, then use timing-safe comparison
    // If lengths differ, we still need to do a comparison to maintain constant time
    const isValid =
      secretBuffer.length === providedBuffer.length &&
      crypto.timingSafeEqual(secretBuffer, providedBuffer);

    if (!isValid) {
      logger.warn("Jira webhook received with invalid secret");
      res.status(401).json({ success: false, message: "Unauthorized" });
      return;
    }
  }

  const { webhookEvent, issue, changelog } = req.body;

  // Only process issue_updated events
  if (webhookEvent !== "jira:issue_updated") {
    logger.debug(`Ignoring Jira webhook event: ${webhookEvent}`);
    res.status(200).json({ success: true, message: "Event ignored" });
    return;
  }

  // Check if this is a status change
  const statusChange = changelog?.items?.find((item: { field: string }) => item.field === "status");

  if (!statusChange) {
    logger.debug("Jira webhook: No status change in event");
    res.status(200).json({ success: true, message: "No status change" });
    return;
  }

  const issueKey = issue?.key;
  const newStatus = issue?.fields?.status?.name || statusChange?.toString;

  if (!issueKey || !newStatus) {
    logger.warn("Jira webhook: Missing issue key or status", { issueKey, newStatus });
    res.status(400).json({ success: false, message: "Missing issue key or status" });
    return;
  }

  logger.info(`Processing Jira status change`, {
    issueKey,
    fromStatus: statusChange?.fromString,
    toStatus: newStatus,
  });

  // Update the local issue report
  const updatedReport = await updateIssueReportStatusByJiraKeyService(issueKey, newStatus);

  if (!updatedReport) {
    // Issue not found locally - this is OK, might be a Jira issue not created through our system
    logger.debug(`Jira webhook: No local issue found for key ${issueKey}`);
    res.status(200).json({ success: true, message: "Issue not found locally" });
    return;
  }

  res.status(200).json({
    success: true,
    message: "Status updated",
    data: {
      reportId: updatedReport.id,
      newStatus: updatedReport.status,
    },
  });
});
