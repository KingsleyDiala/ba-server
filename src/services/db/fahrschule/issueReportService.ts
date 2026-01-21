/**
 * Issue Report Service
 * Handles all database operations for issue reports and Jira integration
 */

import prisma from "../../../prismaClient.js";
import type { IssueReport, Prisma } from "@prisma/client";
import {
  createJiraTicket,
  attachScreenshotToJiraTicket,
  isJiraConfigured,
  type JiraIssuePayload,
  type DeviceInfo,
  type UserContext,
  type IssueCategory,
  type IssuePriority,
} from "../../jira/jira-service.js";
import { logger } from "../../../utils/logger.js";

// =============================================================================
// Types
// =============================================================================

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

  // Create Jira ticket first (if configured)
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

      // Attach screenshots if provided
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
      screenshot_file_id: null, // Screenshot is attached directly to Jira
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
  const report = await prisma.issueReport.findUnique({
    where: { id: reportId },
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

  const [reports, total] = await Promise.all([
    prisma.issueReport.findMany({
      where: { account_id: accountId },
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
      where: { account_id: accountId },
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

export { type IssueCategory, type IssuePriority, type DeviceInfo, type UserContext };
