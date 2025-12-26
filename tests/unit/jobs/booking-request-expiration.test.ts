import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock the bookingRequest service
jest.unstable_mockModule("../../../src/services/db/fahrschule/bookingRequest.js", () => ({
  __esModule: true,
  expirePendingRequests: jest.fn(),
}));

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

describe("Booking Request Expiration Job", () => {
  let bookingRequestExpirationJob: typeof import("../../../src/jobs/booking-request-expiration.js");
  let expirePendingRequests: jest.Mock<any>;
  let createAuditLogService: jest.Mock<any>;
  let cron: any;

  beforeAll(async () => {
    const bookingRequestModule = await import(
      "../../../src/services/db/fahrschule/bookingRequest.js"
    );
    expirePendingRequests = bookingRequestModule.expirePendingRequests as jest.Mock<any>;

    const sessionModule = await import("../../../src/services/db/auth/session-service.js");
    createAuditLogService = sessionModule.createAuditLogService as jest.Mock<any>;

    cron = (await import("node-cron")).default;

    bookingRequestExpirationJob = await import(
      "../../../src/jobs/booking-request-expiration.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("executeBookingRequestExpiration", () => {
    it("should expire pending requests successfully", async () => {
      expirePendingRequests.mockResolvedValue(5);
      createAuditLogService.mockResolvedValue({});

      await bookingRequestExpirationJob.executeBookingRequestExpiration();

      expect(expirePendingRequests).toHaveBeenCalled();
      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "BOOKING_REQUEST_EXPIRATION_SUCCESS",
          entity: "BookingRequest",
          new_values: expect.objectContaining({
            expired_requests: 5,
          }),
        })
      );
    });

    it("should not create audit log when no requests expired", async () => {
      expirePendingRequests.mockResolvedValue(0);

      await bookingRequestExpirationJob.executeBookingRequestExpiration();

      expect(expirePendingRequests).toHaveBeenCalled();
      expect(createAuditLogService).not.toHaveBeenCalled();
    });

    it("should handle errors and create failure audit log", async () => {
      const error = new Error("Database connection failed");
      expirePendingRequests.mockRejectedValue(error);
      createAuditLogService.mockResolvedValue({});

      await expect(
        bookingRequestExpirationJob.executeBookingRequestExpiration()
      ).rejects.toThrow("Database connection failed");

      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "BOOKING_REQUEST_EXPIRATION_FAILED",
          new_values: expect.objectContaining({
            error_message: "Database connection failed",
          }),
        })
      );
    });
  });

  describe("startBookingRequestExpirationJob", () => {
    it("should schedule the cron job", () => {
      bookingRequestExpirationJob.startBookingRequestExpirationJob();

      expect(cron.schedule).toHaveBeenCalledWith(
        "0 * * * *", // Every hour
        expect.any(Function),
        expect.objectContaining({
          name: "booking-request-expiration",
          timezone: "UTC",
        })
      );
    });
  });

  describe("stopBookingRequestExpirationJob", () => {
    it("should stop the job if it exists", () => {
      const mockTask = { stop: jest.fn() };
      const mockTasks = new Map([["booking-request-expiration", mockTask]]);
      cron.getTasks.mockReturnValue(mockTasks);

      bookingRequestExpirationJob.stopBookingRequestExpirationJob();

      expect(mockTask.stop).toHaveBeenCalled();
    });

    it("should handle case when job does not exist", () => {
      cron.getTasks.mockReturnValue(new Map());

      // Should not throw
      expect(() => {
        bookingRequestExpirationJob.stopBookingRequestExpirationJob();
      }).not.toThrow();
    });
  });

  describe("getBookingRequestExpirationJobStatus", () => {
    it("should return job status", () => {
      const mockTask = {};
      const mockTasks = new Map([["booking-request-expiration", mockTask]]);
      cron.getTasks.mockReturnValue(mockTasks);

      const status = bookingRequestExpirationJob.getBookingRequestExpirationJobStatus();

      expect(status).toEqual({
        isScheduled: true,
        schedule: "0 * * * *",
        taskExists: true,
      });
    });

    it("should return not scheduled when job does not exist", () => {
      cron.getTasks.mockReturnValue(new Map());

      const status = bookingRequestExpirationJob.getBookingRequestExpirationJobStatus();

      expect(status.isScheduled).toBe(false);
      expect(status.taskExists).toBe(false);
    });
  });

  describe("triggerBookingRequestExpirationManually", () => {
    it("should return success result on manual trigger", async () => {
      expirePendingRequests.mockResolvedValue(3);

      const result = await bookingRequestExpirationJob.triggerBookingRequestExpirationManually();

      expect(result.success).toBe(true);
      expect(result.expiredCount).toBe(3);
    });

    it("should return error result on failure", async () => {
      expirePendingRequests.mockRejectedValue(new Error("Test error"));
      createAuditLogService.mockResolvedValue({});

      const result = await bookingRequestExpirationJob.triggerBookingRequestExpirationManually();

      expect(result.success).toBe(false);
      expect(result.error).toBe("Test error");
    });
  });
});
