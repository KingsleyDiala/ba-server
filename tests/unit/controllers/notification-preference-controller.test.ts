import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock notification preference service
jest.unstable_mockModule("../../../src/services/notification-preference-service.js", () => ({
  __esModule: true,
  getNotificationPreference: jest.fn(),
  updateNotificationPreference: jest.fn(),
}));

// Mock translation helper
jest.unstable_mockModule("../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({
    general: {
      dataSaved: () => "Data saved successfully",
    },
    error: {
      auth: {
        authenticationRequired: () => "Authentication required",
      },
    },
  })),
}));

// Import mocked services
const notificationPreferenceService = (await import(
  "../../../src/services/notification-preference-service.js"
)) as any;

// Import controller functions
const { getNotificationPreferences, updateNotificationPreferences } = await import(
  "../../../src/controllers/notification-preference-controller.js"
);

describe("Notification Preference Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  const mockPreference = {
    id: "pref-1",
    account_id: "account-1",
    push_enabled: true,
    email_enabled: true,
    sms_enabled: false,
    inapp_enabled: true,
    push_upcoming_lessons: true,
    push_lesson_confirmations: true,
    push_schedule_changes: true,
    push_platform_updates: false,
    email_upcoming_lessons: true,
    email_lesson_confirmations: true,
    email_schedule_changes: true,
    email_platform_updates: false,
    sms_upcoming_lessons: false,
    sms_lesson_confirmations: false,
    sms_schedule_changes: false,
    sms_platform_updates: false,
    inapp_upcoming_lessons: true,
    inapp_lesson_confirmations: true,
    inapp_schedule_changes: true,
    inapp_platform_updates: true,
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      headers: {
        "accept-language": "en",
      },
      account: { id: "account-1", email: "user@example.com" },
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("getNotificationPreferences", () => {
    it("should get notification preferences successfully", async () => {
      notificationPreferenceService.getNotificationPreference.mockResolvedValue(mockPreference);

      await getNotificationPreferences(mockReq, mockRes, mockNext);

      expect(notificationPreferenceService.getNotificationPreference).toHaveBeenCalledWith("account-1");
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: {
          pushEnabled: true,
          emailEnabled: true,
          smsEnabled: false,
          inappEnabled: true,
          push: {
            upcomingLessons: true,
            lessonConfirmations: true,
            scheduleChanges: true,
            platformUpdates: false,
          },
          email: {
            upcomingLessons: true,
            lessonConfirmations: true,
            scheduleChanges: true,
            platformUpdates: false,
          },
          sms: {
            upcomingLessons: false,
            lessonConfirmations: false,
            scheduleChanges: false,
            platformUpdates: false,
          },
          inapp: {
            upcomingLessons: true,
            lessonConfirmations: true,
            scheduleChanges: true,
            platformUpdates: true,
          },
        },
      });
    });

    it("should return 401 when account is missing", async () => {
      mockReq.account = undefined;

      await getNotificationPreferences(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "Authentication required",
      });
      expect(notificationPreferenceService.getNotificationPreference).not.toHaveBeenCalled();
    });

    it("should return 401 when account id is missing", async () => {
      mockReq.account = { email: "user@example.com" };

      await getNotificationPreferences(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "Authentication required",
      });
    });
  });

  describe("updateNotificationPreferences", () => {
    it("should update preferences with nested structure (camelCase)", async () => {
      mockReq.body = {
        pushEnabled: false,
        push: {
          upcomingLessons: false,
          lessonConfirmations: true,
        },
      };

      const updatedPreference = {
        ...mockPreference,
        push_enabled: false,
        push_upcoming_lessons: false,
      };

      notificationPreferenceService.updateNotificationPreference.mockResolvedValue(updatedPreference);

      await updateNotificationPreferences(mockReq, mockRes, mockNext);

      expect(notificationPreferenceService.updateNotificationPreference).toHaveBeenCalledWith(
        "account-1",
        {
          push_enabled: false,
          push_upcoming_lessons: false,
          push_lesson_confirmations: true,
        }
      );
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Data saved successfully",
        data: expect.objectContaining({
          pushEnabled: false,
        }),
      });
    });

    it("should update preferences with flat snake_case structure", async () => {
      mockReq.body = {
        push_enabled: true,
        push_upcoming_lessons: false,
        email_schedule_changes: false,
      };

      notificationPreferenceService.updateNotificationPreference.mockResolvedValue(mockPreference);

      await updateNotificationPreferences(mockReq, mockRes, mockNext);

      expect(notificationPreferenceService.updateNotificationPreference).toHaveBeenCalledWith(
        "account-1",
        {
          push_enabled: true,
          push_upcoming_lessons: false,
          email_schedule_changes: false,
        }
      );
    });

    it("should handle master toggle updates", async () => {
      mockReq.body = {
        pushEnabled: false,
        emailEnabled: false,
        smsEnabled: true,
        inappEnabled: true,
      };

      const updatedPreference = {
        ...mockPreference,
        push_enabled: false,
        email_enabled: false,
        sms_enabled: true,
        inapp_enabled: true,
      };

      notificationPreferenceService.updateNotificationPreference.mockResolvedValue(updatedPreference);

      await updateNotificationPreferences(mockReq, mockRes, mockNext);

      expect(notificationPreferenceService.updateNotificationPreference).toHaveBeenCalledWith(
        "account-1",
        {
          push_enabled: false,
          email_enabled: false,
          sms_enabled: true,
          inapp_enabled: true,
        }
      );
    });

    it("should update all email preferences", async () => {
      mockReq.body = {
        email: {
          upcomingLessons: false,
          lessonConfirmations: false,
          scheduleChanges: false,
          platformUpdates: true,
        },
      };

      notificationPreferenceService.updateNotificationPreference.mockResolvedValue(mockPreference);

      await updateNotificationPreferences(mockReq, mockRes, mockNext);

      expect(notificationPreferenceService.updateNotificationPreference).toHaveBeenCalledWith(
        "account-1",
        {
          email_upcoming_lessons: false,
          email_lesson_confirmations: false,
          email_schedule_changes: false,
          email_platform_updates: true,
        }
      );
    });

    it("should update all SMS preferences", async () => {
      mockReq.body = {
        sms: {
          upcomingLessons: true,
          lessonConfirmations: true,
          scheduleChanges: true,
          platformUpdates: true,
        },
      };

      notificationPreferenceService.updateNotificationPreference.mockResolvedValue(mockPreference);

      await updateNotificationPreferences(mockReq, mockRes, mockNext);

      expect(notificationPreferenceService.updateNotificationPreference).toHaveBeenCalledWith(
        "account-1",
        {
          sms_upcoming_lessons: true,
          sms_lesson_confirmations: true,
          sms_schedule_changes: true,
          sms_platform_updates: true,
        }
      );
    });

    it("should update all in-app preferences", async () => {
      mockReq.body = {
        inapp: {
          upcomingLessons: false,
          lessonConfirmations: false,
          scheduleChanges: false,
          platformUpdates: false,
        },
      };

      notificationPreferenceService.updateNotificationPreference.mockResolvedValue(mockPreference);

      await updateNotificationPreferences(mockReq, mockRes, mockNext);

      expect(notificationPreferenceService.updateNotificationPreference).toHaveBeenCalledWith(
        "account-1",
        {
          inapp_upcoming_lessons: false,
          inapp_lesson_confirmations: false,
          inapp_schedule_changes: false,
          inapp_platform_updates: false,
        }
      );
    });

    it("should return 401 when account is missing", async () => {
      mockReq.account = undefined;
      mockReq.body = { pushEnabled: false };

      await updateNotificationPreferences(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "Authentication required",
      });
      expect(notificationPreferenceService.updateNotificationPreference).not.toHaveBeenCalled();
    });

    it("should handle empty request body", async () => {
      mockReq.body = {};

      notificationPreferenceService.updateNotificationPreference.mockResolvedValue(mockPreference);

      await updateNotificationPreferences(mockReq, mockRes, mockNext);

      expect(notificationPreferenceService.updateNotificationPreference).toHaveBeenCalledWith(
        "account-1",
        {}
      );
    });

    it("should handle mixed nested and flat structure", async () => {
      mockReq.body = {
        pushEnabled: true,
        push: {
          upcomingLessons: true,
        },
        email_lesson_confirmations: false,
        sms: {
          scheduleChanges: true,
        },
      };

      notificationPreferenceService.updateNotificationPreference.mockResolvedValue(mockPreference);

      await updateNotificationPreferences(mockReq, mockRes, mockNext);

      expect(notificationPreferenceService.updateNotificationPreference).toHaveBeenCalledWith(
        "account-1",
        {
          push_enabled: true,
          push_upcoming_lessons: true,
          email_lesson_confirmations: false,
          sms_schedule_changes: true,
        }
      );
    });

    it("should prefer flat snake_case values when both formats provided", async () => {
      mockReq.body = {
        push_enabled: false, // This should take precedence
        pushEnabled: true,
      };

      notificationPreferenceService.updateNotificationPreference.mockResolvedValue(mockPreference);

      await updateNotificationPreferences(mockReq, mockRes, mockNext);

      // The snake_case value should be applied after camelCase due to order
      expect(notificationPreferenceService.updateNotificationPreference).toHaveBeenCalledWith(
        "account-1",
        {
          push_enabled: false,
        }
      );
    });
  });
});
