import { jest, describe, it, expect, beforeEach } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  notificationPreference: {
    findUnique: jest.fn(),
    upsert: jest.fn(),
    deleteMany: jest.fn(),
  },
};

jest.unstable_mockModule("../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock logger
jest.unstable_mockModule("../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

// Import after mocks
const {
  getNotificationPreference,
  updateNotificationPreference,
  isNotificationEnabled,
  isNotificationEnabledForChannel,
  getDefaultPreferences,
  deleteNotificationPreference,
  NOTIFICATION_TYPE_TO_PREFERENCE,
} = await import("../../../src/services/notification-preference-service.js");

// Helper to create a complete mock preference object
function createMockPreference(overrides: Partial<{
  id: string;
  account_id: string;
  push_enabled: boolean;
  email_enabled: boolean;
  sms_enabled: boolean;
  push_upcoming_lessons: boolean;
  push_lesson_confirmations: boolean;
  push_schedule_changes: boolean;
  push_platform_updates: boolean;
  email_upcoming_lessons: boolean;
  email_lesson_confirmations: boolean;
  email_schedule_changes: boolean;
  email_platform_updates: boolean;
  sms_upcoming_lessons: boolean;
  sms_lesson_confirmations: boolean;
  sms_schedule_changes: boolean;
  sms_platform_updates: boolean;
}> = {}) {
  return {
    id: "pref-1",
    account_id: "account-1",
    push_enabled: true,
    email_enabled: true,
    sms_enabled: false,
    push_upcoming_lessons: true,
    push_lesson_confirmations: true,
    push_schedule_changes: true,
    push_platform_updates: true,
    email_upcoming_lessons: true,
    email_lesson_confirmations: true,
    email_schedule_changes: true,
    email_platform_updates: true,
    sms_upcoming_lessons: false,
    sms_lesson_confirmations: false,
    sms_schedule_changes: false,
    sms_platform_updates: false,
    created_at: new Date(),
    updated_at: new Date(),
    ...overrides,
  };
}

describe("Notification Preference Service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getNotificationPreference", () => {
    it("should return existing preferences if found", async () => {
      const mockPreference = createMockPreference({
        push_upcoming_lessons: false,
        email_platform_updates: false,
      });

      mockPrisma.notificationPreference.findUnique.mockResolvedValue(mockPreference);

      const result = await getNotificationPreference("account-1");

      expect(mockPrisma.notificationPreference.findUnique).toHaveBeenCalledWith({
        where: { account_id: "account-1" },
      });
      expect(result).toEqual(mockPreference);
    });

    it("should return default preferences if not found", async () => {
      mockPrisma.notificationPreference.findUnique.mockResolvedValue(null);

      const result = await getNotificationPreference("account-1");

      expect(result.account_id).toBe("account-1");
      expect(result.id).toBe(""); // Empty ID for defaults

      // Master toggles
      expect(result.push_enabled).toBe(true);
      expect(result.email_enabled).toBe(true);
      expect(result.sms_enabled).toBe(false);

      // Push preferences (all true by default)
      expect(result.push_upcoming_lessons).toBe(true);
      expect(result.push_lesson_confirmations).toBe(true);
      expect(result.push_schedule_changes).toBe(true);
      expect(result.push_platform_updates).toBe(true);

      // Email preferences (all true by default)
      expect(result.email_upcoming_lessons).toBe(true);
      expect(result.email_lesson_confirmations).toBe(true);
      expect(result.email_schedule_changes).toBe(true);
      expect(result.email_platform_updates).toBe(true);

      // SMS preferences (all false by default)
      expect(result.sms_upcoming_lessons).toBe(false);
      expect(result.sms_lesson_confirmations).toBe(false);
      expect(result.sms_schedule_changes).toBe(false);
      expect(result.sms_platform_updates).toBe(false);
    });
  });

  describe("updateNotificationPreference", () => {
    it("should update a single preference", async () => {
      const mockUpdatedPreference = createMockPreference({
        push_enabled: false,
      });

      mockPrisma.notificationPreference.upsert.mockResolvedValue(mockUpdatedPreference);

      const result = await updateNotificationPreference("account-1", {
        push_enabled: false,
      });

      expect(mockPrisma.notificationPreference.upsert).toHaveBeenCalledWith({
        where: { account_id: "account-1" },
        update: expect.objectContaining({
          push_enabled: false,
        }),
        create: expect.objectContaining({
          account_id: "account-1",
          push_enabled: false,
        }),
      });
      expect(result.push_enabled).toBe(false);
    });

    it("should update email preferences", async () => {
      const mockUpdatedPreference = createMockPreference({
        email_upcoming_lessons: false,
        email_lesson_confirmations: false,
      });

      mockPrisma.notificationPreference.upsert.mockResolvedValue(mockUpdatedPreference);

      const result = await updateNotificationPreference("account-1", {
        email_upcoming_lessons: false,
        email_lesson_confirmations: false,
      });

      expect(mockPrisma.notificationPreference.upsert).toHaveBeenCalled();
      expect(result.email_upcoming_lessons).toBe(false);
      expect(result.email_lesson_confirmations).toBe(false);
    });

    it("should update SMS preferences", async () => {
      const mockUpdatedPreference = createMockPreference({
        sms_enabled: true,
        sms_lesson_confirmations: true,
      });

      mockPrisma.notificationPreference.upsert.mockResolvedValue(mockUpdatedPreference);

      const result = await updateNotificationPreference("account-1", {
        sms_enabled: true,
        sms_lesson_confirmations: true,
      });

      expect(result.sms_enabled).toBe(true);
      expect(result.sms_lesson_confirmations).toBe(true);
    });

    it("should update multiple channels at once", async () => {
      const mockUpdatedPreference = createMockPreference({
        push_upcoming_lessons: false,
        email_upcoming_lessons: false,
        sms_upcoming_lessons: true,
      });

      mockPrisma.notificationPreference.upsert.mockResolvedValue(mockUpdatedPreference);

      const result = await updateNotificationPreference("account-1", {
        push_upcoming_lessons: false,
        email_upcoming_lessons: false,
        sms_upcoming_lessons: true,
      });

      expect(result.push_upcoming_lessons).toBe(false);
      expect(result.email_upcoming_lessons).toBe(false);
      expect(result.sms_upcoming_lessons).toBe(true);
    });
  });

  describe("isNotificationEnabled (push)", () => {
    it("should return false if master toggle is disabled", async () => {
      mockPrisma.notificationPreference.findUnique.mockResolvedValue(
        createMockPreference({ push_enabled: false })
      );

      const result = await isNotificationEnabled("account-1", "booking_approved");

      expect(result).toBe(false);
    });

    it("should return false if specific preference is disabled", async () => {
      mockPrisma.notificationPreference.findUnique.mockResolvedValue(
        createMockPreference({ push_lesson_confirmations: false })
      );

      // booking_approved maps to lesson_confirmations
      const result = await isNotificationEnabled("account-1", "booking_approved");

      expect(result).toBe(false);
    });

    it("should return true if notification type is enabled", async () => {
      mockPrisma.notificationPreference.findUnique.mockResolvedValue(
        createMockPreference()
      );

      const result = await isNotificationEnabled("account-1", "lesson_reminder");

      expect(result).toBe(true);
    });

    it("should return true for unknown notification types (allow by default)", async () => {
      mockPrisma.notificationPreference.findUnique.mockResolvedValue(
        createMockPreference()
      );

      // Unknown type should be allowed
      const result = await isNotificationEnabled("account-1", "unknown_type");

      expect(result).toBe(true);
    });

    it("should use default preferences for new accounts", async () => {
      mockPrisma.notificationPreference.findUnique.mockResolvedValue(null);

      // Defaults have everything enabled
      const result = await isNotificationEnabled("new-account", "booking_approved");

      expect(result).toBe(true);
    });
  });

  describe("isNotificationEnabledForChannel", () => {
    it("should check push channel correctly", async () => {
      mockPrisma.notificationPreference.findUnique.mockResolvedValue(
        createMockPreference({ push_upcoming_lessons: false })
      );

      const result = await isNotificationEnabledForChannel(
        "account-1",
        "lesson_reminder",
        "push"
      );

      expect(result).toBe(false);
    });

    it("should check email channel correctly", async () => {
      mockPrisma.notificationPreference.findUnique.mockResolvedValue(
        createMockPreference({ email_lesson_confirmations: false })
      );

      const result = await isNotificationEnabledForChannel(
        "account-1",
        "booking_approved",
        "email"
      );

      expect(result).toBe(false);
    });

    it("should check SMS channel correctly", async () => {
      mockPrisma.notificationPreference.findUnique.mockResolvedValue(
        createMockPreference({ sms_enabled: true, sms_schedule_changes: true })
      );

      const result = await isNotificationEnabledForChannel(
        "account-1",
        "lesson_cancelled",
        "sms"
      );

      expect(result).toBe(true);
    });

    it("should return false if channel master toggle is off", async () => {
      mockPrisma.notificationPreference.findUnique.mockResolvedValue(
        createMockPreference({ email_enabled: false })
      );

      const result = await isNotificationEnabledForChannel(
        "account-1",
        "booking_approved",
        "email"
      );

      expect(result).toBe(false);
    });

    it("should allow unknown notification types", async () => {
      mockPrisma.notificationPreference.findUnique.mockResolvedValue(
        createMockPreference()
      );

      const result = await isNotificationEnabledForChannel(
        "account-1",
        "unknown_type",
        "push"
      );

      expect(result).toBe(true);
    });
  });

  describe("getDefaultPreferences", () => {
    it("should return push and email enabled by default", () => {
      const defaults = getDefaultPreferences();

      expect(defaults.push_enabled).toBe(true);
      expect(defaults.email_enabled).toBe(true);
      expect(defaults.sms_enabled).toBe(false);
    });

    it("should return all push preferences enabled by default", () => {
      const defaults = getDefaultPreferences();

      expect(defaults.push_upcoming_lessons).toBe(true);
      expect(defaults.push_lesson_confirmations).toBe(true);
      expect(defaults.push_schedule_changes).toBe(true);
      expect(defaults.push_platform_updates).toBe(true);
    });

    it("should return all email preferences enabled by default", () => {
      const defaults = getDefaultPreferences();

      expect(defaults.email_upcoming_lessons).toBe(true);
      expect(defaults.email_lesson_confirmations).toBe(true);
      expect(defaults.email_schedule_changes).toBe(true);
      expect(defaults.email_platform_updates).toBe(true);
    });

    it("should return all SMS preferences disabled by default", () => {
      const defaults = getDefaultPreferences();

      expect(defaults.sms_upcoming_lessons).toBe(false);
      expect(defaults.sms_lesson_confirmations).toBe(false);
      expect(defaults.sms_schedule_changes).toBe(false);
      expect(defaults.sms_platform_updates).toBe(false);
    });
  });

  describe("deleteNotificationPreference", () => {
    it("should delete preferences for an account", async () => {
      mockPrisma.notificationPreference.deleteMany.mockResolvedValue({ count: 1 });

      await deleteNotificationPreference("account-1");

      expect(mockPrisma.notificationPreference.deleteMany).toHaveBeenCalledWith({
        where: { account_id: "account-1" },
      });
    });
  });

  describe("NOTIFICATION_TYPE_TO_PREFERENCE mapping", () => {
    it("should map lesson_reminder to upcoming_lessons", () => {
      expect(NOTIFICATION_TYPE_TO_PREFERENCE["lesson_reminder"]).toBe("upcoming_lessons");
    });

    it("should map booking_approved to lesson_confirmations", () => {
      expect(NOTIFICATION_TYPE_TO_PREFERENCE["booking_approved"]).toBe("lesson_confirmations");
    });

    it("should map booking_rejected to lesson_confirmations", () => {
      expect(NOTIFICATION_TYPE_TO_PREFERENCE["booking_rejected"]).toBe("lesson_confirmations");
    });

    it("should map lesson_cancelled to schedule_changes", () => {
      expect(NOTIFICATION_TYPE_TO_PREFERENCE["lesson_cancelled"]).toBe("schedule_changes");
    });

    it("should map system_announcement to platform_updates", () => {
      expect(NOTIFICATION_TYPE_TO_PREFERENCE["system_announcement"]).toBe("platform_updates");
    });
  });
});
