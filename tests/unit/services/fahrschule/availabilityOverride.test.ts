import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

import {
  getTomorrow,
  createMockStudent,
  createMockAppointment,
  createMockBookingRequest,
  createMockOverride,
  DEFAULT_INSTRUCTOR_ID,
  BLOCK_REASONS,
  FULL_DAY_BLOCK_REASONS,
  TIME_SLOT_BLOCK_REASONS,
  SCHEDULE_ADJUSTMENT_REASONS,
  LESSON_RESTRICTION_REASONS,
  resetMockIds,
} from "../../../fixtures/fahrschule.fixtures.js";
import { addDays } from "date-fns";

// ============= Module Mocks =============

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

// ============= Test Suite =============

describe("AvailabilityOverride Service", () => {
  let availabilityOverrideService: typeof import("../../../../src/services/db/fahrschule/availabilityOverride.js");
  let prisma: any;

  const instructorId = DEFAULT_INSTRUCTOR_ID;
  const tomorrow = getTomorrow();

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    availabilityOverrideService = await import(
      "../../../../src/services/db/fahrschule/availabilityOverride.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
    resetMockIds();
  });

  // ============= Conflict Detection Tests =============

  describe("checkConflictsForDates", () => {
    describe("when no conflicts exist", () => {
      it("should return no conflicts for empty appointments and requests", async () => {
        prisma.trainingAppointment.findMany.mockResolvedValue([]);
        prisma.bookingRequest.findMany.mockResolvedValue([]);

        const result = await availabilityOverrideService.checkConflictsForDates(instructorId, [
          tomorrow,
        ]);

        expect(result).toEqual({
          hasConflicts: false,
          totalAppointments: 0,
          totalPendingRequests: 0,
          appointments: [],
          pendingRequests: [],
        });
      });

      it("should return empty results for empty dates array", async () => {
        const result = await availabilityOverrideService.checkConflictsForDates(instructorId, []);

        expect(result.hasConflicts).toBe(false);
        expect(result.totalAppointments).toBe(0);
        expect(result.totalPendingRequests).toBe(0);
      });
    });

    describe("when appointments conflict", () => {
      it("should detect existing appointments on blocked date", async () => {
        const mockAppointment = createMockAppointment({
          instructor_id: instructorId,
          start: tomorrow,
          end: tomorrow,
          type: "NORMAL",
          student: { first_name: "Max", last_name: "Mustermann" },
        });

        prisma.trainingAppointment.findMany.mockResolvedValue([mockAppointment]);
        prisma.bookingRequest.findMany.mockResolvedValue([]);

        const result = await availabilityOverrideService.checkConflictsForDates(instructorId, [
          tomorrow,
        ]);

        expect(result.hasConflicts).toBe(true);
        expect(result.totalAppointments).toBe(1);
        expect(result.appointments[0].count).toBe(1);
        expect(result.appointments[0].details[0].studentName).toBe("Max Mustermann");
      });
    });

    describe("when pending requests conflict", () => {
      it("should detect pending booking requests on blocked date", async () => {
        const mockRequest = {
          id: "req-1",
          instructor_id: instructorId,
          status: "PENDING",
          requested_start: tomorrow,
          requested_end: tomorrow,
          student: createMockStudent({ first_name: "Anna", last_name: "Schmidt" }),
        };

        prisma.trainingAppointment.findMany.mockResolvedValue([]);
        prisma.bookingRequest.findMany.mockResolvedValue([mockRequest]);

        const result = await availabilityOverrideService.checkConflictsForDates(instructorId, [
          tomorrow,
        ]);

        expect(result.hasConflicts).toBe(true);
        expect(result.totalPendingRequests).toBe(1);
        expect(result.pendingRequests[0].count).toBe(1);
        expect(result.pendingRequests[0].studentNames[0]).toBe("Anna S.");
      });
    });

    describe("when multiple dates have conflicts", () => {
      it("should aggregate conflicts across multiple dates", async () => {
        const dayAfterTomorrow = addDays(tomorrow, 1);

        // Setup sequential mock responses
        prisma.trainingAppointment.findMany
          .mockResolvedValueOnce([
            createMockAppointment({
              start: tomorrow,
              end: tomorrow,
              student: { first_name: "Max", last_name: "Mustermann" },
            }),
          ])
          .mockResolvedValueOnce([
            createMockAppointment({
              start: dayAfterTomorrow,
              end: dayAfterTomorrow,
              student: { first_name: "Anna", last_name: "Schmidt" },
            }),
          ]);

        prisma.bookingRequest.findMany.mockResolvedValue([]);

        const result = await availabilityOverrideService.checkConflictsForDates(instructorId, [
          tomorrow,
          dayAfterTomorrow,
        ]);

        expect(result.hasConflicts).toBe(true);
        expect(result.totalAppointments).toBe(2);
        expect(result.appointments).toHaveLength(2);
      });
    });
  });

  // ============= Bulk Override Creation Tests =============

  describe("createBulkOverrides", () => {
    const setupSuccessfulCreateMocks = () => {
      prisma.availabilityOverride.findFirst.mockResolvedValue(null);
      prisma.availabilityOverride.updateMany.mockResolvedValue({ count: 0 });
      prisma.drivingInstructor.findUnique.mockResolvedValue({
        first_name: "John",
        last_name: "Doe",
      });
      prisma.bookingRequest.findMany.mockResolvedValue([]);
    };

    describe("successful creation", () => {
      beforeEach(() => {
        setupSuccessfulCreateMocks();
      });

      it("should create block overrides for multiple dates", async () => {
        const dates = [tomorrow, addDays(tomorrow, 1)];
        const mockOverride = createMockOverride({
          date: tomorrow,
          type: "BLOCK",
          block_reason: "VACATION",
        });

        prisma.availabilityOverride.create.mockResolvedValue(mockOverride);

        const result = await availabilityOverrideService.createBulkOverrides({
          instructor_id: instructorId,
          dates,
          type: "BLOCK",
          block_reason: "VACATION",
        });

        expect(result.created).toHaveLength(2);
        expect(result.failed).toHaveLength(0);
      });

      it("should expand dates with weekly recurrence", async () => {
        prisma.availabilityOverride.create.mockResolvedValue(
          createMockOverride({ date: tomorrow, type: "BLOCK", block_reason: "VACATION" })
        );

        const result = await availabilityOverrideService.createBulkOverrides({
          instructor_id: instructorId,
          dates: [tomorrow],
          type: "BLOCK",
          block_reason: "VACATION",
          recurrence: { repeatWeekly: 3 },
        });

        // Should create 3 blocks (original + 2 weeks)
        expect(result.created).toHaveLength(3);
      });
    });

    describe("deletion of conflicting additions", () => {
      beforeEach(() => {
        setupSuccessfulCreateMocks();
      });

      it("should delete existing additions when creating a block", async () => {
        prisma.availabilityOverride.updateMany.mockResolvedValue({ count: 2 });
        prisma.availabilityOverride.create.mockResolvedValue(
          createMockOverride({ date: tomorrow, type: "BLOCK" })
        );

        const result = await availabilityOverrideService.createBulkOverrides({
          instructor_id: instructorId,
          dates: [tomorrow],
          type: "BLOCK",
          block_reason: "VACATION",
        });

        expect(prisma.availabilityOverride.updateMany).toHaveBeenCalled();
        expect(result.deletedAdditionsCount).toBe(2);
      });
    });

    describe("auto-rejection of pending requests", () => {
      beforeEach(() => {
        setupSuccessfulCreateMocks();
      });

      it("should auto-reject pending requests when creating a block", async () => {
        const mockPendingRequest = {
          id: "req-1",
          student_id: "student-1",
          requested_start: tomorrow,
        };

        prisma.bookingRequest.findMany.mockResolvedValue([mockPendingRequest]);
        prisma.bookingRequest.update.mockResolvedValue({
          ...mockPendingRequest,
          status: "REJECTED",
        });
        prisma.account.findFirst.mockResolvedValue({ id: "account-1" });
        prisma.availabilityOverride.create.mockResolvedValue(
          createMockOverride({ date: tomorrow, type: "BLOCK" })
        );

        const result = await availabilityOverrideService.createBulkOverrides({
          instructor_id: instructorId,
          dates: [tomorrow],
          type: "BLOCK",
          block_reason: "VACATION",
        });

        expect(prisma.bookingRequest.update).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id: "req-1" },
            data: expect.objectContaining({ status: "REJECTED" }),
          })
        );
        expect(result.rejectedRequestsCount).toBe(1);
      });
    });

    describe("validation errors", () => {
      it("should fail if block already exists for date", async () => {
        prisma.availabilityOverride.findFirst.mockResolvedValue(
          createMockOverride({ date: tomorrow, type: "BLOCK" })
        );

        const result = await availabilityOverrideService.createBulkOverrides({
          instructor_id: instructorId,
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
            instructor_id: instructorId,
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
            instructor_id: instructorId,
            dates: [tomorrow],
            type: "ADDITION",
          })
        ).rejects.toThrow("from_time and till_time are required for ADDITION type overrides");
      });
    });
  });

  // ============= Soft Delete Tests =============

  describe("deleteAdditionsForDate", () => {
    it("should soft delete additions for the given date", async () => {
      prisma.availabilityOverride.updateMany.mockResolvedValue({ count: 2 });

      const result = await availabilityOverrideService.deleteAdditionsForDate(
        instructorId,
        tomorrow
      );

      expect(result).toBe(2);
      expect(prisma.availabilityOverride.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            instructor_id: instructorId,
            date: tomorrow,
            type: "ADDITION",
          }),
        })
      );
    });
  });

  // ============= Block Override Retrieval Tests =============

  describe("getBlockOverrides", () => {
    it("should return blocked dates within range", async () => {
      prisma.availabilityOverride.findMany.mockResolvedValue([{ date: tomorrow }]);

      const result = await availabilityOverrideService.getBlockOverrides(instructorId, [
        tomorrow,
        addDays(tomorrow, 1),
      ]);

      expect(result).toContainEqual(tomorrow);
    });

    it("should return empty array for empty dates input", async () => {
      const result = await availabilityOverrideService.getBlockOverrides(instructorId, []);

      expect(result).toHaveLength(0);
      expect(prisma.availabilityOverride.findMany).not.toHaveBeenCalled();
    });
  });

  // ============= Block Reason Categorization Tests =============

  describe("Block Reason Categorization Helpers", () => {
    describe("isTimeSlotBlockReason", () => {
      it.each(TIME_SLOT_BLOCK_REASONS)(
        "should return true for time slot block reason: %s",
        (reason) => {
          expect(availabilityOverrideService.isTimeSlotBlockReason(reason)).toBe(true);
        }
      );

      it.each(FULL_DAY_BLOCK_REASONS)(
        "should return false for full day reason: %s",
        (reason) => {
          expect(availabilityOverrideService.isTimeSlotBlockReason(reason)).toBe(false);
        }
      );

      it("should return false for null", () => {
        expect(availabilityOverrideService.isTimeSlotBlockReason(null)).toBe(false);
      });
    });

    describe("isScheduleAdjustmentReason", () => {
      it.each(SCHEDULE_ADJUSTMENT_REASONS)(
        "should return true for schedule adjustment reason: %s",
        (reason) => {
          expect(availabilityOverrideService.isScheduleAdjustmentReason(reason)).toBe(true);
        }
      );

      it.each([...FULL_DAY_BLOCK_REASONS, ...TIME_SLOT_BLOCK_REASONS])(
        "should return false for non-schedule adjustment reason: %s",
        (reason) => {
          expect(availabilityOverrideService.isScheduleAdjustmentReason(reason)).toBe(false);
        }
      );
    });

    describe("isLessonTypeRestrictionReason", () => {
      it.each(LESSON_RESTRICTION_REASONS)(
        "should return true for lesson type restriction reason: %s",
        (reason) => {
          expect(availabilityOverrideService.isLessonTypeRestrictionReason(reason)).toBe(true);
        }
      );

      it.each([...FULL_DAY_BLOCK_REASONS, ...SCHEDULE_ADJUSTMENT_REASONS])(
        "should return false for non-lesson restriction reason: %s",
        (reason) => {
          expect(availabilityOverrideService.isLessonTypeRestrictionReason(reason)).toBe(false);
        }
      );
    });

    describe("isFullDayBlockReason", () => {
      it.each(FULL_DAY_BLOCK_REASONS)("should return true for full day block reason: %s", (reason) => {
        expect(availabilityOverrideService.isFullDayBlockReason(reason)).toBe(true);
      });

      it.each([...TIME_SLOT_BLOCK_REASONS, ...SCHEDULE_ADJUSTMENT_REASONS])(
        "should return false for non-full day reason: %s",
        (reason) => {
          expect(availabilityOverrideService.isFullDayBlockReason(reason)).toBe(false);
        }
      );
    });

    describe("getBlockReasonCategory", () => {
      it("should return correct category for each block reason type", () => {
        expect(availabilityOverrideService.getBlockReasonCategory("VACATION")).toBe("full_day");
        expect(availabilityOverrideService.getBlockReasonCategory("LUNCH_BREAK")).toBe("time_slot");
        expect(availabilityOverrideService.getBlockReasonCategory("LATE_START")).toBe(
          "schedule_adjustment"
        );
        expect(availabilityOverrideService.getBlockReasonCategory("VEHICLE_UNAVAILABLE")).toBe(
          "lesson_restriction"
        );
      });

      it("should return null for null input", () => {
        expect(availabilityOverrideService.getBlockReasonCategory(null)).toBe(null);
      });
    });
  });

  // ============= Lesson Type Restrictions Tests =============

  describe("getLessonTypeRestrictions", () => {
    it("should return empty array for empty dates", async () => {
      const result = await availabilityOverrideService.getLessonTypeRestrictions(instructorId, []);

      expect(result).toHaveLength(0);
      expect(prisma.availabilityOverride.findMany).not.toHaveBeenCalled();
    });

    it("should return restriction info for VEHICLE_UNAVAILABLE", async () => {
      prisma.availabilityOverride.findMany.mockResolvedValue([
        { date: tomorrow, block_reason: "VEHICLE_UNAVAILABLE", reason: null },
      ]);

      const result = await availabilityOverrideService.getLessonTypeRestrictions(instructorId, [
        tomorrow,
      ]);

      expect(result).toHaveLength(1);
      expect(result[0].block_reason).toBe("VEHICLE_UNAVAILABLE");
      expect(result[0].allowed_lesson_types).toContain("THEORY");
      expect(result[0].allowed_lesson_types).toContain("SIMULATOR");
      expect(result[0].blocked_lesson_types).toContain("NORMAL");
      expect(result[0].blocked_lesson_types).toContain("HIGHWAY");
      expect(result[0].blocked_lesson_types).toContain("EXAM");
    });

    it("should return restriction info for THEORY_ONLY", async () => {
      prisma.availabilityOverride.findMany.mockResolvedValue([
        { date: tomorrow, block_reason: "THEORY_ONLY", reason: null },
      ]);

      const result = await availabilityOverrideService.getLessonTypeRestrictions(instructorId, [
        tomorrow,
      ]);

      expect(result).toHaveLength(1);
      expect(result[0].block_reason).toBe("THEORY_ONLY");
      expect(result[0].allowed_lesson_types).toEqual(["THEORY"]);
      expect(result[0].blocked_lesson_types).toContain("NORMAL");
      expect(result[0].blocked_lesson_types).toContain("SIMULATOR");
    });

    it("should return empty array when no lesson type restrictions exist", async () => {
      prisma.availabilityOverride.findMany.mockResolvedValue([]);

      const result = await availabilityOverrideService.getLessonTypeRestrictions(instructorId, [
        tomorrow,
      ]);

      expect(result).toHaveLength(0);
    });
  });

  // ============= Schedule Adjustments Tests =============

  describe("getScheduleAdjustments", () => {
    it("should return schedule adjustments for LATE_START", async () => {
      prisma.availabilityOverride.findMany.mockResolvedValue([
        {
          date: tomorrow,
          block_reason: "LATE_START",
          from_time: "06:00",
          till_time: "10:00",
          reason: "Doctor appointment",
        },
      ]);

      const result = await availabilityOverrideService.getScheduleAdjustments(
        instructorId,
        tomorrow,
        addDays(tomorrow, 1)
      );

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        block_reason: "LATE_START",
        from_time: "06:00",
        till_time: "10:00",
      });
    });

    it("should return schedule adjustments for EARLY_FINISH", async () => {
      prisma.availabilityOverride.findMany.mockResolvedValue([
        {
          date: tomorrow,
          block_reason: "EARLY_FINISH",
          from_time: "15:00",
          till_time: "18:00",
          reason: "Family event",
        },
      ]);

      const result = await availabilityOverrideService.getScheduleAdjustments(
        instructorId,
        tomorrow,
        addDays(tomorrow, 1)
      );

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        block_reason: "EARLY_FINISH",
        from_time: "15:00",
        till_time: "18:00",
      });
    });

    it("should return empty array when no schedule adjustments exist", async () => {
      prisma.availabilityOverride.findMany.mockResolvedValue([]);

      const result = await availabilityOverrideService.getScheduleAdjustments(
        instructorId,
        tomorrow,
        addDays(tomorrow, 1)
      );

      expect(result).toHaveLength(0);
    });
  });
});
