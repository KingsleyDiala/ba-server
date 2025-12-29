import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock the studentInstructorRequest service
jest.unstable_mockModule(
  "../../../src/services/db/fahrschule/studentInstructorRequest.js",
  () => ({
    __esModule: true,
    escalatePendingRequests: jest.fn(),
  })
);

// Mock the session service for audit logs
jest.unstable_mockModule("../../../src/services/db/auth/session-service.js", () => ({
  __esModule: true,
  createAuditLogService: jest.fn(),
}));

// Mock node-cron
jest.unstable_mockModule("node-cron", () => ({
  __esModule: true,
  default: {
    schedule: jest.fn(),
    getTasks: jest.fn(() => new Map()),
  },
}));

describe("Student Request Escalation Job", () => {
  let studentRequestEscalationJob: typeof import("../../../src/jobs/student-request-escalation.js");
  let escalatePendingRequests: jest.Mock<any>;
  let createAuditLogService: jest.Mock<any>;
  let cron: any;

  beforeAll(async () => {
    const studentRequestModule = await import(
      "../../../src/services/db/fahrschule/studentInstructorRequest.js"
    );
    escalatePendingRequests = studentRequestModule.escalatePendingRequests as jest.Mock<any>;

    const sessionModule = await import("../../../src/services/db/auth/session-service.js");
    createAuditLogService = sessionModule.createAuditLogService as jest.Mock<any>;

    cron = (await import("node-cron")).default;

    studentRequestEscalationJob = await import(
      "../../../src/jobs/student-request-escalation.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("executeStudentRequestEscalation", () => {
    it("should escalate pending requests successfully", async () => {
      escalatePendingRequests.mockResolvedValue(3);
      createAuditLogService.mockResolvedValue({});

      await studentRequestEscalationJob.executeStudentRequestEscalation();

      expect(escalatePendingRequests).toHaveBeenCalled();
      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "STUDENT_REQUEST_ESCALATION_SUCCESS",
          entity: "StudentInstructorRequest",
          new_values: expect.objectContaining({
            escalated_requests: 3,
          }),
        })
      );
    });

    it("should not create audit log when no requests escalated", async () => {
      escalatePendingRequests.mockResolvedValue(0);

      await studentRequestEscalationJob.executeStudentRequestEscalation();

      expect(escalatePendingRequests).toHaveBeenCalled();
      expect(createAuditLogService).not.toHaveBeenCalled();
    });

    it("should handle errors and create failure audit log", async () => {
      const error = new Error("Database connection failed");
      escalatePendingRequests.mockRejectedValue(error);
      createAuditLogService.mockResolvedValue({});

      await expect(
        studentRequestEscalationJob.executeStudentRequestEscalation()
      ).rejects.toThrow("Database connection failed");

      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "STUDENT_REQUEST_ESCALATION_FAILED",
          entity: "StudentInstructorRequest",
          new_values: expect.objectContaining({
            error_message: "Database connection failed",
          }),
        })
      );
    });
  });

  describe("startStudentRequestEscalationJob", () => {
    it("should schedule the cron job", () => {
      studentRequestEscalationJob.startStudentRequestEscalationJob();

      expect(cron.schedule).toHaveBeenCalledWith(
        "0 9 * * *",
        expect.any(Function),
        expect.objectContaining({
          scheduled: true,
          timezone: "Europe/Berlin",
          name: "student-request-escalation",
        })
      );
    });
  });

  describe("stopStudentRequestEscalationJob", () => {
    it("should stop the cron job if it exists", () => {
      const mockTask = { stop: jest.fn() };
      const mockTasks = new Map([["student-request-escalation", mockTask]]);
      cron.getTasks.mockReturnValue(mockTasks);

      studentRequestEscalationJob.stopStudentRequestEscalationJob();

      expect(mockTask.stop).toHaveBeenCalled();
    });

    it("should do nothing if task does not exist", () => {
      cron.getTasks.mockReturnValue(new Map());

      expect(() =>
        studentRequestEscalationJob.stopStudentRequestEscalationJob()
      ).not.toThrow();
    });
  });

  describe("getStudentRequestEscalationJobStatus", () => {
    it("should return job status when task exists", () => {
      const mockTask = { stop: jest.fn() };
      const mockTasks = new Map([["student-request-escalation", mockTask]]);
      cron.getTasks.mockReturnValue(mockTasks);

      const status = studentRequestEscalationJob.getStudentRequestEscalationJobStatus();

      expect(status).toEqual({
        isScheduled: true,
        schedule: "0 9 * * *",
        taskExists: true,
      });
    });

    it("should return false when task does not exist", () => {
      cron.getTasks.mockReturnValue(new Map());

      const status = studentRequestEscalationJob.getStudentRequestEscalationJobStatus();

      expect(status).toEqual({
        isScheduled: false,
        schedule: "0 9 * * *",
        taskExists: false,
      });
    });
  });

  describe("triggerStudentRequestEscalationManually", () => {
    it("should return success with escalated count", async () => {
      escalatePendingRequests.mockResolvedValue(5);

      const result =
        await studentRequestEscalationJob.triggerStudentRequestEscalationManually();

      expect(result).toEqual({
        success: true,
        escalatedCount: 5,
      });
    });

    it("should return error on failure", async () => {
      escalatePendingRequests.mockRejectedValue(new Error("Database error"));

      const result =
        await studentRequestEscalationJob.triggerStudentRequestEscalationManually();

      expect(result).toEqual({
        success: false,
        error: "Database error",
      });
    });
  });
});
