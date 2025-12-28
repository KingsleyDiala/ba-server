import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { addDays, subDays, format } from "date-fns";

// Mock Prisma client
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    availabilityOverride: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    trainingAppointment: {
      findMany: jest.fn(),
    },
    bookingRequest: {
      findMany: jest.fn(),
      update: jest.fn(),
    },
    drivingInstructor: {
      findUnique: jest.fn(),
    },
    account: {
      findFirst: jest.fn(),
    },
  },
}));

// Mock push notification service
jest.unstable_mockModule("../../../../src/services/push-notification-service.js", () => ({
  __esModule: true,
  sendPushNotification: jest.fn(),
  notificationTemplates: {
    bookingRejected: jest.fn().mockReturnValue({
      title: "Buchungsanfrage abgelehnt",
      body: "Test message",
    }),
  },
}));

// Mock booking notification helper
jest.unstable_mockModule("../../../../src/services/booking-notification-helper.js", () => ({
  __esModule: true,
  createBookingRejectedNotification: jest.fn(),
}));

describe("AvailabilityOverride Service", () => {
  let availabilityOverrideService: typeof import("../../../../src/services/db/fahrschule/availabilityOverride.js");
  let prisma: any;

  const mockInstructorId = "instructor-123";
  const today = new Date();
  const tomorrow = addDays(today, 1);
  const yesterday = subDays(today, 1);

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    availabilityOverrideService = await import(
      "../../../../src/services/db/fahrschule/availabilityOverride.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ============= checkConflictsForDates Tests =============

  describe("checkConflictsForDates", () => {
    it("should return no conflicts when there are no appointments or pending requests", async () => {
      prisma.trainingAppointment.findMany.mockResolvedValue([]);
      prisma.bookingRequest.findMany.mockResolvedValue([]);

      const result = await availabilityOverrideService.checkConflictsForDates(mockInstructorId, [
        tomorrow,
      ]);

      expect(result.hasConflicts).toBe(false);
      expect(result.totalAppointments).toBe(0);
      expect(result.totalPendingRequests).toBe(0);
      expect(result.appointments).toHaveLength(0);
      expect(result.pendingRequests).toHaveLength(0);
    });

    it("should detect existing appointments on blocked date", async () => {
      const mockAppointment = {
        id: "appt-1",
        instructor_id: mockInstructorId,
        start: tomorrow,
        end: addDays(tomorrow, 0),
        type: "NORMAL",
        student: {
          first_name: "Max",
          last_name: "Mustermann",
        },
      };

      prisma.trainingAppointment.findMany.mockResolvedValue([mockAppointment]);
      prisma.bookingRequest.findMany.mockResolvedValue([]);

      const result = await availabilityOverrideService.checkConflictsForDates(mockInstructorId, [
        tomorrow,
      ]);

      expect(result.hasConflicts).toBe(true);
      expect(result.totalAppointments).toBe(1);
      expect(result.appointments[0].count).toBe(1);
      expect(result.appointments[0].details[0].studentName).toBe("Max Mustermann");
    });

    it("should detect pending booking requests on blocked date", async () => {
      const mockRequest = {
        id: "req-1",
        instructor_id: mockInstructorId,
        status: "PENDING",
        requested_start: tomorrow,
        requested_end: addDays(tomorrow, 0),
        student: {
          first_name: "Anna",
          last_name: "Schmidt",
        },
      };

      prisma.trainingAppointment.findMany.mockResolvedValue([]);
      prisma.bookingRequest.findMany.mockResolvedValue([mockRequest]);

      const result = await availabilityOverrideService.checkConflictsForDates(mockInstructorId, [
        tomorrow,
      ]);

      expect(result.hasConflicts).toBe(true);
      expect(result.totalPendingRequests).toBe(1);
      expect(result.pendingRequests[0].count).toBe(1);
      expect(result.pendingRequests[0].studentNames[0]).toBe("Anna S.");
    });

    it("should return empty results for empty dates array", async () => {
      const result = await availabilityOverrideService.checkConflictsForDates(mockInstructorId, []);

      expect(result.hasConflicts).toBe(false);
      expect(result.totalAppointments).toBe(0);
      expect(result.totalPendingRequests).toBe(0);
    });

    it("should aggregate conflicts across multiple dates", async () => {
      const dayAfterTomorrow = addDays(tomorrow, 1);

      // First call for tomorrow
      prisma.trainingAppointment.findMany.mockResolvedValueOnce([
        {
          id: "appt-1",
          start: tomorrow,
          end: tomorrow,
          type: "NORMAL",
          student: { first_name: "Max", last_name: "Mustermann" },
        },
      ]);
      prisma.bookingRequest.findMany.mockResolvedValueOnce([]);

      // Second call for day after tomorrow
      prisma.trainingAppointment.findMany.mockResolvedValueOnce([
        {
          id: "appt-2",
          start: dayAfterTomorrow,
          end: dayAfterTomorrow,
          type: "NORMAL",
          student: { first_name: "Anna", last_name: "Schmidt" },
        },
      ]);
      prisma.bookingRequest.findMany.mockResolvedValueOnce([]);

      const result = await availabilityOverrideService.checkConflictsForDates(mockInstructorId, [
        tomorrow,
        dayAfterTomorrow,
      ]);

      expect(result.hasConflicts).toBe(true);
      expect(result.totalAppointments).toBe(2);
      expect(result.appointments).toHaveLength(2);
    });
  });

  // ============= createBulkOverrides Tests =============

  describe("createBulkOverrides", () => {
    it("should create block overrides for multiple dates", async () => {
      const dates = [tomorrow, addDays(tomorrow, 1)];
      const mockOverride = {
        id: "override-1",
        instructor_id: mockInstructorId,
        type: "BLOCK",
        block_reason: "VACATION",
        date: tomorrow,
      };

      prisma.availabilityOverride.findFirst.mockResolvedValue(null);
      prisma.availabilityOverride.updateMany.mockResolvedValue({ count: 0 });
      prisma.availabilityOverride.create.mockResolvedValue(mockOverride);
      prisma.drivingInstructor.findUnique.mockResolvedValue({
        first_name: "John",
        last_name: "Doe",
      });
      prisma.bookingRequest.findMany.mockResolvedValue([]);

      const result = await availabilityOverrideService.createBulkOverrides({
        instructor_id: mockInstructorId,
        dates,
        type: "BLOCK",
        block_reason: "VACATION",
      });

      expect(result.created).toHaveLength(2);
      expect(result.failed).toHaveLength(0);
    });

    it("should fail if block already exists for date", async () => {
      const existingOverride = {
        id: "existing-1",
        instructor_id: mockInstructorId,
        type: "BLOCK",
        date: tomorrow,
      };

      prisma.availabilityOverride.findFirst.mockResolvedValue(existingOverride);

      const result = await availabilityOverrideService.createBulkOverrides({
        instructor_id: mockInstructorId,
        dates: [tomorrow],
        type: "BLOCK",
        block_reason: "VACATION",
      });

      expect(result.created).toHaveLength(0);
      expect(result.failed).toHaveLength(1);
      expect(result.failed[0].error).toContain("already exists");
    });

    it("should throw error when block_reason OTHER is used without custom reason", async () => {
      await expect(
        availabilityOverrideService.createBulkOverrides({
          instructor_id: mockInstructorId,
          dates: [tomorrow],
          type: "BLOCK",
          block_reason: "OTHER",
          reason: "",
        })
      ).rejects.toThrow("Custom reason text is required when block_reason is OTHER");
    });

    it("should throw error when ADDITION type is used without time range", async () => {
      await expect(
        availabilityOverrideService.createBulkOverrides({
          instructor_id: mockInstructorId,
          dates: [tomorrow],
          type: "ADDITION",
        })
      ).rejects.toThrow("from_time and till_time are required for ADDITION type overrides");
    });

    it("should delete existing additions when creating a block", async () => {
      prisma.availabilityOverride.findFirst.mockResolvedValue(null);
      prisma.availabilityOverride.updateMany.mockResolvedValue({ count: 2 });
      prisma.availabilityOverride.create.mockResolvedValue({
        id: "override-1",
        type: "BLOCK",
        date: tomorrow,
      });
      prisma.drivingInstructor.findUnique.mockResolvedValue({
        first_name: "John",
        last_name: "Doe",
      });
      prisma.bookingRequest.findMany.mockResolvedValue([]);

      const result = await availabilityOverrideService.createBulkOverrides({
        instructor_id: mockInstructorId,
        dates: [tomorrow],
        type: "BLOCK",
        block_reason: "VACATION",
      });

      expect(prisma.availabilityOverride.updateMany).toHaveBeenCalled();
      expect(result.deletedAdditionsCount).toBe(2);
    });

    it("should auto-reject pending requests when creating a block", async () => {
      const mockPendingRequest = {
        id: "req-1",
        student_id: "student-1",
        requested_start: tomorrow,
      };

      prisma.availabilityOverride.findFirst.mockResolvedValue(null);
      prisma.availabilityOverride.updateMany.mockResolvedValue({ count: 0 });
      prisma.availabilityOverride.create.mockResolvedValue({
        id: "override-1",
        type: "BLOCK",
        date: tomorrow,
      });
      prisma.drivingInstructor.findUnique.mockResolvedValue({
        first_name: "John",
        last_name: "Doe",
      });
      prisma.bookingRequest.findMany.mockResolvedValue([mockPendingRequest]);
      prisma.bookingRequest.update.mockResolvedValue({ ...mockPendingRequest, status: "REJECTED" });
      prisma.account.findFirst.mockResolvedValue({ id: "account-1" });

      const result = await availabilityOverrideService.createBulkOverrides({
        instructor_id: mockInstructorId,
        dates: [tomorrow],
        type: "BLOCK",
        block_reason: "VACATION",
      });

      expect(prisma.bookingRequest.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "req-1" },
          data: expect.objectContaining({
            status: "REJECTED",
          }),
        })
      );
      expect(result.rejectedRequestsCount).toBe(1);
    });

    it("should expand dates with weekly recurrence", async () => {
      prisma.availabilityOverride.findFirst.mockResolvedValue(null);
      prisma.availabilityOverride.updateMany.mockResolvedValue({ count: 0 });
      prisma.availabilityOverride.create.mockResolvedValue({
        id: "override-1",
        type: "BLOCK",
        date: tomorrow,
      });
      prisma.drivingInstructor.findUnique.mockResolvedValue({
        first_name: "John",
        last_name: "Doe",
      });
      prisma.bookingRequest.findMany.mockResolvedValue([]);

      const result = await availabilityOverrideService.createBulkOverrides({
        instructor_id: mockInstructorId,
        dates: [tomorrow],
        type: "BLOCK",
        block_reason: "VACATION",
        recurrence: { repeatWeekly: 3 },
      });

      // Should create 3 blocks (original + 2 weeks)
      expect(result.created).toHaveLength(3);
    });
  });

  // ============= deleteAdditionsForDate Tests =============

  describe("deleteAdditionsForDate", () => {
    it("should soft delete additions for the given date", async () => {
      prisma.availabilityOverride.updateMany.mockResolvedValue({ count: 2 });

      const result = await availabilityOverrideService.deleteAdditionsForDate(
        mockInstructorId,
        tomorrow
      );

      expect(result).toBe(2);
      expect(prisma.availabilityOverride.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            instructor_id: mockInstructorId,
            date: tomorrow,
            type: "ADDITION",
          }),
        })
      );
    });
  });

  // ============= getBlockOverrides Tests =============

  describe("getBlockOverrides", () => {
    it("should return blocked dates within range", async () => {
      const blockedDate = tomorrow;
      prisma.availabilityOverride.findMany.mockResolvedValue([{ date: blockedDate }]);

      const result = await availabilityOverrideService.getBlockOverrides(mockInstructorId, [
        tomorrow,
        addDays(tomorrow, 1),
      ]);

      expect(result).toContainEqual(blockedDate);
    });

    it("should return empty array for empty dates input", async () => {
      const result = await availabilityOverrideService.getBlockOverrides(mockInstructorId, []);

      expect(result).toHaveLength(0);
      expect(prisma.availabilityOverride.findMany).not.toHaveBeenCalled();
    });
  });
});
