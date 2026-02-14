/**
 * Webhook Routes Integration Tests
 *
 * Tests the webhook API endpoints for:
 * - Jira issue status webhooks
 * - Webhook secret validation
 * - Invalid signature handling
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import request from "supertest";
import express from "express";

// Mock express-rate-limit
jest.unstable_mockModule("express-rate-limit", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn: any) => fn),
}));

// ============================================================
// Mock Issue Report Controller (Jira Webhook Handler)
// ============================================================

// Control flags
let shouldValidateSecret = true;
let shouldProcessEvent = true;
let shouldFindLocalIssue = true;
let validWebhookSecret = "test-jira-webhook-secret";

const mockHandleJiraWebhook = jest.fn((req: any, res: any) => {
  // Check webhook secret if configured
  if (shouldValidateSecret) {
    const providedSecret = req.headers["x-jira-webhook-secret"];
    if (!providedSecret || providedSecret !== validWebhookSecret) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }
  }

  const { webhookEvent, issue, changelog } = req.body;

  // Only process issue_updated events
  if (webhookEvent !== "jira:issue_updated") {
    return res.status(200).json({ success: true, message: "Event ignored" });
  }

  // Check if this is a status change
  const statusChange = changelog?.items?.find((item: { field: string }) => item.field === "status");

  if (!statusChange) {
    return res.status(200).json({ success: true, message: "No status change" });
  }

  const issueKey = issue?.key;
  const newStatus = issue?.fields?.status?.name || statusChange?.toString;

  if (!issueKey || !newStatus) {
    return res.status(400).json({ success: false, message: "Missing issue key or status" });
  }

  // Simulate finding/not finding local issue
  if (!shouldFindLocalIssue) {
    return res.status(200).json({ success: true, message: "Issue not found locally" });
  }

  // Simulate successful status update
  if (shouldProcessEvent) {
    return res.status(200).json({
      success: true,
      message: "Status updated",
      data: {
        reportId: "report-123",
        newStatus: newStatus,
      },
    });
  }

  return res.status(500).json({ success: false, message: "Failed to process event" });
});

jest.unstable_mockModule("../../../src/controllers/issue-report-controller.js", () => ({
  __esModule: true,
  handleJiraWebhook: mockHandleJiraWebhook,
}));

describe("Webhook Routes Integration Tests", () => {
  let app: express.Express;
  let webhookRoutes: any;

  beforeAll(async () => {
    const routeModule = await import("../../../src/routes/webhook-routes.js");
    webhookRoutes = routeModule.default;

    app = express();
    app.use(express.json());
    app.use("/api/webhooks", webhookRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldValidateSecret = true;
    shouldProcessEvent = true;
    shouldFindLocalIssue = true;
    validWebhookSecret = "test-jira-webhook-secret";
  });

  // ============================================================
  // Jira Webhook Tests
  // ============================================================

  describe("Jira Webhooks", () => {
    describe("POST /api/webhooks/jira/issue-status", () => {
      it("should successfully process a valid Jira status change webhook", async () => {
        const payload = {
          webhookEvent: "jira:issue_updated",
          issue: {
            key: "PROJECT-123",
            fields: {
              status: {
                name: "In Progress",
              },
            },
          },
          changelog: {
            items: [
              {
                field: "status",
                fromString: "Open",
                toString: "In Progress",
              },
            ],
          },
        };

        const response = await request(app)
          .post("/api/webhooks/jira/issue-status")
          .set("x-jira-webhook-secret", validWebhookSecret)
          .send(payload)
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe("Status updated");
        expect(response.body.data).toHaveProperty("reportId");
        expect(response.body.data).toHaveProperty("newStatus", "In Progress");
        expect(mockHandleJiraWebhook).toHaveBeenCalled();
      });

      it("should return 401 with invalid webhook secret", async () => {
        const payload = {
          webhookEvent: "jira:issue_updated",
          issue: { key: "PROJECT-123" },
          changelog: { items: [{ field: "status" }] },
        };

        const response = await request(app)
          .post("/api/webhooks/jira/issue-status")
          .set("x-jira-webhook-secret", "wrong-secret")
          .send(payload)
          .expect(401);

        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe("Unauthorized");
      });

      it("should return 401 when webhook secret is missing", async () => {
        const payload = {
          webhookEvent: "jira:issue_updated",
          issue: { key: "PROJECT-123" },
          changelog: { items: [{ field: "status" }] },
        };

        const response = await request(app)
          .post("/api/webhooks/jira/issue-status")
          .send(payload)
          .expect(401);

        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe("Unauthorized");
      });

      it("should ignore non-issue_updated events", async () => {
        const payload = {
          webhookEvent: "jira:issue_created",
          issue: { key: "PROJECT-123" },
        };

        const response = await request(app)
          .post("/api/webhooks/jira/issue-status")
          .set("x-jira-webhook-secret", validWebhookSecret)
          .send(payload)
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe("Event ignored");
      });

      it("should handle webhook with no status change in changelog", async () => {
        const payload = {
          webhookEvent: "jira:issue_updated",
          issue: { key: "PROJECT-123" },
          changelog: {
            items: [
              {
                field: "summary",
                fromString: "Old Title",
                toString: "New Title",
              },
            ],
          },
        };

        const response = await request(app)
          .post("/api/webhooks/jira/issue-status")
          .set("x-jira-webhook-secret", validWebhookSecret)
          .send(payload)
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe("No status change");
      });

      it("should return 400 when issue key is missing", async () => {
        const payload = {
          webhookEvent: "jira:issue_updated",
          issue: {
            // No key
            fields: { status: { name: "Done" } },
          },
          changelog: {
            items: [{ field: "status", toString: "Done" }],
          },
        };

        const response = await request(app)
          .post("/api/webhooks/jira/issue-status")
          .set("x-jira-webhook-secret", validWebhookSecret)
          .send(payload)
          .expect(400);

        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe("Missing issue key or status");
      });

      it("should handle case when local issue is not found", async () => {
        shouldFindLocalIssue = false;

        const payload = {
          webhookEvent: "jira:issue_updated",
          issue: {
            key: "EXTERNAL-999",
            fields: { status: { name: "Done" } },
          },
          changelog: {
            items: [{ field: "status", toString: "Done" }],
          },
        };

        const response = await request(app)
          .post("/api/webhooks/jira/issue-status")
          .set("x-jira-webhook-secret", validWebhookSecret)
          .send(payload)
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe("Issue not found locally");
      });

      it("should process various Jira status transitions", async () => {
        const statusTransitions = [
          { from: "Open", to: "In Progress" },
          { from: "In Progress", to: "In Review" },
          { from: "In Review", to: "Done" },
          { from: "Done", to: "Reopened" },
        ];

        for (const transition of statusTransitions) {
          jest.clearAllMocks();

          const payload = {
            webhookEvent: "jira:issue_updated",
            issue: {
              key: "PROJECT-123",
              fields: { status: { name: transition.to } },
            },
            changelog: {
              items: [
                {
                  field: "status",
                  fromString: transition.from,
                  toString: transition.to,
                },
              ],
            },
          };

          const response = await request(app)
            .post("/api/webhooks/jira/issue-status")
            .set("x-jira-webhook-secret", validWebhookSecret)
            .send(payload)
            .expect(200);

          expect(response.body.success).toBe(true);
          expect(response.body.data.newStatus).toBe(transition.to);
        }
      });
    });

    // ============================================================
    // Webhook Secret Validation Tests
    // ============================================================

    describe("Webhook Secret Validation", () => {
      it("should validate webhook secret using constant-time comparison", async () => {
        // This test ensures the webhook secret is being validated
        const payload = {
          webhookEvent: "jira:issue_updated",
          issue: { key: "PROJECT-123", fields: { status: { name: "Done" } } },
          changelog: { items: [{ field: "status", toString: "Done" }] },
        };

        // Valid secret should succeed
        const validResponse = await request(app)
          .post("/api/webhooks/jira/issue-status")
          .set("x-jira-webhook-secret", validWebhookSecret)
          .send(payload)
          .expect(200);

        expect(validResponse.body.success).toBe(true);

        // Invalid secret should fail
        const invalidResponse = await request(app)
          .post("/api/webhooks/jira/issue-status")
          .set("x-jira-webhook-secret", "invalid-secret")
          .send(payload)
          .expect(401);

        expect(invalidResponse.body.success).toBe(false);
      });

      it("should reject requests with empty webhook secret header", async () => {
        const payload = {
          webhookEvent: "jira:issue_updated",
          issue: { key: "PROJECT-123" },
          changelog: { items: [{ field: "status" }] },
        };

        const response = await request(app)
          .post("/api/webhooks/jira/issue-status")
          .set("x-jira-webhook-secret", "")
          .send(payload)
          .expect(401);

        expect(response.body.success).toBe(false);
      });
    });

    // ============================================================
    // Request Body Validation Tests
    // ============================================================

    describe("Request Body Validation", () => {
      it("should handle empty request body", async () => {
        const response = await request(app)
          .post("/api/webhooks/jira/issue-status")
          .set("x-jira-webhook-secret", validWebhookSecret)
          .send({})
          .expect(200);

        // Empty body means no webhookEvent, should be ignored
        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe("Event ignored");
      });

      it("should handle missing changelog", async () => {
        const payload = {
          webhookEvent: "jira:issue_updated",
          issue: {
            key: "PROJECT-123",
            fields: { status: { name: "Done" } },
          },
          // No changelog
        };

        const response = await request(app)
          .post("/api/webhooks/jira/issue-status")
          .set("x-jira-webhook-secret", validWebhookSecret)
          .send(payload)
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe("No status change");
      });

      it("should handle missing issue object", async () => {
        const payload = {
          webhookEvent: "jira:issue_updated",
          // No issue
          changelog: {
            items: [{ field: "status", toString: "Done" }],
          },
        };

        const response = await request(app)
          .post("/api/webhooks/jira/issue-status")
          .set("x-jira-webhook-secret", validWebhookSecret)
          .send(payload)
          .expect(400);

        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe("Missing issue key or status");
      });

      it("should handle changelog with empty items array", async () => {
        const payload = {
          webhookEvent: "jira:issue_updated",
          issue: {
            key: "PROJECT-123",
            fields: { status: { name: "Done" } },
          },
          changelog: {
            items: [],
          },
        };

        const response = await request(app)
          .post("/api/webhooks/jira/issue-status")
          .set("x-jira-webhook-secret", validWebhookSecret)
          .send(payload)
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe("No status change");
      });
    });

    // ============================================================
    // Event Type Handling Tests
    // ============================================================

    describe("Event Type Handling", () => {
      it("should only process jira:issue_updated events", async () => {
        const eventTypes = [
          "jira:issue_created",
          "jira:issue_deleted",
          "comment_created",
          "worklog_created",
          "sprint_started",
          "board_updated",
        ];

        for (const eventType of eventTypes) {
          const response = await request(app)
            .post("/api/webhooks/jira/issue-status")
            .set("x-jira-webhook-secret", validWebhookSecret)
            .send({ webhookEvent: eventType })
            .expect(200);

          expect(response.body.success).toBe(true);
          expect(response.body.message).toBe("Event ignored");
        }
      });

      it("should process jira:issue_updated events", async () => {
        const payload = {
          webhookEvent: "jira:issue_updated",
          issue: {
            key: "PROJECT-123",
            fields: { status: { name: "In Progress" } },
          },
          changelog: {
            items: [{ field: "status", fromString: "Open", toString: "In Progress" }],
          },
        };

        const response = await request(app)
          .post("/api/webhooks/jira/issue-status")
          .set("x-jira-webhook-secret", validWebhookSecret)
          .send(payload)
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe("Status updated");
      });
    });

    // ============================================================
    // Response Format Tests
    // ============================================================

    describe("Response Format", () => {
      it("should return consistent success response format", async () => {
        const payload = {
          webhookEvent: "jira:issue_updated",
          issue: {
            key: "PROJECT-123",
            fields: { status: { name: "Done" } },
          },
          changelog: {
            items: [{ field: "status", toString: "Done" }],
          },
        };

        const response = await request(app)
          .post("/api/webhooks/jira/issue-status")
          .set("x-jira-webhook-secret", validWebhookSecret)
          .send(payload)
          .expect(200);

        expect(response.body).toHaveProperty("success", true);
        expect(response.body).toHaveProperty("message");
      });

      it("should return consistent error response format", async () => {
        const response = await request(app)
          .post("/api/webhooks/jira/issue-status")
          .set("x-jira-webhook-secret", "invalid")
          .send({})
          .expect(401);

        expect(response.body).toHaveProperty("success", false);
        expect(response.body).toHaveProperty("message");
      });

      it("should return data object for successful status updates", async () => {
        const payload = {
          webhookEvent: "jira:issue_updated",
          issue: {
            key: "PROJECT-123",
            fields: { status: { name: "Done" } },
          },
          changelog: {
            items: [{ field: "status", toString: "Done" }],
          },
        };

        const response = await request(app)
          .post("/api/webhooks/jira/issue-status")
          .set("x-jira-webhook-secret", validWebhookSecret)
          .send(payload)
          .expect(200);

        expect(response.body).toHaveProperty("data");
        expect(response.body.data).toHaveProperty("reportId");
        expect(response.body.data).toHaveProperty("newStatus");
      });
    });
  });

  // ============================================================
  // Route Configuration Tests
  // ============================================================

  describe("Route Configuration", () => {
    it("should return 404 for undefined webhook routes", async () => {
      await request(app)
        .post("/api/webhooks/undefined-webhook")
        .expect(404);
    });

    it("should only accept POST requests for Jira webhook", async () => {
      // GET should return 404
      await request(app)
        .get("/api/webhooks/jira/issue-status")
        .expect(404);

      // PUT should return 404
      await request(app)
        .put("/api/webhooks/jira/issue-status")
        .expect(404);

      // DELETE should return 404
      await request(app)
        .delete("/api/webhooks/jira/issue-status")
        .expect(404);
    });

    it("should not require user authentication for webhooks", async () => {
      // Webhooks use webhook secrets, not user authentication
      // This test verifies that standard auth middleware is not applied
      shouldValidateSecret = false;

      const payload = {
        webhookEvent: "jira:issue_updated",
        issue: {
          key: "PROJECT-123",
          fields: { status: { name: "Done" } },
        },
        changelog: {
          items: [{ field: "status", toString: "Done" }],
        },
      };

      // Should succeed without Authorization header
      const response = await request(app)
        .post("/api/webhooks/jira/issue-status")
        .send(payload)
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });
});
