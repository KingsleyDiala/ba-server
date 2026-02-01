import { jest, describe, it, expect, beforeEach, afterEach, beforeAll } from "@jest/globals";

/**
 * Jira Service Tests
 *
 * Comprehensive tests for the Jira integration service including:
 * - Configuration validation
 * - Issue creation
 * - Attachment uploads
 * - Error handling and graceful degradation
 * - API response handling
 */

// Mock environment configuration
const mockEnv = {
  JIRA_BASE_URL: "https://test.atlassian.net",
  JIRA_EMAIL: "test@example.com",
  JIRA_API_TOKEN: "test-api-token",
  JIRA_PROJECT_KEY: "TEST",
};

jest.unstable_mockModule("../../../../src/config/env.js", () => ({
  __esModule: true,
  env: mockEnv,
}));

// Mock logger
const mockLogger = {
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
};

jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: mockLogger,
}));

// Mock fetch
const mockFetch = jest.fn<typeof globalThis.fetch>();
globalThis.fetch = mockFetch as typeof globalThis.fetch;

// Import types
type JiraService = typeof import("../../../../src/services/jira/jira-service.js");

let jiraService: JiraService;

beforeAll(async () => {
  jiraService = await import("../../../../src/services/jira/jira-service.js");
});

beforeEach(() => {
  jest.clearAllMocks();
  // Reset env values to defaults
  mockEnv.JIRA_BASE_URL = "https://test.atlassian.net";
  mockEnv.JIRA_EMAIL = "test@example.com";
  mockEnv.JIRA_API_TOKEN = "test-api-token";
  mockEnv.JIRA_PROJECT_KEY = "TEST";
});

describe("Jira Service", () => {
  // ===========================================================================
  // Configuration Tests
  // ===========================================================================
  describe("isJiraConfigured", () => {
    it("should return true when all Jira credentials are configured", () => {
      const result = jiraService.isJiraConfigured();

      expect(result).toBe(true);
    });

    it("should return false when JIRA_BASE_URL is missing", () => {
      mockEnv.JIRA_BASE_URL = "";

      const result = jiraService.isJiraConfigured();

      expect(result).toBe(false);
    });

    it("should return false when JIRA_EMAIL is missing", () => {
      mockEnv.JIRA_EMAIL = "";

      const result = jiraService.isJiraConfigured();

      expect(result).toBe(false);
    });

    it("should return false when JIRA_API_TOKEN is missing", () => {
      mockEnv.JIRA_API_TOKEN = "";

      const result = jiraService.isJiraConfigured();

      expect(result).toBe(false);
    });

    it("should return false when all credentials are missing", () => {
      mockEnv.JIRA_BASE_URL = "";
      mockEnv.JIRA_EMAIL = "";
      mockEnv.JIRA_API_TOKEN = "";

      const result = jiraService.isJiraConfigured();

      expect(result).toBe(false);
    });

    it("should return false when JIRA_BASE_URL is undefined", () => {
      (mockEnv as any).JIRA_BASE_URL = undefined;

      const result = jiraService.isJiraConfigured();

      expect(result).toBe(false);
    });
  });

  // ===========================================================================
  // Category and Priority Label Tests
  // ===========================================================================
  describe("getCategoryLabel", () => {
    it("should return German label for BUG category", () => {
      expect(jiraService.getCategoryLabel("BUG")).toBe("Bug / Fehler");
    });

    it("should return German label for FEATURE_REQUEST category", () => {
      expect(jiraService.getCategoryLabel("FEATURE_REQUEST")).toBe("Feature-Wunsch");
    });

    it("should return German label for UI_UX category", () => {
      expect(jiraService.getCategoryLabel("UI_UX")).toBe("UI/UX Problem");
    });

    it("should return German label for PERFORMANCE category", () => {
      expect(jiraService.getCategoryLabel("PERFORMANCE")).toBe("Performance-Problem");
    });

    it("should return original category for unknown categories", () => {
      expect(jiraService.getCategoryLabel("UNKNOWN" as any)).toBe("UNKNOWN");
    });
  });

  describe("getPriorityLabel", () => {
    it("should return German label for LOW priority", () => {
      expect(jiraService.getPriorityLabel("LOW")).toBe("Niedrig");
    });

    it("should return German label for MEDIUM priority", () => {
      expect(jiraService.getPriorityLabel("MEDIUM")).toBe("Mittel");
    });

    it("should return German label for HIGH priority", () => {
      expect(jiraService.getPriorityLabel("HIGH")).toBe("Hoch");
    });

    it("should return original priority for unknown priorities", () => {
      expect(jiraService.getPriorityLabel("UNKNOWN" as any)).toBe("UNKNOWN");
    });
  });

  // ===========================================================================
  // Create Jira Ticket Tests
  // ===========================================================================
  describe("createJiraTicket", () => {
    const validPayload = {
      title: "Test Issue",
      description: "Test description",
      category: "BUG" as const,
      priority: "HIGH" as const,
      deviceInfo: {
        model: "iPhone 13",
        osName: "iOS",
        osVersion: "16.0",
        appVersion: "1.0.0",
        platform: "ios" as const,
      },
      userContext: {
        userId: "user-123",
        email: "user@example.com",
        userType: "student" as const,
        currentScreen: "Dashboard",
      },
    };

    it("should return error when Jira is not configured", async () => {
      mockEnv.JIRA_BASE_URL = "";
      mockEnv.JIRA_EMAIL = "";
      mockEnv.JIRA_API_TOKEN = "";

      const result = await jiraService.createJiraTicket(validPayload);

      expect(result.success).toBe(false);
      expect(result.error).toBe("Jira not configured");
      expect(mockLogger.warn).toHaveBeenCalledWith(
        expect.stringContaining("Jira not configured")
      );
    });

    it("should create ticket successfully with valid payload", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({
          key: "TEST-123",
          id: "12345",
        }),
      } as Response);

      const result = await jiraService.createJiraTicket(validPayload);

      expect(result.success).toBe(true);
      expect(result.ticketKey).toBe("TEST-123");
      expect(result.ticketUrl).toBe("https://test.atlassian.net/browse/TEST-123");
    });

    it("should send correct authorization header", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ key: "TEST-123" }),
      } as Response);

      await jiraService.createJiraTicket(validPayload);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: expect.stringMatching(/^Basic /),
            Accept: "application/json",
            "Content-Type": "application/json",
          }),
        })
      );
    });

    it("should include correct project key in payload", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ key: "TEST-123" }),
      } as Response);

      await jiraService.createJiraTicket(validPayload);

      const fetchCall = mockFetch.mock.calls[0];
      const body = JSON.parse(fetchCall[1]?.body as string);

      expect(body.fields.project.key).toBe("TEST");
    });

    it("should include mobile-app prefix in summary", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ key: "TEST-123" }),
      } as Response);

      await jiraService.createJiraTicket(validPayload);

      const fetchCall = mockFetch.mock.calls[0];
      const body = JSON.parse(fetchCall[1]?.body as string);

      expect(body.fields.summary).toBe("[Mobile App] Test Issue");
    });

    it("should map BUG category to Bug issue type", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ key: "TEST-123" }),
      } as Response);

      await jiraService.createJiraTicket({ ...validPayload, category: "BUG" });

      const fetchCall = mockFetch.mock.calls[0];
      const body = JSON.parse(fetchCall[1]?.body as string);

      expect(body.fields.issuetype.name).toBe("Bug");
    });

    it("should map FEATURE_REQUEST category to Story issue type", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ key: "TEST-123" }),
      } as Response);

      await jiraService.createJiraTicket({ ...validPayload, category: "FEATURE_REQUEST" });

      const fetchCall = mockFetch.mock.calls[0];
      const body = JSON.parse(fetchCall[1]?.body as string);

      expect(body.fields.issuetype.name).toBe("Story");
    });

    it("should map UI_UX category to Improvement issue type", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ key: "TEST-123" }),
      } as Response);

      await jiraService.createJiraTicket({ ...validPayload, category: "UI_UX" });

      const fetchCall = mockFetch.mock.calls[0];
      const body = JSON.parse(fetchCall[1]?.body as string);

      expect(body.fields.issuetype.name).toBe("Improvement");
    });

    it("should map PERFORMANCE category to Bug issue type", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ key: "TEST-123" }),
      } as Response);

      await jiraService.createJiraTicket({ ...validPayload, category: "PERFORMANCE" });

      const fetchCall = mockFetch.mock.calls[0];
      const body = JSON.parse(fetchCall[1]?.body as string);

      expect(body.fields.issuetype.name).toBe("Bug");
    });

    it("should map HIGH priority to Jira priority ID 2", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ key: "TEST-123" }),
      } as Response);

      await jiraService.createJiraTicket({ ...validPayload, priority: "HIGH" });

      const fetchCall = mockFetch.mock.calls[0];
      const body = JSON.parse(fetchCall[1]?.body as string);

      expect(body.fields.priority.id).toBe("2");
    });

    it("should map MEDIUM priority to Jira priority ID 3", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ key: "TEST-123" }),
      } as Response);

      await jiraService.createJiraTicket({ ...validPayload, priority: "MEDIUM" });

      const fetchCall = mockFetch.mock.calls[0];
      const body = JSON.parse(fetchCall[1]?.body as string);

      expect(body.fields.priority.id).toBe("3");
    });

    it("should map LOW priority to Jira priority ID 4", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ key: "TEST-123" }),
      } as Response);

      await jiraService.createJiraTicket({ ...validPayload, priority: "LOW" });

      const fetchCall = mockFetch.mock.calls[0];
      const body = JSON.parse(fetchCall[1]?.body as string);

      expect(body.fields.priority.id).toBe("4");
    });

    it("should include correct labels", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ key: "TEST-123" }),
      } as Response);

      await jiraService.createJiraTicket(validPayload);

      const fetchCall = mockFetch.mock.calls[0];
      const body = JSON.parse(fetchCall[1]?.body as string);

      expect(body.fields.labels).toContain("mobile-app");
      expect(body.fields.labels).toContain("bug");
      expect(body.fields.labels).toContain("student");
    });

    it("should include instructor label for instructor user type", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ key: "TEST-123" }),
      } as Response);

      await jiraService.createJiraTicket({
        ...validPayload,
        userContext: { ...validPayload.userContext, userType: "instructor" },
      });

      const fetchCall = mockFetch.mock.calls[0];
      const body = JSON.parse(fetchCall[1]?.body as string);

      expect(body.fields.labels).toContain("instructor");
    });

    it("should handle API error responses", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        statusText: "Bad Request",
        text: async () => '{"errorMessages": ["Invalid field"]}',
      } as Response);

      const result = await jiraService.createJiraTicket(validPayload);

      expect(result.success).toBe(false);
      expect(result.error).toContain("Jira API error: 400 Bad Request");
      expect(mockLogger.error).toHaveBeenCalled();
    });

    it("should handle network errors", async () => {
      mockFetch.mockRejectedValueOnce(new Error("Network error"));

      const result = await jiraService.createJiraTicket(validPayload);

      expect(result.success).toBe(false);
      expect(result.error).toBe("Network error");
      expect(mockLogger.error).toHaveBeenCalledWith(
        "Failed to create Jira ticket:",
        "Network error"
      );
    });

    it("should handle 401 unauthorized error", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        statusText: "Unauthorized",
        text: async () => "Invalid credentials",
      } as Response);

      const result = await jiraService.createJiraTicket(validPayload);

      expect(result.success).toBe(false);
      expect(result.error).toContain("401");
    });

    it("should handle 403 forbidden error", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 403,
        statusText: "Forbidden",
        text: async () => "Access denied",
      } as Response);

      const result = await jiraService.createJiraTicket(validPayload);

      expect(result.success).toBe(false);
      expect(result.error).toContain("403");
    });

    it("should handle 500 server error", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: "Internal Server Error",
        text: async () => "Server error",
      } as Response);

      const result = await jiraService.createJiraTicket(validPayload);

      expect(result.success).toBe(false);
      expect(result.error).toContain("500");
    });

    it("should include recent logs in description when provided", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ key: "TEST-123" }),
      } as Response);

      const payloadWithLogs = {
        ...validPayload,
        recentLogs: ["Error: Something went wrong", "Warning: Deprecated method"],
      };

      await jiraService.createJiraTicket(payloadWithLogs);

      const fetchCall = mockFetch.mock.calls[0];
      const body = JSON.parse(fetchCall[1]?.body as string);

      // The description should include logs section
      const descriptionContent = body.fields.description.content;
      expect(descriptionContent).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "heading",
            content: expect.arrayContaining([
              expect.objectContaining({ text: "Letzte Fehler-Logs" }),
            ]),
          }),
        ])
      );
    });

    it("should limit recent logs to 20 entries", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ key: "TEST-123" }),
      } as Response);

      // Create 25 log entries
      const manyLogs = Array.from({ length: 25 }, (_, i) => `Log entry ${i}`);
      const payloadWithManyLogs = {
        ...validPayload,
        recentLogs: manyLogs,
      };

      await jiraService.createJiraTicket(payloadWithManyLogs);

      const fetchCall = mockFetch.mock.calls[0];
      const body = JSON.parse(fetchCall[1]?.body as string);

      // Find the codeBlock with logs
      const descriptionContent = body.fields.description.content;
      const codeBlock = descriptionContent.find((node: any) => node.type === "codeBlock");

      if (codeBlock) {
        const logsText = codeBlock.content[0].text;
        const logLines = logsText.split("\n");
        expect(logLines.length).toBeLessThanOrEqual(20);
      }
    });

    it("should include current screen when provided", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ key: "TEST-123" }),
      } as Response);

      await jiraService.createJiraTicket(validPayload);

      const fetchCall = mockFetch.mock.calls[0];
      const body = JSON.parse(fetchCall[1]?.body as string);

      // The description should include current screen
      const jsonString = JSON.stringify(body.fields.description.content);
      expect(jsonString).toContain("Aktueller Screen");
    });

    it("should exclude current screen when not provided", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ key: "TEST-123" }),
      } as Response);

      const payloadWithoutScreen = {
        ...validPayload,
        userContext: {
          userId: "user-123",
          email: "user@example.com",
          userType: "student" as const,
          // No currentScreen
        },
      };

      await jiraService.createJiraTicket(payloadWithoutScreen);

      const fetchCall = mockFetch.mock.calls[0];
      const body = JSON.parse(fetchCall[1]?.body as string);

      // Check that current screen field is not included
      const jsonString = JSON.stringify(body.fields.description.content);
      expect(jsonString).not.toContain("Aktueller Screen");
    });

    it("should handle trailing slashes in base URL", async () => {
      mockEnv.JIRA_BASE_URL = "https://test.atlassian.net///";

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ key: "TEST-123" }),
      } as Response);

      const result = await jiraService.createJiraTicket(validPayload);

      expect(result.ticketUrl).toBe("https://test.atlassian.net/browse/TEST-123");
    });

    it("should use POST method for creating issues", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ key: "TEST-123" }),
      } as Response);

      await jiraService.createJiraTicket(validPayload);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          method: "POST",
        })
      );
    });

    it("should call correct API endpoint", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ key: "TEST-123" }),
      } as Response);

      await jiraService.createJiraTicket(validPayload);

      expect(mockFetch).toHaveBeenCalledWith(
        "https://test.atlassian.net/rest/api/3/issue",
        expect.any(Object)
      );
    });
  });

  // ===========================================================================
  // Attach Screenshot Tests
  // ===========================================================================
  describe("attachScreenshotToJiraTicket", () => {
    const validBase64Image =
      "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQ=";

    it("should return error when Jira is not configured", async () => {
      mockEnv.JIRA_BASE_URL = "";
      mockEnv.JIRA_EMAIL = "";
      mockEnv.JIRA_API_TOKEN = "";

      const result = await jiraService.attachScreenshotToJiraTicket(
        "TEST-123",
        validBase64Image,
        "screenshot.jpg"
      );

      expect(result.success).toBe(false);
      expect(result.error).toBe("Jira not configured");
    });

    it("should attach screenshot successfully", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => [{ id: "attachment-123" }],
      } as Response);

      const result = await jiraService.attachScreenshotToJiraTicket(
        "TEST-123",
        validBase64Image,
        "screenshot.jpg"
      );

      expect(result.success).toBe(true);
    });

    it("should return error for invalid base64 format", async () => {
      const result = await jiraService.attachScreenshotToJiraTicket(
        "TEST-123",
        "invalid-base64-data",
        "screenshot.jpg"
      );

      expect(result.success).toBe(false);
      expect(result.error).toBe("Invalid base64 data format");
    });

    it("should include X-Atlassian-Token header", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => [{ id: "attachment-123" }],
      } as Response);

      await jiraService.attachScreenshotToJiraTicket(
        "TEST-123",
        validBase64Image,
        "screenshot.jpg"
      );

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({
            "X-Atlassian-Token": "no-check",
          }),
        })
      );
    });

    it("should include correct Content-Type header for multipart upload", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => [{ id: "attachment-123" }],
      } as Response);

      await jiraService.attachScreenshotToJiraTicket(
        "TEST-123",
        validBase64Image,
        "screenshot.jpg"
      );

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({
            "Content-Type": expect.stringContaining("multipart/form-data"),
          }),
        })
      );
    });

    it("should call correct API endpoint for attachments", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => [{ id: "attachment-123" }],
      } as Response);

      await jiraService.attachScreenshotToJiraTicket(
        "TEST-123",
        validBase64Image,
        "screenshot.jpg"
      );

      expect(mockFetch).toHaveBeenCalledWith(
        "https://test.atlassian.net/rest/api/3/issue/TEST-123/attachments",
        expect.any(Object)
      );
    });

    it("should handle API error responses", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 413,
        statusText: "Payload Too Large",
        text: async () => "File too large",
      } as Response);

      const result = await jiraService.attachScreenshotToJiraTicket(
        "TEST-123",
        validBase64Image,
        "screenshot.jpg"
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain("413");
      expect(mockLogger.error).toHaveBeenCalled();
    });

    it("should handle network errors", async () => {
      mockFetch.mockRejectedValueOnce(new Error("Connection timeout"));

      const result = await jiraService.attachScreenshotToJiraTicket(
        "TEST-123",
        validBase64Image,
        "screenshot.jpg"
      );

      expect(result.success).toBe(false);
      expect(result.error).toBe("Connection timeout");
    });

    it("should handle PNG images", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => [{ id: "attachment-123" }],
      } as Response);

      const pngBase64 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB";

      const result = await jiraService.attachScreenshotToJiraTicket(
        "TEST-123",
        pngBase64,
        "screenshot.png"
      );

      expect(result.success).toBe(true);
    });
  });

  // ===========================================================================
  // Delete Jira Ticket Tests
  // ===========================================================================
  describe("deleteJiraTicket", () => {
    it("should return error when Jira is not configured", async () => {
      mockEnv.JIRA_BASE_URL = "";
      mockEnv.JIRA_EMAIL = "";
      mockEnv.JIRA_API_TOKEN = "";

      const result = await jiraService.deleteJiraTicket("TEST-123");

      expect(result.success).toBe(false);
      expect(result.error).toBe("Jira not configured");
    });

    it("should delete ticket successfully with 204 response", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 204,
      } as Response);

      const result = await jiraService.deleteJiraTicket("TEST-123");

      expect(result.success).toBe(true);
      expect(mockLogger.info).toHaveBeenCalledWith(
        "Jira ticket deleted successfully",
        expect.objectContaining({ ticketKey: "TEST-123" })
      );
    });

    it("should treat 404 as success (already deleted)", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 404,
      } as Response);

      const result = await jiraService.deleteJiraTicket("TEST-123");

      expect(result.success).toBe(true);
      expect(mockLogger.warn).toHaveBeenCalledWith(
        "Jira ticket not found, may have been already deleted",
        expect.objectContaining({ ticketKey: "TEST-123" })
      );
    });

    it("should use DELETE method", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 204,
      } as Response);

      await jiraService.deleteJiraTicket("TEST-123");

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          method: "DELETE",
        })
      );
    });

    it("should call correct API endpoint", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 204,
      } as Response);

      await jiraService.deleteJiraTicket("TEST-123");

      expect(mockFetch).toHaveBeenCalledWith(
        "https://test.atlassian.net/rest/api/3/issue/TEST-123",
        expect.any(Object)
      );
    });

    it("should handle API error responses", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 403,
        statusText: "Forbidden",
        text: async () => "Permission denied",
      } as Response);

      const result = await jiraService.deleteJiraTicket("TEST-123");

      expect(result.success).toBe(false);
      expect(result.error).toContain("403");
    });

    it("should handle network errors", async () => {
      mockFetch.mockRejectedValueOnce(new Error("Network failure"));

      const result = await jiraService.deleteJiraTicket("TEST-123");

      expect(result.success).toBe(false);
      expect(result.error).toBe("Network failure");
    });
  });

  // ===========================================================================
  // Graceful Degradation Tests
  // ===========================================================================
  describe("Graceful Degradation", () => {
    it("should log warning and return graceful error when Jira is unavailable", async () => {
      mockEnv.JIRA_BASE_URL = "";

      const result = await jiraService.createJiraTicket({
        title: "Test",
        description: "Test",
        category: "BUG",
        priority: "HIGH",
        deviceInfo: {
          model: "Test",
          osName: "Test",
          osVersion: "1.0",
          appVersion: "1.0",
          platform: "ios",
        },
        userContext: {
          userId: "123",
          email: "test@test.com",
          userType: "student",
        },
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Jira not configured");
      // The function should not throw, just return error state
    });

    it("should handle rate limiting gracefully", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 429,
        statusText: "Too Many Requests",
        text: async () => "Rate limit exceeded",
      } as Response);

      const result = await jiraService.createJiraTicket({
        title: "Test",
        description: "Test",
        category: "BUG",
        priority: "HIGH",
        deviceInfo: {
          model: "Test",
          osName: "Test",
          osVersion: "1.0",
          appVersion: "1.0",
          platform: "ios",
        },
        userContext: {
          userId: "123",
          email: "test@test.com",
          userType: "student",
        },
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain("429");
    });
  });
});
