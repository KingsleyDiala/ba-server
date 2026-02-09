import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock env
jest.unstable_mockModule("../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    RESEND_API_KEY: "test-api-key",
    RESEND_FROM_EMAIL: "test@example.com",
  },
}));

// Mock Resend
const mockResendSend = jest.fn();

jest.unstable_mockModule("resend", () => ({
  __esModule: true,
  Resend: jest.fn().mockImplementation(() => ({
    emails: {
      send: mockResendSend,
    },
  })),
}));

// Mock job-utils
const mockScheduleJob = jest.fn();
const mockExecuteJob = jest.fn();
const mockStopJob = jest.fn();
const mockGetJobStatus = jest.fn();
const mockCreateManualTrigger = jest.fn();

jest.unstable_mockModule("../../../src/jobs/job-utils.js", () => ({
  __esModule: true,
  DEFAULT_TIMEZONE: "Europe/Berlin",
  scheduleJob: mockScheduleJob,
  executeJob: mockExecuteJob,
  stopJob: mockStopJob,
  getJobStatus: mockGetJobStatus,
  createManualTrigger: mockCreateManualTrigger.mockImplementation((config, fn) => async () => {
    return fn();
  }),
}));

// Mock lesson rating service
const mockGetWeeklyLowRatingsDigestService = jest.fn();

jest.unstable_mockModule("../../../src/services/db/fahrschule/lessonRatingService.js", () => ({
  __esModule: true,
  getWeeklyLowRatingsDigestService: mockGetWeeklyLowRatingsDigestService,
}));

// Mock prisma
const mockAccountFindMany = jest.fn();

jest.unstable_mockModule("../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    account: {
      findMany: mockAccountFindMany,
    },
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

// Mock date-fns
jest.unstable_mockModule("date-fns", () => ({
  __esModule: true,
  format: jest.fn(() => "1. Januar 2024"),
}));

jest.unstable_mockModule("date-fns/locale", () => ({
  __esModule: true,
  de: {},
}));

describe("Lesson Rating Digest Job", () => {
  let lessonRatingDigestJob: typeof import("../../../src/jobs/lesson-rating-digest.js");

  beforeAll(async () => {
    lessonRatingDigestJob = await import("../../../src/jobs/lesson-rating-digest.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("startLessonRatingDigestJob", () => {
    it("should schedule the weekly job", () => {
      mockScheduleJob.mockReturnValue({ stop: jest.fn() });

      lessonRatingDigestJob.startLessonRatingDigestJob();

      expect(mockScheduleJob).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "lesson-rating-digest",
          schedule: "0 8 * * 1", // Every Monday at 8:00 AM
          timezone: "Europe/Berlin",
        }),
        expect.any(Function)
      );
    });
  });

  describe("stopLessonRatingDigestJob", () => {
    it("should stop the job", () => {
      lessonRatingDigestJob.stopLessonRatingDigestJob();

      expect(mockStopJob).toHaveBeenCalledWith("lesson-rating-digest");
    });
  });

  describe("getLessonRatingDigestJobStatus", () => {
    it("should return job status", () => {
      mockGetJobStatus.mockReturnValue({
        isRunning: true,
        nextRun: "Monday at 8:00 AM",
      });

      const status = lessonRatingDigestJob.getLessonRatingDigestJobStatus();

      expect(mockGetJobStatus).toHaveBeenCalled();
      expect(status).toEqual({
        isRunning: true,
        nextRun: "Monday at 8:00 AM",
      });
    });
  });

  describe("executeLessonRatingDigest", () => {
    it("should process digest with no admin accounts", async () => {
      mockAccountFindMany.mockResolvedValue([]);

      const result = await lessonRatingDigestJob.executeLessonRatingDigest();

      expect(result.skipped_reason).toBe("No active admin accounts");
      expect(result.emails_sent).toBe(0);
    });

    it("should process digest with low ratings", async () => {
      mockAccountFindMany.mockResolvedValue([
        { email: "admin@example.com" },
      ]);

      mockGetWeeklyLowRatingsDigestService.mockResolvedValue([
        {
          instructor_name: "Test Instructor",
          low_ratings: [
            {
              rating: 2,
              feedback: "Needs improvement",
              lesson_date: new Date(),
              student_name: "Test Student",
            },
          ],
        },
      ]);

      mockResendSend.mockResolvedValue({ data: { id: "msg-123" }, error: null });

      const result = await lessonRatingDigestJob.executeLessonRatingDigest();

      expect(result.total_low_ratings).toBe(1);
      expect(result.instructors_with_issues).toBe(1);
      expect(result.emails_sent).toBe(1);
    });

    it("should handle no low ratings", async () => {
      mockAccountFindMany.mockResolvedValue([
        { email: "admin@example.com" },
      ]);

      mockGetWeeklyLowRatingsDigestService.mockResolvedValue([]);

      mockResendSend.mockResolvedValue({ data: { id: "msg-123" }, error: null });

      const result = await lessonRatingDigestJob.executeLessonRatingDigest();

      expect(result.total_low_ratings).toBe(0);
      expect(result.instructors_with_issues).toBe(0);
    });

    it("should handle email send failure gracefully", async () => {
      mockAccountFindMany.mockResolvedValue([
        { email: "admin@example.com" },
      ]);

      mockGetWeeklyLowRatingsDigestService.mockResolvedValue([]);

      mockResendSend.mockResolvedValue({ data: null, error: { message: "Email failed" } });

      const result = await lessonRatingDigestJob.executeLessonRatingDigest();

      // Should continue without throwing
      expect(result.emails_sent).toBe(0);
    });
  });

  describe("triggerLessonRatingDigestJob", () => {
    it("should be a function that can be called", () => {
      expect(typeof lessonRatingDigestJob.triggerLessonRatingDigestJob).toBe("function");
    });
  });
});
