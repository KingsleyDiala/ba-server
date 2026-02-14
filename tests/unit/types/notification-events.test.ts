import { describe, it, expect } from "@jest/globals";

import {
  NOTIFICATION_EVENTS,
  NotificationEventType,
  isTransactionalEvent,
  getPreferenceKey,
  getDefaultChannels,
  getEventConfig,
} from "../../../src/types/notification-events.js";

describe("Notification Events Types", () => {
  describe("NOTIFICATION_EVENTS", () => {
    it("should define all required transactional events", () => {
      const transactionalEvents = [
        "INVOICE_SENT",
        "CREDIT_NOTE_SENT",
        "INVOICE_VOIDED",
        "PASSWORD_RESET",
        "EMAIL_VERIFICATION",
        "ACCOUNT_CREATED",
      ];

      transactionalEvents.forEach((event) => {
        expect(NOTIFICATION_EVENTS).toHaveProperty(event);
        expect(NOTIFICATION_EVENTS[event as keyof typeof NOTIFICATION_EVENTS].category).toBe(
          "transactional"
        );
      });
    });

    it("should define all required booking events", () => {
      const bookingEvents = [
        "BOOKING_APPROVED",
        "BOOKING_REJECTED",
        "BOOKING_CANCELLED",
        "BOOKING_EXPIRED",
        "NEW_BOOKING_REQUEST",
        "LESSON_OFFER",
        "LESSON_OFFER_ACCEPTED",
        "LESSON_OFFER_DECLINED",
        "LESSON_OFFER_WITHDRAWN",
      ];

      bookingEvents.forEach((event) => {
        expect(NOTIFICATION_EVENTS).toHaveProperty(event);
        expect(NOTIFICATION_EVENTS[event as keyof typeof NOTIFICATION_EVENTS].category).toBe(
          "booking"
        );
      });
    });

    it("should define all required schedule events", () => {
      const scheduleEvents = [
        "LESSON_CANCELLED",
        "RESCHEDULE_REQUEST",
        "RESCHEDULE_APPROVED",
        "RESCHEDULE_REJECTED",
        "RESCHEDULE_WITHDRAWN",
        "RESCHEDULE_EXPIRED",
        "STUDENT_RESCHEDULE_REQUEST",
        "STUDENT_RESCHEDULE_APPROVED",
        "STUDENT_RESCHEDULE_REJECTED",
        "STUDENT_RESCHEDULE_WITHDRAWN",
      ];

      scheduleEvents.forEach((event) => {
        expect(NOTIFICATION_EVENTS).toHaveProperty(event);
        expect(NOTIFICATION_EVENTS[event as keyof typeof NOTIFICATION_EVENTS].category).toBe(
          "schedule"
        );
      });
    });

    it("should define all required reminder events", () => {
      const reminderEvents = ["LESSON_REMINDER", "PAYMENT_REMINDER", "FINAL_PAYMENT_NOTICE"];

      reminderEvents.forEach((event) => {
        expect(NOTIFICATION_EVENTS).toHaveProperty(event);
        expect(NOTIFICATION_EVENTS[event as keyof typeof NOTIFICATION_EVENTS].category).toBe(
          "reminder"
        );
      });
    });

    it("should define all required announcement events", () => {
      const announcementEvents = ["PLATFORM_UPDATE", "SYSTEM_ANNOUNCEMENT"];

      announcementEvents.forEach((event) => {
        expect(NOTIFICATION_EVENTS).toHaveProperty(event);
        expect(NOTIFICATION_EVENTS[event as keyof typeof NOTIFICATION_EVENTS].category).toBe(
          "announcement"
        );
      });
    });

    it("should have valid configuration for all events", () => {
      Object.entries(NOTIFICATION_EVENTS).forEach(([eventName, config]) => {
        // Should have a category
        expect(["transactional", "booking", "reminder", "schedule", "announcement"]).toContain(
          config.category
        );

        // Transactional events should have null preferenceKey
        if (config.category === "transactional") {
          expect(config.preferenceKey).toBeNull();
        } else {
          // Non-transactional should have a valid preference key
          expect([
            "upcoming_lessons",
            "lesson_confirmations",
            "schedule_changes",
            "platform_updates",
          ]).toContain(config.preferenceKey);
        }

        // Should have at least one default channel
        expect(config.defaultChannels.length).toBeGreaterThan(0);

        // Default channels should be valid
        config.defaultChannels.forEach((channel) => {
          expect(["push", "email", "sms", "inapp"]).toContain(channel);
        });

        // Should have a description
        expect(config.description).toBeDefined();
        expect(config.description.length).toBeGreaterThan(0);
      });
    });
  });

  describe("isTransactionalEvent", () => {
    it("should return true for all transactional events", () => {
      expect(isTransactionalEvent("INVOICE_SENT")).toBe(true);
      expect(isTransactionalEvent("CREDIT_NOTE_SENT")).toBe(true);
      expect(isTransactionalEvent("INVOICE_VOIDED")).toBe(true);
      expect(isTransactionalEvent("PASSWORD_RESET")).toBe(true);
      expect(isTransactionalEvent("EMAIL_VERIFICATION")).toBe(true);
      expect(isTransactionalEvent("ACCOUNT_CREATED")).toBe(true);
    });

    it("should return false for booking events", () => {
      expect(isTransactionalEvent("BOOKING_APPROVED")).toBe(false);
      expect(isTransactionalEvent("BOOKING_REJECTED")).toBe(false);
      expect(isTransactionalEvent("LESSON_OFFER")).toBe(false);
    });

    it("should return false for schedule events", () => {
      expect(isTransactionalEvent("LESSON_CANCELLED")).toBe(false);
      expect(isTransactionalEvent("RESCHEDULE_REQUEST")).toBe(false);
    });

    it("should return false for reminder events", () => {
      expect(isTransactionalEvent("LESSON_REMINDER")).toBe(false);
      expect(isTransactionalEvent("PAYMENT_REMINDER")).toBe(false);
    });

    it("should return false for announcement events", () => {
      expect(isTransactionalEvent("PLATFORM_UPDATE")).toBe(false);
      expect(isTransactionalEvent("SYSTEM_ANNOUNCEMENT")).toBe(false);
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

    it("should return upcoming_lessons for lesson reminders", () => {
      expect(getPreferenceKey("LESSON_REMINDER")).toBe("upcoming_lessons");
    });

    it("should return schedule_changes for payment reminders", () => {
      expect(getPreferenceKey("PAYMENT_REMINDER")).toBe("schedule_changes");
    });

    it("should return platform_updates for announcements", () => {
      expect(getPreferenceKey("PLATFORM_UPDATE")).toBe("platform_updates");
      expect(getPreferenceKey("SYSTEM_ANNOUNCEMENT")).toBe("platform_updates");
    });
  });

  describe("getDefaultChannels", () => {
    it("should return email only for invoice events", () => {
      expect(getDefaultChannels("INVOICE_SENT")).toEqual(["email"]);
      expect(getDefaultChannels("CREDIT_NOTE_SENT")).toEqual(["email"]);
      expect(getDefaultChannels("INVOICE_VOIDED")).toEqual(["email"]);
    });

    it("should return email only for password reset", () => {
      expect(getDefaultChannels("PASSWORD_RESET")).toEqual(["email"]);
    });

    it("should return push and email for booking approved", () => {
      const channels = getDefaultChannels("BOOKING_APPROVED");
      expect(channels).toContain("push");
      expect(channels).toContain("email");
    });

    it("should return push only for lesson reminders", () => {
      expect(getDefaultChannels("LESSON_REMINDER")).toEqual(["push"]);
    });

    it("should return email for payment reminders", () => {
      expect(getDefaultChannels("PAYMENT_REMINDER")).toEqual(["email"]);
    });

    it("should return a new array each time (immutable)", () => {
      const channels1 = getDefaultChannels("BOOKING_APPROVED");
      const channels2 = getDefaultChannels("BOOKING_APPROVED");

      expect(channels1).toEqual(channels2);
      expect(channels1).not.toBe(channels2); // Different array instances
    });
  });

  describe("getEventConfig", () => {
    it("should return complete config for INVOICE_SENT", () => {
      const config = getEventConfig("INVOICE_SENT");

      expect(config).toEqual({
        category: "transactional",
        preferenceKey: null,
        defaultChannels: ["email"],
        description: "Invoice sent to student",
      });
    });

    it("should return complete config for BOOKING_APPROVED", () => {
      const config = getEventConfig("BOOKING_APPROVED");

      expect(config.category).toBe("booking");
      expect(config.preferenceKey).toBe("lesson_confirmations");
      expect(config.defaultChannels).toContain("push");
      expect(config.description).toBeDefined();
    });

    it("should return complete config for LESSON_REMINDER", () => {
      const config = getEventConfig("LESSON_REMINDER");

      expect(config.category).toBe("reminder");
      expect(config.preferenceKey).toBe("upcoming_lessons");
      expect(config.defaultChannels).toEqual(["push"]);
    });
  });

  describe("Type Safety", () => {
    it("should enforce correct event types", () => {
      // This test verifies that the NotificationEventType correctly limits values
      const validEvent: NotificationEventType = "INVOICE_SENT";
      expect(NOTIFICATION_EVENTS[validEvent]).toBeDefined();
    });

    it("should have all events typed correctly", () => {
      // Verify the type constraint works
      const eventKeys = Object.keys(NOTIFICATION_EVENTS);
      eventKeys.forEach((key) => {
        expect(typeof key).toBe("string");
      });
    });
  });

  describe("Email Classification for Preference Checks", () => {
    // This documents which emails should check preferences vs always send
    const transactionalEmails = [
      "INVOICE_SENT",
      "CREDIT_NOTE_SENT",
      "INVOICE_VOIDED",
      "PASSWORD_RESET",
      "EMAIL_VERIFICATION",
      "ACCOUNT_CREATED",
    ] as const;

    const preferenceDependentEmails = [
      "BOOKING_APPROVED",
      "BOOKING_REJECTED",
      "LESSON_CANCELLED",
      "PAYMENT_REMINDER",
      "FINAL_PAYMENT_NOTICE",
      "PLATFORM_UPDATE",
    ] as const;

    it("transactional emails should always send (no preference check)", () => {
      transactionalEmails.forEach((event) => {
        expect(isTransactionalEvent(event)).toBe(true);
        expect(getPreferenceKey(event)).toBeNull();
      });
    });

    it("marketing/reminder emails should check preferences", () => {
      preferenceDependentEmails.forEach((event) => {
        expect(isTransactionalEvent(event)).toBe(false);
        expect(getPreferenceKey(event)).not.toBeNull();
      });
    });
  });
});
