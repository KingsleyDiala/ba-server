import { jest, describe, it, expect, beforeEach } from "@jest/globals";

// Mock notification-preference-service
const mockIsNotificationEnabledForChannel = jest.fn();

jest.unstable_mockModule("../../../src/services/notification-preference-service.js", () => ({
  __esModule: true,
  isNotificationEnabledForChannel: mockIsNotificationEnabledForChannel,
}));

// Mock push-notification-service
const mockSendPushNotification = jest.fn();

jest.unstable_mockModule("../../../src/services/push-notification-service.js", () => ({
  __esModule: true,
  sendPushNotification: mockSendPushNotification,
}));

// Mock web-push-service (browser VAPID push)
const mockSendWebPushNotification = jest.fn();

jest.unstable_mockModule("../../../src/services/web-push-service.js", () => ({
  __esModule: true,
  sendWebPushNotification: mockSendWebPushNotification,
  sendWebPushToAccount: jest.fn().mockResolvedValue({ success: false, accountId: "test", sentCount: 0 }),
  getVapidPublicKey: jest.fn().mockReturnValue(null),
  initVapid: jest.fn(),
}));

// Mock logger
jest.unstable_mockModule("../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

// Import after mocks
const { dispatch, dispatchBulk, shouldSendEmail, getAvailableEvents } = await import(
  "../../../src/services/notification-dispatcher.js"
);

const {
  isTransactionalEvent,
  getPreferenceKey,
  getDefaultChannels,
  NOTIFICATION_EVENTS,
} = await import("../../../src/types/notification-events.js");

describe("Notification Dispatcher Service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Default: preferences are enabled
    mockIsNotificationEnabledForChannel.mockResolvedValue(true);
    // Default: mobile push succeeds
    mockSendPushNotification.mockResolvedValue({
      success: true,
      accountId: "test-account",
      ticketId: "ticket-123",
    });
    // Default: web push succeeds (no VAPID in tests, but mock returns success)
    mockSendWebPushNotification.mockResolvedValue({
      success: true,
      accountId: "test-account",
      sentCount: 1,
    });
  });

  describe("Notification Events Types", () => {
    describe("isTransactionalEvent", () => {
      it("should return true for INVOICE_SENT", () => {
        expect(isTransactionalEvent("INVOICE_SENT")).toBe(true);
      });

      it("should return true for CREDIT_NOTE_SENT", () => {
        expect(isTransactionalEvent("CREDIT_NOTE_SENT")).toBe(true);
      });

      it("should return true for INVOICE_VOIDED", () => {
        expect(isTransactionalEvent("INVOICE_VOIDED")).toBe(true);
      });

      it("should return true for PASSWORD_RESET", () => {
        expect(isTransactionalEvent("PASSWORD_RESET")).toBe(true);
      });

      it("should return true for EMAIL_VERIFICATION", () => {
        expect(isTransactionalEvent("EMAIL_VERIFICATION")).toBe(true);
      });

      it("should return false for BOOKING_APPROVED", () => {
        expect(isTransactionalEvent("BOOKING_APPROVED")).toBe(false);
      });

      it("should return false for LESSON_REMINDER", () => {
        expect(isTransactionalEvent("LESSON_REMINDER")).toBe(false);
      });

      it("should return false for PAYMENT_REMINDER", () => {
        expect(isTransactionalEvent("PAYMENT_REMINDER")).toBe(false);
      });
    });

    describe("getPreferenceKey", () => {
      it("should return null for transactional events", () => {
        expect(getPreferenceKey("INVOICE_SENT")).toBeNull();
        expect(getPreferenceKey("PASSWORD_RESET")).toBeNull();
      });

      it("should return lesson_confirmations for booking events", () => {
        expect(getPreferenceKey("BOOKING_APPROVED")).toBe("lesson_confirmations");
        expect(getPreferenceKey("BOOKING_REJECTED")).toBe("lesson_confirmations");
        expect(getPreferenceKey("LESSON_OFFER")).toBe("lesson_confirmations");
      });

      it("should return schedule_changes for schedule events", () => {
        expect(getPreferenceKey("LESSON_CANCELLED")).toBe("schedule_changes");
        expect(getPreferenceKey("RESCHEDULE_REQUEST")).toBe("schedule_changes");
      });

      it("should return upcoming_lessons for reminder events", () => {
        expect(getPreferenceKey("LESSON_REMINDER")).toBe("upcoming_lessons");
      });

      it("should return platform_updates for announcement events", () => {
        expect(getPreferenceKey("PLATFORM_UPDATE")).toBe("platform_updates");
        expect(getPreferenceKey("SYSTEM_ANNOUNCEMENT")).toBe("platform_updates");
      });
    });

    describe("getDefaultChannels", () => {
      it("should return email only for transactional invoice events", () => {
        expect(getDefaultChannels("INVOICE_SENT")).toEqual(["email"]);
        expect(getDefaultChannels("CREDIT_NOTE_SENT")).toEqual(["email"]);
      });

      it("should return push and email for booking approved", () => {
        expect(getDefaultChannels("BOOKING_APPROVED")).toEqual(["push", "email"]);
      });

      it("should return push only for lesson reminder", () => {
        expect(getDefaultChannels("LESSON_REMINDER")).toEqual(["push"]);
      });
    });
  });

  describe("dispatch", () => {
    describe("Transactional Events (bypass preferences)", () => {
      it("should bypass preference checks for INVOICE_SENT", async () => {
        const result = await dispatch({
          event: "INVOICE_SENT",
          recipientAccountId: "account-123",
          data: {
            title: "Invoice Sent",
            body: "Your invoice is ready",
          },
        });

        // Should not check preferences for transactional events
        expect(mockIsNotificationEnabledForChannel).not.toHaveBeenCalled();
        expect(result.bypassedPreferences).toBe(true);
      });

      it("should bypass preference checks for PASSWORD_RESET", async () => {
        const result = await dispatch({
          event: "PASSWORD_RESET",
          recipientAccountId: "account-123",
          data: {
            title: "Password Reset",
            body: "Reset your password",
          },
        });

        expect(mockIsNotificationEnabledForChannel).not.toHaveBeenCalled();
        expect(result.bypassedPreferences).toBe(true);
      });
    });

    describe("Non-Transactional Events (check preferences)", () => {
      it("should check preferences for BOOKING_APPROVED", async () => {
        mockIsNotificationEnabledForChannel.mockResolvedValue(true);

        await dispatch({
          event: "BOOKING_APPROVED",
          recipientAccountId: "account-123",
          data: {
            title: "Booking Approved",
            body: "Your booking has been approved",
          },
        });

        // Should check preferences for non-transactional events
        expect(mockIsNotificationEnabledForChannel).toHaveBeenCalled();
      });

      it("should skip push channel if preference is disabled", async () => {
        mockIsNotificationEnabledForChannel.mockResolvedValue(false);

        const result = await dispatch({
          event: "BOOKING_APPROVED",
          recipientAccountId: "account-123",
          data: {
            title: "Booking Approved",
            body: "Your booking has been approved",
          },
          channels: ["push"],
        });

        expect(result.channels.push?.sent).toBe(false);
        expect(result.channels.push?.skipped).toBe(true);
        expect(result.channels.push?.skipReason).toBe("preference_disabled");
        expect(mockSendPushNotification).not.toHaveBeenCalled();
      });

      it("should send push notification if preference is enabled", async () => {
        mockIsNotificationEnabledForChannel.mockResolvedValue(true);
        mockSendPushNotification.mockResolvedValue({
          success: true,
          accountId: "account-123",
          ticketId: "ticket-456",
        });

        const result = await dispatch({
          event: "BOOKING_APPROVED",
          recipientAccountId: "account-123",
          data: {
            title: "Booking Approved",
            body: "Your booking has been approved",
          },
          channels: ["push"],
        });

        expect(result.channels.push?.sent).toBe(true);
        expect(mockSendPushNotification).toHaveBeenCalledWith(
          "account-123",
          expect.objectContaining({
            title: "Booking Approved",
            body: "Your booking has been approved",
          })
        );
      });
    });

    describe("Force Bypass Preferences", () => {
      it("should bypass preferences when forceBypassPreferences is true", async () => {
        const result = await dispatch({
          event: "PAYMENT_REMINDER",
          recipientAccountId: "account-123",
          data: {
            title: "Payment Reminder",
            body: "Please pay your invoice",
          },
          forceBypassPreferences: true,
        });

        expect(mockIsNotificationEnabledForChannel).not.toHaveBeenCalled();
        expect(result.bypassedPreferences).toBe(true);
      });
    });

    describe("Channel Routing", () => {
      it("should use default channels if none specified", async () => {
        mockIsNotificationEnabledForChannel.mockResolvedValue(true);

        const result = await dispatch({
          event: "LESSON_REMINDER",
          recipientAccountId: "account-123",
          data: {
            title: "Lesson Reminder",
            body: "Your lesson is tomorrow",
          },
        });

        // LESSON_REMINDER defaults to ["push"]
        expect(result.channels.push).toBeDefined();
        expect(result.channels.email).toBeUndefined();
      });

      it("should use custom channels when specified", async () => {
        mockIsNotificationEnabledForChannel.mockResolvedValue(true);

        const result = await dispatch({
          event: "BOOKING_APPROVED",
          recipientAccountId: "account-123",
          data: {
            title: "Booking Approved",
            body: "Your booking has been approved",
          },
          channels: ["push", "sms"],
        });

        expect(result.channels.push).toBeDefined();
        expect(result.channels.sms).toBeDefined();
        expect(result.channels.email).toBeUndefined();
      });
    });

    describe("Result Tracking", () => {
      it("should return success true if any channel succeeds", async () => {
        mockIsNotificationEnabledForChannel.mockResolvedValue(true);
        mockSendPushNotification.mockResolvedValue({
          success: true,
          accountId: "account-123",
          ticketId: "ticket-789",
        });

        const result = await dispatch({
          event: "BOOKING_APPROVED",
          recipientAccountId: "account-123",
          data: { title: "Test", body: "Test" },
          channels: ["push"],
        });

        expect(result.success).toBe(true);
      });

      it("should return success false if all channels fail", async () => {
        mockIsNotificationEnabledForChannel.mockResolvedValue(true);
        mockSendPushNotification.mockResolvedValue({
          success: false,
          accountId: "account-123",
          error: "No push token",
        });
        // Both mobile and web must fail for overall push to fail
        mockSendWebPushNotification.mockResolvedValue({
          success: false,
          accountId: "account-123",
          sentCount: 0,
        });

        const result = await dispatch({
          event: "BOOKING_APPROVED",
          recipientAccountId: "account-123",
          data: { title: "Test", body: "Test" },
          channels: ["push"],
        });

        expect(result.success).toBe(false);
        expect(result.channels.push?.error).toBe("mobile: No push token");
      });

      it("should include event and recipient in result", async () => {
        const result = await dispatch({
          event: "LESSON_CANCELLED",
          recipientAccountId: "account-456",
          data: { title: "Test", body: "Test" },
          channels: ["push"],
        });

        expect(result.event).toBe("LESSON_CANCELLED");
        expect(result.recipientAccountId).toBe("account-456");
      });
    });

    describe("Error Handling", () => {
      it("should throw error for unknown event type", async () => {
        await expect(
          dispatch({
            event: "UNKNOWN_EVENT" as any,
            recipientAccountId: "account-123",
            data: { title: "Test", body: "Test" },
          })
        ).rejects.toThrow("Unknown notification event: UNKNOWN_EVENT");
      });

      it("should handle push notification errors gracefully", async () => {
        mockIsNotificationEnabledForChannel.mockResolvedValue(true);
        mockSendPushNotification.mockRejectedValue(new Error("Network error"));
        mockSendWebPushNotification.mockRejectedValueOnce(new Error("Web push failed"));

        const result = await dispatch({
          event: "BOOKING_APPROVED",
          recipientAccountId: "account-123",
          data: { title: "Test", body: "Test" },
          channels: ["push"],
        });

        expect(result.channels.push?.sent).toBe(false);
        expect(result.channels.push?.error).toContain("mobile: Network error");
      });
    });
  });

  describe("dispatchBulk", () => {
    it("should dispatch to multiple recipients", async () => {
      mockIsNotificationEnabledForChannel.mockResolvedValue(true);
      mockSendPushNotification.mockResolvedValue({
        success: true,
        accountId: "test",
        ticketId: "ticket",
      });

      const results = await dispatchBulk(
        "BOOKING_APPROVED",
        ["account-1", "account-2", "account-3"],
        { title: "Test", body: "Test notification" },
        { channels: ["push"] }
      );

      expect(results).toHaveLength(3);
      expect(mockSendPushNotification).toHaveBeenCalledTimes(3);
    });

    it("should return results for each recipient", async () => {
      mockIsNotificationEnabledForChannel.mockResolvedValue(true);
      mockSendPushNotification
        .mockResolvedValueOnce({ success: true, accountId: "account-1" })
        .mockResolvedValueOnce({ success: false, accountId: "account-2", error: "Failed" });
      // Web push must also fail for account-2 so the overall push channel fails
      mockSendWebPushNotification
        .mockResolvedValueOnce({ success: true, accountId: "account-1", sentCount: 1 })
        .mockResolvedValueOnce({ success: false, accountId: "account-2", sentCount: 0 });

      const results = await dispatchBulk(
        "LESSON_REMINDER",
        ["account-1", "account-2"],
        { title: "Reminder", body: "Lesson tomorrow" }
      );

      expect(results[0].recipientAccountId).toBe("account-1");
      expect(results[0].success).toBe(true);
      expect(results[1].recipientAccountId).toBe("account-2");
      expect(results[1].success).toBe(false);
    });
  });

  describe("shouldSendEmail", () => {
    it("should return true for transactional events (always send)", async () => {
      // Transactional events bypass preference checks
      const result = await shouldSendEmail("account-123", "INVOICE_SENT");

      expect(result).toBe(true);
      expect(mockIsNotificationEnabledForChannel).not.toHaveBeenCalled();
    });

    it("should check preferences for non-transactional events", async () => {
      mockIsNotificationEnabledForChannel.mockResolvedValue(true);

      const result = await shouldSendEmail("account-123", "PAYMENT_REMINDER");

      expect(result).toBe(true);
      expect(mockIsNotificationEnabledForChannel).toHaveBeenCalledWith(
        "account-123",
        "schedule_changes", // PAYMENT_REMINDER maps to schedule_changes
        "email"
      );
    });

    it("should return false if email preference is disabled", async () => {
      mockIsNotificationEnabledForChannel.mockResolvedValue(false);

      const result = await shouldSendEmail("account-123", "PAYMENT_REMINDER");

      expect(result).toBe(false);
    });
  });

  describe("getAvailableEvents", () => {
    it("should return all notification event types", () => {
      const events = getAvailableEvents();

      expect(events).toContain("INVOICE_SENT");
      expect(events).toContain("BOOKING_APPROVED");
      expect(events).toContain("LESSON_REMINDER");
      expect(events).toContain("PASSWORD_RESET");
      expect(events.length).toBeGreaterThan(10);
    });
  });

  describe("Event Category Coverage", () => {
    it("should have at least one transactional event", () => {
      const transactionalEvents = Object.entries(NOTIFICATION_EVENTS)
        .filter(([_, config]) => config.category === "transactional")
        .map(([key]) => key);

      expect(transactionalEvents.length).toBeGreaterThan(0);
      expect(transactionalEvents).toContain("INVOICE_SENT");
    });

    it("should have booking events", () => {
      const bookingEvents = Object.entries(NOTIFICATION_EVENTS)
        .filter(([_, config]) => config.category === "booking")
        .map(([key]) => key);

      expect(bookingEvents).toContain("BOOKING_APPROVED");
      expect(bookingEvents).toContain("BOOKING_REJECTED");
    });

    it("should have schedule events", () => {
      const scheduleEvents = Object.entries(NOTIFICATION_EVENTS)
        .filter(([_, config]) => config.category === "schedule")
        .map(([key]) => key);

      expect(scheduleEvents).toContain("LESSON_CANCELLED");
      expect(scheduleEvents).toContain("RESCHEDULE_REQUEST");
    });

    it("should have reminder events", () => {
      const reminderEvents = Object.entries(NOTIFICATION_EVENTS)
        .filter(([_, config]) => config.category === "reminder")
        .map(([key]) => key);

      expect(reminderEvents).toContain("LESSON_REMINDER");
      expect(reminderEvents).toContain("PAYMENT_REMINDER");
    });

    it("should have announcement events", () => {
      const announcementEvents = Object.entries(NOTIFICATION_EVENTS)
        .filter(([_, config]) => config.category === "announcement")
        .map(([key]) => key);

      expect(announcementEvents).toContain("PLATFORM_UPDATE");
    });
  });

  describe("Channel Handlers - Additional Branch Tests", () => {
    describe("Email Channel", () => {
      it("should skip email channel with not_implemented reason", async () => {
        mockIsNotificationEnabledForChannel.mockResolvedValue(true);

        const result = await dispatch({
          event: "BOOKING_APPROVED",
          recipientAccountId: "account-123",
          data: { title: "Test", body: "Test" },
          channels: ["email"],
        });

        expect(result.channels.email?.skipped).toBe(true);
        expect(result.channels.email?.skipReason).toBe("not_implemented");
        expect(result.channels.email?.sent).toBe(false);
      });
    });

    describe("SMS Channel", () => {
      it("should skip SMS channel with not_implemented reason", async () => {
        mockIsNotificationEnabledForChannel.mockResolvedValue(true);

        const result = await dispatch({
          event: "BOOKING_APPROVED",
          recipientAccountId: "account-123",
          data: { title: "Test", body: "Test" },
          channels: ["sms"],
        });

        expect(result.channels.sms?.skipped).toBe(true);
        expect(result.channels.sms?.skipReason).toBe("not_implemented");
        expect(result.channels.sms?.sent).toBe(false);
      });
    });

    describe("In-App Channel", () => {
      it("should skip in-app channel with not_implemented reason", async () => {
        mockIsNotificationEnabledForChannel.mockResolvedValue(true);

        const result = await dispatch({
          event: "BOOKING_APPROVED",
          recipientAccountId: "account-123",
          data: { title: "Test", body: "Test" },
          channels: ["inapp"],
        });

        expect(result.channels.inapp?.skipped).toBe(true);
        expect(result.channels.inapp?.skipReason).toBe("not_implemented");
        expect(result.channels.inapp?.sent).toBe(false);
      });

      it("should always allow in-app channel (no preference check)", async () => {
        // Even if preference check fails for other channels,
        // in-app should still be processed (though currently returns not_implemented)
        mockIsNotificationEnabledForChannel.mockResolvedValue(false);

        const result = await dispatch({
          event: "BOOKING_APPROVED",
          recipientAccountId: "account-123",
          data: { title: "Test", body: "Test" },
          channels: ["inapp"],
        });

        // In-app channel should NOT check preferences
        // The preference check should not be called for inapp channel
        expect(result.channels.inapp?.skipped).toBe(true);
        expect(result.channels.inapp?.skipReason).toBe("not_implemented");
      });
    });

    describe("Unknown Channel", () => {
      it("should handle unknown channel with no_handler reason", async () => {
        mockIsNotificationEnabledForChannel.mockResolvedValue(true);

        const result = await dispatch({
          event: "BOOKING_APPROVED",
          recipientAccountId: "account-123",
          data: { title: "Test", body: "Test" },
          channels: ["unknown_channel" as any],
        });

        expect(result.channels["unknown_channel" as any]?.skipped).toBe(true);
        expect(result.channels["unknown_channel" as any]?.skipReason).toBe("no_handler");
        expect(result.channels["unknown_channel" as any]?.sent).toBe(false);
      });
    });
  });

  describe("Push Notification Data Transformation", () => {
    it("should transform notification data correctly for push", async () => {
      mockIsNotificationEnabledForChannel.mockResolvedValue(true);
      mockSendPushNotification.mockResolvedValue({
        success: true,
        accountId: "account-123",
        ticketId: "ticket-123",
      });

      await dispatch({
        event: "BOOKING_APPROVED",
        recipientAccountId: "account-123",
        data: {
          title: "Booking Approved",
          body: "Your booking has been approved",
          entityType: "BOOKING",
          entityId: "booking-456",
          screen: "bookings",
        },
        channels: ["push"],
      });

      expect(mockSendPushNotification).toHaveBeenCalledWith(
        "account-123",
        expect.objectContaining({
          title: "Booking Approved",
          body: "Your booking has been approved",
          data: expect.objectContaining({
            type: "booking_approved",
            entityType: "BOOKING",
            entityId: "booking-456",
            screen: "bookings",
          }),
        })
      );
    });

    it("should use empty strings for missing title/body", async () => {
      mockIsNotificationEnabledForChannel.mockResolvedValue(true);
      mockSendPushNotification.mockResolvedValue({
        success: true,
        accountId: "account-123",
        ticketId: "ticket-123",
      });

      await dispatch({
        event: "BOOKING_APPROVED",
        recipientAccountId: "account-123",
        data: {}, // No title or body
        channels: ["push"],
      });

      expect(mockSendPushNotification).toHaveBeenCalledWith(
        "account-123",
        expect.objectContaining({
          title: "",
          body: "",
        })
      );
    });
  });

  describe("dispatchBulk - Additional Tests", () => {
    it("should pass forceBypassPreferences option to all dispatches", async () => {
      mockIsNotificationEnabledForChannel.mockResolvedValue(true);
      mockSendPushNotification.mockResolvedValue({
        success: true,
        accountId: "test",
        ticketId: "ticket",
      });

      const results = await dispatchBulk(
        "PAYMENT_REMINDER",
        ["account-1", "account-2"],
        { title: "Reminder", body: "Please pay" },
        { forceBypassPreferences: true }
      );

      // Both results should have bypassedPreferences = true
      expect(results[0].bypassedPreferences).toBe(true);
      expect(results[1].bypassedPreferences).toBe(true);

      // Preferences should not have been checked
      expect(mockIsNotificationEnabledForChannel).not.toHaveBeenCalled();
    });

    it("should use default channels when not specified in options", async () => {
      mockIsNotificationEnabledForChannel.mockResolvedValue(true);
      mockSendPushNotification.mockResolvedValue({
        success: true,
        accountId: "test",
        ticketId: "ticket",
      });

      const results = await dispatchBulk(
        "LESSON_REMINDER",
        ["account-1"],
        { title: "Reminder", body: "Lesson soon" }
        // No options - should use default channels
      );

      // LESSON_REMINDER defaults to ["push"]
      expect(results[0].channels.push).toBeDefined();
      expect(results[0].channels.email).toBeUndefined();
    });
  });

  describe("Push Notification Error Handling", () => {
    it("should handle non-Error objects thrown by push service", async () => {
      mockIsNotificationEnabledForChannel.mockResolvedValue(true);
      mockSendPushNotification.mockRejectedValue("String error");
      mockSendWebPushNotification.mockRejectedValueOnce("Web push error");

      const result = await dispatch({
        event: "BOOKING_APPROVED",
        recipientAccountId: "account-123",
        data: { title: "Test", body: "Test" },
        channels: ["push"],
      });

      expect(result.channels.push?.sent).toBe(false);
      expect(result.channels.push?.error).toContain("mobile: Unknown error");
    });

    it("should include error message from push notification failure", async () => {
      mockIsNotificationEnabledForChannel.mockResolvedValue(true);
      mockSendPushNotification.mockResolvedValue({
        success: false,
        accountId: "account-123",
        error: "No push token registered",
      });
      mockSendWebPushNotification.mockResolvedValueOnce({
        success: false,
        accountId: "account-123",
        sentCount: 0,
      });

      const result = await dispatch({
        event: "BOOKING_APPROVED",
        recipientAccountId: "account-123",
        data: { title: "Test", body: "Test" },
        channels: ["push"],
      });

      expect(result.channels.push?.sent).toBe(false);
      expect(result.channels.push?.error).toBe("mobile: No push token registered");
    });
  });

  describe("Preference Key Handling", () => {
    it("should allow notification when no preference key is defined for event", async () => {
      // Mock an event that would have no preference key
      mockIsNotificationEnabledForChannel.mockResolvedValue(true);
      mockSendPushNotification.mockResolvedValue({
        success: true,
        accountId: "account-123",
        ticketId: "ticket-123",
      });

      // Use a transactional event which has null preference key
      const result = await dispatch({
        event: "PASSWORD_RESET",
        recipientAccountId: "account-123",
        data: { title: "Reset", body: "Password reset" },
        channels: ["push"],
      });

      // Should succeed without checking preferences
      expect(result.channels.push?.sent).toBe(true);
      expect(mockIsNotificationEnabledForChannel).not.toHaveBeenCalled();
    });
  });
});
