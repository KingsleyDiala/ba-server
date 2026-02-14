/**
 * Issue Report Service
 * Handles all database operations for issue reports and Jira integration
 */

import prisma from "../../../prismaClient.js";
import type { IssueReport, Prisma } from "@prisma/client";
import {
  createJiraTicket,
  attachScreenshotToJiraTicket,
  deleteJiraTicket,
  isJiraConfigured,
  type JiraIssuePayload,
  type DeviceInfo,
  type UserContext,
  type IssueCategory,
  type IssuePriority,
} from "../../jira/jira-service.js";
import { logger } from "../../../utils/logger.js";
import { uploadFileService, deleteFileService } from "./file-upload-service.js";

// =============================================================================
// Types
// =============================================================================

export type IssueReportStatus =
  | "OPEN"
  | "IN_PROGRESS"
  | "WAITING_FOR_CUSTOMER"
  | "RESOLVED"
  | "CLOSED";

export const ISSUE_REPORT_STATUSES: IssueReportStatus[] = [
  "OPEN",
  "IN_PROGRESS",
  "WAITING_FOR_CUSTOMER",
  "RESOLVED",
  "CLOSED",
];

// Mapping from Jira status names to our internal statuses
export const JIRA_STATUS_MAP: Record<string, IssueReportStatus> = {
  // Common Jira status names (case-insensitive matching recommended)
  "To Do": "OPEN",
  Open: "OPEN",
  Backlog: "OPEN",
  "In Progress": "IN_PROGRESS",
  "In Review": "IN_PROGRESS",
  "Waiting for customer": "WAITING_FOR_CUSTOMER",
  "Waiting for support": "WAITING_FOR_CUSTOMER",
  Pending: "WAITING_FOR_CUSTOMER",
  Done: "RESOLVED",
  Resolved: "RESOLVED",
  Closed: "CLOSED",
  Cancelled: "CLOSED",
  Rejected: "CLOSED",
};

export interface CreateIssueReportInput {
  title: string;
  description: string;
  category: IssueCategory;
  priority: IssuePriority;
  /** Array of base64 encoded screenshots (data URL format: data:image/jpeg;base64,...) */
  screenshots?: Array<{
    base64: string;
    filename: string;
  }>;
  device_info: DeviceInfo;
  user_context: UserContext;
  recent_logs?: string[];
  account_id: string;
}

export interface IssueReportWithScreenshot extends IssueReport {
  screenshot: {
    id: string;
    url: string;
  } | null;
}

export interface CreateIssueReportResult {
  report: IssueReport;
  jira_ticket_key: string | null;
  jira_ticket_url: string | null;
}

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Convert base64 data URL to Buffer for S3 upload
 * @param base64DataUrl - Data URL format: data:image/jpeg;base64,/9j/4AAQSkZJRg...
 * @returns Object with buffer and mimetype
 */
function parseBase64DataUrl(base64DataUrl: string): {
  buffer: Buffer;
  mimetype: string;
} {
  // Handle data URL format: data:image/jpeg;base64,/9j/4AAQSkZJRg...
  const matches = base64DataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (matches) {
    return {
      buffer: Buffer.from(matches[2], "base64"),
      mimetype: matches[1],
    };
  }

  // Fallback: assume it's raw base64 without data URL prefix
  return {
    buffer: Buffer.from(base64DataUrl, "base64"),
    mimetype: "image/jpeg",
  };
}

// =============================================================================
// Service Functions
// =============================================================================

/**
 * Create a new issue report and optionally sync to Jira
 */
export async function createIssueReportService(
  data: CreateIssueReportInput
): Promise<CreateIssueReportResult> {
  // Validate required fields
  if (!data.title.trim()) {
    throw new Error("Title cannot be empty");
  }
  if (!data.description.trim()) {
    throw new Error("Description cannot be empty");
  }

  // Verify account exists
  const account = await prisma.account.findUnique({
    where: { id: data.account_id },
    select: { id: true, email: true },
  });

  if (!account) {
    throw new Error("Account not found");
  }

  // Upload the first screenshot to S3 (if provided)
  let screenshotFileId: string | null = null;

  if (data.screenshots && data.screenshots.length > 0) {
    try {
      const firstScreenshot = data.screenshots[0];
      const { buffer, mimetype } = parseBase64DataUrl(firstScreenshot.base64);
      const filename = firstScreenshot.filename || `screenshot_${Date.now()}.jpg`;

      const { fileRecord } = await uploadFileService({
        file: {
          name: filename,
          data: buffer,
          mimetype,
          size: buffer.length,
        },
      });

      screenshotFileId = fileRecord.id;
      logger.info("Screenshot uploaded to S3", {
        fileId: fileRecord.id,
        filename,
        size: buffer.length,
      });
    } catch (error) {
      // Log the error but continue - we still want to save the report
      logger.warn("Failed to upload screenshot to S3", {
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  // Create Jira ticket (if configured)
  let jiraTicketKey: string | null = null;
  let jiraTicketUrl: string | null = null;

  if (isJiraConfigured()) {
    const jiraPayload: JiraIssuePayload = {
      title: data.title.trim(),
      description: data.description.trim(),
      category: data.category,
      priority: data.priority,
      deviceInfo: data.device_info,
      userContext: data.user_context,
      recentLogs: data.recent_logs,
    };

    const jiraResult = await createJiraTicket(jiraPayload);

    if (jiraResult.success && jiraResult.ticketKey) {
      jiraTicketKey = jiraResult.ticketKey;
      jiraTicketUrl = jiraResult.ticketUrl || null;

      // Attach screenshots to Jira if provided
      if (data.screenshots && data.screenshots.length > 0 && jiraTicketKey) {
        for (let i = 0; i < data.screenshots.length; i++) {
          const screenshot = data.screenshots[i];
          const attachResult = await attachScreenshotToJiraTicket(
            jiraTicketKey,
            screenshot.base64,
            screenshot.filename || `screenshot_${i + 1}.jpg`
          );

          if (!attachResult.success) {
            logger.warn(
              `Failed to attach screenshot ${i + 1} to Jira ticket: ${attachResult.error}`
            );
          }
        }
      }
    } else {
      // Log the error but continue - we still want to save the report locally
      logger.warn("Failed to sync issue report to Jira", { error: jiraResult.error });
    }
  }

  // Create the issue report in database
  const report = await prisma.issueReport.create({
    data: {
      title: data.title.trim(),
      description: data.description.trim(),
      category: data.category,
      priority: data.priority,
      status: "OPEN",
      screenshot_file_id: screenshotFileId,
      device_info: data.device_info as unknown as Prisma.InputJsonValue,
      user_context: data.user_context as unknown as Prisma.InputJsonValue,
      recent_logs: data.recent_logs || [],
      account_id: data.account_id,
      jira_ticket_key: jiraTicketKey,
      jira_ticket_url: jiraTicketUrl,
    },
  });

  return {
    report,
    jira_ticket_key: jiraTicketKey,
    jira_ticket_url: jiraTicketUrl,
  };
}

/**
 * Get an issue report by ID
 */
export async function getIssueReportByIdService(
  reportId: string
): Promise<IssueReportWithScreenshot | null> {
  const report = await prisma.issueReport.findFirst({
    where: {
      id: reportId,
      deleted_at: null,
    },
    include: {
      screenshot: {
        select: {
          id: true,
          url: true,
        },
      },
    },
  });

  return report;
}

/**
 * Get all issue reports for an account
 */
export async function getAccountIssueReportsService(
  accountId: string,
  options: { limit?: number; offset?: number } = {}
): Promise<{ reports: IssueReportWithScreenshot[]; total: number }> {
  const { limit = 20, offset = 0 } = options;

  const whereClause = {
    account_id: accountId,
    deleted_at: null,
  };

  const [reports, total] = await Promise.all([
    prisma.issueReport.findMany({
      where: whereClause,
      include: {
        screenshot: {
          select: {
            id: true,
            url: true,
          },
        },
      },
      orderBy: { created_at: "desc" },
      take: limit,
      skip: offset,
    }),
    prisma.issueReport.count({
      where: whereClause,
    }),
  ]);

  return { reports, total };
}

/**
 * Get recent issue report count for an account
 * Used to prevent spam/abuse
 */
export async function getRecentReportCountService(
  accountId: string,
  windowMinutes: number = 60
): Promise<number> {
  const windowStart = new Date(Date.now() - windowMinutes * 60 * 1000);

  return prisma.issueReport.count({
    where: {
      account_id: accountId,
      created_at: {
        gte: windowStart,
      },
    },
  });
}

/**
 * Update issue report status by Jira ticket key
 * Used by Jira webhook to sync status changes
 */
export async function updateIssueReportStatusByJiraKeyService(
  jiraTicketKey: string,
  jiraStatusName: string
): Promise<IssueReport | null> {
  // Find the matching internal status
  const normalizedStatus = jiraStatusName.trim();
  let internalStatus: IssueReportStatus = "OPEN";

  // Try exact match first, then case-insensitive
  if (JIRA_STATUS_MAP[normalizedStatus]) {
    internalStatus = JIRA_STATUS_MAP[normalizedStatus];
  } else {
    // Case-insensitive search
    const lowerStatus = normalizedStatus.toLowerCase();
    for (const [jiraStatus, mappedStatus] of Object.entries(JIRA_STATUS_MAP)) {
      if (jiraStatus.toLowerCase() === lowerStatus) {
        internalStatus = mappedStatus;
        break;
      }
    }
  }

  // Find and update the report
  const report = await prisma.issueReport.findFirst({
    where: { jira_ticket_key: jiraTicketKey },
  });

  if (!report) {
    logger.warn(`Issue report not found for Jira ticket: ${jiraTicketKey}`);
    return null;
  }

  const updatedReport = await prisma.issueReport.update({
    where: { id: report.id },
    data: { status: internalStatus },
  });

  logger.info(`Updated issue report status`, {
    reportId: report.id,
    jiraTicketKey,
    oldStatus: report.status,
    newStatus: internalStatus,
    jiraStatusName,
  });

  return updatedReport;
}

/**
 * Update issue report status by report ID
 * Used for manual status updates
 */
export async function updateIssueReportStatusService(
  reportId: string,
  status: IssueReportStatus
): Promise<IssueReport | null> {
  if (!ISSUE_REPORT_STATUSES.includes(status)) {
    throw new Error(`Invalid status: ${status}`);
  }

  const report = await prisma.issueReport.findUnique({
    where: { id: reportId },
  });

  if (!report) {
    return null;
  }

  const updatedReport = await prisma.issueReport.update({
    where: { id: reportId },
    data: { status },
  });

  logger.info(`Updated issue report status`, {
    reportId,
    oldStatus: report.status,
    newStatus: status,
  });

  return updatedReport;
}

/**
 * Delete an issue report by ID
 * Only allows deletion if the report belongs to the specified account
 * Also deletes the associated screenshot from S3 if it exists
 */
export async function deleteIssueReportService(
  reportId: string,
  accountId: string
): Promise<IssueReport | null> {
  // Find the report and verify ownership
  const report = await prisma.issueReport.findFirst({
    where: {
      id: reportId,
      account_id: accountId,
      deleted_at: null,
    },
  });

  if (!report) {
    return null;
  }

  // Delete the screenshot from S3 if it exists
  if (report.screenshot_file_id) {
    try {
      await deleteFileService(report.screenshot_file_id);
      logger.info("Screenshot deleted from S3", {
        fileId: report.screenshot_file_id,
        reportId,
      });
    } catch (error) {
      // Log the error but continue with report deletion
      logger.warn("Failed to delete screenshot from S3", {
        fileId: report.screenshot_file_id,
        reportId,
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  // Delete from Jira if the ticket exists
  if (report.jira_ticket_key) {
    try {
      const jiraResult = await deleteJiraTicket(report.jira_ticket_key);
      if (jiraResult.success) {
        logger.info("Jira ticket deleted", {
          jiraTicketKey: report.jira_ticket_key,
          reportId,
        });
      } else {
        logger.warn("Failed to delete Jira ticket", {
          jiraTicketKey: report.jira_ticket_key,
          reportId,
          error: jiraResult.error,
        });
      }
    } catch (error) {
      // Log the error but continue with report deletion
      logger.warn("Failed to delete Jira ticket", {
        jiraTicketKey: report.jira_ticket_key,
        reportId,
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  // Delete the report (hard delete since we've cleaned up the file)
  const deletedReport = await prisma.issueReport.delete({
    where: { id: reportId },
  });

  logger.info("Deleted issue report", {
    reportId,
    accountId,
    jiraTicketKey: report.jira_ticket_key,
    hadScreenshot: !!report.screenshot_file_id,
  });

  return deletedReport;
}

export { type IssueCategory, type IssuePriority, type DeviceInfo, type UserContext };
