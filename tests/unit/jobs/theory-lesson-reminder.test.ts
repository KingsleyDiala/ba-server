/**
 * Theory Lesson Reminder Job Tests
 * Tests for pre-lesson and post-lesson push notification reminders
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock data
const mockLesson = {
  findMany: jest.fn(),
};

const mockAccount = {
  findFirst: jest.fn(),
  findMany: jest.fn(),
};

// Mock prisma
jest.unstable_mockModule("../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    lesson: mockLesson,
    account: mockAccount,
  },
}));

// Mock push notification service
const mockSendPushNotification = jest.fn();
const mockNotificationTemplates = {
  theoryLessonPreReminder: jest.fn((lessonId: string) => ({
    title: "Theorieunterricht startet bald",
    body: "Anwesenheitsliste öffnen!",
    data: { type: "theory_lesson_pre_reminder", lessonId },
  })),
  theoryLessonPostReminder: jest.fn((lessonId: string, count: number) => ({
    title: "Unterschriften ausstehend",
    body: `${count} Schüler haben noch nicht unterschrieben`,
    data: { type: "theory_lesson_post_reminder", lessonId },
  })),
};

jest.unstable_mockModule("../../../src/services/push-notification-service.js", () => ({
  __esModule: true,
  sendPushNotification: mockSendPushNotification,
  notificationTemplates: mockNotificationTemplates,
}));

// Mock node-cron
jest.unstable_mockModule("node-cron", () => ({
  __esModule: true,
  default: {
    schedule: jest.fn(() => ({
      stop: jest.fn(),
    })),
    getTasks: jest.fn(() => new Map()),
  },
}));

// Mock logger
jest.unstable_mockModule("../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  },
}));

describe("Theory Lesson Reminder Job", () => {
  let theoryLessonReminderJob: typeof import("../../../src/jobs/theory-lesson-reminder.js");

  beforeAll(async () => {
    theoryLessonReminderJob = await import("../../../src/jobs/theory-lesson-reminder.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("executeTheoryLessonReminderJob", () => {
    it("should send pre-lesson reminders for lessons starting within 30-35 minutes", async () => {
      // Arrange: a lesson starting in ~32 minutes
      const now = new Date();
      const lessonStart = new Date(now.getTime() + 32 * 60 * 1000);

      mockLesson.findMany
        // Pre-lesson query
        .mockResolvedValueOnce([
          {
            id: "lesson-1",
            start: lessonStart,
            instructor_id: "instructor-1",
          },
        ])
        // Post-lesson query
        .mockResolvedValueOnce([]);

      mockAccount.findMany.mockResolvedValue([{ id: "account-1", entity_id: "instructor-1" }]);
      mockSendPushNotification.mockResolvedValue({ success: true });

      // Act
      await theoryLessonReminderJob.executeTheoryLessonReminderJob();

      // Assert
      expect(mockSendPushNotification).toHaveBeenCalledTimes(1);
      expect(mockNotificationTemplates.theoryLessonPreReminder).toHaveBeenCalledWith("lesson-1");
      expect(mockSendPushNotification).toHaveBeenCalledWith(
        "account-1",
        expect.objectContaining({
          title: "Theorieunterricht startet bald",
        })
      );
    });

    it("should send post-lesson reminders for lessons with unsigned attendances", async () => {
      // Arrange: a lesson that ended ~30 minutes ago with 3 unsigned attendances
      mockLesson.findMany
        // Pre-lesson query
        .mockResolvedValueOnce([])
        // Post-lesson query
        .mockResolvedValueOnce([
          {
            id: "lesson-2",
            instructor_id: "instructor-2",
            attendances: [{ id: "att-1" }, { id: "att-2" }, { id: "att-3" }],
          },
        ]);

      mockAccount.findMany.mockResolvedValue([{ id: "account-2", entity_id: "instructor-2" }]);
      mockSendPushNotification.mockResolvedValue({ success: true });

      // Act
      await theoryLessonReminderJob.executeTheoryLessonReminderJob();

      // Assert
      expect(mockSendPushNotification).toHaveBeenCalledTimes(1);
      expect(mockNotificationTemplates.theoryLessonPostReminder).toHaveBeenCalledWith("lesson-2", 3);
    });

    it("should not send notifications when no matching lessons exist", async () => {
      // Arrange: no lessons in either window
      mockLesson.findMany.mockResolvedValue([]);

      // Act
      await theoryLessonReminderJob.executeTheoryLessonReminderJob();

      // Assert
      expect(mockSendPushNotification).not.toHaveBeenCalled();
    });

    it("should skip lessons without a valid instructor account", async () => {
      // Arrange
      mockLesson.findMany
        .mockResolvedValueOnce([
          {
            id: "lesson-no-account",
            start: new Date(),
            instructor_id: "deleted-instructor",
          },
        ])
        .mockResolvedValueOnce([]);

      mockAccount.findMany.mockResolvedValue([]);

      // Act
      await theoryLessonReminderJob.executeTheoryLessonReminderJob();

      // Assert
      expect(mockSendPushNotification).not.toHaveBeenCalled();
    });

    it("should not send duplicate notifications for the same lesson", async () => {
      // Arrange: same lesson found twice
      const lessonData = {
        id: "lesson-dedup",
        start: new Date(),
        instructor_id: "instructor-1",
      };

      mockAccount.findMany.mockResolvedValue([{ id: "account-1", entity_id: "instructor-1" }]);
      mockSendPushNotification.mockResolvedValue({ success: true });

      // First call
      mockLesson.findMany
        .mockResolvedValueOnce([lessonData])
        .mockResolvedValueOnce([]);

      await theoryLessonReminderJob.executeTheoryLessonReminderJob();
      expect(mockSendPushNotification).toHaveBeenCalledTimes(1);

      jest.clearAllMocks();

      // Second call — same lesson should be deduped
      mockLesson.findMany
        .mockResolvedValueOnce([lessonData])
        .mockResolvedValueOnce([]);

      await theoryLessonReminderJob.executeTheoryLessonReminderJob();
      expect(mockSendPushNotification).not.toHaveBeenCalled();
    });

    it("should handle push notification failure gracefully", async () => {
      // Arrange
      mockLesson.findMany
        .mockResolvedValueOnce([
          {
            id: "lesson-fail",
            start: new Date(),
            instructor_id: "instructor-1",
          },
        ])
        .mockResolvedValueOnce([]);

      mockAccount.findMany.mockResolvedValue([{ id: "account-1", entity_id: "instructor-1" }]);
      mockSendPushNotification.mockResolvedValue({ success: false, error: "Token expired" });

      // Act — should not throw
      await theoryLessonReminderJob.executeTheoryLessonReminderJob();

      // Assert — notification was attempted but not marked as sent
      expect(mockSendPushNotification).toHaveBeenCalledTimes(1);
    });

    it("should handle database errors gracefully", async () => {
      // Arrange
      mockLesson.findMany.mockRejectedValue(new Error("Connection failed"));

      // Act & Assert
      await expect(
        theoryLessonReminderJob.executeTheoryLessonReminderJob()
      ).rejects.toThrow("Connection failed");
    });
  });

  describe("startTheoryLessonReminderJob / stopTheoryLessonReminderJob", () => {
    it("should start the cron job", () => {
      theoryLessonReminderJob.startTheoryLessonReminderJob();

      expect(theoryLessonReminderJob.isTheoryLessonReminderJobRunning()).toBe(true);
    });

    it("should stop the cron job", () => {
      theoryLessonReminderJob.startTheoryLessonReminderJob();
      theoryLessonReminderJob.stopTheoryLessonReminderJob();

      expect(theoryLessonReminderJob.isTheoryLessonReminderJobRunning()).toBe(false);
    });
  });
});
