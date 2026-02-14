import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";

// Mock environment utility to enable external services in tests
jest.unstable_mockModule("../../../src/utils/environment.js", () => ({
  __esModule: true,
  isExternalServicesEnabled: jest.fn(() => true),
  getEnvironment: jest.fn(() => "test"),
  isTestEnvironment: jest.fn(() => true),
  isProductionEnvironment: jest.fn(() => false),
  isProduction: jest.fn(() => false),
  isStaging: jest.fn(() => false),
  isDevelopment: jest.fn(() => false),
  isTest: jest.fn(() => true),
  isProductionOrStaging: jest.fn(() => false),
}));

// Mock the Expo SDK
const mockSendPushNotificationsAsync = jest.fn();
const mockChunkPushNotifications = jest.fn((messages: any[]) => [messages]);
const mockChunkPushNotificationReceiptIds = jest.fn((ids: any[]) => [ids]);
const mockGetPushNotificationReceiptsAsync = jest.fn();

jest.unstable_mockModule("expo-server-sdk", () => ({
  Expo: class MockExpo {
    sendPushNotificationsAsync = mockSendPushNotificationsAsync;
    chunkPushNotifications = mockChunkPushNotifications;
    chunkPushNotificationReceiptIds = mockChunkPushNotificationReceiptIds;
    getPushNotificationReceiptsAsync = mockGetPushNotificationReceiptsAsync;

    static isExpoPushToken(token: string): boolean {
      return typeof token === "string" && token.startsWith("ExponentPushToken[");
    }
  },
  default: class MockExpoDefault {
    sendPushNotificationsAsync = mockSendPushNotificationsAsync;
    chunkPushNotifications = mockChunkPushNotifications;
    chunkPushNotificationReceiptIds = mockChunkPushNotificationReceiptIds;
    getPushNotificationReceiptsAsync = mockGetPushNotificationReceiptsAsync;
  },
}));

// Mock the account service
const mockGetAccountsWithPushTokensService = jest.fn();
const mockDeactivatePushTokenService = jest.fn();
jest.unstable_mockModule("../../../src/services/db/auth/account-service.js", () => ({
  getAccountsWithPushTokensService: mockGetAccountsWithPushTokensService,
  deactivatePushTokenService: mockDeactivatePushTokenService,
}));

// Mock the notification preference service
const mockIsNotificationEnabled = jest.fn();
jest.unstable_mockModule("../../../src/services/notification-preference-service.js", () => ({
  isNotificationEnabled: mockIsNotificationEnabled,
}));

// Mock instructor push check
const mockIsInstructorPushEnabled = jest.fn();
jest.unstable_mockModule("../../../src/services/instructor-push-check.js", () => ({
  isInstructorPushEnabled: mockIsInstructorPushEnabled,
}));

describe("Push Notification Service", () => {
  // Save original NODE_ENV
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    jest.clearAllMocks();
    // Default: notifications are enabled
    mockIsNotificationEnabled.mockResolvedValue(true);
    // Default: instructor push is allowed
    mockIsInstructorPushEnabled.mockResolvedValue(true);
    // Set NODE_ENV to development to allow push notifications to execute
    process.env.NODE_ENV = "development";
  });

  afterEach(() => {
    // Restore original NODE_ENV
    process.env.NODE_ENV = originalNodeEnv;
  });

  describe("isValidExpoPushToken", () => {
    it("should return true for valid Expo push token", async () => {
      const { isValidExpoPushToken } = await import(
        "../../../src/services/push-notification-service.js"
      );

      expect(isValidExpoPushToken("ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]")).toBe(true);
    });

    it("should return false for null token", async () => {
      const { isValidExpoPushToken } = await import(
        "../../../src/services/push-notification-service.js"
      );

      expect(isValidExpoPushToken(null)).toBe(false);
    });

    it("should return false for undefined token", async () => {
      const { isValidExpoPushToken } = await import(
        "../../../src/services/push-notification-service.js"
      );

      expect(isValidExpoPushToken(undefined)).toBe(false);
    });

    it("should return false for invalid token format", async () => {
      const { isValidExpoPushToken } = await import(
        "../../../src/services/push-notification-service.js"
      );

      expect(isValidExpoPushToken("invalid-token")).toBe(false);
    });
  });

  describe("sendPushNotification (multi-device)", () => {
    it("should send notification successfully to single device", async () => {
      const { sendPushNotification } = await import(
        "../../../src/services/push-notification-service.js"
      );

      const mockAccountId = "account-123";
      const mockPushToken = "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]";

      // New multi-device format
      mockGetAccountsWithPushTokensService.mockResolvedValueOnce([
        {
          id: mockAccountId,
          tokens: [{ token: mockPushToken, platform: "ios" }],
        },
      ]);

      mockSendPushNotificationsAsync.mockResolvedValueOnce([{ status: "ok", id: "ticket-123" }]);

      const result = await sendPushNotification(mockAccountId, {
        title: "Test Title",
        body: "Test Body",
      });

      expect(result.success).toBe(true);
      expect(result.accountId).toBe(mockAccountId);
      expect(result.ticketId).toBe("ticket-123");
    });

    it("should send to all devices for an account (multi-device)", async () => {
      const { sendPushNotification } = await import(
        "../../../src/services/push-notification-service.js"
      );

      const mockAccountId = "account-123";

      // Account with multiple devices
      mockGetAccountsWithPushTokensService.mockResolvedValueOnce([
        {
          id: mockAccountId,
          tokens: [
            { token: "ExponentPushToken[device1]", platform: "ios" },
            { token: "ExponentPushToken[device2]", platform: "android" },
          ],
        },
      ]);

      mockSendPushNotificationsAsync.mockResolvedValueOnce([
        { status: "ok", id: "ticket-1" },
        { status: "ok", id: "ticket-2" },
      ]);

      const result = await sendPushNotification(mockAccountId, {
        title: "Test Title",
        body: "Test Body",
      });

      expect(result.success).toBe(true);
      expect(result.accountId).toBe(mockAccountId);
      // Should have sent to both devices
      expect(mockSendPushNotificationsAsync).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ to: "ExponentPushToken[device1]" }),
          expect.objectContaining({ to: "ExponentPushToken[device2]" }),
        ])
      );
    });

    it("should return error when account has no push token", async () => {
      const { sendPushNotification } = await import(
        "../../../src/services/push-notification-service.js"
      );

      mockGetAccountsWithPushTokensService.mockResolvedValueOnce([]);

      const result = await sendPushNotification("account-123", {
        title: "Test",
        body: "Test",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("No push token found for account");
    });

    it("should return error when account has empty tokens array", async () => {
      const { sendPushNotification } = await import(
        "../../../src/services/push-notification-service.js"
      );

      mockGetAccountsWithPushTokensService.mockResolvedValueOnce([
        { id: "account-123", tokens: [] },
      ]);

      const result = await sendPushNotification("account-123", {
        title: "Test",
        body: "Test",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("No push token found for account");
    });

    it("should return error for invalid push token format", async () => {
      const { sendPushNotification } = await import(
        "../../../src/services/push-notification-service.js"
      );

      mockGetAccountsWithPushTokensService.mockResolvedValueOnce([
        { id: "account-123", tokens: [{ token: "invalid-token", platform: "ios" }] },
      ]);

      const result = await sendPushNotification("account-123", {
        title: "Test",
        body: "Test",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Invalid push token format");
    });

    it("should handle Expo error response", async () => {
      const { sendPushNotification } = await import(
        "../../../src/services/push-notification-service.js"
      );

      mockGetAccountsWithPushTokensService.mockResolvedValueOnce([
        {
          id: "account-123",
          tokens: [{ token: "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]", platform: "ios" }],
        },
      ]);

      mockSendPushNotificationsAsync.mockResolvedValueOnce([
        { status: "error", message: "Device not registered" },
      ]);

      const result = await sendPushNotification("account-123", {
        title: "Test",
        body: "Test",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Device not registered");
    });

    it("should succeed if at least one device succeeds (multi-device)", async () => {
      const { sendPushNotification } = await import(
        "../../../src/services/push-notification-service.js"
      );

      const mockAccountId = "account-123";

      mockGetAccountsWithPushTokensService.mockResolvedValueOnce([
        {
          id: mockAccountId,
          tokens: [
            { token: "ExponentPushToken[device1]", platform: "ios" },
            { token: "ExponentPushToken[device2]", platform: "android" },
          ],
        },
      ]);

      // First device fails, second succeeds
      mockSendPushNotificationsAsync.mockResolvedValueOnce([
        { status: "error", message: "Device not registered" },
        { status: "ok", id: "ticket-2" },
      ]);

      const result = await sendPushNotification(mockAccountId, {
        title: "Test Title",
        body: "Test Body",
      });

      // Should still be success because one device succeeded
      expect(result.success).toBe(true);
      expect(result.ticketId).toBe("ticket-2");
    });

    it("should skip notification when disabled by user preference", async () => {
      const { sendPushNotification } = await import(
        "../../../src/services/push-notification-service.js"
      );

      // User has disabled notifications
      mockIsNotificationEnabled.mockResolvedValueOnce(false);

      const result = await sendPushNotification("account-123", {
        title: "Test",
        body: "Test",
        data: { type: "booking_approved" },
      });

      // Should return success (not an error) but with a skip message
      expect(result.success).toBe(true);
      expect(result.error).toBe("Notification disabled by user preference");
      // Should NOT call the push service
      expect(mockGetAccountsWithPushTokensService).not.toHaveBeenCalled();
      expect(mockSendPushNotificationsAsync).not.toHaveBeenCalled();
    });
  });

  describe("sendBulkPushNotifications (multi-device)", () => {
    it("should send notifications to multiple accounts", async () => {
      const { sendBulkPushNotifications } = await import(
        "../../../src/services/push-notification-service.js"
      );

      mockGetAccountsWithPushTokensService.mockResolvedValueOnce([
        { id: "account-1", tokens: [{ token: "ExponentPushToken[token1]", platform: "ios" }] },
        { id: "account-2", tokens: [{ token: "ExponentPushToken[token2]", platform: "android" }] },
      ]);

      mockSendPushNotificationsAsync.mockResolvedValueOnce([
        { status: "ok", id: "ticket-1" },
        { status: "ok", id: "ticket-2" },
      ]);

      const results = await sendBulkPushNotifications([
        { accountId: "account-1", data: { title: "Test 1", body: "Body 1" } },
        { accountId: "account-2", data: { title: "Test 2", body: "Body 2" } },
      ]);

      expect(results).toHaveLength(2);
      expect(results.every((r) => r.success)).toBe(true);
    });

    it("should return empty array for empty input", async () => {
      const { sendBulkPushNotifications } = await import(
        "../../../src/services/push-notification-service.js"
      );

      const results = await sendBulkPushNotifications([]);

      expect(results).toEqual([]);
    });

    it("should handle mixed success and failure", async () => {
      const { sendBulkPushNotifications } = await import(
        "../../../src/services/push-notification-service.js"
      );

      // Only first account has a valid token
      mockGetAccountsWithPushTokensService.mockResolvedValueOnce([
        { id: "account-1", tokens: [{ token: "ExponentPushToken[token1]", platform: "ios" }] },
        // account-2 not returned (no tokens)
      ]);

      mockSendPushNotificationsAsync.mockResolvedValueOnce([{ status: "ok", id: "ticket-1" }]);

      const results = await sendBulkPushNotifications([
        { accountId: "account-1", data: { title: "Test 1", body: "Body 1" } },
        { accountId: "account-2", data: { title: "Test 2", body: "Body 2" } },
      ]);

      expect(results).toHaveLength(2);

      // Find results by account ID since order may vary
      const account1Result = results.find((r) => r.accountId === "account-1");
      const account2Result = results.find((r) => r.accountId === "account-2");

      expect(account1Result?.success).toBe(true);
      expect(account2Result?.success).toBe(false);
      expect(account2Result?.error).toBe("No push token found");
    });

    it("should send to all devices for multi-device accounts", async () => {
      const { sendBulkPushNotifications } = await import(
        "../../../src/services/push-notification-service.js"
      );

      // Account 1 has 2 devices
      mockGetAccountsWithPushTokensService.mockResolvedValueOnce([
        {
          id: "account-1",
          tokens: [
            { token: "ExponentPushToken[device1a]", platform: "ios" },
            { token: "ExponentPushToken[device1b]", platform: "android" },
          ],
        },
        { id: "account-2", tokens: [{ token: "ExponentPushToken[device2]", platform: "ios" }] },
      ]);

      // 3 tickets total (2 for account-1, 1 for account-2)
      mockSendPushNotificationsAsync.mockResolvedValueOnce([
        { status: "ok", id: "ticket-1a" },
        { status: "ok", id: "ticket-1b" },
        { status: "ok", id: "ticket-2" },
      ]);

      const results = await sendBulkPushNotifications([
        { accountId: "account-1", data: { title: "Test 1", body: "Body 1" } },
        { accountId: "account-2", data: { title: "Test 2", body: "Body 2" } },
      ]);

      // Should return 2 results (one per account)
      expect(results).toHaveLength(2);
      expect(results.every((r) => r.success)).toBe(true);
    });

    it("should skip notifications for accounts with disabled preferences", async () => {
      const { sendBulkPushNotifications } = await import(
        "../../../src/services/push-notification-service.js"
      );

      // account-1 has notifications enabled, account-2 has them disabled
      mockIsNotificationEnabled
        .mockResolvedValueOnce(true) // account-1
        .mockResolvedValueOnce(false); // account-2

      // Only account-1 should have its tokens fetched
      mockGetAccountsWithPushTokensService.mockResolvedValueOnce([
        { id: "account-1", tokens: [{ token: "ExponentPushToken[token1]", platform: "ios" }] },
      ]);

      mockSendPushNotificationsAsync.mockResolvedValueOnce([{ status: "ok", id: "ticket-1" }]);

      const results = await sendBulkPushNotifications([
        { accountId: "account-1", data: { title: "Test 1", body: "Body 1" } },
        { accountId: "account-2", data: { title: "Test 2", body: "Body 2" } },
      ]);

      expect(results).toHaveLength(2);

      const account1Result = results.find((r) => r.accountId === "account-1");
      const account2Result = results.find((r) => r.accountId === "account-2");

      // account-1 should succeed
      expect(account1Result?.success).toBe(true);
      expect(account1Result?.ticketId).toBe("ticket-1");

      // account-2 should be skipped (still success, but with skip message)
      expect(account2Result?.success).toBe(true);
      expect(account2Result?.error).toBe("Notification disabled by user preference");
    });
  });

  describe("notificationTemplates", () => {
    it("should create booking approved template", async () => {
      const { notificationTemplates } = await import(
        "../../../src/services/push-notification-service.js"
      );

      const template = notificationTemplates.bookingApproved("Max Mustermann", "15.01.2025", "14:00");

      expect(template.title).toContain("Buchung bestätigt");
      expect(template.body).toContain("15.01.2025");
      expect(template.body).toContain("14:00");
      expect(template.data?.type).toBe("booking_approved");
    });

    it("should create booking rejected template", async () => {
      const { notificationTemplates } = await import(
        "../../../src/services/push-notification-service.js"
      );

      const template = notificationTemplates.bookingRejected("Hans Fahrlehrer", "15.01.2025");

      expect(template.title).toContain("abgelehnt");
      expect(template.body).toContain("Hans Fahrlehrer");
      expect(template.data?.type).toBe("booking_rejected");
    });

    it("should create new booking request template", async () => {
      const { notificationTemplates } = await import(
        "../../../src/services/push-notification-service.js"
      );

      const template = notificationTemplates.newBookingRequest("Max Mustermann", "15.01.2025", "14:00");

      expect(template.title).toContain("Neue Buchungsanfrage");
      expect(template.body).toContain("Max Mustermann");
      expect(template.data?.type).toBe("new_booking_request");
    });

    it("should create lesson reminder template with pickup location", async () => {
      const { notificationTemplates } = await import(
        "../../../src/services/push-notification-service.js"
      );

      const template = notificationTemplates.lessonReminder("15.01.2025", "14:00", "Hauptstraße 1");

      expect(template.title).toContain("Erinnerung");
      expect(template.body).toContain("Abholort: Hauptstraße 1");
      expect(template.data?.type).toBe("lesson_reminder");
    });

    it("should create lesson reminder template without pickup location", async () => {
      const { notificationTemplates } = await import(
        "../../../src/services/push-notification-service.js"
      );

      const template = notificationTemplates.lessonReminder("15.01.2025", "14:00");

      expect(template.body).not.toContain("Abholort");
      expect(template.body).toContain("14:00");
    });
  });
});
