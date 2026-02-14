import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock prisma
const mockTrainingCourse = {
  findMany: jest.fn(),
  update: jest.fn(),
};

jest.unstable_mockModule("@/prismaClient.js", () => ({
  __esModule: true,
  default: {
    trainingCourse: mockTrainingCourse,
  },
}));

// Mock session service
jest.unstable_mockModule("@/services/db/auth/session-service.js", () => ({
  __esModule: true,
  createAuditLogService: jest.fn(),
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
jest.unstable_mockModule("@/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  },
}));

describe("Course Status Update Job", () => {
  let courseStatusUpdateJob: typeof import("../../../src/jobs/course-status-update.js");
  let createAuditLogService: jest.Mock<any>;
  let cron: any;

  beforeAll(async () => {
    const sessionModule = await import("@/services/db/auth/session-service.js");
    createAuditLogService = sessionModule.createAuditLogService as jest.Mock<any>;

    cron = (await import("node-cron")).default;

    courseStatusUpdateJob = await import("../../../src/jobs/course-status-update.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("executeCourseStatusUpdate", () => {
    it("should update expired courses to completed status", async () => {
      const expiredCourses = [
        { id: "course-1", name: "Course 1", status: "IN_PROGRESS", end_date: new Date("2024-01-01") },
        { id: "course-2", name: "Course 2", status: "SCHEDULED", end_date: new Date("2024-01-15") },
      ];

      mockTrainingCourse.findMany.mockResolvedValue(expiredCourses);
      mockTrainingCourse.update.mockResolvedValue({});
      createAuditLogService.mockResolvedValue({});

      const result = await courseStatusUpdateJob.executeCourseStatusUpdate();

      expect(result.success).toBe(true);
      expect(result.updatedCount).toBe(2);
      expect(mockTrainingCourse.update).toHaveBeenCalledTimes(2);
      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "BULK_UPDATE",
          entity: "TrainingCourse",
        })
      );
    });

    it("should return success when no courses to update", async () => {
      mockTrainingCourse.findMany.mockResolvedValue([]);

      const result = await courseStatusUpdateJob.executeCourseStatusUpdate();

      expect(result.success).toBe(true);
      expect(result.updatedCount).toBe(0);
      expect(mockTrainingCourse.update).not.toHaveBeenCalled();
      expect(createAuditLogService).not.toHaveBeenCalled();
    });

    it("should handle database errors", async () => {
      mockTrainingCourse.findMany.mockRejectedValue(new Error("Database connection failed"));
      createAuditLogService.mockResolvedValue({});

      const result = await courseStatusUpdateJob.executeCourseStatusUpdate();

      expect(result.success).toBe(false);
      expect(result.updatedCount).toBe(0);
      expect(result.error).toBe("Database connection failed");
      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "ERROR",
          entity: "TrainingCourse",
        })
      );
    });

    it("should handle audit log creation failure gracefully", async () => {
      const expiredCourses = [
        { id: "course-1", name: "Course 1", status: "IN_PROGRESS", end_date: new Date("2024-01-01") },
      ];

      mockTrainingCourse.findMany.mockResolvedValue(expiredCourses);
      mockTrainingCourse.update.mockResolvedValue({});
      createAuditLogService.mockRejectedValue(new Error("Audit log failed"));

      const result = await courseStatusUpdateJob.executeCourseStatusUpdate();

      // Should still succeed even if audit log fails
      expect(result.success).toBe(true);
      expect(result.updatedCount).toBe(1);
    });
  });

  describe("startCourseStatusUpdateJob", () => {
    it("should schedule the cron job", () => {
      courseStatusUpdateJob.startCourseStatusUpdateJob();

      expect(cron.schedule).toHaveBeenCalledWith(
        "0 0 * * *", // Every day at midnight UTC
        expect.any(Function),
        expect.objectContaining({
          scheduled: true,
          timezone: "UTC",
          name: "course-status-update",
        })
      );
    });
  });

  describe("stopCourseStatusUpdateJob", () => {
    it("should stop the job if it exists", () => {
      const mockTask = { stop: jest.fn() };
      const mockTasks = new Map([["course-status-update", mockTask]]);
      cron.getTasks.mockReturnValue(mockTasks);

      courseStatusUpdateJob.stopCourseStatusUpdateJob();

      expect(mockTask.stop).toHaveBeenCalled();
    });

    it("should handle case when job does not exist", () => {
      cron.getTasks.mockReturnValue(new Map());

      expect(() => {
        courseStatusUpdateJob.stopCourseStatusUpdateJob();
      }).not.toThrow();
    });
  });

  describe("getCourseStatusUpdateJobStatus", () => {
    it("should return job status", () => {
      const status = courseStatusUpdateJob.getCourseStatusUpdateJobStatus();

      expect(status).toHaveProperty("isRunning");
    });
  });

  describe("triggerCourseStatusUpdate", () => {
    it("should return success result on manual trigger", async () => {
      mockTrainingCourse.findMany.mockResolvedValue([]);

      const result = await courseStatusUpdateJob.triggerCourseStatusUpdate();

      expect(result.success).toBe(true);
    });

    it("should return error result on failure", async () => {
      mockTrainingCourse.findMany.mockRejectedValue(new Error("Update failed"));
      createAuditLogService.mockResolvedValue({});

      const result = await courseStatusUpdateJob.triggerCourseStatusUpdate();

      expect(result.success).toBe(false);
      expect(result.error).toBe("Update failed");
    });
  });
});
