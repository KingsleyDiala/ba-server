/**
 * Jira Service
 * Handles integration with Jira REST API for issue reporting
 */

import { env } from "../../config/env.js";
import { logger } from "../../utils/logger.js";

// ============================================================
// Types
// ============================================================

export interface JiraIssuePayload {
  title: string;
  description: string;
  category: IssueCategory;
  priority: IssuePriority;
  deviceInfo: DeviceInfo;
  userContext: UserContext;
  recentLogs?: string[];
}

export interface JiraAttachmentResponse {
  success: boolean;
  error?: string;
}

export interface DeviceInfo {
  model: string;
  osName: string;
  osVersion: string;
  appVersion: string;
  platform: "ios" | "android";
}

export interface UserContext {
  userId: string;
  email: string;
  userType: "student" | "instructor";
  userName?: string;
  currentScreen?: string;
}

export type IssueCategory = "BUG" | "FEATURE_REQUEST" | "UI_UX" | "PERFORMANCE";
export type IssuePriority = "LOW" | "MEDIUM" | "HIGH";

export interface JiraCreateResponse {
  success: boolean;
  ticketKey?: string;
  ticketUrl?: string;
  error?: string;
}

// ============================================================
// Configuration
// ============================================================

/**
 * Check if Jira is properly configured
 */
export function isJiraConfigured(): boolean {
  return !!(env.JIRA_BASE_URL && env.JIRA_EMAIL && env.JIRA_API_TOKEN);
}

/**
 * Get Jira base URL for browser links
 */
function getJiraBrowseUrl(ticketKey: string): string {
  const baseUrl = env.JIRA_BASE_URL?.replace(/\/+$/, ""); // Remove trailing slashes
  return `${baseUrl}/browse/${ticketKey}`;
}

/**
 * Map category to Jira issue type
 */
function mapCategoryToIssueType(category: IssueCategory): string {
  const typeMap: Record<IssueCategory, string> = {
    BUG: "Bug",
    FEATURE_REQUEST: "Story",
    UI_UX: "Improvement",
    PERFORMANCE: "Bug",
  };
  return typeMap[category] || "Task";
}

/**
 * Map priority to Jira priority ID
 * Jira uses: Highest=1, High=2, Medium=3, Low=4, Lowest=5
 */
function mapPriorityToJira(priority: IssuePriority): string {
  const priorityMap: Record<IssuePriority, string> = {
    HIGH: "2",
    MEDIUM: "3",
    LOW: "4",
  };
  return priorityMap[priority] || "3";
}

/**
 * Get German label for category
 */
function getCategoryLabel(category: IssueCategory): string {
  const labels: Record<IssueCategory, string> = {
    BUG: "Bug / Fehler",
    FEATURE_REQUEST: "Feature-Wunsch",
    UI_UX: "UI/UX Problem",
    PERFORMANCE: "Performance-Problem",
  };
  return labels[category] || category;
}

/**
 * Get German label for priority
 */
function getPriorityLabel(priority: IssuePriority): string {
  const labels: Record<IssuePriority, string> = {
    LOW: "Niedrig",
    MEDIUM: "Mittel",
    HIGH: "Hoch",
  };
  return labels[priority] || priority;
}

// ============================================================
// API Functions
// ============================================================

/**
 * Create a Jira ticket for an issue report
 */
export async function createJiraTicket(payload: JiraIssuePayload): Promise<JiraCreateResponse> {
  // Check configuration
  if (!isJiraConfigured()) {
    logger.warn("Jira not configured. Issue report will be stored locally only.");

    if (process.env.NODE_ENV === "development") {
      logger.info("Development Mode - Jira ticket would be created:", {
        title: payload.title,
        category: payload.category,
        priority: payload.priority,
      });
    }

    return {
      success: false,
      error: "Jira not configured",
    };
  }

  try {
    const projectKey = env.JIRA_PROJECT_KEY;

    // Build description with all context
    const description = buildJiraDescription(payload);

    // Prepare Jira API payload
    const jiraPayload = {
      fields: {
        project: {
          key: projectKey,
        },
        summary: `[Mobile App] ${payload.title}`,
        description: {
          type: "doc",
          version: 1,
          content: description,
        },
        issuetype: {
          name: mapCategoryToIssueType(payload.category),
        },
        priority: {
          id: mapPriorityToJira(payload.priority),
        },
        labels: ["mobile-app", payload.category.toLowerCase(), payload.userContext.userType],
      },
    };

    // Make API call to Jira
    const auth = Buffer.from(`${env.JIRA_EMAIL}:${env.JIRA_API_TOKEN}`).toString("base64");
    const apiUrl = `${env.JIRA_BASE_URL}/rest/api/3/issue`;

    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(jiraPayload),
    });

    if (!response.ok) {
      const errorText = await response.text();
      logger.error("Jira API error:", {
        status: response.status,
        statusText: response.statusText,
        error: errorText,
      });

      return {
        success: false,
        error: `Jira API error: ${response.status} ${response.statusText}`,
      };
    }

    const result = await response.json();
    const ticketKey = result.key;
    const ticketUrl = getJiraBrowseUrl(ticketKey);

    return {
      success: true,
      ticketKey,
      ticketUrl,
    };
  } catch (error: any) {
    logger.error("Failed to create Jira ticket:", error.message);

    return {
      success: false,
      error: error.message || "Failed to create Jira ticket",
    };
  }
}

/**
 * Build Jira description in Atlassian Document Format (ADF)
 */
function buildJiraDescription(payload: JiraIssuePayload): any[] {
  const content: any[] = [];

  // User Description
  content.push({
    type: "heading",
    attrs: { level: 3 },
    content: [{ type: "text", text: "Beschreibung" }],
  });
  content.push({
    type: "paragraph",
    content: [{ type: "text", text: payload.description }],
  });

  // Category & Priority
  content.push({
    type: "heading",
    attrs: { level: 3 },
    content: [{ type: "text", text: "Details" }],
  });
  content.push({
    type: "bulletList",
    content: [
      {
        type: "listItem",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "Kategorie: ", marks: [{ type: "strong" }] },
              { type: "text", text: getCategoryLabel(payload.category) },
            ],
          },
        ],
      },
      {
        type: "listItem",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "Priorität: ", marks: [{ type: "strong" }] },
              { type: "text", text: getPriorityLabel(payload.priority) },
            ],
          },
        ],
      },
    ],
  });

  // User Context
  content.push({
    type: "heading",
    attrs: { level: 3 },
    content: [{ type: "text", text: "Benutzer-Kontext" }],
  });
  content.push({
    type: "bulletList",
    content: [
      {
        type: "listItem",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "Benutzertyp: ", marks: [{ type: "strong" }] },
              {
                type: "text",
                text: payload.userContext.userType === "student" ? "Fahrschüler" : "Fahrlehrer",
              },
            ],
          },
        ],
      },
      {
        type: "listItem",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "E-Mail: ", marks: [{ type: "strong" }] },
              { type: "text", text: payload.userContext.email },
            ],
          },
        ],
      },
      {
        type: "listItem",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "Benutzer-ID: ", marks: [{ type: "strong" }] },
              { type: "text", text: payload.userContext.userId },
            ],
          },
        ],
      },
      ...(payload.userContext.currentScreen
        ? [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    { type: "text", text: "Aktueller Screen: ", marks: [{ type: "strong" }] },
                    { type: "text", text: payload.userContext.currentScreen },
                  ],
                },
              ],
            },
          ]
        : []),
    ],
  });

  // Device Info
  content.push({
    type: "heading",
    attrs: { level: 3 },
    content: [{ type: "text", text: "Geräteinformationen" }],
  });
  content.push({
    type: "bulletList",
    content: [
      {
        type: "listItem",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "Gerät: ", marks: [{ type: "strong" }] },
              { type: "text", text: payload.deviceInfo.model },
            ],
          },
        ],
      },
      {
        type: "listItem",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "Betriebssystem: ", marks: [{ type: "strong" }] },
              {
                type: "text",
                text: `${payload.deviceInfo.osName} ${payload.deviceInfo.osVersion}`,
              },
            ],
          },
        ],
      },
      {
        type: "listItem",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "App-Version: ", marks: [{ type: "strong" }] },
              { type: "text", text: payload.deviceInfo.appVersion },
            ],
          },
        ],
      },
      {
        type: "listItem",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "Plattform: ", marks: [{ type: "strong" }] },
              { type: "text", text: payload.deviceInfo.platform.toUpperCase() },
            ],
          },
        ],
      },
    ],
  });

  // Recent logs if available
  if (payload.recentLogs && payload.recentLogs.length > 0) {
    content.push({
      type: "heading",
      attrs: { level: 3 },
      content: [{ type: "text", text: "Letzte Fehler-Logs" }],
    });
    content.push({
      type: "codeBlock",
      attrs: { language: "text" },
      content: [{ type: "text", text: payload.recentLogs.slice(0, 20).join("\n") }],
    });
  }

  return content;
}

/**
 * Attach a screenshot to an existing Jira ticket
 * @param ticketKey - The Jira ticket key (e.g., "BABM-123")
 * @param base64Data - Base64 encoded image data (data URL format: data:image/jpeg;base64,...)
 * @param filename - The filename for the attachment
 */
export async function attachScreenshotToJiraTicket(
  ticketKey: string,
  base64Data: string,
  filename: string
): Promise<JiraAttachmentResponse> {
  if (!isJiraConfigured()) {
    return { success: false, error: "Jira not configured" };
  }

  try {
    // Extract the actual base64 data from data URL format
    const base64Match = base64Data.match(/^data:([^;]+);base64,(.+)$/);
    if (!base64Match) {
      return { success: false, error: "Invalid base64 data format" };
    }

    const mimeType = base64Match[1];
    const pureBase64 = base64Match[2];

    // Convert base64 to Buffer
    const buffer = Buffer.from(pureBase64, "base64");

    // Create form data for multipart upload
    const boundary = `----WebKitFormBoundary${Date.now()}`;
    const formData: string[] = [];

    formData.push(`--${boundary}`);
    formData.push(`Content-Disposition: form-data; name="file"; filename="${filename}"`);
    formData.push(`Content-Type: ${mimeType}`);
    formData.push("");

    // Build the multipart body
    const headerPart = formData.join("\r\n");
    const footerPart = `\r\n--${boundary}--\r\n`;

    const headerBuffer = Buffer.from(headerPart + "\r\n", "utf-8");
    const footerBuffer = Buffer.from(footerPart, "utf-8");
    const body = Buffer.concat([headerBuffer, buffer, footerBuffer]);

    const auth = Buffer.from(`${env.JIRA_EMAIL}:${env.JIRA_API_TOKEN}`).toString("base64");
    const apiUrl = `${env.JIRA_BASE_URL}/rest/api/3/issue/${ticketKey}/attachments`;

    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        Accept: "application/json",
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
        "X-Atlassian-Token": "no-check",
      },
      body,
    });

    if (!response.ok) {
      const errorText = await response.text();
      logger.error("Jira attachment API error:", {
        status: response.status,
        statusText: response.statusText,
        error: errorText,
      });

      return {
        success: false,
        error: `Jira API error: ${response.status} ${response.statusText}`,
      };
    }

    return { success: true };
  } catch (error: any) {
    logger.error("Failed to attach screenshot to Jira ticket:", error.message);
    return {
      success: false,
      error: error.message || "Failed to attach screenshot",
    };
  }
}

/**
 * Delete a Jira ticket by its key
 * @param ticketKey - The Jira ticket key (e.g., "BABM-123")
 */
export async function deleteJiraTicket(
  ticketKey: string
): Promise<{ success: boolean; error?: string }> {
  if (!isJiraConfigured()) {
    return { success: false, error: "Jira not configured" };
  }

  try {
    const auth = Buffer.from(`${env.JIRA_EMAIL}:${env.JIRA_API_TOKEN}`).toString("base64");
    const apiUrl = `${env.JIRA_BASE_URL}/rest/api/3/issue/${ticketKey}`;

    const response = await fetch(apiUrl, {
      method: "DELETE",
      headers: {
        Authorization: `Basic ${auth}`,
        Accept: "application/json",
      },
    });

    // 204 No Content means successful deletion
    if (response.status === 204 || response.ok) {
      logger.info("Jira ticket deleted successfully", { ticketKey });
      return { success: true };
    }

    // 404 means ticket doesn't exist - treat as success (already deleted)
    if (response.status === 404) {
      logger.warn("Jira ticket not found, may have been already deleted", { ticketKey });
      return { success: true };
    }

    const errorText = await response.text();
    logger.error("Jira delete API error:", {
      status: response.status,
      statusText: response.statusText,
      error: errorText,
      ticketKey,
    });

    return {
      success: false,
      error: `Jira API error: ${response.status} ${response.statusText}`,
    };
  } catch (error: any) {
    logger.error("Failed to delete Jira ticket:", {
      ticketKey,
      error: error.message,
    });

    return {
      success: false,
      error: error.message || "Failed to delete Jira ticket",
    };
  }
}

export { getCategoryLabel, getPriorityLabel };
